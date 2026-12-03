'use client';
import { CalendarDays, Eye, Palette, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { czDate, easterWindow, SEASONS, type ActiveSeason, type SeasonConfig, type SeasonEffect, type SeasonEffectScope, type SeasonId } from '@dej/shared';
import { call } from '@/lib/client';
import { Wordmark } from '../logo';
import { SeasonArt, SeasonIcon } from '../season/season-hero';
import { setSeasonPreview } from '../season/preview-bar';
import { useAct } from './dialog';

export interface SeasonState { config: SeasonConfig; active: ActiveSeason | null; upcoming: { id: SeasonId; from: string; to: string }[] }

const EFFECT_LABEL: Record<SeasonEffect, string> = { snih: 'Padající sníh', konfety: 'Konfety', srdicka: 'Srdíčka', listi: 'Padající listí', zadna: 'Bez animace' };
const SCOPE_LABEL: Record<SeasonEffectScope, string> = { off: 'Nikde', home: 'V úvodu na úvodní stránce (doporučeno)', all: 'Přes celou obrazovku na celém webu' };
const label = (id: SeasonId) => SEASONS.find((s) => s.id === id)!.label;

const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Den a měsíc dvěma výběry (ne psaním): na telefonu má číselná klávesnice místo tečky čárku a datum nešlo zadat
 * (Kos 2. 12. 2026). Výběr nedovolí neplatné datum – u kratšího měsíce se den sám zkrátí. Hodnota „MM-DD“.
 */
function MonthDayPicker({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (md: string) => void }) {
  const mo = Number(value.slice(0, 2)) || 1;
  const d = Number(value.slice(3)) || 1;
  const set = (m: number, day: number) => onChange(`${pad(m)}-${pad(Math.min(day, DAYS_IN[m - 1]))}`);
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="grid grid-cols-[5.5rem_1fr] gap-2">
        <select id={`${id}-den`} aria-label={`${label} – den`} className="input" value={d} onChange={(e) => set(mo, Number(e.target.value))}>
          {Array.from({ length: DAYS_IN[mo - 1] }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}.</option>)}
        </select>
        <select id={`${id}-mesic`} aria-label={`${label} – měsíc`} className="input" value={mo} onChange={(e) => set(Number(e.target.value), d)}>
          {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
      </div>
    </fieldset>
  );
}

function preview(id: SeasonId | 'zadny') { setSeasonPreview(id); window.location.href = '/'; }

/** Malý náhled tématu – používá stejné barvy, světlo, přání a ilustrace jako web (data-season-preview v globals.css). */
function ThemeMini({ id, greeting, logo }: { id: SeasonId; greeting: string; logo: boolean }) {
  return (
    <div data-season-preview={id} className="overflow-hidden rounded-xl border border-line bg-paper" aria-hidden>
      <div className="relative flex h-12 items-center gap-2 bg-surface px-3">
        <Wordmark className={logo ? 'h-10 w-auto' : 'h-[18px] w-auto'} season={logo ? id : null} />
        <span className="ml-auto inline-flex h-7 items-center rounded-lg bg-brand px-2.5 text-[12px] font-semibold text-white">+ Přidat inzerát</span>
        <div className="season-line" />
      </div>
      <div className="season-hero border-t-0 px-3 pb-4 pt-3 text-center">
        <SeasonArt id={id} compact />
        {greeting ? <p className="season-greeting mx-auto mb-1 flex max-w-[calc(100%-4rem)] items-center justify-center gap-1.5 text-[12px] font-semibold"><SeasonIcon id={id} className="size-4" /><span className="truncate">{greeting}</span></p> : <p className="h-2" />}
        <p className="hero-title text-[15px] font-bold">Co hledáte?</p>
        <div className="mx-auto mt-1.5 flex h-8 max-w-[260px] items-center justify-end rounded-lg border border-line bg-white p-1"><span className="h-6 w-12 rounded-md bg-brand" /></div>
      </div>
    </div>
  );
}

