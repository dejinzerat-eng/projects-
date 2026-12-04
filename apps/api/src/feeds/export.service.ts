import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { effectiveFilters, REGIONS, type FilterDef } from '@dej/shared';
import { Prisma } from '@prisma/client';
import { config } from '../common/config';
import { PrismaService } from '../common/prisma.service';
import { fitsFormat, PRICE_REQUIRED, renderFeed, toExportItem, xmlFoot, xmlHead, xmlItem, type ExportFormat, type ExportItem, type ExportListing } from './export-xml';

export interface ExportSettings {
  format: ExportFormat; categoryIds: string[]; regions: string[]; businessOnly: boolean; withImagesOnly: boolean; includePartner: boolean; maxItems: number;
}

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
export const exportSettingsOf = (f: { format: string; categoryIds: unknown; regions: unknown; businessOnly: boolean; withImagesOnly: boolean; includePartner: boolean; maxItems: number }): ExportSettings => ({
  format: (['dejinzerat', 'google', 'heureka'].includes(f.format) ? f.format : 'dejinzerat') as ExportFormat,
  categoryIds: strings(f.categoryIds), regions: strings(f.regions), businessOnly: f.businessOnly, withImagesOnly: f.withImagesOnly, includePartner: f.includePartner, maxItems: f.maxItems,
});

export const newExportToken = () => randomBytes(18).toString('base64url');
export const exportUrl = (token: string) => `${config.webOrigin.replace(/\/$/, '')}/xml/${token}.xml`;

/** Inzeráty se načítají po dávkách (feed může mít tisíce položek a zapisuje se průběžně). */
const CHUNK = 500;

const LISTING_SELECT = {
  id: true, number: true, slug: true, title: true, description: true, price: true, priceNegotiable: true, currency: true, condition: true, offerType: true,
  city: true, region: true, zip: true, attributes: true, publishedAt: true, updatedAt: true, categoryId: true,
  images: { select: { url: true }, orderBy: { position: 'asc' as const }, take: 10 },
  category: { select: { name: true, slug: true, filters: true, parent: { select: { name: true, slug: true, filters: true } } } },
  user: { select: { isBusiness: true, companyName: true, name: true } },
} satisfies Prisma.ListingSelect;
type Row = Prisma.ListingGetPayload<{ select: typeof LISTING_SELECT }>;

/** XML export inzerátů: výběr podle nastavení, náhled pro administraci a zápis veřejného feedu. */
@Injectable()
export class FeedExportService {
  constructor(private prisma: PrismaService) {}

  /** Které inzeráty do feedu patří: jen zveřejněné, platné, v aktivních kategoriích a od aktivních účtů. */
  where(s: ExportSettings, now = new Date()): Prisma.ListingWhereInput {
    const and: Prisma.ListingWhereInput[] = [
      { status: 'ACTIVE' },
      { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      { user: { status: 'ACTIVE', ...(s.businessOnly ? { isBusiness: true } : {}) } },
      { category: { active: true, OR: [{ parentId: null }, { parent: { active: true } }] } },
    ];
    if (s.categoryIds.length) and.push({ OR: [{ categoryId: { in: s.categoryIds } }, { category: { parentId: { in: s.categoryIds } } }] });
    const regions = s.regions.filter((r) => REGIONS.some((x) => x.code === r));
    if (regions.length) and.push({ region: { in: regions } });
    if (s.withImagesOnly) and.push({ images: { some: {} } });
    if (!s.includePartner) and.push({ feedId: null });
    if (PRICE_REQUIRED.has(s.format)) and.push({ price: { gt: 0 } });
    return { AND: and };
  }

  /** ID vybraných inzerátů od nejnovějších (nejvýše maxItems). */
  private ids(s: ExportSettings, take = s.maxItems) {
    return this.prisma.listing.findMany({
      where: this.where(s), select: { id: true }, take,
      orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }],
    }).then((r) => r.map((x) => x.id));
  }

  private toItems(rows: Row[], order: string[], filterCache: Map<string, FilterDef[]>): ExportItem[] {
    const byId = new Map(rows.map((r) => [r.id, r]));
    const out: ExportItem[] = [];
    for (const id of order) {
      const r = byId.get(id);
      if (!r) continue;
      let defs = filterCache.get(r.categoryId);
      if (!defs) {
        const c = r.category;
        defs = c.parent ? effectiveFilters(c.parent.slug, c.parent.filters, c.slug, c.filters) : effectiveFilters(c.slug, c.filters, '', []);
        filterCache.set(r.categoryId, defs);
      }
      out.push(toExportItem(r as unknown as ExportListing, defs, config.webOrigin));
    }
    return out;
  }

  private load(ids: string[]) {
    return this.prisma.listing.findMany({ where: { id: { in: ids } }, select: LISTING_SELECT });
  }

  private head(name: string, count: number) {
    return { title: `DEJINZERAT.cz – ${name}`, link: config.webOrigin, description: 'Inzeráty z portálu DEJINZERAT.cz', generated: new Date(), count };
  }

  /** Náhled v administraci: kolik inzerátů feed bude mít, prvních 10 položek a ukázka XML. */
  async preview(s: ExportSettings, name = 'náhled') {
    const [total, all, ids] = await Promise.all([
      this.prisma.listing.count({ where: this.where(s) }),
      // pro informaci: kolik inzerátů vypadne jen kvůli chybějící ceně (Google a Heureka cenu vyžadují)
      PRICE_REQUIRED.has(s.format) ? this.prisma.listing.count({ where: this.where({ ...s, format: 'dejinzerat' }) }) : Promise.resolve(null),
      this.ids(s, 10),
    ]);
    const items = this.toItems(await this.load(ids), ids, new Map());
    return {
      total, used: Math.min(total, s.maxItems), limited: total > s.maxItems, withoutPrice: all === null ? 0 : Math.max(0, all - total),
      items: items.map((i) => ({ id: i.id, title: i.title, price: i.price, currency: i.currency, category: i.category, city: i.city, images: i.images.length, params: i.params.length, seller: i.seller.type, url: i.url })),
      xml: renderFeed(s.format, this.head(name, Math.min(total, s.maxItems)), items.slice(0, 2)),
    };
  }

  /** Zapíše celý feed po částech; vrátí počet položek. */
  async write(feed: { name: string } & ExportSettings, write: (chunk: string) => void | Promise<void>): Promise<number> {
    const ids = await this.ids(feed);
    await write(xmlHead(feed.format, this.head(feed.name, ids.length)));
    const cache = new Map<string, FilterDef[]>();
    let count = 0;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const part = ids.slice(i, i + CHUNK);
      const items = this.toItems(await this.load(part), part, cache).filter((it) => fitsFormat(it, feed.format));
      count += items.length;
      if (items.length) await write(items.map((it) => xmlItem(feed.format, it)).join(''));
    }
    await write(xmlFoot(feed.format));
    return count;
  }
}
