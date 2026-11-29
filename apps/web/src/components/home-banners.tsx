'use client';
import { useEffect, useRef, useState } from 'react';

export interface BannerImage { id: string | null; imageUrl: string }
export interface Banner { id: string; imageUrl: string; linkUrl: string | null; alt: string; rotateSeconds?: number; images?: BannerImage[] }

/** Kliknutí započítáme na pozadí – odkaz vede rovnou na cíl, takže funguje i bez JavaScriptu. */
function track(id: string, variant: string | null) {
  try { navigator.sendBeacon?.(`/api/banners/${id}/click${variant ? `?v=${encodeURIComponent(variant)}` : ''}`); } catch { /* */ }
}

/** Délka plynulého prolnutí dvou variant (ms). */
const FADE_MS = 700;
/** Posun startu střídání mezi bannery vedle sebe, ať se nemění všechny naráz (ms). */
const STAGGER_MS = 2000;

/**
 * Jeden banner. Má-li víc variant (obrázků), při načtení stránky se ukáže náhodná a pak se po
 * `rotateSeconds` sekundách plynule prolínají dál v pořadí. Střídání se zastaví, když na banner
 * návštěvník najede myší / přejde klávesnicí, když banner není vidět nebo je karta na pozadí,
 * a nespustí se vůbec při „omezit pohyb“ v systému nebo při rotateSeconds = 0.
 */
function BannerSlot({ b, slot }: { b: Banner; slot: number }) {
  const variants = b.images?.length ? b.images : [{ id: null, imageUrl: b.imageUrl }];
  const n = variants.length;
  const [idx, setIdx] = useState(0);
  const idxRef = useRef(0);
  // Obrázky se načítají až když jsou na řadě (aktuální + následující), ne všechny naráz
  const [loaded, setLoaded] = useState<Set<number>>(() => new Set(n > 1 ? [0, 1] : [0]));
  const [fade, setFade] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const paused = useRef({ hover: false, hidden: false, offscreen: true });

  // Náhodná první varianta (každý návštěvník uvidí jinou) – bez prolnutí
  useEffect(() => {
    if (n < 2) return;
    const start = Math.floor(Math.random() * n);
    idxRef.current = start;
    setIdx(start);
    setLoaded(new Set([start, (start + 1) % n]));
  }, [n]);

  useEffect(() => {
    const seconds = b.rotateSeconds ?? 6;
    if (n < 2 || seconds <= 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = box.current;
    const p = paused.current;
    p.hidden = document.hidden;
    const onVis = () => { p.hidden = document.hidden; };
    document.addEventListener('visibilitychange', onVis);
    const io = el && 'IntersectionObserver' in window ? new IntersectionObserver(([e]) => { p.offscreen = !e.isIntersecting; }) : null;
    if (el && io) io.observe(el); else p.offscreen = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      if (!p.hover && !p.hidden && !p.offscreen) {
        const next = (idxRef.current + 1) % n;
        idxRef.current = next;
        setFade(true);
        setIdx(next);
        // Další variantu v pořadí načteme dopředu, ať je při příštím prolnutí připravená
        setLoaded((s) => (s.has((next + 1) % n) ? s : new Set(s).add((next + 1) % n)));
      }
      timer = setTimeout(tick, seconds * 1000);
    };
    timer = setTimeout(tick, seconds * 1000 + slot * STAGGER_MS);
    return () => { clearTimeout(timer); io?.disconnect(); document.removeEventListener('visibilitychange', onVis); };
  }, [n, b.rotateSeconds, slot]);

  const current = variants[idx] ?? variants[0];
  const external = !!b.linkUrl && !b.linkUrl.startsWith('/');
  const hold = (v: boolean) => () => { paused.current.hover = v; };
  const inner = (
    <>
      {variants.map((v, i) => (loaded.has(i) || i === idx) && (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={v.id ?? v.imageUrl} src={v.imageUrl} alt={i === idx ? b.alt : ''} aria-hidden={i === idx ? undefined : true}
          loading="lazy" decoding="async" style={{ transitionDuration: `${fade ? FADE_MS : 0}ms, 300ms` }}
          className={`absolute inset-0 size-full object-cover transition-[opacity,transform] group-hover:scale-[1.02] ${i === idx ? 'opacity-100' : 'opacity-0'}`} />
      ))}
      <span className="absolute left-2 top-2 rounded bg-surface/90 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">Reklama</span>
    </>
  );
  const cls = 'group relative block aspect-[2/1] overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface-2';
  const events = { onMouseEnter: hold(true), onMouseLeave: hold(false), onFocus: hold(true), onBlur: hold(false) };
  return (
    <div ref={box} data-variants={n} data-variant={idx}>
      {b.linkUrl ? (
        <a href={b.linkUrl} onClick={() => track(b.id, current.id)} className={cls} {...events} {...(external ? { target: '_blank', rel: 'sponsored noopener' } : {})}>{inner}</a>
      ) : <div className={cls} {...events}>{inner}</div>}
    </div>
  );
}

/**
 * Řada reklamních bannerů na úvodní stránce (nejvýše 3 vedle sebe, na mobilu pod sebou).
 * Spravuje se v administraci › Reklamní bannery; bez aktivních bannerů se nevykreslí nic.
 */
export function HomeBanners({ banners }: { banners: Banner[] }) {
  if (!banners.length) return null;
  return (
    <section className="container-x pt-12 sm:pt-16" aria-label="Reklama">
      <ul className="flex flex-col gap-3 sm:flex-row sm:justify-center sm:gap-4">
        {banners.map((b, i) => (
          <li key={b.id} className="sm:w-[calc((100%-2rem)/3)]"><BannerSlot b={b} slot={i} /></li>
        ))}
      </ul>
    </section>
  );
}
