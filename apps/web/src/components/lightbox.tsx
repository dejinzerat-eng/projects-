'use client';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export type LightboxImage = { url: string; alt?: string };

/** Značka v historii prohlížeče – podle ní poznáme „náš“ záznam (tlačítko Zpět galerii zavře). */
const HISTORY_KEY = 'dejLightbox';

/**
 * Fotky přes celou obrazovku přímo na stránce (žádný odkaz na soubor, žádné nové okno).
 * Listování šipkami / swipem / klávesami ←→, zavření křížkem, Esc, swipem dolů nebo tlačítkem Zpět.
 * Viz docs/GALERIE-FOTEK.md.
 */
export function Lightbox({ images, index, onIndex, onClose, title }: {
  images: LightboxImage[]; index: number; onIndex: (i: number) => void; onClose: () => void; title?: string;
}) {
  const n = images.length;
  const [mounted, setMounted] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const inHistory = useRef(false);
  const go = useCallback((d: number) => { if (n > 1) onIndex((index + d + n) % n); }, [index, n, onIndex]);

  // Otevření = nový záznam v historii, takže tlačítko/gesto Zpět galerii jen zavře a zůstane se na inzerátu.
  useEffect(() => {
    setMounted(true);
    if (!window.history.state?.[HISTORY_KEY]) window.history.pushState({ [HISTORY_KEY]: true }, '');
    inHistory.current = true;
    const onPop = () => { inHistory.current = false; onCloseRef.current(); };
    window.addEventListener('popstate', onPop);
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('popstate', onPop);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, []);

  useEffect(() => { if (mounted) closeRef.current?.focus({ preventScroll: true }); }, [mounted]);

  const close = useCallback(() => {
    // Zavíráme přes historii, aby v ní nezůstal prázdný záznam; popstate pak zavolá onClose.
    if (inHistory.current && window.history.state?.[HISTORY_KEY]) window.history.back();
    else { inHistory.current = false; onCloseRef.current(); }
  }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'Tab' && boxRef.current) {
        // Fokus zůstává uvnitř galerie.
        const f = [...boxRef.current.querySelectorAll<HTMLElement>('button')];
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [close, go]);

  // Předem načíst sousední fotky, aby listování neblikalo.
  useEffect(() => {
    if (n < 2) return;
    for (const d of [1, -1]) { const im = new Image(); im.src = images[(index + d + n) % n].url; }
  }, [images, index, n]);

  const start = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => { start.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = start.current; start.current = null;
    if (!s || e.touches.length > 0) return;
    const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
    else if (dy > 90 && dy > Math.abs(dx) * 1.5) close();
  };

  if (!mounted || !n) return null;
  const cur = images[Math.min(index, n - 1)];
  const btn = 'grid place-items-center rounded-full bg-black/55 text-white ring-1 ring-white/25 backdrop-blur transition hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-white';
  return createPortal(
    <div
      ref={boxRef}
      className="fixed inset-0 z-[90] flex select-none items-center justify-center bg-black"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
      role="dialog" aria-modal="true" aria-label={title ? `Fotky – ${title}` : 'Fotky'}
      onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={cur.url} src={cur.url} alt={cur.alt ?? (title ? `${title} – fotka ${index + 1} z ${n}` : `Fotka ${index + 1} z ${n}`)}
        draggable={false}
        className="max-h-full max-w-full object-contain [-webkit-touch-callout:none]"
      />
      {n > 1 && (
        <>
          <button type="button" onClick={() => go(-1)} aria-label="Předchozí fotka" className={`absolute left-3 top-1/2 size-11 -translate-y-1/2 ${btn}`}><ChevronLeft className="size-6" /></button>
          <button type="button" onClick={() => go(1)} aria-label="Další fotka" className={`absolute right-3 top-1/2 size-11 -translate-y-1/2 ${btn}`}><ChevronRight className="size-6" /></button>
        </>
      )}
      <button ref={closeRef} type="button" onClick={close} aria-label="Zavřít fotky" className={`absolute right-3 size-11 ${btn}`} style={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}><X className="size-6" /></button>
      {n > 1 && (
        <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 text-sm ring-1 ring-white/25 font-medium tabular-nums text-white" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 16px)' }} aria-live="polite">
          {index + 1} / {n}
        </div>
      )}
    </div>,
    document.body,
  );
}

/** Náhled fotky, který po kliknutí otevře galerii na stránce (místo odkazu na soubor). */
export function PhotoButton({ images, start = 0, className, children, label }: {
  images: LightboxImage[]; start?: number; className?: string; children: React.ReactNode; label?: string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <button type="button" className={`cursor-zoom-in ${className ?? ''}`} onClick={() => setOpen(start)} aria-label={label ?? 'Zobrazit fotku přes celou obrazovku'}>{children}</button>
      {open != null && <Lightbox images={images} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}
