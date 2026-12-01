'use client';
import { CONDITIONS, OFFER_TYPES, REGIONS, regionName } from '@dej/shared';
import { ChevronDown, Loader2, LocateFixed, MapPin, SlidersHorizontal, X } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { plural } from '@/lib/format';
import { currentPosition, nearestName, saveMyLocation } from '@/lib/my-location';
import type { Category, FilterDef } from '@/lib/types';
import { LocationInput } from './location-input';
import { useToast } from './toast';

const ADDED = [['', 'Kdykoli'], ['24h', '24 hodin'], ['7d', '7 dní'], ['30d', '30 dní']] as const;
const SELLERS = [['soukromy', 'Soukromí'], ['firma', 'Firmy']] as const;
/** Parametry, které nejsou filtr (nepočítají se do odznaku a „Vymazat“ je nemaže). */
const NOT_FILTERS = ['q', 'razeni', 'strana', 'chytre', 'rozpoznano', 'lng'];

/**
 * Panel filtrů. Mění parametry v URL → stránka se znovu vykreslí na serveru (sdílitelné a indexovatelné odkazy).
 * Počítač: sloupec vlevo se vším rozbaleným. Telefon: kompaktní spodní panel – každý filtr je jeden řádek
 * s vybranou hodnotou vpravo, po klepnutí se rozbalí (docs/FILTRY-MOBIL.md).
 */
