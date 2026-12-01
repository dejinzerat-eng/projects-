import { feedBannerCount } from '@dej/shared';
import type { Banner } from '@/components/home-banners';
import { api } from './api';

/** Jeden banner připravený do mřížky inzerátů: už s vybranou variantou (obrázkem). */
export interface GridAd { id: string; linkUrl: string | null; alt: string; imageUrl: string; variantId: string | null }
/** Bannery pro jednu mřížku: za každým `every`-tým inzerátem, začíná bannerem `start`. */
export interface GridAds { every: number; banners: GridAd[]; start: number }

export interface FeedBanners { every: number; banners: Banner[] }

/** Nastavení a aktivní bannery (mezipaměť 30 s, stejně jako řada bannerů na úvodní stránce). Při chybě nic. */
export function getFeedBanners(): Promise<FeedBanners> {
  return api<FeedBanners>('/banners/feed', { revalidate: 30, auth: false }).catch(() => ({ every: 0, banners: [] }));
}

const randomInt = (n: number) => Math.floor(Math.random() * n);

/**
 * Pro každé načtení stránky: náhodný první banner a u každého banneru náhodná varianta
 * (zobrazení se tak rozloží mezi bannery i varianty). Bez bannerů nebo s vypnutým nastavením vrátí null.
 */
export function planGridAds(feed: FeedBanners): GridAds | null {
  if (!feed.every || !feed.banners.length) return null;
  const banners = feed.banners.map((b) => {
    const variants = b.images?.length ? b.images : [{ id: null, imageUrl: b.imageUrl }];
    const v = variants[randomInt(variants.length)];
    return { id: b.id, linkUrl: b.linkUrl, alt: b.alt, imageUrl: v.imageUrl, variantId: v.id };
  });
  return { every: feed.every, banners, start: randomInt(banners.length) };
}

/**
 * Víc mřížek na jedné stránce (úvodní stránka): každá další pokračuje v pořadí bannerů tam,
 * kde předchozí skončila, ať se stejný banner neopakuje hned v další sekci.
 */
export function chainGridAds(ads: GridAds | null, counts: number[]): (GridAds | null)[] {
  let start = ads?.start ?? 0;
  return counts.map((n) => {
    if (!ads) return null;
    const out = { ...ads, start };
    start += feedBannerCount(n, ads.every, ads.banners.length);
    return out;
  });
}
