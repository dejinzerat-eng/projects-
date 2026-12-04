/**
 * XML export inzerátů – převod inzerátu na položku feedu a zápis ve třech formátech (čisté funkce, testy v export.spec.ts):
 * - „DEJINZERAT XML“ (`<inzeraty><inzerat>`) – stejný formát, jaký doporučujeme partnerům pro import (docs/XML-IMPORT-PARTNERU.md),
 * - Google Nákupy / Merchant Center (RSS 2.0 s poli `g:`) – čte ho Google, Meta katalog i většina agregátorů,
 * - Heureka / Zboží.cz (`<SHOP><SHOPITEM>`, bazarové zboží jako ITEM_TYPE bazaar).
 * Do feedu jdou jen veřejné údaje z inzerátu. Kontakty (e-mail, telefon) ani jméno soukromé osoby se neexportují.
 */
import { listingPath, REGIONS, type FilterDef } from '@dej/shared';

export type ExportFormat = 'dejinzerat' | 'google' | 'heureka';
export const EXPORT_FORMATS: ExportFormat[] = ['dejinzerat', 'google', 'heureka'];
/** Formáty, které cenu vyžadují – inzeráty „cena dohodou“ se do nich nedávají */
export const PRICE_REQUIRED: ReadonlySet<ExportFormat> = new Set(['google', 'heureka']);
export const EXPORT_MAX_IMAGES = 10;

const CONDITION_CS: Record<string, string> = { NEW: 'nové', LIKE_NEW: 'jako nové', USED: 'použité', DAMAGED: 'poškozené' };
const OFFER_CS: Record<string, string> = { SELL: 'prodej', BUY: 'koupím', EXCHANGE: 'výměna', GIVE: 'daruji', RENT: 'pronájem', SERVICE: 'služby', PICKUP: 'za odvoz' };

/** Inzerát, jak ho načte služba exportu (jen pole, která feed potřebuje). */
export interface ExportListing {
  /** number = číslo inzerátu do adresy (docs/ADRESY-INZERATU.md); bez něj stará podoba /inzerat/<id>/… */
  id: string; number?: number | null; slug: string; title: string; description: string; price: number | null; priceNegotiable: boolean; currency: string;
  condition: string | null; offerType: string; city: string; region: string; zip: string | null; attributes: unknown;
  publishedAt: Date | null; updatedAt: Date;
  images: { url: string }[];
  category: { name: string; slug: string; parent: { name: string; slug: string } | null };
  user: { isBusiness: boolean; companyName: string | null; name: string };
}

export interface ExportParam { name: string; value: string; unit?: string }
export interface ExportItem {
  id: string; title: string; description: string; price: number | null; currency: string; url: string; images: string[];
  /** „Auto-moto › Osobní automobily“ */
  category: string; categoryPath: string[];
  /** region = název kraje („Jihomoravský kraj“) */
  condition: string | null; offerType: string; city: string; zip: string | null; region: string;
  brand: string | null; params: ExportParam[];
  seller: { type: 'firma' | 'soukromá osoba'; name: string | null };
  published: string | null; updated: string;
}

