import { Body, Controller, Delete, Get, NotFoundException, Param, Patch, PipeTransform, Post, Query, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import { effectiveFilters, fromSearchString, mixByCategory, parseNaturalQuery, parseSellerQuery } from '@dej/shared';
import type { Request } from 'express';
import { z } from 'zod';
import { Auth, AuthUser, CurrentUser } from '../common/auth.guard';
import { PrismaService } from '../common/prisma.service';
import { ZodPipe } from '../common/zod';
import { LISTING_INCLUDE, SearchService } from '../search/search.service';
import { guestOwnerOf } from './guest-listing.controller';
import { ListingInput, ListingsService, parseListingBody } from './listings.service';

/** Koncept (publish: false) se ověřuje mírněji než zveřejnění. */
class ListingBodyPipe implements PipeTransform {
  transform(value: unknown) { return parseListingBody(value); }
}
import { ReportDto, ReportInput, ReportsService } from '../admin/reports.service';

@Controller()
export class ListingsController {
  constructor(private listings: ListingsService, private search: SearchService, private prisma: PrismaService, private reports: ReportsService) {}

  @Get('categories')
  async categories() {
    const all = await this.prisma.category.findMany({ where: { active: true }, orderBy: { position: 'asc' } });
    const counts = await this.prisma.listing.groupBy({ by: ['categoryId'], where: { status: 'ACTIVE' }, _count: true });
    const cnt = new Map(counts.map((c) => [c.categoryId, c._count]));
    return all.filter((c) => !c.parentId).map((c) => {
      // `fields` = výsledné parametry podkategorie (rodič + vlastní), podle nich se vyplňuje a ověřuje inzerát
      const children = all.filter((s) => s.parentId === c.id).map((s) => ({ id: s.id, slug: s.slug, name: s.name, filters: s.filters, fields: effectiveFilters(c.slug, c.filters, s.slug, s.filters), count: cnt.get(s.id) ?? 0, seoTitle: s.seoTitle, seoDescription: s.seoDescription }));
      return { id: c.id, slug: c.slug, name: c.name, icon: c.icon, filters: c.filters, seoTitle: c.seoTitle, seoDescription: c.seoDescription, count: children.reduce((a, s) => a + s.count, 0), children };
    });
  }

  /** Vyhledávání. Parametr `chytre=1` zapne rozpoznání přirozeného jazyka v `q`. */
  @Get('search')
  async doSearch(@Query() query: Record<string, string>) {
    let params = fromSearchString(query);
    let recognized: string[] = [];
    // E-mail a IČO se hledají celé (podle prodejce), rozpoznávání ceny a města by je rozbilo
    if (query.chytre === '1' && params.q && !parseSellerQuery(params.q)) {
      const parsed = parseNaturalQuery(params.q);
      recognized = parsed.recognized;
      params = { ...parsed.params, ...Object.fromEntries(Object.entries(params).filter(([k, v]) => k !== 'q' && v !== undefined)), q: parsed.params.q };
      // Rozpoznané město hledáme i v okolí (30 km)
      if (parsed.params.city && params.radius === undefined) { params.radius = 30; recognized = recognized.map((r) => (r === parsed.params.city ? `${r} + 30 km` : r)); }
    }
    const limit = Math.min(48, Math.max(1, Number(query.limit) || 24));
    const r = await this.search.search(params, { limit });
    return { ...r, params, recognized };
  }

  @Get('search/suggest')
  suggest(@Query('q') q = '') { return this.search.suggest(q); }

  /**
   * Doporučené: nejprohlíženější nabídky ověřených prodejců a firem s fotkou za posledních 30 dní,
   * doplněné o další nabídky s fotkou.
   * Topované a zvýrazněné mají na hlavní stránce vlastní sekci (GET /search/premium), proto se tu neopakují.
   */
  @Get('listings/featured')
  async featured(@Query('limit') limit = '8') {
    const n = Math.min(24, Math.max(1, Number(limit) || 8));
    const now = new Date();
    const base: Prisma.ListingWhereInput = {
      status: 'ACTIVE', images: { some: {} },
      // (NOT s NULL hodnotami v SQL nefunguje, proto výslovně „bez data nebo vypršelo“)
      AND: [{ OR: [{ topUntil: null }, { topUntil: { lte: now } }] }, { OR: [{ highlightedUntil: null }, { highlightedUntil: { lte: now } }] }],
    };
    const order: Prisma.ListingOrderByWithRelationInput[] = [{ views: 'desc' }, { publishedAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }];
    const trusted = await this.prisma.listing.findMany({ where: { ...base, publishedAt: { gt: new Date(now.getTime() - 30 * 864e5) }, user: { OR: [{ phoneVerifiedAt: { not: null } }, { isBusiness: true }] } }, include: LISTING_INCLUDE, orderBy: order, take: n });
    const rest = trusted.length < n ? await this.prisma.listing.findMany({ where: { ...base, id: { notIn: trusted.map((l) => l.id) } }, include: LISTING_INCLUDE, orderBy: order, take: n - trusted.length }) : [];
    return [...trusted, ...rest].map((l) => this.search.toCard(l, now.getTime()));
  }

  @Get('listings/latest')
  async latest(@Query('limit') limit = '12', @Query('mix') mix?: string) {
    const n = Math.min(48, Number(limit) || 12);
    if (mix === 'kategorie') return this.latestMixed(n);
    return (await this.search.search({ sort: 'newest' }, { limit: n })).hits;
  }

  /** Mezipaměť pro úvodní stránku (dotaz na každou hlavní kategorii) – 30 s, stejně jako ostatní části úvodní stránky. */
  private mixed = new Map<number, { at: number; data: Promise<unknown[]> }>();

  /**
   * Nejnovější inzeráty ze všech hlavních kategorií (úvodní stránka, přání Kose 2. 12. 2026): počet zůstává,
   * jen se berou střídavě z každé kategorie (mixByCategory), aby nejnovější nebyly jen z jedné nebo dvou kategorií.
   */
  private latestMixed(n: number) {
    const hit = this.mixed.get(n);
    if (hit && Date.now() - hit.at < 30_000) return hit.data;
    const data = (async () => {
      const roots = await this.prisma.category.findMany({ where: { parentId: null, active: true }, select: { slug: true } });
      const groups = await Promise.all(roots.map((c) => this.search.search({ sort: 'newest', category: c.slug }, { limit: n }).then((r) => r.hits).catch(() => [])));
      return mixByCategory(groups, n);
    })();
    this.mixed.set(n, { at: Date.now(), data });
    data.catch(() => this.mixed.delete(n));
    return data;
  }

  @Auth()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('listings')
  async create(@CurrentUser() u: AuthUser, @Body(new ListingBodyPipe()) dto: ListingInput, @Req() req: Request) {
    await this.listings.claimGuestImages(guestOwnerOf(req), u.id, dto.imageIds); // fotky nahrané před přihlášením
    return this.listings.create(u, dto);
  }

  @Auth()
  @Get('listings/suggest-category')
  suggestCategory(@Query('title') title = '') { return this.listings.suggestCategory(title); }

  @Get('listings/price-suggestion')
  price(@Query('title') title = '', @Query('kategorie') cat?: string, @Query('pod') sub?: string) { return this.listings.priceSuggestion(title, cat, sub); }

  @Auth('optional')
  @Get('listings/:id')
  detail(@Param('id') id: string, @CurrentUser() u: AuthUser | undefined, @Req() req: Request) { return this.listings.detail(id, u, req.ip); }

  @Get('listings/:id/similar')
  similar(@Param('id') id: string) { return this.listings.similar(id); }

  @Auth()
  @Get('listings/:id/edit')
  forEdit(@Param('id') id: string, @CurrentUser() u: AuthUser) { return this.listings.forEdit(id, u); }

  @Auth()
  @Get('listings/:id/phone')
  phone(@Param('id') id: string, @CurrentUser() u: AuthUser) { return this.listings.revealPhone(id, u); }

  @Auth()
  @Get('listings/:id/email')
  email(@Param('id') id: string, @CurrentUser() u: AuthUser) { return this.listings.revealEmail(id, u); }

  @Auth()
  @Patch('listings/:id')
  async update(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body(new ListingBodyPipe()) dto: ListingInput, @Req() req: Request) {
    await this.listings.claimGuestImages(guestOwnerOf(req), u.id, dto.imageIds);
    return this.listings.update(id, u, dto);
  }

  @Auth()
  @Post('listings/:id/status')
  status(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body(new ZodPipe(z.object({ status: z.enum(['ACTIVE', 'RESERVED', 'SOLD']) }))) dto: { status: 'ACTIVE' | 'RESERVED' | 'SOLD' }) {
    return this.listings.setStatus(id, u, dto.status);
  }

  @Auth()
  @Post('listings/:id/renew')
  renew(@Param('id') id: string, @CurrentUser() u: AuthUser) { return this.listings.renew(id, u); }

  @Auth()
  @Delete('listings/:id')
  remove(@Param('id') id: string, @CurrentUser() u: AuthUser) { return this.listings.remove(id, u); }

  @Auth()
  @Post('listings/:id/favorite')
  async fav(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    const l = await this.prisma.listing.findUnique({ where: { id }, select: { status: true, userId: true } });
    if (!l || !(['ACTIVE', 'RESERVED'].includes(l.status) || l.userId === u.id)) throw new NotFoundException('Inzerát neexistuje nebo už není aktivní.');
    await this.prisma.favorite.upsert({ where: { userId_listingId: { userId: u.id, listingId: id } }, create: { userId: u.id, listingId: id }, update: {} });
    return { ok: true };
  }

  @Auth()
  @Delete('listings/:id/favorite')
  async unfav(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    await this.prisma.favorite.deleteMany({ where: { userId: u.id, listingId: id } });
    return { ok: true };
  }

  @Auth()
  @Get('me/listings')
  mine(@CurrentUser() u: AuthUser, @Query('status') status?: string) { return this.listings.mine(u.id, status); }

  @Auth()
  @Get('me/favorites')
  async favorites(@CurrentUser() u: AuthUser) {
    const favs = await this.prisma.favorite.findMany({ where: { userId: u.id, listing: { OR: [{ status: { in: ['ACTIVE', 'RESERVED', 'SOLD', 'EXPIRED'] } }, { userId: u.id, status: { not: 'DELETED' } }] } }, include: { listing: { include: { images: { orderBy: { position: 'asc' }, take: 1 }, category: { include: { parent: true } }, user: { select: { id: true, name: true, phoneVerifiedAt: true, emailVerifiedAt: true, isBusiness: true, companyName: true, companyVerifiedAt: true } } } } }, orderBy: { createdAt: 'desc' } });
    return favs.map((f) => this.search.toCard(f.listing));
  }

  /** Porovnání více inzerátů (max 4) */
  @Get('compare')
  async compare(@Query('ids') ids = '') {
    const list = ids.split(',').filter(Boolean).slice(0, 4);
    const rows = await this.prisma.listing.findMany({ where: { id: { in: list }, status: { in: ['ACTIVE', 'RESERVED', 'SOLD'] } }, include: { images: { orderBy: { position: 'asc' }, take: 1 }, category: { include: { parent: true } }, user: { select: { id: true, name: true, phoneVerifiedAt: true, emailVerifiedAt: true, isBusiness: true, companyName: true, companyVerifiedAt: true } } } });
    return rows.map((l) => ({ ...this.search.toCard(l), attributes: l.attributes, publishedAt: l.publishedAt }));
  }

  @Auth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('reports')
  report(@CurrentUser() u: AuthUser, @Body(new ZodPipe(ReportDto)) dto: ReportInput) {
    // WP6: kontrola cíle, bez duplicit a nahlášení sebe sama, vyhodnocení automatického omezení účtu
    return this.reports.file(u, dto);
  }
}
