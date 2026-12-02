'use client';
import { ChevronLeft, ChevronRight, Expand } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { Lightbox } from './lightbox';
import { galleryImg, thumbImg } from '@/lib/img';

export function Gallery({ images, title }: { images: { url: string; thumbUrl: string; width?: number | null }[]; title: string }) {
  const [i, setI] = useState(0);
  const [full, setFull] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const n = images.length;
  const go = useCallback((d: number) => setI((x) => (x + d + n) % n), [n]);
  if (!n) return <div className="grid aspect-[4/3] place-items-center rounded-3xl bg-surface-2 text-muted">Bez fotografií</div>;

  const swipe = {
    onTouchStart: (e: React.TouchEvent) => { touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; swiped.current = false; },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = touch.current; touch.current = null;
      if (!s) return;
      const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { swiped.current = true; go(dx < 0 ? 1 : -1); }
    },
  };
  const open = () => { if (!swiped.current) setFull(true); swiped.current = false; };
  const arrow = 'absolute top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-surface/90 shadow-card';

  return (
    <div>
      <div className="relative -mx-4 overflow-hidden bg-surface-2 sm:mx-0 sm:rounded-3xl" {...swipe}>
        {/* Fotka otevírá galerii přímo na stránce – nikdy ne soubor v novém okně (docs/GALERIE-FOTEK.md). */}
        <button type="button" onClick={open} className="block w-full cursor-zoom-in" aria-label={`Zobrazit fotky přes celou obrazovku (${n})`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img {...galleryImg(images[i].url, images[i].width)} fetchPriority={i === 0 ? 'high' : undefined} alt={`${title} – fotka ${i + 1} z ${n}`} draggable={false} className="aspect-[4/3] w-full select-none object-cover [-webkit-touch-callout:none]" />
        </button>
        {n > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Předchozí fotka" className={`left-3 ${arrow}`}><ChevronLeft className="size-5" /></button>
            <button type="button" onClick={() => go(1)} aria-label="Další fotka" className={`right-3 ${arrow}`}><ChevronRight className="size-5" /></button>
          </>
        )}
        <button type="button" onClick={() => setFull(true)} className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-ink/70 px-3 py-1.5 text-sm font-medium text-white backdrop-blur" aria-label={`Zobrazit fotky přes celou obrazovku, fotka ${i + 1} z ${n}`}><Expand className="size-4" />{i + 1} / {n}</button>
      </div>
      {n > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto scrollbar-none">
          {images.map((im, j) => (
            <button type="button" key={im.url} onClick={() => setI(j)} aria-label={`Fotka ${j + 1}`} aria-current={j === i ? 'true' : undefined} className={`shrink-0 overflow-hidden rounded-xl border-2 transition ${j === i ? 'border-brand' : 'border-transparent opacity-70 hover:opacity-100'}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...thumbImg(im.thumbUrl, 112)} alt="" draggable={false} className="h-16 w-20 select-none object-cover [-webkit-touch-callout:none] sm:h-20 sm:w-28" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      {full && <Lightbox images={images} index={i} onIndex={setI} onClose={() => setFull(false)} title={title} />}
    </div>
  );
}
