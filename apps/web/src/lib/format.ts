import { freeOfferPrice, listingPath, type ListingPathInput } from '@dej/shared';

export const CONDITION_LABEL: Record<string, string> = { NEW: 'Nové', LIKE_NEW: 'Jako nové', USED: 'Použité', DAMAGED: 'Poškozené' };
export const OFFER_LABEL: Record<string, string> = { SELL: 'Prodám', BUY: 'Koupím', EXCHANGE: 'Vyměním', GIVE: 'Daruji', RENT: 'Pronajmu', SERVICE: 'Služby', PICKUP: 'Za odvoz' };
/** Štítek typu nabídky na kartě inzerátu – u „Prodám“ ho nepíšeme (je to výchozí) a u nabídek zdarma to říká už cena. */
export const offerBadge = (offerType?: string | null) => (offerType && !['SELL', 'GIVE', 'PICKUP'].includes(offerType) ? OFFER_LABEL[offerType] ?? null : null);
export const STATUS_LABEL: Record<string, string> = { DRAFT: 'Koncept', PENDING: 'Čeká na schválení', ACTIVE: 'Aktivní', RESERVED: 'Rezervováno', SOLD: 'Prodáno', EXPIRED: 'Vypršelo', REJECTED: 'Zamítnuto', DELETED: 'Smazáno' };

export function price(p: number | null | undefined, negotiable = false, currency = 'CZK', offerType?: string) {
  const free = freeOfferPrice(offerType);
  if (free) return free;
  if (p == null) return negotiable ? 'Dohodou' : 'Cena v textu';
  if (p === 0) return 'Zdarma';
  return `${new Intl.NumberFormat('cs-CZ').format(p)} ${currency === 'EUR' ? '€' : 'Kč'}`;
}

export function ago(ts: number | string | Date) {
  const d = typeof ts === 'number' ? ts : new Date(ts).getTime();
  const s = (Date.now() - d) / 1000;
  if (s < 60) return 'právě teď';
  if (s < 3600) return `před ${Math.floor(s / 60)} min`;
  if (s < 86400) return `před ${Math.floor(s / 3600)} h`;
  const days = Math.floor(s / 86400);
  if (days === 1) return 'včera';
  if (days < 7) return `před ${days} dny`;
  return new Date(d).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: days > 300 ? 'numeric' : undefined });
}

export function plural(n: number, one: string, few: string, many: string) {
  return `${new Intl.NumberFormat('cs-CZ').format(n)} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`;
}

/** Adresa inzerátu /kategorie/podkategorie/nazev-CISLO (docs/ADRESY-INZERATU.md); bez čísla stará /inzerat/<id>/… (přesměruje). */
export const listingUrl = (l: ListingPathInput) => listingPath(l);

const PRAGUE = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Prague', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** Přesné datum a čas v pražském čase, např. „29. 11. 2026 14:05“ (stejně na serveru i v prohlížeči). */
export function dateTime(ts: string | Date) {
  const p = Object.fromEntries(PRAGUE.formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return `${Number(p.day)}. ${Number(p.month)}. ${p.year} ${p.hour}:${p.minute}`;
}
