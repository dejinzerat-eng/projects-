'use client';
import { ExternalLink } from 'lucide-react';
import type { GridAd } from '@/lib/feed-banners';
import { track } from './home-banners';

/**
 * Reklamní banner jako karta v mřížce inzerátů (přes 2 sloupce), stavbou podobná kartě inzerátu:
 * nahoře obrázek v poměru 2 : 1 (nic se neořízne), pod ním řádek se štítkem „Reklama“ a popisem banneru.
 * Na mobilu (2 sloupce) je to celý řádek, na širší obrazovce sdílí řádek s inzeráty a má zhruba jejich výšku.
 * Spravuje se v administraci › Reklamní bannery; docs/BANNERY-MEZI-INZERATY.md.
 */
export function FeedBanner({ ad }: { ad: GridAd }) {
  const external = !!ad.linkUrl && !ad.linkUrl.startsWith('/');
  const cls = 'group flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface';
  const inner = (
    <>
      <div className="relative aspect-[2/1] overflow-hidden bg-surface-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ad.imageUrl} alt="" loading="lazy" decoding="async"
          className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
      </div>
      <div className="flex flex-1 items-center gap-2 px-3 py-2.5">
        {/* obchodní sdělení musí být rozpoznatelné – štítek je vždy vidět */}
        <span className="shrink-0 rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted">Reklama</span>
        <span className="min-w-0 flex-1 truncate text-[14.5px] text-ink-2">{ad.alt}</span>
        {external && <ExternalLink className="size-4 shrink-0 text-muted" aria-label="otevře se v novém okně" />}
      </div>
    </>
  );
  return (
    <aside className="col-span-2" aria-label="Reklama" data-feed-banner={ad.id}>
      {ad.linkUrl ? (
        <a href={ad.linkUrl} onClick={() => track(ad.id, ad.variantId)}
          // viditelná odezva na dotyk / kliknutí (pravidlo: každé tlačítko hned reaguje)
          className={`${cls} transition-[box-shadow,opacity,transform] hover:shadow-card active:scale-[0.99] active:opacity-90`}
          {...(external ? { target: '_blank', rel: 'sponsored noopener' } : {})}>{inner}</a>
      ) : <div className={cls}>{inner}</div>}
    </aside>
  );
}
