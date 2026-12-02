'use client';
import { ExternalLink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { GridAd } from '@/lib/feed-banners';
import { track } from './home-banners';

/**
 * Reklamní banner jako karta v mřížce inzerátů (přes 2 sloupce), stavbou podobná kartě inzerátu:
 * nahoře obrázek v poměru 2 : 1 (nic se neořízne), pod ním řádek se štítkem „Reklama“ a popisem banneru.
 * Na mobilu (2 sloupce) je to celý řádek, na širší obrazovce sdílí řádek s inzeráty a má zhruba jejich výšku
 * (banner na konci sekce je sám na řádku, uprostřed). Má-li banner víc variant, plynule se v kartě střídají.
 * Spravuje se v administraci › Reklamní bannery; docs/BANNERY-MEZI-INZERATY.md.
 */
export function FeedBanner({ ad, trailing }: { ad: GridAd; trailing?: boolean }) {
  const external = !!ad.linkUrl && !ad.linkUrl.startsWith('/');
  const variants = ad.variants?.length ? ad.variants : [{ id: ad.variantId, imageUrl: ad.imageUrl }];
  const [v, setV] = useState(Math.min(ad.variant ?? 0, variants.length - 1));
  const [shown, setShown] = useState<number[]>(() => [Math.min(ad.variant ?? 0, variants.length - 1)]);
  const box = useRef<HTMLElement>(null);

  // Varianty banneru se plynule prolínají (interval z administrace, výchozí 6 s) – jen když je karta vidět,
  // karta prohlížeče je v popředí a návštěvník nemá zapnuté „omezit pohyb“. Obrázky dalších variant se načítají až při prvním ukázání.
  useEffect(() => {
    if (variants.length < 2 || !(ad.rotateSeconds > 0) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let visible = false;
    const io = box.current && 'IntersectionObserver' in window ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; }) : null;
    if (box.current && io) io.observe(box.current); else visible = true;
    const t = setInterval(() => {
      if (!visible || document.hidden) return;
      setV((cur) => {
        const next = (cur + 1) % variants.length;
        setShown((s) => (s.includes(next) ? s : [...s, next]));
        return next;
      });
    }, ad.rotateSeconds * 1000);
    return () => { clearInterval(t); io?.disconnect(); };
  }, [variants.length, ad.rotateSeconds]);
  const cls = 'group flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface';
  const inner = (
    <>
      <div className="relative aspect-[2/1] overflow-hidden bg-surface-2">
        {shown.map((i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={variants[i].imageUrl} alt="" loading="lazy" decoding="async" aria-hidden
            className={`absolute inset-0 size-full object-cover transition-[opacity,transform] duration-700 group-hover:scale-[1.02] ${i === v ? 'opacity-100' : 'opacity-0'}`} />
        ))}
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
    // Banner na konci sekce (úvodní stránka) má řádek sám pro sebe – na širší obrazovce je uprostřed, široký jako 2 karty
    <aside ref={box} className={trailing ? 'col-span-full md:mx-auto md:w-[calc((100%-2rem)*2/3+1rem)] xl:w-[calc((100%-3rem)/2+1rem)]' : 'col-span-2'} aria-label="Reklama" data-feed-banner={ad.id}>
      {ad.linkUrl ? (
        <a href={ad.linkUrl} onClick={() => track(ad.id, variants[v].id)}
          // viditelná odezva na dotyk / kliknutí (pravidlo: každé tlačítko hned reaguje)
          className={`${cls} transition-[box-shadow,opacity,transform] hover:shadow-card active:scale-[0.99] active:opacity-90`}
          {...(external ? { target: '_blank', rel: 'sponsored noopener' } : {})}>{inner}</a>
      ) : <div className={cls}>{inner}</div>}
    </aside>
  );
}
