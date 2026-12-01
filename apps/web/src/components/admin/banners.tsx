'use client';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ImagePlus, LayoutGrid, MousePointerClick, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { BANNER_SLOTS, DEFAULT_FEED_BANNER_EVERY, FEED_BANNER_CHOICES } from '@dej/shared';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { shrinkImage } from '@/lib/image';
import { useToast } from '../toast';
import { useAct } from './dialog';

export interface AdminBannerImage { id: string; imageUrl: string; position: number; clicks: number }
export interface AdminBanner { id: string; imageUrl: string; linkUrl: string | null; alt: string; active: boolean; position: number; clicks: number; rotateSeconds: number; images: AdminBannerImage[] }

/** Kolik míst pro bannery je na úvodní stránce vedle sebe; při víc aktivních bannerech se v nich střídají. */
const SHOWN = BANNER_SLOTS;
/** Nejvíc variant jednoho banneru (stejné číslo jako MAX_BANNER_IMAGES v API). */
const MAX_IMAGES = 10;
/** Volby střídání (stejné jako ROTATE_CHOICES v API); 0 = jen náhodná varianta při načtení stránky. */
const ROTATE: { v: number; label: string }[] = [
  { v: 4, label: 'každé 4 sekundy' }, { v: 6, label: 'každých 6 sekund (doporučeno)' }, { v: 8, label: 'každých 8 sekund' },
  { v: 10, label: 'každých 10 sekund' }, { v: 15, label: 'každých 15 sekund' }, { v: 30, label: 'každých 30 sekund' },
  { v: 0, label: 'nestřídat – jen náhodně při načtení stránky' },
];
const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';
/** 1 varianta, 2–4 varianty, 5+ variant */
const variants = (n: number) => `${n} ${n === 1 ? 'varianta' : n < 5 ? 'varianty' : 'variant'}`;

/** Náhledy vybraných souborů (adresy blob: se po změně uvolní) a jejich rozměry kvůli upozornění na jiný poměr než 2 : 1. */
function usePreviews(files: File[]) {
  const [items, setItems] = useState<{ url: string; w: number; h: number }[]>([]);
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setItems(urls.map((url) => ({ url, w: 0, h: 0 })));
    urls.forEach((url, i) => {
      const img = new Image();
      img.onload = () => setItems((prev) => prev.map((p, j) => (j === i && p.url === url ? { ...p, w: img.naturalWidth, h: img.naturalHeight } : p)));
      img.src = url;
    });
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);
  return items;
}

/** Upozornění, když obrázek nemá poměr 2 : 1 (na webu se ořízne na střed) nebo je menší než 1200 × 600. */
function sizeHint(w: number, h: number) {
  if (!w || !h) return null;
  if (Math.abs(w / h - 2) > 0.05) return `${w} × ${h} px – jiný poměr než 2 : 1, okraje se oříznou`;
  if (w < 1200) return `${w} × ${h} px – menší než 1200 × 600, může být neostrý`;
  return null;
}

async function form(fields: Record<string, string | number | boolean | null | undefined>, file?: File | null) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== null) f.set(k, String(v));
  if (file) f.set('file', await shrinkImage(file, 2400));
  return f;
}

