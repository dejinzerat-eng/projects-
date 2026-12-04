'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import { useToast } from '../toast';

/** Provede akci, ukáže výsledek a obnoví data stránky. */
export function useAct() {
  const router = useRouter(); const toast = useToast();
  return async (fn: () => Promise<unknown>, ok = 'Uloženo') => {
    try { await fn(); toast(ok); router.refresh(); return true; } catch (e) { toast((e as Error).message, 'error'); return false; }
  };
}

/** Hotový důvod k výběru (např. MODERATION_REASONS z @dej/shared). */
export interface Preset { id: string; label: string; text: string }

interface Ask {
  title: string; label?: string; placeholder?: string; confirm?: string; danger?: boolean; required?: boolean; initial?: string; hint?: string;
  /** Nabídka hotových důvodů nad textovým polem; výběr vloží text do pole (jde upravit), „Vlastní text“ pole vyprázdní. */
  presets?: readonly Preset[];
  /** Předvybraný hotový důvod (id); má přednost před `initial`. */
  initialPreset?: string;
}

const CUSTOM = 'custom';

/**
 * Potvrzovací dialog s nepovinným důvodem (zamítnutí, blokace…). `ask()` vrátí text (i prázdný), nebo null při zrušení.
 * S `presets` nabídne nad polem výběr hotových důvodů (docs/DUVODY-ZAMITNUTI.md).
 */
export function useReasonDialog() {
  const [state, setState] = useState<(Ask & { value: string; preset: string }) | null>(null);
  const resolver = useRef<(v: string | null) => void>(undefined);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const ask = useCallback((o: Ask) => new Promise<string | null>((resolve) => {
    resolver.current = resolve;
    const pre = o.initialPreset ? o.presets?.find((p) => p.id === o.initialPreset) : undefined;
    const value = pre ? pre.text : (o.initial ?? '');
    setState({ required: false, ...o, value, preset: pre ? pre.id : o.presets && value ? CUSTOM : '' });
  }), []);
  /** Výběr z nabídky: hotový důvod vloží svůj text, „Vlastní text“ pole vyprázdní a přesune do něj kurzor. */
  const pick = (id: string) => {
    if (!state) return;
    const pre = state.presets?.find((p) => p.id === id);
    setState({ ...state, preset: id, value: pre ? pre.text : '' });
    if (id === CUSTOM) requestAnimationFrame(() => textRef.current?.focus());
  };
  const close = (v: string | null) => { resolver.current?.(v); setState(null); };
  const tooShort = !!state?.required && state.value.trim().length < 3;
  const dialog = state && (
    <div className="fixed inset-0 z-[70] grid place-items-end sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby="reason-t">
      <div className="absolute inset-0 bg-ink/40" onClick={() => close(null)} />
      <form className="animate-fade-up relative max-h-[92dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-3xl bg-surface p-6 sm:rounded-3xl" onSubmit={(e) => { e.preventDefault(); if (!tooShort) close(state.value.trim()); }}>
        <h2 id="reason-t" className="text-lg font-bold">{state.title}</h2>
        {state.hint && <p className="text-sm text-muted">{state.hint}</p>}
        {state.presets && (
          <div>
            <label className="label" htmlFor="reason-p">Vyberte důvod</label>
            <select id="reason-p" autoFocus className="input h-12 text-base" value={state.preset} onChange={(e) => pick(e.target.value)}>
              <option value="">– vyberte z nabídky –</option>
              {state.presets.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              <option value={CUSTOM}>✏️ Vlastní text…</option>
            </select>
          </div>
        )}
        <div>
          <label className="label" htmlFor="reason-v">{state.presets ? `${state.label ?? 'Důvod'} (můžete upravit)` : `${state.label ?? 'Důvod'}${state.required ? '' : ' (nepovinné)'}`}</label>
          <textarea ref={textRef} id="reason-v" autoFocus={!state.presets} rows={state.presets ? 4 : 3} className="input" placeholder={state.placeholder ?? (state.presets ? 'Vyberte důvod nahoře, nebo napište vlastní text.' : undefined)} value={state.value} onChange={(e) => setState({ ...state, value: e.target.value, preset: state.presets && e.target.value && !state.preset ? CUSTOM : state.preset })} maxLength={500} />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => close(null)} className="btn btn-ghost">Zrušit</button>
          <button disabled={tooShort} className={`btn ${state.danger ? 'btn-danger' : 'btn-dark'} disabled:opacity-50`}>{state.confirm ?? 'Potvrdit'}</button>
        </div>
      </form>
    </div>
  );
  return { ask, dialog };
}
