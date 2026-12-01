/**
 * Ochrana proti CSRF: zápisové požadavky (POST/PUT/PATCH/DELETE) musí mít hlavičku Origin z povolené adresy,
 * nebo – když ji prohlížeč nepošle – Referer ze stejné adresy. Bez obou se požadavek odmítne,
 * kromě klientů s tokenem v hlavičce Authorization bez cookie (prohlížeč takový požadavek z cizího webu nesestaví).
 */
export interface WriteRequest { method: string; path: string; origin?: string; referer?: string; hasCookie: boolean; hasBearer: boolean }

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
/**
 * Odpověď Apple chodí jako POST z appleid.apple.com, chrání ji state + nonce.
 * Odhlášení z novinek jedním kliknutím posílá poštovní program (Gmail, Seznam…) bez Origin – chrání ho náhodný klíč v odkazu.
 */
const EXEMPT = new Set(['/auth/apple/callback', '/newsletter/unsubscribe']);

export function originOf(url?: string): string | null {
  if (!url) return null;
  try { const u = new URL(url); return u.protocol === 'http:' || u.protocol === 'https:' ? u.origin : null; } catch { return null; }
}

export function isTrustedWrite(r: WriteRequest, allowed: Set<string>): boolean {
  if (SAFE.has(r.method.toUpperCase())) return true;
  if (EXEMPT.has(r.path.replace(/\/+$/, ''))) return true;
  if (r.origin) return allowed.has(r.origin);
  const ref = originOf(r.referer);
  if (ref) return allowed.has(ref);
  return r.hasBearer && !r.hasCookie;
}

/** Druhá podoba téže domény: www.dejinzerat.cz ↔ dejinzerat.cz (localhost a *.vercel.app se nepárují). */
function wwwTwin(origin: string): string | null {
  const u = new URL(origin);
  if (u.hostname === 'localhost' || /^[\d.]+$/.test(u.hostname) || u.hostname.endsWith('.vercel.app')) return null;
  u.hostname = u.hostname.startsWith('www.') ? u.hostname.slice(4) : `www.${u.hostname}`;
  return u.origin;
}

/**
 * Adresy, ze kterých smí web posílat zápisové požadavky: hlavní web (WEB_ORIGIN) i jeho podoba s/bez www,
 * adresa API, adresy nasazení na Vercelu a další vlastní adresy z EXTRA_ORIGINS (čárkami oddělené).
 */
export function allowedOrigins(o: { webOrigin?: string; publicApiUrl?: string; extra?: string; vercelHosts?: (string | undefined)[] }): Set<string> {
  const base = [o.webOrigin, o.publicApiUrl, ...(o.extra ?? '').split(','), ...(o.vercelHosts ?? []).filter(Boolean).map((h) => `https://${h}`)]
    .map((u) => originOf(u?.trim())).filter((u): u is string => !!u);
  const all = new Set(base);
  for (const u of base) { const twin = wwwTwin(u); if (twin) all.add(twin); }
  return all;
}
