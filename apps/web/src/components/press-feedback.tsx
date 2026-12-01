'use client';
import { useEffect } from 'react';

/**
 * Viditelná odezva tlačítek na celém webu (docs/MOBIL-CITELNOST.md).
 *
 * Když po kliknutí na tlačítko (nebo odeslání formuláře) web zavolá API (`/api/…`), tlačítko dostane
 * `data-busy` – ukáže točící se kolečko a nejde znovu zmáčknout, dokud odpověď nedorazí. Po úspěchu na chvíli
 * `data-done` (fajfka). Díky tomu nikdo neklikne „Poslat ověřovací e-mail“ pětkrát, protože neví, jestli to prošlo.
 *
 * Funguje automaticky pro všechna tlačítka (i v administraci a průvodci vložením inzerátu), bez úprav jednotlivých
 * komponent: pamatuje si poslední stisknuté tlačítko a přiřadí k němu požadavky na API, které začnou hned po stisku.
 */
const PRESS_WINDOW_MS = 1500; // požadavek, který začne do 1,5 s po stisku, patří k tomuto tlačítku
const MIN_BUSY_MS = 350; // aby bylo kolečko vidět i u rychlé odpovědi
const DONE_MS = 1600;

type Press = { el: HTMLElement; at: number };
const PATCHED = Symbol.for('dej.pressFeedback');

function pressable(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  return target.closest<HTMLElement>('button, a.btn, [role="button"], input[type="submit"]');
}

function isApi(input: RequestInfo | URL): boolean {
  try {
    const u = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.href);
    return u.origin === location.origin && u.pathname.startsWith('/api/');
  } catch { return false; }
}

export function PressFeedback() {
  useEffect(() => {
    const w = window as typeof window & { [PATCHED]?: boolean };
    if (w[PATCHED]) return;
    w[PATCHED] = true;

    let last: Press | null = null;
    const pending = new WeakMap<HTMLElement, { count: number; since: number; failed: boolean }>();

    // Zachytávací fáze: rozběhne se dřív než onClick komponenty, takže zablokuje i druhé kliknutí na zaneprázdněné tlačítko.
    const onClick = (e: MouseEvent) => {
      const el = pressable(e.target);
      if (!el) return;
      if (el.hasAttribute('data-busy')) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      last = { el, at: performance.now() };
    };
    const onSubmit = (e: SubmitEvent) => {
      const el = (e.submitter as HTMLElement | null) ?? (e.target as HTMLFormElement).querySelector<HTMLElement>('button:not([type="button"]), input[type="submit"]');
      if (!el) return;
      if (el.hasAttribute('data-busy')) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      last = { el, at: performance.now() };
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('submit', onSubmit, true);

    const start = (el: HTMLElement) => {
      const s = pending.get(el) ?? { count: 0, since: performance.now(), failed: false };
      if (s.count === 0) { s.since = performance.now(); s.failed = false; }
      s.count++;
      pending.set(el, s);
      el.removeAttribute('data-done');
      el.setAttribute('data-busy', '');
      el.setAttribute('aria-busy', 'true');
    };
    const end = (el: HTMLElement, ok: boolean) => {
      const s = pending.get(el);
      if (!s) return;
      if (!ok) s.failed = true;
      if (--s.count > 0) return;
      const wait = Math.max(0, MIN_BUSY_MS - (performance.now() - s.since));
      setTimeout(() => {
        if ((pending.get(el)?.count ?? 0) > 0) return;
        el.removeAttribute('data-busy');
        el.removeAttribute('aria-busy');
        if (!s.failed && el.isConnected) {
          el.setAttribute('data-done', '');
          setTimeout(() => el.removeAttribute('data-done'), DONE_MS);
        }
      }, wait);
    };

    const original = window.fetch;
    window.fetch = function patched(input: RequestInfo | URL, init?: RequestInit) {
      const press = last;
      const el = press && performance.now() - press.at < PRESS_WINDOW_MS && press.el.isConnected && isApi(input) ? press.el : null;
      if (!el) return original.call(this, input, init);
      start(el);
      return original.call(this, input, init).then(
        (r) => { end(el, r.ok); return r; },
        (err) => { end(el, false); throw err; },
      );
    };

    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('submit', onSubmit, true);
      window.fetch = original;
      w[PATCHED] = false;
    };
  }, []);
  return null;
}
