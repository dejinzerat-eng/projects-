'use client';
import { BANNER_SLOTS, canRotate, type RotationState, slotDelay, startRotation, stepRotation } from '@dej/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { homeBannerImg } from '@/lib/img';

export interface BannerImage { id: string | null; imageUrl: string }
export interface Banner { id: string; imageUrl: string; linkUrl: string | null; alt: string; rotateSeconds?: number; images?: BannerImage[] }

/** Kliknutí započítáme na pozadí – odkaz vede rovnou na cíl, takže funguje i bez JavaScriptu. */
export function track(id: string, variant: string | null) {
  try { navigator.sendBeacon?.(`/api/banners/${id}/click${variant ? `?v=${encodeURIComponent(variant)}` : ''}`); } catch { /* */ }
}

/** Délka plynulého prolnutí (ms). */
const FADE_MS = 700;
/** Posun startu střídání mezi místy vedle sebe, ať se nemění všechna naráz (ms). */
const STAGGER_MS = 2000;
/** Kolik už ukázaných obrázků místo drží v DOM (kvůli prolnutí a rychlému návratu). */
const KEEP_LAYERS = 4;

const variantsOf = (b: Banner): BannerImage[] => (b.images?.length ? b.images : [{ id: null, imageUrl: b.imageUrl }]);
const layerKey = (b: Banner, v: number) => `${b.id}|${v}`;
const randomInt = (n: number) => Math.floor(Math.random() * n);

/** Obrázek načteme dopředu, ať prolnutí neukáže prázdné místo (při chybě či pomalé síti po 3 s pokračujeme). */
function preload(url: string) {
  return new Promise<void>((done) => {
    const img = new Image();
    const t = setTimeout(done, 3000);
    img.onload = img.onerror = () => { clearTimeout(t); done(); };
    // stejná velikost, jakou pak vybere <img> se srcset (jinak by se banner stahoval dvakrát)
    const r = homeBannerImg(url);
    if (r.srcSet && r.sizes) { img.sizes = r.sizes; img.srcset = r.srcSet; }
    img.src = r.src;
  });
}

/**
 * Řada reklamních bannerů na úvodní stránce: 3 místa vedle sebe (na mobilu pod sebou).
 * - Banner s více variantami je v místě postupně projde (plynulé prolnutí, interval z administrace).
 * - Je-li aktivních bannerů víc než 3, místa si je předávají: když místo ukáže všechny varianty
 *   svého banneru, vezme si první čekající (logika v @dej/shared/banner-rotation).
 * - Při načtení: náhodný začátek pořadí bannerů a náhodná první varianta.
 * - Střídání se zastaví při najetí myší / fokusu (to místo), mimo obrazovku, na kartě na pozadí;
 *   při „omezit pohyb“ se nestřídá vůbec.
 * Spravuje se v administraci › Reklamní bannery; bez aktivních bannerů se nevykreslí nic.
 */
