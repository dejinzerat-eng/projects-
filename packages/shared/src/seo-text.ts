/**
 * Délky titulků a popisů (meta description) pro vyhledávače – docs/SEO-DELKY.md.
 * Ahrefs / Google: titulek nejvýše ~60 znaků, popis 110–160 znaků.
 */
export const TITLE_MAX = 60;
export const DESC_MIN = 110;
export const DESC_MAX = 160;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Zkrátí text na nejvýše max znaků po celých slovech a doplní „…“. */
export function cutWords(text: string, max: number): string {
  const t = clean(text);
  if (t.length <= max) return t;
  const room = t.slice(0, max - 1);
  const sp = room.lastIndexOf(' ');
  // Jedno hodně dlouhé slovo raději useknout, než nechat skoro prázdný text
  const base = sp > max * 0.5 ? room.slice(0, sp) : room;
  return `${base.replace(/[\s,;:–—\-·|.]+$/u, '')}…`;
}

/**
 * Vybere první variantu titulku, která se vejde do max znaků.
 * Když se nevejde žádná, zkrátí proměnnou část (head) poslední varianty tak, aby se vešla i s koncovkou (tail).
 */
export function fitTitle(variants: string[], last?: { head: string; tail: string }, max = TITLE_MAX): string {
  for (const v of variants) { const c = clean(v); if (c.length <= max) return c; }
  if (last) return `${cutWords(last.head, Math.max(10, max - last.tail.length))}${last.tail}`;
  return cutWords(variants[variants.length - 1] ?? '', max);
}

/**
 * Popis do 110–160 znaků: příliš dlouhý zkrátí po slovech, příliš krátký doplní větami z fillers
 * (jen celými větami, které se ještě vejdou).
 */
export function fitDescription(text: string, fillers: string[] = [], min = DESC_MIN, max = DESC_MAX): string {
  let d = clean(text);
  if (d.length > max) return cutWords(d, max);
  for (const f of fillers) {
    if (d.length >= min) break;
    const add = clean(f);
    if (!add || d.includes(add)) continue;
    const sep = /[.!?…]$/.test(d) ? ' ' : d ? '. ' : '';
    const next = `${d}${sep}${add}`;
    if (next.length <= max) d = next;
  }
  return d;
}

/** Obecné doplňky pro krátké popisy. */
export const DESC_FILLERS = [
  'Inzerce zdarma z celé České republiky.',
  'Prodávejte a nakupujte rychle a bezpečně na DEJINZERAT.cz.',
  'Bazar a inzeráty zdarma.',
];
