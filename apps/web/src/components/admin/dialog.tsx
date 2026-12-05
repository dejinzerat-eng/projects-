'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import { Check } from 'lucide-react';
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
  /** Seznam hotových důvodů nad textovým polem; klepnutí vybere jeden a vloží jeho text do pole (jde upravit). */
  presets?: readonly Preset[];
  /** Předvybraný hotový důvod (id); má přednost před `initial`. */
  initialPreset?: string;
  /** Jen potvrzení bez textového pole (např. hromadné schválení). */
  noText?: boolean;
}

/**
 * Potvrzovací dialog s nepovinným důvodem (zamítnutí, blokace…). `ask()` vrátí text (i prázdný), nebo null při zrušení.
 * S `presets` ukáže nad polem viditelný seznam hotových důvodů k výběru jedním klepnutím (docs/DUVODY-ZAMITNUTI.md).
 */
export function useReasonDialog() {
  const [state, setState] = useState<(Ask & { value: string; preset: string }) | null>(null);
  const resolver = useRef<(v: string | null) => void>(undefined);
  const ask = useCallback((o: Ask) => new Promise<string | null>((resolve) => {
    resolver.current = resolve;
    const pre = o.initialPreset ? o.presets?.find((p) => p.id === o.initialPreset) : undefined;
    setState({ required: false, ...o, value: pre ? pre.text : (o.initial ?? ''), preset: pre?.id ?? '' });
  }), []);
  /** Klepnutí na důvod: vybere ho a vloží jeho text do pole; druhé klepnutí na vybraný důvod výběr zruší a pole vyprázdní. */
  const pick = (p: Preset) => {
    if (!state) return;
    const off = state.preset === p.id;
    setState({ ...state, preset: off ? '' : p.id, value: off ? '' : p.text });
  };
  /** Předvybraný důvod posune v seznamu do viditelné části. */
  const listRef = useCallback((el: HTMLDivElement | null) => { el?.querySelector<HTMLElement>('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest' }); }, []);
  const close = (v: string | null) => { resolver.current?.(v); setState(null); };
  const tooShort = !!state?.required && state.value.trim().length < 3;
  const dialog = state && (
    <div className="fixed inset-0 z-[70] grid place-items-end sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby="reason-t">
      <div className="absolute inset-0 bg-ink/40" onClick={() => close(null)} />
      <form className="animate-fade-up relative max-h-[94dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-3xl bg-surface p-6 pb-0 sm:rounded-3xl" onSubmit={(e) => { e.preventDefault(); if (!tooShort) close(state.value.trim()); }}>
        <h2 id="reason-t" className="text-lg font-bold">{state.title}</h2>
        {state.hint && <p className="text-sm text-muted">{state.hint}</p>}
        {state.presets && (
          <div>
            <p className="label" id="reason-p">Vyberte důvod</p>
            <div ref={listRef} role="radiogroup" aria-labelledby="reason-p" className="max-h-[38dvh] space-y-1.5 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface-2 p-1.5 sm:max-h-72">
              {state.presets.map((p) => {
                const on = state.preset === p.id;
                return (
                  <button key={p.id} type="button" role="radio" aria-checked={on} onClick={() => pick(p)}
                    className={`flex min-h-12 w-full items-center gap-3 rounded-xl border px-3.5 py-2 text-left text-[15px] font-medium transition active:scale-[.99] ${on ? 'border-brand bg-brand-soft text-brand-ink' : 'border-transparent bg-surface text-ink hover:border-line'}`}>
                    <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-brand bg-brand text-white' : 'border-line'}`}>{on && <Check className="size-4" strokeWidth={3} />}</span>
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {!state.noText && (
        <div>
          <label className="label" htmlFor="reason-v">{state.presets ? `${state.label ?? 'Důvod'} (můžete upravit)` : `${state.label ?? 'Důvod'}${state.required ? '' : ' (nepovinné)'}`}</label>
          <textarea id="reason-v" autoFocus={!state.presets} rows={3} className="input" placeholder={state.placeholder ?? (state.presets ? 'Vyberte důvod nahoře, nebo sem napište vlastní.' : undefined)} value={state.value} onChange={(e) => setState({ ...state, value: e.target.value })} maxLength={500} />
        </div>
        )}
        <div className="sticky bottom-0 -mx-6 flex justify-end gap-2 border-t border-line bg-surface px-6 py-4">
          <button type="button" onClick={() => close(null)} className="btn btn-ghost">Zrušit</button>
          <button disabled={tooShort} className={`btn ${state.danger ? 'btn-danger' : 'btn-dark'} disabled:opacity-50`}>{state.confirm ?? 'Potvrdit'}</button>
        </div>
      </form>
    </div>
  );
  return { ask, dialog };
}