export function Filters({ categories, filters, fixedCategory, total }: { categories: Category[]; filters: FilterDef[]; fixedCategory?: boolean; total?: number }) {
  const sp = useSearchParams()!;
  const router = useRouter();
  const path = usePathname()!;
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function go(url: string) { startTransition(() => router.push(url, { scroll: false })); }
  function set(updates: Record<string, string | undefined>) {
    const u = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(updates)) { if (v === undefined || v === '') u.delete(k); else u.set(k, v); }
    u.delete('strana'); u.delete('chytre'); u.delete('rozpoznano');
    go(`${path}?${u.toString()}`);
  }
  const get = (k: string) => sp.get(k) ?? '';
  const list = (k: string) => (sp.get(k) ?? '').split(',').filter(Boolean);
  const toggle = (k: string, v: string) => { const cur = new Set(list(k)); cur.has(v) ? cur.delete(v) : cur.add(v); set({ [k]: [...cur].join(',') }); };
  function clearAll() {
    const keep = new URLSearchParams();
    for (const k of ['q', 'razeni']) if (sp.get(k) && !(k === 'razeni' && sp.get(k) === 'distance')) keep.set(k, sp.get(k)!);
    const qs = keep.toString();
    go(`${path}${qs ? `?${qs}` : ''}`);
  }

  const cat = categories.find((c) => c.slug === get('kategorie'));
  const activeCount = [...sp.keys()].filter((k) => !NOT_FILTERS.includes(k) && !(fixedCategory && ['kategorie', 'pod'].includes(k))).length;

  // Zavřený telefonní panel nesmí pod sebou nechat posouvat stránku; Esc zavírá.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [open]);

  const catPicker = (
    <>
      <select className="input" aria-label="Kategorie" value={get('kategorie')} onChange={(e) => set({ kategorie: e.target.value, pod: undefined })}>
        <option value="">Všechny kategorie</option>
        {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
      </select>
      {cat && (
        <select className="input mt-2" aria-label="Podkategorie" value={get('pod')} onChange={(e) => set({ pod: e.target.value })}>
          <option value="">Všechny podkategorie</option>
          {cat.children.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
        </select>
      )}
    </>
  );
  const pricePicker = (
    <div className="flex items-center gap-2">
      <NumInput value={get('cena_od')} placeholder="od" onCommit={(v) => set({ cena_od: v })} />
      <span className="text-muted">–</span>
      <NumInput value={get('cena_do')} placeholder="do" onCommit={(v) => set({ cena_do: v })} />
    </div>
  );
  const conditionChips = <div className="flex flex-wrap gap-1.5">{CONDITIONS.map((c) => <Chip key={c.value} on={list('stav').includes(c.value)} onClick={() => toggle('stav', c.value)}>{c.label}</Chip>)}</div>;
  const offerChips = (after?: () => void) => <div className="flex flex-wrap gap-1.5">{OFFER_TYPES.map((c) => <Chip key={c.value} on={get('typ') === c.value} onClick={() => { set({ typ: get('typ') === c.value ? undefined : c.value }); after?.(); }}>{c.label}</Chip>)}</div>;
  const addedChips = (after?: () => void) => <div className="flex flex-wrap gap-1.5">{ADDED.map(([v, l]) => <Chip key={v} on={get('od') === v} onClick={() => { set({ od: v }); after?.(); }}>{l}</Chip>)}</div>;
  const sellerChips = (after?: () => void) => <div className="flex flex-wrap gap-1.5">{SELLERS.map(([v, l]) => <Chip key={v} on={get('prodejce') === v} onClick={() => { set({ prodejce: get('prodejce') === v ? undefined : v }); after?.(); }}>{l}</Chip>)}</div>;
  const verifiedBox = (cls: string) => (
    <label className={cls}>
      <input type="checkbox" className="size-5 accent-[var(--trust)]" checked={get('overeny') === '1'} onChange={(e) => set({ overeny: e.target.checked ? '1' : undefined })} />
      <span className="text-sm font-medium">Jen ověření prodejci</span>
    </label>
  );

  const desktop = (
    <div className="filters-compact space-y-4">
      {!fixedCategory && <Field label="Kategorie">{catPicker}</Field>}
      <Field label="Cena (Kč)">{pricePicker}</Field>
      <Field label="Lokalita"><LocationFilter get={get} set={set} /></Field>
      <Field label="Stav">{conditionChips}</Field>
      <Field label="Typ nabídky">{offerChips()}</Field>
      <Field label="Přidáno">{addedChips()}</Field>
      <Field label="Prodejce">{sellerChips()}</Field>
      {verifiedBox('flex cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5')}
      {filters.length > 0 && (
        <div className="space-y-4 border-t border-line pt-4">
          {filters.map((f) => <AttrFilter key={f.key} f={f} get={get} list={list} set={set} toggle={toggle} />)}
        </div>
      )}
    </div>
  );

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn btn-outline btn-sm lg:hidden">
        <SlidersHorizontal className="size-4" />Filtry{activeCount > 0 && <span className="rounded-full bg-brand px-1.5 text-xs text-white">{activeCount}</span>}
      </button>
      <aside className="hidden lg:block">{desktop}{activeCount > 0 && <button onClick={clearAll} className="btn btn-ghost btn-sm mt-4 w-full">Zrušit filtry</button>}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filtry">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <div className="filter-sheet animate-fade-up absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-3xl bg-paper shadow-2xl">
            <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-line" aria-hidden />
            <div className="flex shrink-0 items-center justify-between px-4 pb-1 pt-1.5">
              <h2 className="flex items-center gap-2 text-lg font-bold">Filtry{activeCount > 0 && <span className="rounded-full bg-brand px-2 text-sm font-semibold text-white">{activeCount}</span>}</h2>
              <button onClick={() => setOpen(false)} className="grid size-11 place-items-center rounded-full hover:bg-surface-2" aria-label="Zavřít"><X className="size-6" /></button>
            </div>
            <MobileFilterList
              rows={[
                !fixedCategory && { key: 'kategorie', label: 'Kategorie', value: cat ? (cat.children.find((s) => s.slug === get('pod'))?.name ?? cat.name) : '', empty: 'Všechny', body: () => catPicker },
                { key: 'cena', label: 'Cena', value: priceSummary(get('cena_od'), get('cena_do')), empty: 'Jakákoli', body: () => pricePicker },
                { key: 'lokalita', label: 'Lokalita', value: locationSummary(get), empty: 'Celá ČR', body: () => <LocationFilter get={get} set={set} /> },
                { key: 'stav', label: 'Stav', value: CONDITIONS.filter((c) => list('stav').includes(c.value)).map((c) => c.label).join(', '), empty: 'Nezáleží', body: () => conditionChips },
                { key: 'typ', label: 'Typ nabídky', value: OFFER_TYPES.find((c) => c.value === get('typ'))?.label ?? '', empty: 'Vše', body: (close) => offerChips(close) },
                { key: 'od', label: 'Přidáno', value: get('od') ? ADDED.find(([v]) => v === get('od'))?.[1] ?? '' : '', empty: 'Kdykoli', body: (close) => addedChips(close) },
                { key: 'prodejce', label: 'Prodejce', value: SELLERS.find(([v]) => v === get('prodejce'))?.[1] ?? '', empty: 'Všichni', body: (close) => sellerChips(close) },
                { key: 'overeny', inline: verifiedBox('flex min-h-[3.25rem] cursor-pointer items-center justify-between gap-3 py-2 [&>span]:order-first [&>span]:text-base [&>span]:font-semibold') },
                ...filters.map((f) => attrRow(f, get, list, set, toggle)),
              ]}
            />
            <div className="flex shrink-0 gap-2 border-t border-line px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
              {activeCount > 0 && <button onClick={clearAll} className="btn btn-outline shrink-0">Vymazat</button>}
              <button onClick={() => setOpen(false)} className="btn btn-dark min-w-0 flex-1" aria-busy={pending || undefined}>
                {pending ? <><Loader2 className="size-5 animate-spin" />Hledám…</> : total == null ? 'Zobrazit výsledky' : total === 0 ? 'Nic nenalezeno' : `Zobrazit ${plural(total, 'inzerát', 'inzeráty', 'inzerátů')}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

type Row = { key: string; label: string; value: string; empty: string; body: (close: () => void) => React.ReactNode } | { key: string; inline: React.ReactNode };

/** Telefon: seznam řádků „Název … vybraná hodnota ˅“. Rozbalený je vždy nejvýš jeden, ať panel zůstane krátký. */
function MobileFilterList({ rows }: { rows: (Row | false)[] }) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  return (
    <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto overscroll-contain px-4">
      {rows.filter((r): r is Row => !!r).map((r) => {
        if ('inline' in r) return <div key={r.key}>{r.inline}</div>;
        const isOpen = openKey === r.key;
        return (
          <div key={r.key} className="filter-row">
            <button type="button" onClick={() => setOpenKey(isOpen ? null : r.key)} aria-expanded={isOpen} className="flex min-h-[3.25rem] w-full items-center gap-3 py-2 text-left">
              <span className="shrink-0 text-base font-semibold">{r.label}</span>
              <span className={`min-w-0 flex-1 truncate text-right text-[15px] ${r.value ? 'font-semibold text-brand-ink' : 'text-muted'}`}>{r.value || r.empty}</span>
              <ChevronDown className={`size-5 shrink-0 text-muted transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            {isOpen && <div className="animate-fade-up pb-4">{r.body(() => setTimeout(() => setOpenKey(null), 150))}</div>}
          </div>
        );
      })}
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className={`chip ${on ? 'chip-active' : ''}`} aria-pressed={on}>{children}</button>;
}

