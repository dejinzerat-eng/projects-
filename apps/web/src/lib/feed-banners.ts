import { HOME_BANNER_EVERY, homeAdSlots, listPageSize } from '@dej/shared';
import type { Banner } from '@/components/home-banners';
import { api } from './api';

/** Jeden banner připravený do mřížky inzerátů: už s vybranou variantou (obrázkem). */
export interface GridAd {
  id: string; linkUrl: string | null; alt: string; imageUrl: string; variantId: string | null;
  /** Všechny varianty banneru a střídání v sekundách (0 = nestřídat) – varianty se v kartě plynule prolínají. */
  variants: { id: string | null; imageUrl: string }[]; rotateSeconds: number; variant: number;
}
/**
 * Bannery pro jednu mřížku: za každým `every`-tým inzerátem, začíná bannerem `start`.
 * Úvodní stránka navíc: `offset` (inzeráty v předchozích sekcích), `limit` (nejvýš bannerů), `trailing` (i na konci sekce).
 */
export interface GridAds { every: number; banners: GridAd[]; start: number; offset?: number; limit?: number; trailing?: boolean }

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
    const variant = randomInt(variants.length);
    const v = variants[variant];
    return { id: b.id, linkUrl: b.linkUrl, alt: b.alt, imageUrl: v.imageUrl, variantId: v.id, variants, rotateSeconds: b.rotateSeconds ?? 6, variant };
  });
  return { every: feed.every, banners, start: randomInt(banners.length) };
}

/**
 * Úvodní stránka: banner po každých 8 inzerátech (4 řady po 2 na mobilu) počítaných přes všechny sekce,
 * na celé stránce nejvýš 3 (HOME_MAX_BANNERS). Samostatná řada 3 bannerů na úvodní stránce už není.
 * „Vypnuto“ v administraci vypne bannery i tady.
 */
export function planHomeAds(feed: FeedBanners, counts: number[]): (GridAds | null)[] {
  const ads = planGridAds(feed);
  return homeAdSlots(counts).map((s) => (ads && s.limit > 0
    ? { ...ads, every: HOME_BANNER_EVERY, start: ads.start + s.first, offset: s.offset, limit: s.limit, trailing: true }
    : null));
}

/**
 * Výpis kategorie / hledání: kolik inzerátů na stránku, aby řady byly plné při 2, 3 i 4 sloupcích i s bannery
 * (listPageSize v @dej/shared, docs/PLNE-RADY-INZERATU.md). `trailing` = banner smí být i za posledním inzerátem.
 */
export const listPage = (feed: FeedBanners) => listPageSize(feed.every, feed.banners.length);
