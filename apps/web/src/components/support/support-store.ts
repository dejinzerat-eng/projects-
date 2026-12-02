'use client';
/**
 * Dotazy napsané v tomto prohlížeči bez přihlášení (číslo + klíč z odkazu), aby je šlo najít na stránce Moje dotazy.
 * Jen pohodlí – když prohlížeč úložiště smaže, odkaz z e-mailu funguje dál.
 */
const KEY = 'dej_support';
export type StoredTicket = { ref: string; key: string; at: number };

export function storedTickets(): StoredTicket[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((t): t is StoredTicket => !!t && typeof t.ref === 'string' && typeof t.key === 'string').slice(0, 20) : [];
  } catch { return []; }
}

export function rememberTicket(ref: string, key: string) {
  try {
    const list = [{ ref, key, at: Date.now() }, ...storedTickets().filter((t) => t.ref !== ref)].slice(0, 20);
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch { /* soukromý režim apod. */ }
}