const fmt = (v: string) => new Intl.NumberFormat('cs-CZ').format(Number(v));
function priceSummary(from: string, to: string) {
  if (from && to) return `${fmt(from)} – ${fmt(to)} Kč`;
  if (from) return `od ${fmt(from)} Kč`;
  if (to) return `do ${fmt(to)} Kč`;
  return '';
}
function locationSummary(get: (k: string) => string) {
  const r = get('okruh');
  const where = get('mesto') || (get('lat') && get('lng') ? 'Moje poloha' : '');
  if (where) return r && r !== '0' ? `${where} +${r} km` : where;
  return get('kraj') ? regionName(get('kraj')) : '';
}

/** Filtr podle kategorie (km, rok, značka…) jako řádek telefonního panelu. */
function attrRow(f: FilterDef, get: (k: string) => string, list: (k: string) => string[], set: (u: Record<string, string | undefined>) => void, toggle: (k: string, v: string) => void): Row {
  const k = `p_${f.key}`;
  if (f.type === 'boolean') return { key: k, inline: (
    <label className="flex min-h-[3.25rem] cursor-pointer items-center justify-between gap-3 py-2"><span className="text-base font-semibold">{f.label}</span><input type="checkbox" className="size-5 accent-[var(--brand)]" checked={get(k) === '1'} onChange={(e) => set({ [k]: e.target.checked ? '1' : undefined })} /></label>
  ) };
  let value = '';
  if (f.type === 'range') {
    const a = get(`${k}_od`), b = get(`${k}_do`), u = f.unit ? ` ${f.unit}` : '';
    value = a && b ? `${fmt(a)} – ${fmt(b)}${u}` : a ? `od ${fmt(a)}${u}` : b ? `do ${fmt(b)}${u}` : '';
  } else value = (f.options?.length ?? 0) > 8 ? get(k) : list(k).join(', ');
  return { key: k, label: f.label, value, empty: 'Nezáleží', body: () => <AttrFilter f={f} get={get} list={list} set={set} toggle={toggle} bare /> };
}