/** Administrace › Motiv: sváteční témata, ruční zapnutí nebo automaticky podle kalendáře, náhled jen pro sebe. */
export function SeasonEditor({ initial }: { initial: SeasonState }) {
  const act = useAct();
  const [cfg, setCfg] = useState<SeasonConfig>(initial.config);
  const year = new Date().getFullYear();
  const setTheme = (id: SeasonId, patch: Partial<SeasonConfig['themes'][SeasonId]>) => setCfg({ ...cfg, themes: { ...cfg.themes, [id]: { ...cfg.themes[id], ...patch } } });
  const a = initial.active;

  return (
    <form className="space-y-4 pb-24" onSubmit={async (e) => {
      e.preventDefault();
      await act(() => call('/admin/season', 'PUT', { seasonTheme: cfg }), 'Motiv uložen. Na webu se projeví do 2 minut.');
    }}>
      <section className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="flex-1">
          <h2 className="flex items-center gap-2 font-bold"><Sparkles className="size-5 text-brand" />Teď se na webu zobrazuje</h2>
          <p className="mt-1 text-[15px]">
            {a && a.source !== 'preview' ? <><strong>{label(a.id)}</strong>{a.source === 'auto' && a.until ? ` – automaticky do ${czDate(a.until)}` : ' – zapnuto ručně'}</> : <strong>Běžný vzhled (bez svátku)</strong>}
          </p>
          {initial.upcoming.length > 0 && cfg.mode === 'auto' && (
            <p className="mt-1 text-sm text-muted">Další v kalendáři: {initial.upcoming.filter((u) => u.id !== a?.id).slice(0, 3).map((u) => `${label(u.id)} od ${czDate(u.from)}`).join(' · ')}</p>
          )}
        </div>
        <button type="button" onClick={() => preview('zadny')} className="btn btn-outline"><Eye className="size-4" />Náhled bez svátku</button>
      </section>

      <section className="card space-y-3 p-4 sm:p-5">
        <h2 className="flex items-center gap-2 font-bold"><Palette className="size-5 text-brand" />Kdy se sváteční vzhled zapne</h2>
        <div className="grid gap-2 sm:grid-cols-3">
          {([['off', 'Vypnuto', 'Web vypadá jako vždy.'], ['auto', 'Automaticky podle kalendáře', 'Každé téma se samo zapne a vypne v nastaveném období.'], ['manual', 'Ručně jedno téma', 'Zvolené téma platí, dokud ho nevypnete.']] as const).map(([v, t, d]) => (
            <label key={v} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 ${cfg.mode === v ? 'border-brand bg-brand-soft' : 'border-line'}`}>
              <input type="radio" name="mode" className="mt-0.5 size-5" checked={cfg.mode === v} onChange={() => setCfg({ ...cfg, mode: v })} />
              <span><span className="block font-semibold">{t}</span><span className="block text-sm text-muted">{d}</span></span>
            </label>
          ))}
        </div>
        {cfg.mode === 'manual' && (
          <div className="max-w-sm">
            <label className="label" htmlFor="season-manual">Téma</label>
            <select id="season-manual" className="input h-12 text-base" value={cfg.manual} onChange={(e) => setCfg({ ...cfg, manual: e.target.value as SeasonId })}>
              {SEASONS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
        )}
        <div className="max-w-sm">
          <label className="label" htmlFor="season-scope">Kde je animace (sníh, konfety…)</label>
          <select id="season-scope" className="input h-12 text-base" value={cfg.effects} onChange={(e) => setCfg({ ...cfg, effects: e.target.value as SeasonEffectScope })}>
            {(Object.keys(SCOPE_LABEL) as SeasonEffectScope[]).map((k) => <option key={k} value={k}>{SCOPE_LABEL[k]}</option>)}
          </select>
          <p className="mt-1 text-sm text-muted">Návštěvníci, kteří mají v telefonu zapnuté „Omezit pohyb“, animaci nevidí nikdy.</p>
        </div>
      </section>

      <h2 className="pt-2 text-xl font-bold">Témata</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        {SEASONS.map((s) => {
          const t = cfg.themes[s.id];
          const easter = [easterWindow(year), easterWindow(year + 1)];
          return (
            <section key={s.id} className="card min-w-0 space-y-3 p-4 sm:p-5" aria-labelledby={`season-${s.id}`}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <h3 id={`season-${s.id}`} className="text-lg font-bold">{s.label}</h3>
                  <p className="text-sm text-muted">{s.description}</p>
                </div>
                {a?.id === s.id && a.source !== 'preview' && <span className="badge shrink-0 bg-brand-soft text-brand-ink">Zobrazuje se</span>}
              </div>
              <ThemeMini id={s.id} greeting={t.greeting} logo={t.logo} />
              <label className="flex items-center gap-3">
                <input type="checkbox" className="size-5" checked={t.auto} onChange={(e) => setTheme(s.id, { auto: e.target.checked })} />
                <span className="font-medium">Zapínat automaticky podle kalendáře</span>
              </label>
              <label className="flex items-center gap-3">
                <input type="checkbox" className="size-5" checked={t.logo} onChange={(e) => setTheme(s.id, { logo: e.target.checked })} />
                <span className="font-medium">Sváteční logo <span className="font-normal text-muted">(ilustrované logo místo běžného)</span></span>
              </label>
              <label className="flex items-center gap-3">
                <input type="checkbox" className="size-5" checked={t.scene} onChange={(e) => setTheme(s.id, { scene: e.target.checked })} />
                <span className="font-medium">Obrázek dole v rohu <span className="font-normal text-muted">(vpravo dole v patičce)</span></span>
              </label>
              {s.easter ? (
                <p className="flex items-start gap-2 text-sm text-muted"><CalendarDays className="mt-0.5 size-4 shrink-0" />Od Květné neděle do Velikonočního pondělí, termín se počítá sám: {year} {czDate(easter[0].from).slice(0, -5)} – {czDate(easter[0].to)}, {year + 1} {czDate(easter[1].from).slice(0, -5)} – {czDate(easter[1].to)}.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <MonthDayPicker id={`${s.id}-from`} label="Od" value={t.from} onChange={(md) => setTheme(s.id, { from: md })} />
                  <MonthDayPicker id={`${s.id}-to`} label="Do (včetně)" value={t.to} onChange={(md) => setTheme(s.id, { to: md })} />
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
                <div>
                  <label className="label" htmlFor={`${s.id}-effect`}>Animace</label>
                  <select id={`${s.id}-effect`} className="input" value={t.effect} onChange={(e) => setTheme(s.id, { effect: e.target.value as SeasonEffect })}>
                    {(Object.keys(EFFECT_LABEL) as SeasonEffect[]).map((k) => <option key={k} value={k}>{EFFECT_LABEL[k]}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={`${s.id}-greeting`}>Přání na úvodní stránce</label>
                  <input id={`${s.id}-greeting`} className="input" maxLength={140} placeholder="Prázdné = bez přání" value={t.greeting} onChange={(e) => setTheme(s.id, { greeting: e.target.value })} />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => preview(s.id)} className="btn btn-outline"><Eye className="size-4" />Náhled na webu (jen pro mě)</button>
                {!(cfg.mode === 'manual' && cfg.manual === s.id) && <button type="button" onClick={() => setCfg({ ...cfg, mode: 'manual', manual: s.id })} className="btn btn-ghost">Zapnout ručně</button>}
              </div>
            </section>
          );
        })}
      </div>

      <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 px-4 md:bottom-4">
        <div className="mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-line bg-surface p-2.5 pl-4 shadow-lg">
          <span className="min-w-0 flex-1 text-sm text-muted">Změny platí až po uložení.</span>
          <button className="btn btn-primary h-12 px-6 text-base">Uložit</button>
        </div>
      </div>
    </form>
  );
}
