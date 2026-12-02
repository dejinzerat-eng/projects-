/**
 * Obrázky ve velikosti podle obrazovky (docs/OBRAZKY-RYCHLOST.md).
 *
 * Fotky inzerátů a bannery leží ve Vercel Blob v jedné velké velikosti (fotka 1600 px, náhled 640×480, banner 1200 px).
 * Prohlížeč ale často potřebuje menší – karta inzerátu na počítači má ~300 px, banner na mobilu ~400 px.
 * Tyto funkce vytvoří adresy na optimalizaci obrázků Vercelu (`/_next/image?url=…&w=…&q=…`) a `srcset`,
 * ze kterého si prohlížeč sám vybere nejmenší dostatečnou velikost (podle šířky místa a hustoty displeje).
 * Zmenšený obrázek Vercel uloží do mezipaměti, takže se počítá jen jednou.
 *
 * Optimalizujeme jen naše soubory (Vercel Blob a statické obrázky webu v /img/). Cokoli jiného (lokální /uploads/
 * při vývoji, fotka z Google účtu) zůstane beze změny.
 */

/** Šířky, které povoluje next.config.ts (images.deviceSizes + images.imageSizes). Při změně upravit obojí. */
export const IMAGE_WIDTHS = [64, 128, 256, 384, 512, 640, 828, 1080, 1200] as const;
export type ImageWidth = (typeof IMAGE_WIDTHS)[number];
/** Kvalita WebP – musí být v images.qualities v next.config.ts. */
export const IMAGE_QUALITY = 75;

const BLOB_HOST = /^[a-z0-9]+\.public\.blob\.vercel-storage\.com$/;
const STATIC_IMG = /^\/img\/[\w./-]+\.(webp|png|jpe?g)$/;

/** Je obrázek náš (Vercel Blob nebo /img/…) a dá se tedy poslat přes optimalizaci? */
export function canOptimizeImage(url: string | null | undefined): url is string {
  if (!url) return false;
  if (url.startsWith('/')) return STATIC_IMG.test(url) && !url.includes('..');
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && BLOB_HOST.test(u.hostname) && !u.search && !u.hash && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** Adresa obrázku zmenšeného na šířku `w` (cizí adresy vrací beze změny). */
export function optimizedImageUrl(url: string, w: ImageWidth): string {
  if (!canOptimizeImage(url)) return url;
  return `/_next/image?url=${encodeURIComponent(url)}&w=${w}&q=${IMAGE_QUALITY}`;
}

export interface ResponsiveImage { src: string; srcSet?: string; sizes?: string }

/**
 * Atributy `src` / `srcSet` / `sizes` pro <img>.
 * `widths` = nabízené šířky, `sizes` = jak široký bude obrázek na stránce (CSS `sizes`),
 * `sourceWidth` = šířka originálu v px, pokud ji známe – větší šířky se nenabízejí (zbytečné zmenšování na stejnou velikost).
 */
export function responsiveImage(url: string, widths: readonly ImageWidth[], sizes: string, sourceWidth?: number | null): ResponsiveImage {
  if (!canOptimizeImage(url)) return { src: url };
  let list = [...new Set(widths)].sort((a, b) => a - b);
  if (sourceWidth && sourceWidth > 0) {
    const fit = list.filter((w) => w < sourceWidth);
    // jedna šířka ≥ originálu, aby šel zobrazit v plné velikosti
    const cover = list.find((w) => w >= sourceWidth);
    list = cover ? [...fit, cover] : fit;
    if (!list.length) list = [widths[0]];
  }
  const src = optimizedImageUrl(url, list[list.length - 1]);
  if (list.length === 1) return { src };
  return { src, srcSet: list.map((w) => `${optimizedImageUrl(url, w)} ${w}w`).join(', '), sizes };
}
