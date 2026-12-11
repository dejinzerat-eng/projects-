import { BadRequestException, Body, Controller, Delete, Get, Logger, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { ListingStatus, Prisma } from '@prisma/client';
import { z } from 'zod';
import { LISTING_PATH_SELECT } from '../common/listing-path';
import { AuthUser, CurrentUser } from '../common/auth.guard';
import { config } from '../common/config';
import { Can } from '../common/permissions';
import { PrismaService } from '../common/prisma.service';
import { ZodPipe } from '../common/zod';
import { assessListingDetailed } from '../listings/moderation';
import { priceInCzk } from '../listings/price';
import { LISTING_INCLUDE, SearchService } from '../search/search.service';
import { buildSearchText, effectiveFilters, listingPath, moveParams } from '@dej/shared';
import { BulkModerateDto, ChangeCategoryDto, ModerateDto, moderationReason, PromoteDto, PurgeDto, StaffEditDto } from './admin-dto';
import { audit, diff } from './audit';
import { adminListingList, LISTING_STATUSES, LISTINGS_PAGE_SIZE, ListingsQuery } from './listing-list';
import { adminMessageList, CONVERSATIONS_PAGE_SIZE, MessagesQuery } from './message-list';
import { AuditQuery, auditWhere, encodeCursor } from './audit-query';
import { ListingPolicyService } from './listing-policy.service';
import { StorageService } from '../media/storage.service';
import { canPurge } from './purge';
import { addDays, dayToDate, pragueDay } from '../stats/seller-stats';

const STATUSES = LISTING_STATUSES;
/** Administrace: přehled, moderace inzerátů, auditní log. Oprávnění podle mapy rolí (@Can). */
@Controller('admin')
export class AdminController {
  private log = new Logger('Admin');
  constructor(private prisma: PrismaService, private search: SearchService, private policy: ListingPolicyService, private storage: StorageService) {}

  @Can('stats.read')
  @Get('stats')
  async stats() {
    const ago = (days: number) => new Date(Date.now() - days * 864e5);
    const [day, week, month] = [ago(1), ago(7), ago(30)];
    const u = this.prisma.user, l = this.prisma.listing;
    const [users, users7, users30, dau, wau, mau, listings, byStatus, listings24, listings7, listings30, reports, reportTargets, messages7, businessesActive, businessesTotal, businessesVerified, restricted, byCat] = await Promise.all([
      u.count(), u.count({ where: { createdAt: { gte: week } } }), u.count({ where: { createdAt: { gte: month } } }),
      u.count({ where: { lastActiveAt: { gte: day } } }), u.count({ where: { lastActiveAt: { gte: week } } }), u.count({ where: { lastActiveAt: { gte: month } } }),
      l.count({ where: { status: { not: 'DELETED' } } }), l.groupBy({ by: ['status'], _count: true }),
      // Nové inzeráty bez smazaných – stejně jako seznam „Vše“, kam dlaždice vede
      l.count({ where: { createdAt: { gte: day }, status: { not: 'DELETED' } } }), l.count({ where: { createdAt: { gte: week }, status: { not: 'DELETED' } } }), l.count({ where: { createdAt: { gte: month }, status: { not: 'DELETED' } } }),
      this.prisma.report.count({ where: { status: 'OPEN' } }),
      this.prisma.report.groupBy({ by: ['targetType', 'targetId'], where: { status: 'OPEN' } }).then((g) => g.length),
      this.prisma.message.count({ where: { createdAt: { gte: week } } }),
      u.count({ where: { isBusiness: true, status: 'ACTIVE', listings: { some: { status: 'ACTIVE' } } } }),
      u.count({ where: { isBusiness: true } }), u.count({ where: { isBusiness: true, companyVerifiedAt: { not: null } } }),
      u.count({ where: { status: 'RESTRICTED' } }),
      this.prisma.$queryRaw<{ name: string; n: bigint }[]>`SELECT p.name, COUNT(*)::bigint AS n FROM "Listing" l JOIN "Category" c ON c.id = l."categoryId" JOIN "Category" p ON p.id = c."parentId" WHERE l.status = 'ACTIVE' GROUP BY p.name ORDER BY n DESC`,
    ]);
    const daily = await this.prisma.$queryRaw<{ d: Date; listings: bigint; users: bigint }[]>`
      SELECT d::date AS d,
        (SELECT COUNT(*) FROM "Listing" WHERE "createdAt"::date = d::date)::bigint AS listings,
        (SELECT COUNT(*) FROM "User" WHERE "createdAt"::date = d::date)::bigint AS users
      FROM generate_series(${month}::date, now()::date, '1 day') d ORDER BY d`;
    const status = Object.fromEntries(STATUSES.map((s) => [s, byStatus.find((b) => b.status === s)?._count ?? 0]));
    return {
      users, users7, users30, dau, wau, mau,
      listings, active: status.ACTIVE, pending: status.PENDING, byStatus: status, listings24, listings7, listings30,
      reports, reportTargets, messages7, businessesActive, businessesTotal, businessesVerified, restricted, revenue30: 0,
      byCategory: byCat.map((c) => ({ name: c.name, count: Number(c.n) })),
      daily: daily.map((d) => ({ date: d.d.toISOString().slice(0, 10), listings: Number(d.listings), users: Number(d.users) })),
      searchEngine: this.search.usingMeili ? 'Meilisearch' : 'PostgreSQL (záložní)',
      composeTime: await this.composeTime(month),
      traffic: await this.traffic7(),
    };
  }

  /** Návštěvnost za posledních 7 dní (včetně dneška) pro dlaždici v Přehledu – docs/NAVSTEVNOST.md */
  private async traffic7() {
    const from = dayToDate(addDays(pragueDay(), -6));
    const t = await this.prisma.trafficDay.aggregate({ where: { dim: 'all', day: { gte: from } }, _sum: { views: true, visits: true } }).catch(() => null);
    return { visits7: t?._sum.visits ?? 0, views7: t?._sum.views ?? 0 };
  }

  /** Doba vložení inzerátu (od otevření průvodce po zveřejnění) za posledních 30 dní – cíl je do 60 s. */
  private async composeTime(since: Date) {
    const [r] = await this.prisma.$queryRaw<{ n: bigint; median: number | null; p90: number | null; under60: bigint }[]>`
      SELECT COUNT(*)::bigint AS n,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY "composeSeconds")::float AS median,
        percentile_cont(0.9) WITHIN GROUP (ORDER BY "composeSeconds")::float AS p90,
        COUNT(*) FILTER (WHERE "composeSeconds" <= 60)::bigint AS under60
      FROM "Listing" WHERE "composeSeconds" IS NOT NULL AND "createdAt" >= ${since}`;
    const n = Number(r?.n ?? 0);
    return { count: n, median: r?.median != null ? Math.round(r.median) : null, p90: r?.p90 != null ? Math.round(r.p90) : null, under60Share: n ? Number(r.under60) / n : null };
  }

  /** Seznam inzerátů: ?status=&q=&dni=1|7|30 (jen nové za období, od nejnovějších)&propagace=ano|top|zvyrazneni&uzivatel=ID (jen jeden účet, + hlavička owner)&strana= → { rows, total, page, pages, owner }. */
  @Can('listings.read')
  @Get('listings')
  async listings(@Query() raw: Record<string, string>) {
    const query = ListingsQuery.parse(raw);
    const args = adminListingList(query);
    const [rows, total] = await Promise.all([
      this.prisma.listing.findMany({
        ...args,
        include: { ...LISTING_INCLUDE, images: { orderBy: { position: 'asc' } }, user: { select: { id: true, name: true, email: true, status: true, phoneVerifiedAt: true, emailVerifiedAt: true, isBusiness: true, companyName: true, companyVerifiedAt: true } } },
      }),
      this.prisma.listing.count({ where: args.where }),
    ]);
    const owner = query.uzivatel ? await this.listingOwner(query.uzivatel) : null;
    const reportCounts = await this.prisma.report.groupBy({ by: ['targetId'], where: { targetType: 'LISTING', status: 'OPEN', targetId: { in: rows.map((r) => r.id) } }, _count: true });
    return {
      rows: rows.map((l) => {
        const risk = assessListingDetailed({ title: l.title, description: l.description, price: l.price, categorySlug: l.category.parent?.slug ?? l.category.slug });
        return {
          ...this.search.toCard(l), spamScore: l.spamScore, riskReasons: [...new Set([...(Array.isArray(l.riskReasons) ? (l.riskReasons as string[]) : []), ...risk.reasons])], riskLabels: risk.labels,
          images: l.images.map((i) => ({ id: i.id, url: i.url, thumbUrl: i.thumbUrl })),
          userEmail: l.user.email, userName: l.user.name, userId: l.userId, userStatus: l.user.status,
          categoryId: l.categoryId, parentCategoryName: l.category.parent?.name ?? null,
          description: l.description, rejectReason: l.rejectReason, topUntil: l.topUntil, highlightedUntil: l.highlightedUntil,
          openReports: reportCounts.find((r) => r.targetId === l.id)?._count ?? 0,
        };
      }),
      total, page: query.strana, pages: Math.max(1, Math.ceil(total / LISTINGS_PAGE_SIZE)), pageSize: LISTINGS_PAGE_SIZE,
      owner,
    };
  }

  /**
   * Hlavička „Inzeráty uživatele“: kdo to je a kolik má inzerátů v jednotlivých stavech (včetně konceptů a smazaných),
   * aby admin viděl všechen obsah účtu na jednom místě. Neexistující účet → null (seznam bude prázdný).
   */
  private async listingOwner(userId: string) {
    const [user, byStatus] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, status: true, role: true, phone: true, city: true, isBusiness: true, companyName: true, companyId: true, createdAt: true, lastActiveAt: true } }),
      this.prisma.listing.groupBy({ by: ['status'], where: { userId }, _count: true }),
    ]);
    if (!user) return null;
    const counts = Object.fromEntries(byStatus.map((s) => [s.status, s._count])) as Record<string, number>;
    return { ...user, counts, total: byStatus.reduce((n, s) => n + s._count, 0) };
  }

  /**
   * Přehled zpráv (dlaždice „Zprávy“): konverzace s novou zprávou za období, kdo s kým a kolik zpráv.
   * Obsah zpráv se tu nevrací – soukromé konverzace zůstávají soukromé; nahlášené jdou otevřít přes /admin/conversations/:id.
   */
  @Can('reports.read')
  @Get('messages')
  async messages(@Query() raw: Record<string, string>) {
    const query = MessagesQuery.parse(raw);
    const reported = await this.prisma.report.findMany({ where: { conversationId: { not: null } }, select: { conversationId: true, status: true } });
    const reportedIds = [...new Set(reported.map((r) => r.conversationId!))];
    const args = adminMessageList(query, query.nahlasene ? reportedIds : null);
    const person = { select: { id: true, name: true, email: true, status: true } };
    const [rows, total, messages, conversationsNew] = await Promise.all([
      this.prisma.conversation.findMany({
        where: args.where, orderBy: args.orderBy, skip: args.skip, take: args.take,
        include: {
          listing: { select: { ...LISTING_PATH_SELECT, title: true, status: true } }, buyer: person, seller: person,
          _count: { select: { messages: true } },
        },
      }),
      this.prisma.conversation.count({ where: args.where }),
      this.prisma.message.count({ where: { ...args.messageWhere, conversation: args.where } }),
      this.prisma.conversation.count({ where: { AND: [args.where, { createdAt: { gte: args.from } }] } }),
    ]);
    const inPeriod = rows.length
      ? await this.prisma.message.groupBy({ by: ['conversationId'], where: { ...args.messageWhere, conversationId: { in: rows.map((r) => r.id) } }, _count: true })
      : [];
    return {
      rows: rows.map((c) => {
        const reports = reported.filter((r) => r.conversationId === c.id);
        return {
          id: c.id, createdAt: c.createdAt, lastMessageAt: c.lastMessageAt,
          listing: c.listing, buyer: c.buyer, seller: c.seller,
          messagesInPeriod: inPeriod.find((m) => m.conversationId === c.id)?._count ?? 0, messagesTotal: c._count.messages,
          reports: reports.length, openReports: reports.filter((r) => r.status === 'OPEN').length,
        };
      }),
      summary: { messages, conversations: total, conversationsNew, days: query.dni },
      total, page: query.strana, pages: Math.max(1, Math.ceil(total / CONVERSATIONS_PAGE_SIZE)), pageSize: CONVERSATIONS_PAGE_SIZE,
    };
  }

  @Can('listings.moderate')
  @Post('listings/:id/moderate')
  moderate(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body(new ZodPipe(ModerateDto)) dto: z.infer<typeof ModerateDto>) {
    return this.moderateOne(id, u, dto);
  }

  /**
   * Hromadná akce nad zaškrtnutými inzeráty. Každý se zpracuje zvlášť stejně jako jednotlivé tlačítko
   * (upozornění autorovi, audit, index); když jeden selže (např. trvalé smazání při otevřené námitce), ostatní pokračují.
   */
  @Can('listings.moderate')
  @Post('listings/bulk')
  async bulk(@CurrentUser() u: AuthUser, @Body(new ZodPipe(BulkModerateDto)) dto: z.infer<typeof BulkModerateDto>) {
    const failed: { id: string; error: string }[] = [];
    let done = 0;
    for (const id of dto.ids) {
      try {
        if (dto.action === 'purge') await this.purgeOne(id, u, dto.reason);
        else await this.moderateOne(id, u, { action: dto.action, reason: dto.reason });
        done++;
      } catch (e) { failed.push({ id, error: (e as Error).message }); }
    }
    return { ok: failed.length === 0, done, failed };
  }

  private async moderateOne(id: string, u: AuthUser, dto: z.infer<typeof ModerateDto>) {
    const l = await this.prisma.listing.findUnique({ where: { id } });
    if (!l) throw new NotFoundException('Inzerát neexistuje.');
    const status: ListingStatus = dto.action === 'approve' ? 'ACTIVE' : dto.action === 'reject' ? 'REJECTED' : 'DELETED';
    // Schválený inzerát má plnou platnost od schválení (čekání ve frontě se do platnosti nepočítá)
    const renew = status === 'ACTIVE' && (!l.publishedAt || !l.expiresAt || l.expiresAt < new Date());
    const why = moderationReason(dto.action, dto.reason);
    const data = { status, rejectReason: why, publishedAt: status === 'ACTIVE' ? (l.publishedAt ?? new Date()) : l.publishedAt, ...(renew ? { expiresAt: await this.policy.expiresAt(), expiryNotifiedAt: null } : {}) };
    await this.prisma.listing.update({ where: { id }, data });
    const title = { approve: `Inzerát „${l.title}“ byl schválen`, reject: `Inzerát „${l.title}“ byl zamítnut`, delete: `Inzerát „${l.title}“ byl odstraněn moderátorem` }[dto.action];
    await this.prisma.notification.create({ data: { userId: l.userId, type: 'moderation', title, body: why, link: '/muj-ucet/inzeraty' } });
    await audit(this.prisma, u, `listing.${dto.action}`, 'listing', id, { reason: dto.reason ?? null, from: l.status, to: status, owner: l.userId, changes: diff(l as unknown as Record<string, unknown>, data) });
    await this.search.index(id);
    return { ok: true };
  }

  /**
   * Trvalé smazání inzerátu (tlačítko „Smazat natrvalo“) – jen u smazaného nebo zamítnutého inzerátu a jen když proti
   * rozhodnutí neběží námitka. Smaže inzerát, jeho fotky (i soubory v úložišti), oblíbení; konverzace a zprávy lidí
   * zůstanou (jen bez odkazu na inzerát). Do auditu se uloží, co se smazalo. Nejde vrátit.
   */
  @Can('listings.moderate')
  @Delete('listings/:id')
  purge(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body(new ZodPipe(PurgeDto)) dto: z.infer<typeof PurgeDto>) {
    return this.purgeOne(id, u, dto?.reason);
  }

  private async purgeOne(id: string, u: AuthUser, reason: string | undefined) {
    const l = await this.prisma.listing.findUnique({ where: { id }, include: { images: true, _count: { select: { conversations: true, favorites: true } } } });
    if (!l) throw new NotFoundException('Inzerát už neexistuje – nejspíš byl smazán natrvalo.');
    const openAppeals = await this.prisma.moderationAppeal.count({ where: { listingId: id, status: 'OPEN' } });
    const refusal = canPurge(l.status, openAppeals);
    if (refusal) throw new BadRequestException(refusal);
    await this.prisma.$transaction([
      this.prisma.conversation.updateMany({ where: { listingId: id }, data: { listingId: null } }),
      this.prisma.listing.delete({ where: { id } }),
    ]);
    // Soubory mažeme až po databázi a jen ty, na které už žádná jiná fotka neodkazuje.
    const urls = [...new Set(l.images.flatMap((i) => [i.url, i.thumbUrl]))];
    const stillUsed = urls.length
      ? await this.prisma.listingImage.findMany({ where: { OR: [{ url: { in: urls } }, { thumbUrl: { in: urls } }] }, select: { url: true, thumbUrl: true } })
      : [];
    const used = new Set(stillUsed.flatMap((i) => [i.url, i.thumbUrl]));
    const files = await this.storage.deleteMany(urls.filter((x) => !used.has(x))).catch((e) => { this.log.warn(`Soubory inzerátu ${id}: ${(e as Error).message}`); return 0; });
    await audit(this.prisma, u, 'listing.purge', 'listing', id, {
      reason: reason ?? null, owner: l.userId, status: l.status, title: l.title, spamScore: l.spamScore, createdAt: l.createdAt,
      images: l.images.length, files, conversations: l._count.conversations, favorites: l._count.favorites,
    });
    await this.search.index(id);
    return { ok: true, images: l.images.length, files, conversations: l._count.conversations };
  }

  /** Úprava cizího inzerátu členem týmu – důvod je nepovinný; zapisuje se do auditu a autor dostane upozornění. */
  @Can('listings.edit')
  @Patch('listings/:id')
  async staffEdit(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body(new ZodPipe(StaffEditDto)) dto: z.infer<typeof StaffEditDto>) {
    const l = await this.prisma.listing.findUnique({ where: { id } });
    if (!l || l.status === 'DELETED') throw new NotFoundException('Inzerát neexistuje.');
    const { reason: why, ...patch } = dto;
    const changes = diff(l as unknown as Record<string, unknown>, patch);
    if (!Object.keys(changes).length) throw new BadRequestException('Nic se nezměnilo.');
    const reactivate = patch.status === 'ACTIVE' && l.status !== 'ACTIVE';
    const priceCzk = patch.price !== undefined ? { priceCzk: priceInCzk(patch.price, l.currency, await this.policy.eurRate()) } : {};
    await this.prisma.listing.update({ where: { id }, data: { ...patch, ...priceCzk, ...(reactivate && !l.publishedAt ? { publishedAt: new Date() } : {}), ...(reactivate && (!l.expiresAt || l.expiresAt < new Date()) ? { expiresAt: await this.policy.expiresAt(), expiryNotifiedAt: null } : {}) } });
    await this.prisma.notification.create({ data: { userId: l.userId, type: 'moderation', title: `Moderátor upravil váš inzerát „${patch.title ?? l.title}“`, body: why ?? null, link: '/muj-ucet/inzeraty' } });
    await audit(this.prisma, u, 'listing.staff_edit', 'listing', id, { reason: why ?? null, owner: l.userId, changes });
    await this.search.index(id);
    return { ok: true, changed: Object.keys(changes) };
  }

  /**
   * Přesun inzerátu do jiné kategorie / podkategorie (docs/ZMENA-KATEGORIE.md). Adresa inzerátu obsahuje kategorii,
   * ale inzerát se pozná podle čísla – stará adresa proto sama trvale (308) přesměruje na novou a sitemapa se
   * obnoví do 5 minut. Parametry, které nová kategorie nezná, se odeberou (vypíšou se v dialogu i v auditu).
   */
  @Can('listings.edit')
  @Post('listings/:id/category')
  async changeCategory(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body(new ZodPipe(ChangeCategoryDto)) dto: z.infer<typeof ChangeCategoryDto>) {
    const l = await this.prisma.listing.findUnique({ where: { id }, include: { category: { include: { parent: true } } } });
    if (!l || l.status === 'DELETED') throw new NotFoundException('Inzerát neexistuje.');
    const to = await this.prisma.category.findUnique({ where: { id: dto.categoryId }, include: { parent: true } });
    if (!to || !to.active || !to.parent || !to.parent.active) throw new BadRequestException('Vyberte podkategorii, která je v nabídce.');
    if (to.id === l.categoryId) throw new BadRequestException('Inzerát už v této kategorii je.');
    const from = l.category;
    const fromMain = from.parent ?? from;
    const oldDefs = effectiveFilters(fromMain.slug, fromMain.filters, from.slug, from.parent ? from.filters : []);
    const newDefs = effectiveFilters(to.parent.slug, to.parent.filters, to.slug, to.filters);
    const { values, dropped } = moveParams(oldDefs, newDefs, l.attributes);
    const oldPath = listingPath({ ...l, category: from });
    const newPath = listingPath({ ...l, category: to });
    const fromName = from.parent ? `${from.parent.name} › ${from.name}` : from.name;
    const toName = `${to.parent.name} › ${to.name}`;
    const preview = { from: fromName, to: toName, oldPath, path: newPath, dropped: dropped.map((d) => ({ key: d.key, label: d.label, value: d.value })) };
    if (dto.dryRun) return { ok: true, dryRun: true, ...preview };

    await this.prisma.listing.update({
      where: { id },
      data: { categoryId: to.id, attributes: values as Prisma.InputJsonValue, searchText: buildSearchText({ title: l.title, description: l.description, attributes: values, city: l.city }) },
    });
    if (dto.notify) {
      await this.prisma.notification.create({ data: {
        userId: l.userId, type: 'moderation', title: `Váš inzerát „${l.title}“ jsme přesunuli do kategorie ${toName}`,
        body: [dto.reason, dropped.length ? `Parametry, které do nové kategorie nepatří, jsme odebrali: ${dropped.map((d) => d.label).join(', ')}.` : null].filter(Boolean).join(' ') || null,
        link: newPath,
      } });
    }
    await audit(this.prisma, u, 'listing.category_change', 'listing', id, {
      reason: dto.reason ?? null, owner: l.userId, notified: dto.notify, from: { id: from.id, name: fromName }, to: { id: to.id, name: toName },
      oldPath, newPath, dropped: preview.dropped,
    });
    await this.search.index(id);
    return { ok: true, ...preview };
  }

  /** Ruční přidělení topování / zvýraznění / posunutí (např. reklamace, kompenzace, firemní tarif). */
  @Can('listings.promote')
  @Post('listings/:id/promote')
  async promote(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body(new ZodPipe(PromoteDto)) dto: z.infer<typeof PromoteDto>) {
    const l = await this.prisma.listing.findUnique({ where: { id } });
    if (!l || l.status === 'DELETED') throw new NotFoundException('Inzerát neexistuje.');
    const until = (days?: number) => (days === undefined ? undefined : days === 0 ? null : new Date(Date.now() + days * 864e5));
    const data = { topUntil: until(dto.topDays), highlightedUntil: until(dto.highlightDays), bumpedAt: dto.bump ? new Date() : undefined };
    if (Object.values(data).every((v) => v === undefined)) throw new BadRequestException('Vyberte službu.');
    await this.prisma.listing.update({ where: { id }, data });
    await audit(this.prisma, u, 'listing.promote', 'listing', id, { owner: l.userId, ...dto, reason: dto.reason ?? null, changes: diff(l as unknown as Record<string, unknown>, data) });
    await this.search.index(id);
    const now = Date.now();
    const top = data.topUntil === undefined ? l.topUntil : data.topUntil, hl = data.highlightedUntil === undefined ? l.highlightedUntil : data.highlightedUntil;
    return { ok: true, topUntil: top && top.getTime() > now ? top : null, highlightedUntil: hl && hl.getTime() > now ? hl : null };
  }

  /** Stav propagace jednoho inzerátu – pro panel „Administrace“ přímo na stránce inzerátu. */
  @Can('listings.promote')
  @Get('listings/:id/promote')
  async promotion(@Param('id') id: string) {
    const l = await this.prisma.listing.findUnique({ where: { id }, select: { id: true, status: true, topUntil: true, highlightedUntil: true, bumpedAt: true } });
    if (!l || l.status === 'DELETED') throw new NotFoundException('Inzerát neexistuje.');
    const now = Date.now(), live = (d: Date | null) => (d && d.getTime() > now ? d : null);
    return { id: l.id, status: l.status, topUntil: live(l.topUntil), highlightedUntil: live(l.highlightedUntil), bumpedAt: l.bumpedAt };
  }

  /** Auditní log s filtry (akce, kdo, cíl, období) a stránkováním podle klíče (?cursor=). */
  @Can('audit.read')
  @Get('audit')
  async auditLog(@Query(new ZodPipe(AuditQuery)) q: AuditQuery) {
    const rows = await this.prisma.auditLog.findMany({
      where: auditWhere(q),
      include: { actor: { select: { id: true, name: true, email: true, role: true } } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: q.limit + 1,
    });
    const items = rows.slice(0, q.limit);
    const last = items[items.length - 1];
    return { items, nextCursor: rows.length > q.limit && last ? encodeCursor(last.createdAt, last.id) : null };
  }

  @Can('search.reindex')
  @Post('reindex')
  async reindex(@CurrentUser() u: AuthUser) {
    const n = await this.search.reindexAll();
    await audit(this.prisma, u, 'search.reindex', 'search', 'listings', { n });
    return { indexed: n };
  }
}
