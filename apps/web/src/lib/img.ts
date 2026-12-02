import { responsiveImage, type ImageWidth, type ResponsiveImage } from '@dej/shared';

/**
 * Obrázky ve velikosti podle obrazovky přes optimalizaci Vercelu (docs/OBRAZKY-RYCHLOST.md).
 * Nouzové vypnutí: proměnná NEXT_PUBLIC_IMG_OPT=0 ve Vercelu + nové nasazení → všude zase původní soubory.
 */
const enabled = process.env.NEXT_PUBLIC_IMG_OPT !== '0';

function img(url: string, widths: readonly ImageWidth[], sizes: string, sourceWidth?: number | null): ResponsiveImage {
  return enabled ? responsiveImage(url, widths, sizes, sourceWidth) : { src: url };
}

/**
 * Náhled na kartě inzerátu (originál 640×480). Mřížka: mobil 2 sloupce, od 768 px 3, od 1280 px 4 (max. ~300 px).
 */
export const cardImg = (url: string) =>
  img(url, [256, 384, 512, 640], '(min-width: 1280px) 300px, (min-width: 768px) 32vw, calc(50vw - 22px)', 640);

/** Hlavní fotka v galerii inzerátu (originál až 1600 px). Mobil přes celou šířku, na počítači sloupec ~810 px. */
export const galleryImg = (url: string, sourceWidth?: number | null) =>
  img(url, [640, 828, 1080, 1200], '(min-width: 1280px) 810px, (min-width: 1024px) calc(100vw - 470px), 100vw', sourceWidth);

/** Malý náhled (proužek fotek v galerii, Moje inzeráty, zprávy, porovnání…) – `px` = šířka na stránce. */
export const thumbImg = (url: string, px: number) =>
  img(url, px <= 64 ? [64, 128] : px <= 128 ? [128, 256] : [256, 384, 640], `${px}px`, 640);

/** Banner mezi inzeráty (2 : 1, originál až 1200 px): mobil celý řádek, od 768 px 2 ze 3 sloupců, od 1280 px 2 ze 4. */
export const feedBannerImg = (url: string) =>
  img(url, [640, 828, 1080, 1200], '(min-width: 1280px) 610px, (min-width: 768px) 66vw, 100vw', 1200);

/** Banner v řadě reklam na úvodní stránce: mobil přes celou šířku, od 640 px třetina řádku. */
export const homeBannerImg = (url: string) =>
  img(url, [384, 640, 828, 1080, 1200], '(min-width: 1280px) 400px, (min-width: 640px) 33vw, 100vw', 1200);

/** Sváteční logo (výška 46 px, od 640 px 56 px) – `width`/`height` = rozměr souboru. */
export const seasonLogoImg = (url: string, width: number, height: number) =>
  img(url, [256, 384, 512, 640], `(min-width: 640px) ${Math.ceil((width * 56) / height)}px, ${Math.ceil((width * 46) / height)}px`, width);

/** Fotka ve zprávě (originál až 1400 px, na stránce nejvýš 256 px vysoká) – plná velikost se otevře po klepnutí. */
export const messageImg = (url: string) => img(url, [384, 640], '340px', 1400);
