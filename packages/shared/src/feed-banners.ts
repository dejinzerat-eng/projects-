/**
 * Reklamní bannery zamíchané mezi inzeráty (mřížky na úvodní stránce, v kategoriích a ve vyhledávání).
 * Čistá logika bez Reactu – testy v API (banners.spec.ts), dokumentace docs/BANNERY-MEZI-INZERATY.md.
 *
 * Banner je v mřížce jedna „karta“ přes 2 sloupce. Vkládá se vždy za každý N-tý inzerát (N je sudé, takže
 * na mobilu se 2 sloupci začíná banner vždy na novém řádku a nerozbije řadu karet). Na konec mřížky
 * se banner nedává (za ním musí následovat aspoň jeden inzerát). Bannery se berou postupně dokola od
 * náhodného začátku, takže dva stejné za sebou nejsou (pokud je aktivních víc než jeden).
 */

/** Volby „banner za každým N-tým inzerátem“ v administraci (0 = vypnuto). Jen sudá čísla – viz výše. */
export const FEED_BANNER_CHOICES = [0, 4, 6, 8, 10, 12, 16, 24] as const;
/** Výchozí: banner za každým 6. inzerátem (na mobilu po 3 řádcích, na počítači po 2 řádcích po 3 / 1,5 řádku po 4). */
export const DEFAULT_FEED_BANNER_EVERY = 6;

export const isFeedBannerChoice = (v: unknown): v is number => typeof v === 'number' && (FEED_BANNER_CHOICES as readonly number[]).includes(v);

export type FeedEntry<T> = { kind: 'listing'; item: T; index: number } | { kind: 'banner'; banner: number; slot: number; trailing: boolean };

export interface MixOptions {
  /** Kolik inzerátů už bylo na stránce před touto mřížkou (úvodní stránka počítá řady přes všechny sekce). */
  offset?: number;
  /** Nejvýš bannerů v této mřížce. */
  limit?: number;
  /** Smí být banner i na konci mřížky (za posledním inzerátem)? Výchozí ne. */
  trailing?: boolean;
}

/**
 * Pořadí karet v mřížce: inzeráty a mezi ně bannery.
 * - `every` = za kolik inzerátů banner (0 nebo neplatná volba = žádné bannery),
 * - `bannerCount` = kolik aktivních bannerů je k dispozici,
 * - `start` = který banner je první (náhodný začátek, případně pokračování z předchozí mřížky na stránce),
 * - `opts` – viz MixOptions (úvodní stránka: počítání přes sekce, nejvýš 3 bannery, banner i na konci sekce).
 * `slot` = pořadí banneru v této mřížce (0, 1, …) – pro další mřížku na stránce se pokračuje od `start + počet`.
 */
export function mixFeed<T>(items: T[], every: number, bannerCount: number, start = 0, opts: MixOptions = {}): FeedEntry<T>[] {
  const { offset = 0, limit = Infinity, trailing = false } = opts;
  const out: FeedEntry<T>[] = [];
  const on = isFeedBannerChoice(every) && every > 0 && bannerCount > 0;
  let slot = 0;
  items.forEach((item, index) => {
    out.push({ kind: 'listing', item, index });
    const n = offset + index + 1;
    const last = index + 1 === items.length;
    if (on && slot < limit && n % every === 0 && (trailing || !last)) {
      out.push({ kind: 'banner', banner: (((start + slot) % bannerCount) + bannerCount) % bannerCount, slot, trailing: last });
      slot++;
    }
  });
  return out;
}

/**
 * Úvodní stránka (přání Kose 2. 12. 2026): 12 řad inzerátů po 2 (na mobilu), po každých 4 řadách (8 inzerátech)
 * jeden banner, na celé stránce nejvýš 3. Řady se počítají přes všechny sekce (Prémiové, Doporučené, Nejnovější).
 */
export const HOME_BANNER_EVERY = 8;
export const HOME_MAX_BANNERS = 3;
/** Inzerátů na úvodní stránce celkem = 12 řad po 2; Doporučené 8 + Nejnovější 16 (bez Prémiových).
 *  Na počítači se navíc doplní až 3 inzeráty na sekci, aby řady s bannerem byly plné (HOME_FILL). */
export const HOME_FILL = 3;
export const HOME_LISTINGS = 24;
export const HOME_FEATURED = 8;
export const HOME_LATEST = 16;
/** Kolik Nejnovějších ukázat, aby bylo celkem 12 řad i s Prémiovými (ale aspoň 4 řady Nejnovějších). */
export const homeLatestCount = (premium: number, featured: number) => Math.max(8, Math.min(HOME_LATEST, HOME_LISTINGS - premium - featured));