function FilePick({ id, onPick, label, multiple }: { id: string; onPick: (f: File[]) => void; label: string; multiple?: boolean }) {
  return (
    <label htmlFor={id} className="btn btn-outline btn-sm cursor-pointer">
      <ImagePlus className="size-4" />{label}
      <input id={id} type="file" multiple={multiple} accept={ACCEPT} className="sr-only"
        onChange={(e) => { onPick(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
    </label>
  );
}

function RotateSelect({ id, value, onChange }: { id: string; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <label className="label text-xs" htmlFor={id}>Střídání variant</label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {ROTATE.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
      </select>
    </div>
  );
}

const feedLabel = (n: number) => (n === 0 ? 'Vypnuto – bannery jen nahoře na úvodní stránce'
  : `Za každým ${n}. inzerátem${n === DEFAULT_FEED_BANNER_EVERY ? ' (doporučeno)' : ''}`);

/** Bannery mezi inzeráty: jak často se banner vloží do mřížky inzerátů (úvodní stránka, kategorie, hledání). */
function FeedSetting({ every, active }: { every: number; active: number }) {
  const act = useAct();
  const [value, setValue] = useState(every);
  useEffect(() => setValue(every), [every]);
  return (
    // Odezvu tlačítka (točící se kolečko při ukládání, fajfka po uložení) přidává web sám – viz docs/MOBIL-CITELNOST.md
    <form className="card grid gap-3 p-4 sm:p-5" onSubmit={async (e) => {
      e.preventDefault();
      await act(() => call('/admin/banners/feed', 'PUT', { feedBannerEvery: value }), value ? `Banner mezi inzeráty za každým ${value}. inzerátem` : 'Bannery mezi inzeráty vypnuty');
    }}>
      <h2 className="flex items-center gap-2 font-bold"><LayoutGrid className="size-5 text-brand" />Bannery mezi inzeráty</h2>
      <p className="text-sm text-muted">
        Aktivní bannery se ukazují i <strong className="text-ink-2">po jednom mezi inzeráty</strong> – na úvodní stránce, v kategoriích a ve výsledcích hledání.
        Banner má šířku dvou karet inzerátu a pod obrázkem štítek „Reklama“ s popisem banneru. Bannery se berou postupně, dva stejné nejsou za sebou.
        {active === 0 && <> Teď není žádný banner aktivní, takže se mezi inzeráty nic neukáže.</>}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[260px] flex-1 sm:max-w-sm">
          <label className="label text-xs" htmlFor="feed-every">Jak často</label>
          <select id="feed-every" className="input h-12 text-base" value={value} onChange={(e) => setValue(Number(e.target.value))}>
            {FEED_BANNER_CHOICES.map((n) => <option key={n} value={n}>{feedLabel(n)}</option>)}
          </select>
        </div>
        <button className="btn btn-dark h-12 px-5 text-base">Uložit</button>
      </div>
    </form>
  );
}

/** Správa reklamních bannerů: nastavení bannerů mezi inzeráty, přidání, varianty, úprava, zapnutí/vypnutí, pořadí, smazání. */
export function BannersEditor({ rows, feedEvery }: { rows: AdminBanner[]; feedEvery: number }) {
  const act = useAct();
  const active = rows.filter((r) => r.active).length;
  return (
    <div className="space-y-4">
      <FeedSetting every={feedEvery} active={active} />
      {active > SHOWN && (
        <p className="card border-brand/30 bg-brand-soft/40 p-4 text-sm text-ink-2">
          Aktivních bannerů je <strong>{active}</strong>, ale na úvodní stránce jsou jen {SHOWN} místa – bannery se v nich proto
          <strong> střídají</strong>: každé místo po ukázání banneru (všech jeho variant) vezme další čekající v pořadí podle šipek.
          Návštěvník začíná na náhodném místě pořadí, takže se na řadu dostanou všechny.
        </p>
      )}
      <NewBanner />
      {rows.length === 0 ? (
        <p className="card p-6 text-center text-muted">Zatím tu není žádný banner. Dokud nepřidáte aktivní banner, řada bannerů se na úvodní stránce nezobrazuje.</p>
      ) : rows.map((b, i) => (
        <BannerRow key={b.id} b={b} rotating={active > SHOWN}
          up={i > 0 ? () => act(() => call(`/admin/banners/${b.id}/move`, 'POST', { direction: 'up' }), 'Pořadí změněno') : undefined}
          down={i < rows.length - 1 ? () => act(() => call(`/admin/banners/${b.id}/move`, 'POST', { direction: 'down' }), 'Pořadí změněno') : undefined}
        />
      ))}
    </div>
  );
}

function NewBanner() {
  const act = useAct();
  const [files, setFiles] = useState<File[]>([]);
  const [alt, setAlt] = useState('');
  const [link, setLink] = useState('');
  const [active, setActive] = useState(true);
  const [rotate, setRotate] = useState(6);
  const [busy, setBusy] = useState<string | null>(null);
  const previews = usePreviews(files);
  const add = (picked: File[]) => setFiles((f) => [...f, ...picked].slice(0, MAX_IMAGES));
  return (
    <form className="card grid gap-4 p-4 sm:grid-cols-[260px_1fr] sm:p-5" onSubmit={async (e) => {
      e.preventDefault();
      if (!files.length) return;
      setBusy(`Nahrávám 1/${files.length}…`);
      const ok = await act(async () => {
        // První obrázek založí banner, další se nahrají po jednom jako varianty (limit velikosti jednoho požadavku)
        const b = await call<{ id: string }>('/admin/banners', 'POST', await form({ alt, linkUrl: link, active, rotateSeconds: rotate }, files[0]));
        for (let i = 1; i < files.length; i++) {
          setBusy(`Nahrávám ${i + 1}/${files.length}…`);
          await call(`/admin/banners/${b.id}/images`, 'POST', await form({}, files[i]));
        }
      }, files.length > 1 ? `Banner přidán (${variants(files.length)})` : 'Banner přidán');
      setBusy(null);
      if (ok) { setFiles([]); setAlt(''); setLink(''); setActive(true); setRotate(6); }
    }}>
      <div>
        {previews.length ? (
          <ul className="grid grid-cols-2 gap-2">
            {previews.map((p, i) => (
              <li key={p.url} className={i === 0 && previews.length === 1 ? 'col-span-2' : ''}>
                <div className="relative aspect-[2/1] overflow-hidden rounded-lg border border-line bg-surface-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="" className="size-full object-cover" />
                  <span className="absolute left-1 top-1 rounded bg-surface/90 px-1 text-[10px] font-semibold">{i + 1}</span>
                  <button type="button" onClick={() => setFiles((f) => f.filter((_, j) => j !== i))} className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-surface/90 text-ink-2" aria-label={`Odebrat variantu ${i + 1}`}><X className="size-3.5" /></button>
                </div>
                {sizeHint(p.w, p.h) && <p className="mt-0.5 text-[11px] leading-tight text-top">{sizeHint(p.w, p.h)}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <div className="grid aspect-[2/1] place-items-center rounded-xl border border-dashed border-line bg-surface-2">
            <span className="px-3 text-center text-xs text-muted">Náhled banneru 1200 × 600 px</span>
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {files.length < MAX_IMAGES && <FilePick id="nb-file" multiple onPick={add} label={files.length ? 'Přidat další variantu' : 'Vybrat obrázky'} />}
          <span className="text-xs text-muted">{files.length ? `${files.length} z ${MAX_IMAGES}` : `můžete vybrat víc obrázků najednou (max. ${MAX_IMAGES})`}</span>
        </div>
      </div>
      <div className="grid content-start gap-3">
        <h2 className="font-bold">Nový banner</h2>
        <div><label className="label text-xs" htmlFor="nb-alt">Popis obrázku</label><input id="nb-alt" required minLength={2} maxLength={160} className="input" placeholder="např. Jarní výprodej nábytku – sleva 30 %" value={alt} onChange={(e) => setAlt(e.target.value)} /></div>
        <div><label className="label text-xs" htmlFor="nb-link">Odkaz (kam banner vede)</label><input id="nb-link" className="input" inputMode="url" placeholder="https://www.firma.cz/akce" value={link} onChange={(e) => setLink(e.target.value)} /></div>
        {files.length > 1 && <RotateSelect id="nb-rotate" value={rotate} onChange={setRotate} />}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--brand)]" checked={active} onChange={(e) => setActive(e.target.checked)} />Zobrazit hned</label>
          <button className="btn btn-dark" disabled={!files.length || !!busy}><Plus className="size-4" />{busy ?? 'Přidat banner'}</button>
        </div>
      </div>
    </form>
  );
}

function BannerRow({ b, rotating, up, down }: { b: AdminBanner; rotating: boolean; up?: () => void; down?: () => void }) {
  const act = useAct();
  const toast = useToast();
  const [alt, setAlt] = useState(b.alt);
  const [link, setLink] = useState(b.linkUrl ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const dirty = alt !== b.alt || link !== (b.linkUrl ?? '');
  const save = async (fields: Record<string, string | number | boolean>) => act(async () => call(`/admin/banners/${b.id}`, 'PUT', await form(fields)));
  const images = b.images.length ? b.images : [{ id: '', imageUrl: b.imageUrl, position: 0, clicks: b.clicks }];
  const free = MAX_IMAGES - images.length;
  const addVariants = async (picked: File[]) => {
    if (!picked.length) return;
    const list = picked.slice(0, free);
    if (picked.length > free) toast(`Banner může mít nejvýše ${MAX_IMAGES} variant – nahraji jen ${list.length}.`, 'error');
    if (!list.length) return;
    await act(async () => {
      for (let i = 0; i < list.length; i++) {
        setBusy(`Nahrávám ${i + 1}/${list.length}…`);
        await call(`/admin/banners/${b.id}/images`, 'POST', await form({}, list[i]));
      }
    }, list.length > 1 ? `Nahráno: ${variants(list.length)}` : 'Varianta přidána');
    setBusy(null);
  };
  return (
    <div className="card grid gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {b.active ? <span className="badge bg-brand-soft text-brand-ink">{rotating ? 'Na webu – střídá se' : 'Na webu'}</span> : <span className="badge bg-surface-2 text-muted">Vypnutý</span>}
        <span className="inline-flex items-center gap-1 text-muted"><MousePointerClick className="size-4" />{b.clicks} kliknutí</span>
        <span className="text-muted">· {variants(images.length)}</span>
        <span className="ml-auto flex gap-1">
          <button type="button" onClick={up} disabled={!up} className="btn btn-ghost btn-sm px-2" aria-label="Posunout banner výš (na webu dřív / víc vlevo)"><ArrowUp className="size-4" /></button>
          <button type="button" onClick={down} disabled={!down} className="btn btn-ghost btn-sm px-2" aria-label="Posunout banner níž (na webu později / víc vpravo)"><ArrowDown className="size-4" /></button>
          <button type="button" onClick={() => confirm('Smazat celý banner včetně všech obrázků?') && act(() => call(`/admin/banners/${b.id}`, 'DELETE'), 'Banner smazán')} className="btn btn-ghost btn-sm px-2 text-danger" aria-label="Smazat banner"><Trash2 className="size-4" /></button>
        </span>
      </div>

      {/* Varianty: na webu se střídají v tomto pořadí (první při načtení je náhodná) */}
      <ul className={`grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 ${b.active ? '' : 'opacity-60'}`} aria-label="Varianty banneru">
        {images.map((img, i) => (
          <Variant key={`${img.id}-${img.imageUrl}`} bannerId={b.id} img={img} n={i + 1} total={images.length} />
        ))}
        {free > 0 && (
          <li>
            <label htmlFor={`bv-add-${b.id}`} className={`grid aspect-[2/1] cursor-pointer place-items-center rounded-lg border border-dashed border-line bg-surface-2 text-center text-xs text-muted hover:border-brand hover:text-brand-ink ${busy ? 'pointer-events-none' : ''}`}>
              <span className="grid justify-items-center gap-1 px-2"><Plus className="size-5" />{busy ?? 'Přidat variantu'}</span>
              <input id={`bv-add-${b.id}`} type="file" multiple accept={ACCEPT} className="sr-only" disabled={!!busy} onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void addVariants(f); }} />
            </label>
          </li>
        )}
      </ul>

      <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); await save({ alt, linkUrl: link }); }}>
        <div><label className="label text-xs" htmlFor={`ba-${b.id}`}>Popis obrázku</label><input id={`ba-${b.id}`} required minLength={2} maxLength={160} className="input" value={alt} onChange={(e) => setAlt(e.target.value)} /></div>
        <div><label className="label text-xs" htmlFor={`bl-${b.id}`}>Odkaz</label><input id={`bl-${b.id}`} className="input" inputMode="url" placeholder="bez odkazu" value={link} onChange={(e) => setLink(e.target.value)} /></div>
        {images.length > 1 && <RotateSelect id={`br-${b.id}`} value={b.rotateSeconds} onChange={(v) => save({ rotateSeconds: v })} />}
        <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--brand)]" checked={b.active} onChange={(e) => save({ active: e.target.checked })} />Aktivní (zobrazovat na webu)</label>
          <button className="btn btn-dark btn-sm" disabled={!dirty}>Uložit</button>
        </div>
      </form>
    </div>
  );
}

/** Jedna varianta: náhled, počet kliknutí, posun v pořadí, výměna obrázku, smazání. */
function Variant({ bannerId, img, n, total }: { bannerId: string; img: AdminBannerImage; n: number; total: number }) {
  const act = useAct();
  const base = `/admin/banners/${bannerId}/images/${img.id}`;
  const move = (direction: 'up' | 'down') => act(() => call(`${base}/move`, 'POST', { direction }), 'Pořadí variant změněno');
  return (
    <li>
      <div className="relative aspect-[2/1] overflow-hidden rounded-lg border border-line bg-surface-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img.imageUrl} alt="" className="size-full object-cover" />
        <span className="absolute left-1 top-1 rounded bg-surface/90 px-1 text-[10px] font-semibold">{n}</span>
      </div>
      <div className="mt-1 flex items-center gap-0.5">
        <span className="mr-auto inline-flex items-center gap-1 text-xs text-muted" title="Kliknutí na tuto variantu"><MousePointerClick className="size-3.5" />{img.clicks}</span>
        {total > 1 && <>
          <button type="button" disabled={n === 1} onClick={() => move('up')} className="btn btn-ghost btn-sm px-1.5" aria-label={`Varianta ${n} dřív`}><ArrowLeft className="size-3.5" /></button>
          <button type="button" disabled={n === total} onClick={() => move('down')} className="btn btn-ghost btn-sm px-1.5" aria-label={`Varianta ${n} později`}><ArrowRight className="size-3.5" /></button>
        </>}
        <label htmlFor={`bv-${img.id}`} className="btn btn-ghost btn-sm cursor-pointer px-1.5" title="Vyměnit obrázek">
          <RefreshCw className="size-3.5" /><span className="sr-only">Vyměnit obrázek varianty {n}</span>
          <input id={`bv-${img.id}`} type="file" accept={ACCEPT} className="sr-only" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (f) await act(async () => call(base, 'PUT', await form({}, f)), 'Obrázek vyměněn');
          }} />
        </label>
        {total > 1 && <button type="button" onClick={() => confirm(`Smazat variantu ${n}?`) && act(() => call(base, 'DELETE'), 'Varianta smazána')} className="btn btn-ghost btn-sm px-1.5 text-danger" aria-label={`Smazat variantu ${n}`}><Trash2 className="size-3.5" /></button>}
      </div>
    </li>
  );
}