export function HomeBanners({ banners }: { banners: Banner[] }) {
  const rot = banners.map((b) => ({ variants: variantsOf(b).length, rotateSeconds: b.rotateSeconds ?? 6 }));
  const rotRef = useRef(rot);
  rotRef.current = rot;
  const [state, setState] = useState<RotationState>(() => startRotation(rot));
  const stateRef = useRef(state);
  stateRef.current = state;
  // Obrázky, které už místo ukázalo (zůstávají v DOM kvůli prolnutí); klíč banner|varianta
  const [layers, setLayers] = useState<string[][]>(() => state.slots.map((s) => [layerKey(banners[s.banner], s.variant)]));
  const [fade, setFade] = useState(false);
  const section = useRef<HTMLElement>(null);
  const paused = useRef({ hover: [] as boolean[], hidden: false, offscreen: true });
  const sig = banners.map((b) => `${b.id}:${variantsOf(b).length}:${b.rotateSeconds}`).join(',');

  // Náhodný začátek (každý návštěvník uvidí jiné bannery a varianty) – bez prolnutí
  useEffect(() => {
    const r = rotRef.current;
    const s = startRotation(r, randomInt(r.length), (i) => randomInt(r[i].variants));
    stateRef.current = s;
    setState(s);
    setLayers(s.slots.map((x) => [layerKey(banners[x.banner], x.variant)]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const advance = useCallback(async (slot: number) => {
    const r = rotRef.current;
    const next = stepRotation(stateRef.current, slot, r, (i) => randomInt(r[i].variants));
    if (next === stateRef.current) return;
    const s = next.slots[slot];
    const b = banners[s.banner];
    await preload(variantsOf(b)[s.variant].imageUrl);
    // 1) nový obrázek do DOM (zatím průhledný), 2) v dalším snímku ho zviditelníme → plynulé prolnutí
    const key = layerKey(b, s.variant);
    setLayers((ls) => ls.map((l, i) => (i === slot && !l.includes(key) ? [...l, key].slice(-KEEP_LAYERS) : l)));
    requestAnimationFrame(() => requestAnimationFrame(() => {
      // mezitím se mohlo změnit jiné místo – krok počítáme znovu nad aktuálním stavem
      const fresh = stepRotation(stateRef.current, slot, r, () => s.variant);
      stateRef.current = fresh;
      setFade(true);
      setState(fresh);
      const k2 = layerKey(banners[fresh.slots[slot].banner], fresh.slots[slot].variant);
      if (k2 !== key) setLayers((ls) => ls.map((l, i) => (i === slot && !l.includes(k2) ? [...l, k2].slice(-KEEP_LAYERS) : l)));
    }));
  }, [banners]);

  useEffect(() => {
    if (!canRotate(stateRef.current, rotRef.current) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const p = paused.current;
    p.hidden = document.hidden;
    const onVis = () => { p.hidden = document.hidden; };
    document.addEventListener('visibilitychange', onVis);
    const io = section.current && 'IntersectionObserver' in window ? new IntersectionObserver(([e]) => { p.offscreen = !e.isIntersecting; }) : null;
    if (section.current && io) io.observe(section.current); else p.offscreen = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const slots = stateRef.current.slots.length;
    for (let slot = 0; slot < slots; slot++) {
      const tick = () => {
        if (!p.hover[slot] && !p.hidden && !p.offscreen) void advance(slot);
        timers[slot] = setTimeout(tick, slotDelay(stateRef.current, slot, rotRef.current) * 1000);
      };
      timers[slot] = setTimeout(tick, slotDelay(stateRef.current, slot, rotRef.current) * 1000 + slot * STAGGER_MS);
    }
    return () => { timers.forEach(clearTimeout); io?.disconnect(); document.removeEventListener('visibilitychange', onVis); };
  }, [sig, advance]);

  if (!banners.length) return null;
  return (
    <section ref={section} className="container-x pt-12 sm:pt-16" aria-label="Reklama">
      <ul className="flex flex-col gap-3 sm:flex-row sm:justify-center sm:gap-4">
        {state.slots.slice(0, BANNER_SLOTS).map((s, slot) => {
          const b = banners[s.banner];
          const current = variantsOf(b)[s.variant] ?? variantsOf(b)[0];
          const currentKey = layerKey(b, s.variant);
          const external = !!b.linkUrl && !b.linkUrl.startsWith('/');
          const hold = (v: boolean) => () => { paused.current.hover[slot] = v; };
          const events = { onMouseEnter: hold(true), onMouseLeave: hold(false), onFocus: hold(true), onBlur: hold(false) };
          const keys = layers[slot]?.includes(currentKey) ? layers[slot] : [...(layers[slot] ?? []), currentKey];
          const inner = (
            <>
              {keys.map((k) => {
                const [id, v] = k.split('|');
                const lb = banners.find((x) => x.id === id);
                const img = lb && variantsOf(lb)[Number(v)];
                if (!img) return null;
                const on = k === currentKey;
                return (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={k} {...homeBannerImg(img.imageUrl)} alt={on ? b.alt : ''} aria-hidden={on ? undefined : true} loading="lazy" decoding="async"
                    style={{ transitionDuration: `${fade ? FADE_MS : 0}ms, 300ms` }}
                    className={`absolute inset-0 size-full object-cover transition-[opacity,transform] group-hover:scale-[1.02] ${on ? 'opacity-100' : 'opacity-0'}`} />
                );
              })}
              <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-[3px] bg-surface/85 px-1 py-[2px] text-[7px] font-semibold uppercase leading-none tracking-wide text-muted">Reklama</span>
            </>
          );
          const cls = 'group relative block aspect-[2/1] overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface-2';
          return (
            <li key={slot} className="sm:w-[calc((100%-2rem)/3)]" data-slot={slot} data-banner={b.id} data-variant={s.variant}>
              {b.linkUrl ? (
                <a href={b.linkUrl} onClick={() => track(b.id, current.id)} className={cls} {...events} {...(external ? { target: '_blank', rel: 'sponsored noopener' } : { target: undefined, rel: undefined })}>{inner}</a>
              ) : <div className={cls} {...events}>{inner}</div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
