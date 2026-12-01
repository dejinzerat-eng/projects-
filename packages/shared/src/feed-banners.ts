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

export type FeedEntry<T> = { kind: 'listing'; item: T; index: number } | { kind: 'banner'; banner: number; slot: number };

/**
 * Pořadí karet v mřížce: inzeráty a mezi ně bannery.
 * - `every` = za kolik inzerátů banner (0 nebo neplatná volba = žádné bannery),
 * - `bannerCount` = kolik aktivních bannerů je k dispozici,
 * - `start` = který banner je první (náhodný začátek, případně pokračování z předchozí mřížky na stránce).
 * `slot` = pořadí banneru v této mřížce (0, 1, …) – pro další mřížku na stránce se pokračuje od `start + počet`.
 */
export function mixFeed<T>(items: T[], every: number, bannerCount: number, start = 0): FeedEntry<T>[] {
  const out: FeedEntry<T>[] = [];
  const on = isFeedBannerChoice(every) && every > 0 && bannerCount > 0;
  let slot = 0;
  items.forEach((item, index) => {
    out.push({ kind: 'listing', item, index });
    const n = index + 1;
    if (on && n % every === 0 && n < items.length) {
      out.push({ kind: 'banner', banner: (((start + slot) % bannerCount) + bannerCount) % bannerCount, slot });
      slot++;
    }
  });
  return out;
}

/** Kolik bannerů se do mřížky s `count` inzeráty vejde (pro posun začátku u další mřížky na stejné stránce). */
export function feedBannerCount(count: number, every: number, bannerCount = 1): number {
  if (!isFeedBannerChoice(every) || every <= 0 || bannerCount <= 0 || count <= every) return 0;
  return Math.floor((count - 1) / every);
}