/** Rozdělení bannerů úvodní stránky do sekcí: pro každou sekci offset, kolik bannerů smí mít a od kterého začíná. */
export function homeAdSlots(counts: number[], every = HOME_BANNER_EVERY, max = HOME_MAX_BANNERS): { offset: number; limit: number; first: number }[] {
  let offset = 0, used = 0;
  return counts.map((n) => {
    const here = Math.max(0, Math.min(max - used, Math.floor((offset + n) / every) - Math.floor(offset / every)));
    const out = { offset, limit: here, first: used };
    offset += n; used += here;
    return out;
  });
}

/**
 * Kolik inzerátů navíc doplnit, aby poslední řada mřížky s `cols` sloupci byla plná (banner zabírá 2 místa).
 * Úvodní stránka tím na počítači (3 nebo 4 sloupce) nemá díry ani banner sám na řádku; na mobilu se nic nepřidává.
 */
export function gridFillCount(entries: FeedEntry<unknown>[], cols: number): number {
  const cells = entries.reduce((n, e) => n + (e.kind === 'banner' ? 2 : 1), 0);
  return (cols - (cells % cols)) % cols;
}

/**
 * Jak dorovnat mřížku na plné řady při `cols` sloupcích (Kos 6. 12. 2026: „na hlavní stránce dírka“ na tabletu
 * na šířku – sekce bez banneru s 8 inzeráty měla při 3 sloupcích poslední řadu jen se 2 kartami).
 * `cells` = obsazená místa (banner = 2), `listings` = počet inzerátů v mřížce, `spare` = kolik záložních inzerátů je k dispozici.
 * Přednost má doplnění (`fill`); když záložních není dost a `trim` je povoleno, schová se z konce `hide` inzerátů
 * (jen pokud zůstane aspoň jedna plná řada). Jinak se nic nemění.
 */
export function gridFit(cells: number, listings: number, spare: number, cols: number, trim = false): { fill: number; hide: number } {
  const rest = cells % cols;
  if (!rest) return { fill: 0, hide: 0 };
  const need = cols - rest;
  if (spare >= need) return { fill: need, hide: 0 };
  if (trim && rest <= listings && cells - rest >= cols) return { fill: 0, hide: rest };
  return { fill: 0, hide: 0 };
}

/**
 * Kolik inzerátů dát na jednu stránku výpisu (kategorie, hledání), aby byly řady plné na mobilu (2 sloupce)
 * i na počítači (3 a 4 sloupce) – včetně bannerů, které zabírají 2 místa (Kos 5. 12. 2026: „tady je ještě
 * místo na 2 inzeráty, ale jeden dá na 2. stránku“). Hledá nejmenší sudý počet od `base` do `max`, při kterém
 * je počet míst v mřížce dělitelný 12 (= 2, 3 i 4 sloupci). Kde to bez banneru na konci nejde, dovolí banner
 * i za posledním inzerátem (`trailing`). Bez bannerů je to `base` (24).
 */
export const LIST_PAGE_BASE = 24;
export const LIST_PAGE_MAX = 48;
export function listPageSize(every: number, bannerCount: number, base = LIST_PAGE_BASE, max = LIST_PAGE_MAX): { limit: number; trailing: boolean } {
  const on = isFeedBannerChoice(every) && every > 0 && bannerCount > 0;
  if (!on) return { limit: base, trailing: false };
  for (let n = base; n <= max; n += 2) {
    for (const trailing of [false, true]) {
      const banners = trailing ? Math.floor(n / every) : Math.floor((n - 1) / every);
      if ((n + 2 * banners) % 12 === 0) return { limit: n, trailing };
    }
  }
  return { limit: base, trailing: false };
}

/** Kolik bannerů se do mřížky s `count` inzeráty vejde (pro posun začátku u další mřížky na stejné stránce). */
export function feedBannerCount(count: number, every: number, bannerCount = 1): number {
  if (!isFeedBannerChoice(every) || every <= 0 || bannerCount <= 0 || count <= every) return 0;
  return Math.floor((count - 1) / every);
}

/**
 * Střídání reklam v místě (Kos 2. 12. 2026: „spodní banner pořád stejná reklama“): je-li aktivních bannerů víc,
 * než má stránka míst, místo po ukázání všech variant svého banneru přejde na další banner v pořadí z administrace,
 * který zrovna není na stránce vidět. Vrátí index takového banneru, nebo -1 (žádný volný – zůstává se u variant).
 */
export function nextFreeBanner(current: number, count: number, taken: (index: number) => boolean): number {
  for (let k = 1; k < count; k++) {
    const i = (current + k) % count;
    if (!taken(i)) return i;
  }
  return -1;
}
