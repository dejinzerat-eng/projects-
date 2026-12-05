/**
 * Ahrefs Web Analytics – měření návštěvnosti bez cookies (docs/AHREFS-ANALYTICS.md).
 *
 * Skript Ahrefsu neukládá nic do prohlížeče (žádné cookies ani localStorage), proto se načítá bez souhlasu
 * z cookie lišty. Aby k Ahrefsu neodcházelo nic citlivého:
 * - měří se jen na ostré doméně (ne na náhledech Vercelu, dejinzerat.vercel.app ani lokálně),
 * - administrace, účet, zprávy a stránky s tajným odkazem z e-mailu se neměří vůbec,
 * - do Ahrefsu posíláme adresu stránky bez parametrů (tokeny, hledaný text…); zůstanou jen utm_* a ref,
 * - předchozí adresu z našeho webu (referrer) posíláme bez parametrů.
 */

/** Klíč projektu v Ahrefsu. Prázdná proměnná NEXT_PUBLIC_AHREFS_KEY měření vypne. */
export const AHREFS_KEY = process.env.NEXT_PUBLIC_AHREFS_KEY ?? '/9XMpukmuBv1PdrciLDXoQ';
export const AHREFS_SRC = 'https://analytics.ahrefs.com/analytics.js';

/** Stránky, které se neměří: soukromé části webu a stránky otevírané odkazem s tajným klíčem z e-mailu. */
const PRIVATE_PREFIXES = [
  '/admin', '/muj-ucet', '/zpravy',
  '/obnova-hesla', '/overeni-emailu', '/potvrzeni-inzeratu', '/odhlaseni-novinek', '/podpora/',
];

/** Parametry adresy, které do Ahrefsu posíláme (zdroj návštěvy). Ostatní se zahodí. */
const KEPT_PARAMS = /^(utm_(source|medium|campaign|term|content)|ref)$/;

export function isTrackedPath(pathname: string): boolean {
  const p = pathname.toLowerCase();
  return !PRIVATE_PREFIXES.some((x) => (x.endsWith('/') ? p.startsWith(x) : p === x || p.startsWith(`${x}/`)));
}

/** Měří se jen na hostiteli ostré adresy webu (www i bez www). */
export function isProductionHost(hostname: string, site: string): boolean {
  let siteHost: string;
  try { siteHost = new URL(site).hostname.toLowerCase(); } catch { return false; }
  if (!siteHost || siteHost === 'localhost' || siteHost.endsWith('.vercel.app')) return false;
  const bare = (h: string) => h.toLowerCase().replace(/^www\./, '');
  return bare(hostname) === bare(siteHost);
}

/** Adresa stránky pro Ahrefs: cesta + jen povolené parametry (utm_*, ref). */
export function cleanLocation(pathname: string, search: string): string {
  const kept = new URLSearchParams();
  for (const [k, v] of new URLSearchParams(search)) if (KEPT_PARAMS.test(k)) kept.append(k, v);
  const q = kept.toString();
  return q ? `${pathname}?${q}` : pathname;
}

/** Referrer z našeho webu bez parametrů a části za #; cizí weby (Google, Seznam…) beze změny. */
export function cleanReferrer(referrer: string, origin: string): string {
  if (!referrer) return referrer;
  try {
    const u = new URL(referrer);
    return u.origin === origin ? `${u.origin}${u.pathname}` : referrer;
  } catch { return ''; }
}