/** Obec (našeptávač ze všech obcí ČR) nebo poloha z prohlížeče + okruh v km; bez lokality výběr kraje. */
function LocationFilter({ get, set }: { get: (k: string) => string; set: (u: Record<string, string | undefined>) => void }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const city = get('mesto');
  const gps = !!get('lat') && !!get('lng');
  const radius = get('okruh') || '0';

  async function locate() {
    setBusy(true);
    try {
      const pos = await currentPosition();
      set({ lat: String(pos.lat), lng: String(pos.lng), okruh: get('okruh') || '20', mesto: undefined, kraj: undefined });
      nearestName(pos.lat, pos.lng).then((name) => saveMyLocation({ name, ...pos, radius: 30, source: 'gps' }));
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }

  if (city || gps) return (
    <>
      <div className="flex h-10 items-center gap-2 rounded-xl border border-line bg-surface pl-3 pr-1">
        {gps ? <LocateFixed className="size-4 shrink-0 text-brand" /> : <MapPin className="size-4 shrink-0 text-muted" />}
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{gps ? 'Moje poloha' : city}</span>
        <button onClick={() => { setText(''); set({ mesto: undefined, lat: undefined, lng: undefined, okruh: undefined, razeni: get('razeni') === 'distance' ? undefined : get('razeni') || undefined }); }} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="Zrušit lokalitu"><X className="size-4" /></button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {(gps ? ['5', '10', '20', '50', '100'] : ['0', '10', '20', '50', '100']).map((r) => (
          <button key={r} onClick={() => set({ okruh: r === '0' ? undefined : r })} className={`chip h-7 text-[13px] ${radius === r ? 'chip-active' : ''}`} aria-pressed={radius === r}>{r === '0' ? 'jen obec' : `+${r} km`}</button>
        ))}
      </div>
    </>
  );
  return (
    <>
      <LocationInput value={text} onChange={setText} ariaLabel="Lokalita" onSelect={(o) => {
        setText('');
        set({ mesto: o.label, okruh: get('okruh') || '20', kraj: undefined, lat: undefined, lng: undefined });
        saveMyLocation({ name: o.name, label: o.label, lat: o.lat, lng: o.lng, radius: Number(get('okruh')) || 20, source: 'city' });
      }} />
      <button onClick={locate} disabled={busy} className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-brand-ink hover:underline disabled:opacity-60">
        {busy ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}Použít moji polohu
      </button>
      <select className="input mt-2" value={get('kraj')} onChange={(e) => set({ kraj: e.target.value })} aria-label="Kraj">
        <option value="">Všechny kraje</option>
        {REGIONS.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
      </select>
    </>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><div className="label mb-1 text-[13px]">{label}</div>{children}</div>;
}
const Field = Labeled;
function Bare({ children }: { label: string; children: React.ReactNode }) { return <div>{children}</div>; }

function NumInput({ value, placeholder, onCommit }: { value: string; placeholder: string; onCommit: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <input inputMode="numeric" className="input" value={v} placeholder={placeholder} aria-label={placeholder} onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} onBlur={() => v !== value && onCommit(v)} onKeyDown={(e) => e.key === 'Enter' && onCommit(v)} />;
}

function AttrFilter({ f, get, list, set, toggle, bare }: { f: FilterDef; get: (k: string) => string; list: (k: string) => string[]; set: (u: Record<string, string | undefined>) => void; toggle: (k: string, v: string) => void; bare?: boolean }) {
  const k = `p_${f.key}`;
  const Field = bare ? Bare : Labeled;
  if (f.type === 'range') return (
    <Field label={`${f.label}${f.unit ? ` (${f.unit})` : ''}`}>
      <div className="flex items-center gap-2">
        <NumInput value={get(`${k}_od`)} placeholder="od" onCommit={(v) => set({ [`${k}_od`]: v })} />
        <span className="text-muted">–</span>
        <NumInput value={get(`${k}_do`)} placeholder="do" onCommit={(v) => set({ [`${k}_do`]: v })} />
      </div>
    </Field>
  );
  if (f.type === 'boolean') return (
    <label className="flex cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 accent-[var(--brand)]" checked={get(k) === '1'} onChange={(e) => set({ [k]: e.target.checked ? '1' : undefined })} /><span className="text-[15px] font-medium">{f.label}</span></label>
  );
  if ((f.options?.length ?? 0) > 8) return (
    <Field label={f.label}>
      <select className="input" aria-label={f.label} value={get(k)} onChange={(e) => set({ [k]: e.target.value })}>
        <option value="">Nezáleží</option>
        {f.options!.map((o) => <option key={o}>{o}</option>)}
      </select>
    </Field>
  );
  return (
    <Field label={f.label}>
      <div className="flex flex-wrap gap-1.5">{f.options!.map((o) => <Chip key={o} on={list(k).includes(o)} onClick={() => toggle(k, o)}>{o}</Chip>)}</div>
    </Field>
  );
}
