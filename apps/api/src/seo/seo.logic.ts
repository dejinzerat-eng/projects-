import { REGIONS } from '@dej/shared';
import { z } from 'zod';

/** Počet URL v jednom souboru sitemapy (Google povoluje 50 000; menší soubory se vejdou do limitu odpovědi Vercelu 4,5 MB i do datové cache Next.js 2 MB). */
export const SITEMAP_CHUNK = 10_000;

const DAY = 864e5;
/**
 * Inzerát je pro vyhledávače „pryč“ (přesměrujeme na kategorii), když ho smazal autor nebo moderace,
 * byl zamítnut, déle než 30 dní vypršel nebo je déle než 60 dní prodaný.
 */
export function isGone(l: { status: string; expiresAt: Date | null; updatedAt: Date }, now = new Date()) {
  if (l.status === 'DELETED' || l.status === 'REJECTED') return true;
  if (l.status === 'EXPIRED') return !l.expiresAt || now.getTime() - l.expiresAt.getTime() > 30 * DAY;
  if (l.status === 'SOLD') return now.getTime() - l.updatedAt.getTime() > 60 * DAY;
  return false;
}

/** Sjednotí cestu pro tabulku přesměrování: bez domény, dotazu, kotvy a koncového lomítka. */
export function normalizePath(input: string): string | null {
  let p = input.trim();
  if (!p) return null;
  try { if (/^https?:\/\//i.test(p)) p = new URL(p).pathname; } catch { return null; }
  p = p.split(/[?#]/)[0];
  try { p = decodeURI(p); } catch { /* ponecháme */ }
  if (!p.startsWith('/')) p = `/${p}`;
  p = p.replace(/\/{2,}/g, '/');
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p.toLowerCase();
}

export const RedirectDto = z.object({
  from: z.string().trim().min(2).max(500),
  // „//host“ a „/\host“ by prohlížeč vzal jako jinou doménu – cesta musí být opravdu relativní
  to: z.string().trim().min(1).max(500).refine((v) => /^\/(?![/\\])/.test(v) || /^https:\/\/[^/\\]/.test(v), 'Cíl musí být cesta začínající „/“ nebo adresa https://.'),
  code: z.union([z.literal(301), z.literal(302), z.literal(307), z.literal(308)]).default(308),
}).transform((v, ctx) => {
  const from = normalizePath(v.from);
  if (!from || from === '/' || from.startsWith('/api/') || from.startsWith('/_next/')) {
    ctx.addIssue({ code: 'custom', path: ['from'], message: 'Zdrojová adresa musí být cesta na webu (ne úvodní stránka ani /api).' });
    return z.NEVER;
  }
  if (normalizePath(v.to) === from) {
    ctx.addIssue({ code: 'custom', path: ['to'], message: 'Přesměrování nesmí vést samo na sebe.' });
    return z.NEVER;
  }
  return { ...v, from };
});

export const PageMetaDto = z.object({
  description: z.string().trim().max(300).nullable().optional(),
  effectiveFrom: z.string().date('Datum zadejte ve tvaru RRRR-MM-DD.').nullable().optional().or(z.literal('')),
  reviewedAt: z.string().date('Datum zadejte ve tvaru RRRR-MM-DD.').nullable().optional().or(z.literal('')),
});

export const toDate = (v: string | null | undefined) => (v ? new Date(`${v}T00:00:00Z`) : null);

/** Adresa výpisu kategorie (hlavní nebo podkategorie). */
export const categoryPath = (slug: string, parentSlug?: string | null) => (parentSlug ? `/kategorie/${parentSlug}/${slug}` : `/kategorie/${slug}`);

/**
 * Trvalá přesměrování po změně adresy kategorie (slug nebo přesun pod jinou hlavní kategorii).
 * U hlavní kategorie se přesměrují i adresy všech jejích podkategorií.
 */
export function categoryRedirects(
  before: { slug: string; parentSlug: string | null },
  after: { slug: string; parentSlug: string | null },
  childSlugs: string[] = [],
): { from: string; to: string }[] {
  const from = categoryPath(before.slug, before.parentSlug), to = categoryPath(after.slug, after.parentSlug);
  if (from === to) return [];
  // Podkategorie existují jen pod hlavní kategorií – když kategorie zůstala hlavní, posunou se s ní
  const children = !before.parentSlug && !after.parentSlug ? childSlugs.map((c) => ({ from: `${from}/${c}`, to: `${to}/${c}` })) : [];
  return [{ from, to }, ...children];
}

const REDIRECT_PREFIX_MAX = 5;

/**
 * Kandidáti pro vyhledání přesměrování: nejdřív přesná adresa, u výpisů kategorií pak i kratší začátky,
 * aby se např. /kategorie/stara/mesto/praha přesměrovala podle pravidla pro /kategorie/stara (zbytek cesty se připojí).
 */
export function redirectCandidates(path: string): { prefix: string; rest: string }[] {
  const out = [{ prefix: path, rest: '' }];
  if (!path.startsWith('/kategorie/')) return out;
  const parts = path.split('/');
  // Nejdelší adresa výpisu je /kategorie/hlavni/pod/mesto/obec – delší začátky nemá smysl hledat (a omezí to dotaz)
  for (let n = Math.min(parts.length - 1, REDIRECT_PREFIX_MAX); n >= 3; n--) out.push({ prefix: parts.slice(0, n).join('/'), rest: `/${parts.slice(n).join('/')}` });
  return out;
}

const CZ_REGIONS = REGIONS.filter((r) => r.country === 'CZ').map((r) => r.code);
/** Počty inzerátů pro mapu krajů: všech 14 krajů ČR v pevném pořadí (i s nulou), ostatní/prázdné kraje se ignorují. */
export function regionCounts(rows: { region: string; count: number }[]): { region: string; count: number }[] {
  const by = new Map(rows.map((r) => [r.region, r.count]));
  return CZ_REGIONS.map((region) => ({ region, count: by.get(region) ?? 0 }));
}

/**
 * Lokality pro sitemapu: jen inzeráty, které stránka lokality opravdu ukáže – vyhledávání bere
 * obec podle názvu a kraje (kraj obce nebo prázdný). Inzerát „Brno“ s jiným krajem by jinak dal
 * do sitemapy prázdnou stránku s noindex (audit Ahrefs, docs/SEO-DELKY.md).
 */
export function sitemapLocations(rows: { cat: string; city: string; region: string | null; n: bigint | number }[], cityRegion: Map<string, string>) {
  const sum = new Map<string, { category: string; city: string; count: number }>();
  for (const r of rows) {
    const reg = cityRegion.get(r.city);
    if (!reg || (r.region && r.region !== reg)) continue;
    const key = `${r.cat}\u0000${r.city}`;
    const cur = sum.get(key) ?? { category: r.cat, city: r.city, count: 0 };
    cur.count += Number(r.n);
    sum.set(key, cur);
  }
  return [...sum.values()];
}