/** Odstraní znaky, které XML 1.0 nedovoluje (řídicí znaky z vložených textů by feed rozbily). */
// eslint-disable-next-line no-control-regex
const INVALID_XML = /[^\x09\x0A\x0D\x20-퟿-�\u{10000}-\u{10FFFF}]/gu;
export function esc(s: string): string {
  return s.replace(INVALID_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Relativní adresa (lokální úložiště /uploads/…) → absolutní, jinak beze změny. */
export const absolute = (url: string, origin: string) => (/^https?:\/\//i.test(url) ? url : `${origin.replace(/\/$/, '')}${url.startsWith('/') ? '' : '/'}${url}`);

function paramValue(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (Array.isArray(v)) { const parts = v.map((x) => paramValue(x)).filter((x): x is string => !!x); return parts.length ? parts.join(', ') : null; }
  if (typeof v === 'boolean') return v ? 'ano' : 'ne';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : null;
  if (typeof v === 'string') return v.trim() || null;
  return null;
}

/** Parametry inzerátu s názvy podle filtrů kategorie (Značka, Rok výroby, Najeto…); neznámé klíče se vynechají. */
export function exportParams(attributes: unknown, defs: FilterDef[]): ExportParam[] {
  if (!attributes || typeof attributes !== 'object' || Array.isArray(attributes)) return [];
  const a = attributes as Record<string, unknown>;
  const out: ExportParam[] = [];
  for (const d of defs) {
    const value = paramValue(a[d.key]);
    if (value) out.push({ name: d.label, value, ...(d.unit ? { unit: d.unit } : {}) });
  }
  return out;
}

export function toExportItem(l: ExportListing, defs: FilterDef[], origin: string): ExportItem {
  const path = l.category.parent ? [l.category.parent.name, l.category.name] : [l.category.name];
  const params = exportParams(l.attributes, defs);
  const brand = params.find((p) => defs.find((d) => d.label === p.name)?.key === 'brand')?.value ?? null;
  return {
    id: l.id, title: l.title.trim(), description: l.description.trim(),
    // „k jednání“ je pořád cena; bez ceny (dohodou) = null
    price: l.price !== null && l.price > 0 ? l.price : null,
    currency: l.currency || 'CZK',
    url: `${origin.replace(/\/$/, '')}${listingPath(l)}`,
    images: l.images.slice(0, EXPORT_MAX_IMAGES).map((i) => absolute(i.url, origin)),
    category: path.join(' › '), categoryPath: path,
    condition: l.condition, offerType: l.offerType, city: l.city, zip: l.zip, region: REGIONS.find((r) => r.code === l.region)?.name ?? l.region,
    brand, params,
    // Jméno soukromé osoby do feedů pro třetí strany nedáváme (na webu je vidět, ale export je další zpracování údajů)
    seller: l.user.isBusiness ? { type: 'firma', name: (l.user.companyName || l.user.name).trim() || null } : { type: 'soukromá osoba', name: null },
    published: l.publishedAt?.toISOString() ?? null, updated: l.updatedAt.toISOString(),
  };
}

/** Lze položku do formátu dát? (Google a Heureka cenu vyžadují.) */
export const fitsFormat = (item: ExportItem, format: ExportFormat) => !(PRICE_REQUIRED.has(format) && item.price === null);

const tag = (name: string, value: string | null | undefined, indent = '    ') => (value ? `${indent}<${name}>${esc(value)}</${name}>\n` : '');

export interface FeedHead { title: string; link: string; description: string; generated: Date; count: number }

/** Začátek dokumentu (feed se zapisuje po částech: hlavička, položky, konec). */
export function xmlHead(format: ExportFormat, h: FeedHead): string {
  const decl = '<?xml version="1.0" encoding="UTF-8"?>\n';
  if (format === 'google') {
    return `${decl}<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n  <channel>\n    <title>${esc(h.title)}</title>\n    <link>${esc(h.link)}</link>\n    <description>${esc(h.description)}</description>\n`;
  }
  if (format === 'heureka') return `${decl}<SHOP>\n`;
  return `${decl}<inzeraty vygenerovano="${h.generated.toISOString()}" pocet="${h.count}" zdroj="${esc(h.link)}">\n`;
}

export function xmlFoot(format: ExportFormat): string {
  return format === 'google' ? '  </channel>\n</rss>\n' : format === 'heureka' ? '</SHOP>\n' : '</inzeraty>\n';
}

const googleCondition = (c: string | null) => (c === 'NEW' ? 'new' : 'used');
const price2 = (p: number) => p.toFixed(2);

export function xmlItem(format: ExportFormat, it: ExportItem): string {
  if (format === 'google') {
    const i = '      ';
    return `    <item>\n` +
      tag('g:id', it.id, i) + tag('title', it.title, i) + tag('description', it.description, i) + tag('link', it.url, i) +
      tag('g:image_link', it.images[0], i) + it.images.slice(1).map((u) => tag('g:additional_image_link', u, i)).join('') +
      (it.price !== null ? tag('g:price', `${price2(it.price)} ${it.currency}`, i) : '') +
      tag('g:availability', 'in_stock', i) + tag('g:condition', googleCondition(it.condition), i) +
      tag('g:product_type', it.categoryPath.join(' > '), i) + tag('g:brand', it.brand, i) +
      it.params.map((p) => `${i}<g:product_detail>\n${tag('g:attribute_name', p.name, `${i}  `)}${tag('g:attribute_value', p.unit ? `${p.value} ${p.unit}` : p.value, `${i}  `)}${i}</g:product_detail>\n`).join('') +
      `    </item>\n`;
  }
  if (format === 'heureka') {
    const i = '    ';
    return `  <SHOPITEM>\n` +
      tag('ITEM_ID', it.id, i) + tag('PRODUCTNAME', it.title, i) + tag('PRODUCT', it.title, i) + tag('DESCRIPTION', it.description, i) + tag('URL', it.url, i) +
      tag('IMGURL', it.images[0], i) + it.images.slice(1).map((u) => tag('IMGURL_ALTERNATIVE', u, i)).join('') +
      (it.price !== null ? tag('PRICE_VAT', String(it.price), i) : '') + (it.currency !== 'CZK' ? tag('CURRENCY', it.currency, i) : '') +
      tag('CATEGORYTEXT', it.categoryPath.join(' | '), i) + tag('MANUFACTURER', it.brand, i) +
      tag('ITEM_TYPE', it.condition === 'NEW' ? 'new' : 'bazaar', i) +
      it.params.map((p) => `${i}<PARAM>\n${tag('PARAM_NAME', p.name, `${i}  `)}${tag('VAL', p.unit ? `${p.value} ${p.unit}` : p.value, `${i}  `)}${i}</PARAM>\n`).join('') +
      `  </SHOPITEM>\n`;
  }
  const i = '    ';
  return `  <inzerat>\n` +
    tag('id', it.id, i) + tag('nazev', it.title, i) + tag('popis', it.description, i) +
    `${i}<cena>${it.price !== null ? it.price : ''}</cena>\n` + tag('mena', it.currency, i) +
    tag('kategorie', it.category, i) + tag('typ_nabidky', OFFER_CS[it.offerType] ?? it.offerType.toLowerCase(), i) +
    tag('stav', it.condition ? CONDITION_CS[it.condition] : null, i) +
    tag('mesto', it.city, i) + tag('psc', it.zip, i) + tag('kraj', it.region, i) + tag('url', it.url, i) +
    it.images.map((u) => tag('foto', u, i)).join('') +
    it.params.map((p) => `${i}<parametr nazev="${esc(p.name)}"${p.unit ? ` jednotka="${esc(p.unit)}"` : ''}>${esc(p.value)}</parametr>\n`).join('') +
    `${i}<prodejce typ="${it.seller.type}">${it.seller.name ? esc(it.seller.name) : ''}</prodejce>\n` +
    tag('zverejneno', it.published, i) + tag('aktualizovano', it.updated, i) +
    `  </inzerat>\n`;
}

/** Celý dokument najednou (náhled v administraci a testy; veřejný feed se zapisuje po částech). */
export function renderFeed(format: ExportFormat, head: FeedHead, items: ExportItem[]): string {
  return xmlHead(format, head) + items.map((it) => xmlItem(format, it)).join('') + xmlFoot(format);
}
