'use client';
import { nextFreeBanner } from '@dej/shared';
import { ExternalLink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { GridAd } from '@/lib/feed-banners';
import { track } from './home-banners';
import { feedBannerImg } from '@/lib/img';

/**
 * Které bannery jsou právě vidět NA OBRAZOVCE (id → počet míst) – aby se stejná reklama neukázala ve dvou místech naráz.
 * Počítají se jen místa na obrazovce, ne celá stránka: místo mimo obrazovku jinak „drželo“ svou firmu a viditelné místo
 * pak střídalo jen 2 firmy ze 4 (Kos 3. 12. 2026: „bannery nemají rotace všech reklam“).
 */
const onPage = new Map<string, number>();
const claim = (id: string) => onPage.set(id, (onPage.get(id) ?? 0) + 1);
const release = (id: string) => { const n = (onPage.get(id) ?? 1) - 1; if (n > 0) onPage.set(id, n); else onPage.delete(id); };

/** U kterého obrázku (varianty) má banner příště pokračovat, až se do nějakého místa vrátí (id → index). */
const nextVariant = new Map<string, number>();

const variantsOf = (ad: GridAd) => (ad.variants?.length ? ad.variants : [{ id: ad.variantId, imageUrl: ad.imageUrl }]);

/**
 * Reklamní banner jako karta v mřížce inzerátů (přes 2 sloupce), stavbou podobná kartě inzerátu:
 * nahoře obrázek v poměru 2 : 1 (nic se neořízne), pod ním řádek se štítkem „Reklama“ a popisem banneru.
 * Na mobilu (2 sloupce) je to celý řádek, na širší obrazovce sdílí řádek s inzeráty a má zhruba jejich výšku
 * (na úvodní stránce se poslední řada na počítači doplní inzeráty, aby nebyly díry – ListingGrid `fill`).
 * Má-li banner víc variant, plynule se v kartě střídají. Je-li aktivních bannerů víc než míst na stránce (`pool`),
 * přejde místo při každém střídání (výchozí 6 s) na další banner, který zrovna není vidět – každé místo tak střídá firmy
 * (přání Kose 2. 12. 2026) a varianty jednoho banneru se ukazují postupně při dalších kolech.
 * Spravuje se v administraci › Reklamní bannery; docs/BANNERY-MEZI-INZERATY.md.
 */
export function FeedBanner({ ad, pool, index }: { ad: GridAd; pool?: GridAd[]; index?: number }) {
  const list = pool?.length ? pool : [ad];
  const first = pool?.length && index != null ? index : 0;
  const start = (b: number) => Math.min(list[b].variant ?? 0, variantsOf(list[b]).length - 1);
  const [cur, setCur] = useState(() => ({ b: first, v: start(first) }));
  const [shown, setShown] = useState<{ b: number; v: number }[]>(() => [{ b: first, v: start(first) }]);
  const box = useRef<HTMLElement>(null);
  const banner = list[cur.b];
  const variants = variantsOf(banner);
  const external = !!banner.linkUrl && !banner.linkUrl.startsWith('/');

  // Zapsat, který banner je v tomto místě vidět – jen dokud je karta na obrazovce. Při přechodu na jiný banner
  // se zápis mění hned v intervalu (dvě místa si tak nevezmou stejný banner). Když se karta objeví na obrazovce
  // a stejnou firmu už ukazuje jiné viditelné místo, hned přejde na volnou firmu.
  const mine = useRef(banner.id);
  const visible = useRef(false);
  const swapTo = (j: number, from: { b: number; v: number }) => {
    const n = { b: j, v: Math.min(nextVariant.get(list[j].id) ?? start(j), variantsOf(list[j]).length - 1) };
    nextVariant.set(list[from.b].id, (from.v + 1) % variantsOf(list[from.b]).length); // tady se příště pokračuje dalším obrázkem
    if (visible.current) { release(mine.current); claim(list[j].id); }
    mine.current = list[j].id;
    setShown((s) => (s.some((x) => x.b === n.b && x.v === n.v) ? s : [...s, n]));
    setCur(n);
  };
  const curRef = useRef(cur);
  curRef.current = cur;
  useEffect(() => {
    const show = (on: boolean) => {
      if (on === visible.current) return;
      visible.current = on;
      if (!on) { release(mine.current); return; }
      if (onPage.has(mine.current) && list.length > 1) {
        const c = curRef.current;
        const j = nextFreeBanner(c.b, list.length, (i) => onPage.has(list[i].id));
        if (j >= 0) { claim(list[j].id); visible.current = false; swapTo(j, c); visible.current = true; return; }
      }
      claim(mine.current);
    };
    const io = box.current && 'IntersectionObserver' in window ? new IntersectionObserver(([e]) => show(e.isIntersecting)) : null;
    if (box.current && io) io.observe(box.current); else show(true);
    return () => { io?.disconnect(); if (visible.current) release(mine.current); visible.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Střídání (interval z administrace, výchozí 6 s) – jen když je karta vidět, karta prohlížeče je v popředí
  // a návštěvník nemá zapnuté „omezit pohyb“. Je-li volný banner (není na obrazovce), přejde na něj s jeho dalším obrázkem;
  // jinak se střídají obrázky (varianty) současného banneru.
  // Obrázky dalších variant a bannerů se načítají až při prvním ukázání.
  useEffect(() => {
    const canSwap = list.length > 1;
    if ((variants.length < 2 && !canSwap) || !(banner.rotateSeconds > 0) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => {
      if (!visible.current || document.hidden) return;
      const c = curRef.current;
      if (canSwap) {
        const j = nextFreeBanner(c.b, list.length, (i) => onPage.has(list[i].id));
        if (j >= 0) { swapTo(j, c); return; } // nový banner → efekt se spustí znovu
      }
      if (variants.length < 2) return;
      const n = { b: c.b, v: (c.v + 1) % variants.length };
      setShown((s) => (s.some((x) => x.b === n.b && x.v === n.v) ? s : [...s, n]));
      setCur(n);
    }, banner.rotateSeconds * 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur.b, list.length]);

  const vid = variants[cur.v]?.id ?? null;
  const cls = 'group flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface';
  const inner = (
    <>
      <div className="relative aspect-[2/1] overflow-hidden bg-surface-2">
        {shown.map((x) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={`${x.b}-${x.v}`} {...feedBannerImg(variantsOf(list[x.b])[x.v].imageUrl)} alt="" loading="lazy" decoding="async" aria-hidden
            className={`absolute inset-0 size-full object-cover transition-[opacity,transform] duration-700 group-hover:scale-[1.02] ${x.b === cur.b && x.v === cur.v ? 'opacity-100' : 'opacity-0'}`} />
        ))}
      </div>
      <div className="flex flex-1 items-center gap-2 px-3 py-2.5">
        {/* obchodní sdělení musí být rozpoznatelné – štítek je vždy vidět */}
        <span className="shrink-0 rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted">Reklama</span>
        <span className="min-w-0 flex-1 truncate text-[14.5px] text-ink-2">{banner.alt}</span>
        {external && <ExternalLink className="size-4 shrink-0 text-muted" aria-label="otevře se v novém okně" />}
      </div>
    </>
  );
  return (
    <aside ref={box} className="col-span-2" aria-label="Reklama" data-feed-banner={banner.id}>
      {banner.linkUrl ? (
        <a href={banner.linkUrl} onClick={() => track(banner.id, vid)}
          // viditelná odezva na dotyk / kliknutí (pravidlo: každé tlačítko hned reaguje)
          className={`${cls} transition-[box-shadow,opacity,transform] hover:shadow-card active:scale-[0.99] active:opacity-90`}
          {...(external ? { target: '_blank', rel: 'sponsored noopener' } : { target: undefined, rel: undefined })}>{inner}</a>
      ) : <div className={cls}>{inner}</div>}
    </aside>
  );
}
