'use client';
import { useEffect, useRef, useState } from 'react';
import type { SeasonEffect as Effect, SeasonEffectScope } from '@dej/shared';

/**
 * Jemná sváteční animace (sníh, konfety, srdíčka, listí) – docs/SVATECNI-VZHLED.md.
 * Kreslí se do jednoho plátna přes celou obrazovku, na které nejde kliknout. Vynechá se, když má návštěvník
 * v telefonu/počítači zapnuté „Omezit pohyb“, a stojí, když je karta prohlížeče na pozadí.
 * Kód animace se stáhne až po načtení stránky (nezdržuje první zobrazení).
 */
/** `scope` „hero“ = jen ve svátečním pásu na úvodní stránce, „all“ = přes celou obrazovku na všech stránkách. */
export function SeasonEffect({ effect, scope, onDark = false }: { effect: Effect; scope: SeasonEffectScope | 'hero'; onDark?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // Plátno se vloží až v prohlížeči a jen bez „Omezit pohyb“ (na serveru o nastavení návštěvníka nevíme)
  const [motionOk, setMotionOk] = useState(false);
  useEffect(() => { setMotionOk(!window.matchMedia('(prefers-reduced-motion: reduce)').matches); }, []);
  const on = motionOk && effect !== 'zadna' && (scope === 'hero' || scope === 'all');
  useEffect(() => {
    if (!on || !ref.current) return;
    let stop: (() => void) | undefined, cancelled = false;
    const start = () => import('./particles').then((m) => { if (!cancelled && ref.current) stop = m.runParticles(ref.current, effect, onDark); });
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const t = idle ? idle(start, { timeout: 2500 }) : window.setTimeout(start, 1200);
    return () => { cancelled = true; if (!idle) clearTimeout(t); stop?.(); };
  }, [on, effect, onDark]);
  if (!on) return null;
  return <canvas ref={ref} data-season-effect={effect} aria-hidden className={`pointer-events-none h-full w-full ${scope === 'hero' ? 'absolute inset-0 z-[-1]' : 'fixed inset-0 z-[35]'}`} />;
}
