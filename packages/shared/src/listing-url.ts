/**
 * Adresa inzerátu (docs/ADRESY-INZERATU.md):
 *   /hlavni-kategorie/podkategorie/nazev-inzeratu-CISLO   např. /auto-moto/osobni-auta/opel-meriva-1-4-turbo-10234
 *   /hlavni-kategorie/nazev-inzeratu-CISLO                 (inzerát přímo v hlavní kategorii)
 *
 * Kategorie a název jsou jen „popisek“ pro lidi a Google – inzerát se pozná podle čísla na konci
 * (Listing.number). Když se změní název nebo kategorie, stará adresa trvale přesměruje na novou.
 * Staré adresy /inzerat/<id>/<nazev> dál fungují a trvale přesměrují na novou podobu.
 */

/**
 * První části adres, které patří jiným stránkám webu (složky v apps/web/src/app a pár souborů).
 * Hlavní kategorie s takovou adresou by se s nimi pletla – inzeráty v ní proto dostanou starou
 * podobu adresy /inzerat/<id>/<nazev>. Test listing-url.spec hlídá, že seznam odpovídá složkám webu.
 */
export const RESERVED_ROOT_SEGMENTS: readonly string[] = [
  'admin', 'api', 'autobazary', 'cenik', 'hledat', 'inzerat', 'kategorie', 'lokalita', 'muj-ucet', 'nahlasit-obsah', 'namitka',
  'obnova-hesla', 'odhlaseni-novinek', 'overeni-emailu', 'podpora', 'porovnani', 'potvrzeni-inzeratu', 'pridat', 'pridat-autobazar',
  'pridat-realitni-kancelar', 'prihlaseni', 'produkt', 'realitni-kancelare', 'registrace', 'sitemap', 'sitemap-xml', 'stranka', 'uzivatel',
  'zapomenute-heslo', 'zpravy', '_next', '404', '500', 'robots-txt', 'favicon-ico', 'icon-svg', 'apple-icon-png', 'opengraph-image',
];
const RESERVED = new Set(RESERVED_ROOT_SEGMENTS);

/** Bezpečná část adresy: malá písmena bez diakritiky, číslice a pomlčky (výsledek slugify). */
const SEGMENT_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Číslo inzerátu na konci poslední části adresy: „opel-meriva-10234“ nebo jen „10234“. */
const NUMBER_RE = /(?:^|-)(\d{1,10})$/;
const MAX_NUMBER = 2_147_483_647; // PostgreSQL INTEGER

export interface ListingPathInput {
  id: string;
  slug: string;
  /** Číslo inzerátu (Listing.number); bez něj vrátí starou podobu adresy */
  number?: number | null;
  /** Karta inzerátu (ListingCard): slug podkategorie a hlavní kategorie */
  categorySlug?: string | null;
  parentCategorySlug?: string | null;
  /** Záznam z databáze: kategorie s rodičem */
  category?: { slug: string; parent?: { slug: string } | null } | null;
}

/** Je možné, aby hlavní kategorie s touto adresou stála na začátku adresy inzerátu? */
export function isListingRootSegment(slug: string): boolean {
  return SEGMENT_RE.test(slug) && !RESERVED.has(slug);
}

/** Kanonická (jediná správná) cesta k inzerátu, např. /auto-moto/osobni-auta/opel-meriva-1-4-turbo-10234. */
export function listingPath(l: ListingPathInput): string {
  const sub = l.category ? l.category.slug : l.categorySlug ?? null;
  const main = l.category ? l.category.parent?.slug ?? l.category.slug : l.parentCategorySlug ?? l.categorySlug ?? null;
  const n = l.number;
  if (!n || !Number.isInteger(n) || n < 1 || !main || !sub || !isListingRootSegment(main) || !SEGMENT_RE.test(sub)) return legacyListingPath(l);
  const name = SEGMENT_RE.test(l.slug) ? `${l.slug}-${n}` : String(n);
  return main === sub ? `/${main}/${name}` : `/${main}/${sub}/${name}`;
}

/** Stará podoba adresy (před prosincem 2026); dál funguje a přesměruje na listingPath. */
export function legacyListingPath(l: { id: string; slug: string }): string {
  return `/inzerat/${l.id}/${l.slug || 'inzerat'}`;
}

/** Číslo inzerátu z poslední části adresy („opel-meriva-1-4-turbo-10234“ → 10234), jinak null. */
export function listingNumberFromSegment(segment: string): number | null {
  let s = segment;
  try { s = decodeURIComponent(segment); } catch { /* necháme, jak je */ }
  const m = NUMBER_RE.exec(s.trim().toLowerCase());
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= MAX_NUMBER ? n : null;
}

/**
 * Číslo inzerátu z celé adresy nebo cesty v nové podobě (/kategorie/podkategorie/nazev-10234).
 * Starou podobu /inzerat/<id>/… nerozpoznává – ta nese přímo ID inzerátu.
 */
export function listingNumberFromUrl(url: string): number | null {
  let path = url.trim();
  try { path = new URL(path).pathname; } catch { /* už je to cesta */ }
  const parts = path.split(/[?#]/)[0].split('/').filter(Boolean);
  if (parts.length < 2 || parts.length > 3) return null;
  if (!isListingRootSegment(parts[0].toLowerCase())) return null;
  return listingNumberFromSegment(parts[parts.length - 1]);
}
