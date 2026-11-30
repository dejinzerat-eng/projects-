'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { formatPrice } from '@dej/shared';
import { call } from '@/lib/client';
import { useToast } from '../toast';

// ——— typy (odpovědi API /admin/exports) ———
export interface ExportMeta {
  categories: { id: string; name: string; children: { id: string; name: string }[] }[];
  regions: { code: string; name: string; country: 'CZ' | 'SK' }[];
}
export interface ExportSettings {
  name: string; format: string; categoryIds: string[]; regions: string[]; businessOnly: boolean; withImagesOnly: boolean; includePartner: boolean; maxItems: number; active: boolean;
}
export interface ExportFeed extends ExportSettings {
  id: string; token: string; url: string; accessCount: number; lastAccessAt: string | null; lastItemCount: number | null; createdAt: string;
}
interface Preview {
  total: number; used: number; limited: boolean; withoutPrice: number; xml: string;
  items: { id: string; title: string; price: number | null; currency: string; category: string; city: string; images: number; params: number; seller: string; url: string }[];
}

export const EXPORT_FORMAT_LABEL: Record<string, string> = {
  dejinzerat: 'DEJINZERAT XML (pro partnery a vlastní zpracování)',
  google: 'Google Nákupy / Merchant Center (RSS)',
  heureka: 'Heureka / Zboží.cz',
};
const FORMAT_HINT: Record<string, string> = {
  dejinzerat: 'Všechny údaje včetně místa, typu nabídky a parametrů. Stejný formát, jaký doporučujeme partnerům pro import.',
  google: 'Čte ho Google Merchant Center, katalog Meta (Facebook, Instagram) i většina srovnávačů. Inzeráty bez ceny se vynechají.',
  heureka: 'Formát srovnávačů Heureka a Zboží.cz (zboží jako bazarové). Inzeráty bez ceny se vynechají.',
};

export const EMPTY_EXPORT: ExportSettings = { name: '', format: 'dejinzerat', categoryIds: [], regions: [], businessOnly: false, withImagesOnly: true, includePartner: false, maxItems: 5000, active: true };

/** 1 inzerát, 2–4 inzeráty, 5+ inzerátů */
export const listingsWord = (n: number) => `${n.toLocaleString('cs-CZ')} ${n === 1 ? 'inzerát' : n >= 2 && n <= 4 ? 'inzeráty' : 'inzerátů'}`;

const pick = (f: ExportSettings): ExportSettings => ({
  name: f.name, format: f.format, categoryIds: f.categoryIds, regions: f.regions, businessOnly: f.businessOnly,
  withImagesOnly: f.withImagesOnly, includePartner: f.includePartner, maxItems: f.maxItems, active: f.active,
});

export function CopyUrl({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* prohlížeč nedovolil – adresa je vidět v poli */ }
  };
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <input className="input min-w-0 flex-1 font-mono text-sm" readOnly value={url} aria-label="Adresa feedu" onFocus={(e) => e.currentTarget.select()} />
      <div className="flex gap-2">
        <button type="button" className="btn btn-outline" onClick={copy}>{done ? <Check className="size-4" /> : <Copy className="size-4" />}{done ? 'Zkopírováno' : 'Kopírovat'}</button>
        <a className="btn btn-outline" href={url} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" />Otevřít</a>
      </div>
    </div>
  );
}

/** Výběr kategorií: zaškrtnutím hlavní kategorie se vezmou všechny její podkategorie. */
function CategoryPicker({ value, set, meta }: { value: string[]; set: (v: string[]) => void; meta: ExportMeta }) {
  const sel = new Set(value);
  const toggle = (id: string, on: boolean, clear: string[] = []) => {
    const next = new Set(sel);
    for (const c of clear) next.delete(c);
    if (on) next.add(id); else next.delete(id);
    set([...next]);
  };
  return (
    <div className="space-y-2">
      <div className="text-sm text-muted">{value.length ? `Vybráno: ${value.length}` : 'Nic nevybráno = všechny kategorie.'}{value.length > 0 && <> · <button type="button" className="underline" onClick={() => set([])}>Zrušit výběr</button></>}</div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {meta.categories.map((p) => {
          const whole = sel.has(p.id);
          const some = p.children.filter((c) => sel.has(c.id)).length;
          return (
            <li key={p.id} className="rounded-lg border border-line">
              <details>
                <summary className="flex cursor-pointer items-center gap-3 p-3">
                  <input type="checkbox" className="size-5" checked={whole} aria-label={`Celá kategorie ${p.name}`}
                    onClick={(e) => e.stopPropagation()} onChange={(e) => toggle(p.id, e.target.checked, p.children.map((c) => c.id))} />
                  <span className="min-w-0 flex-1 font-medium">{p.name}</span>
                  <span className="text-xs text-muted">{whole ? 'celá' : some ? `${some} z ${p.children.length}` : `${p.children.length} podkategorií`}</span>
                </summary>
                <ul className="space-y-1 border-t border-line p-3">
                  {p.children.map((c) => (
                    <li key={c.id}>
                      <label className="flex items-center gap-3 text-sm">
                        <input type="checkbox" className="size-4" disabled={whole} checked={whole || sel.has(c.id)} onChange={(e) => toggle(c.id, e.target.checked)} />
                        {c.name}
                      </label>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RegionPicker({ value, set, meta }: { value: string[]; set: (v: string[]) => void; meta: ExportMeta }) {
  const sel = new Set(value);
  return (
    <div className="space-y-2">
      <div className="text-sm text-muted">{value.length ? `Vybráno: ${value.length}` : 'Nic nevybráno = celá ČR i SR.'}{value.length > 0 && <> · <button type="button" className="underline" onClick={() => set([])}>Zrušit výběr</button></>}</div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Kraje">
        {meta.regions.map((r) => {
          const on = sel.has(r.code);
          return <button key={r.code} type="button" aria-pressed={on} className={`chip ${on ? 'chip-active' : ''}`} onClick={() => set(on ? value.filter((x) => x !== r.code) : [...value, r.code])}>{r.name}</button>;
        })}
      </div>
    </div>
  );
}

function PreviewView({ p, format }: { p: Preview; format: string }) {
  return (
    <div className="space-y-3">
      <p className="font-medium">
        Feed bude mít {listingsWord(p.used)}
        {p.limited && <span className="font-normal text-muted"> (vybraným odpovídá {p.total.toLocaleString('cs-CZ')}, berou se nejnovější)</span>}.
      </p>
      {p.withoutPrice > 0 && <p className="text-sm text-muted">{listingsWord(p.withoutPrice)} bez ceny se do formátu {format === 'google' ? 'Google' : 'Heureka'} nedá (cenu vyžaduje).</p>}
      {p.items.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted"><th className="py-1 pr-3 font-medium">Inzerát</th><th className="py-1 pr-3 font-medium">Kategorie</th><th className="py-1 pr-3 font-medium">Cena</th><th className="py-1 pr-3 font-medium">Místo</th><th className="py-1 font-medium">Fotky / parametry</th></tr></thead>
            <tbody className="divide-y divide-line">
              {p.items.map((i) => (
                <tr key={i.id}>
                  <td className="py-1.5 pr-3"><a href={i.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{i.title}</a>{i.seller === 'firma' && <span className="ml-1 text-xs text-muted">(firma)</span>}</td>
                  <td className="py-1.5 pr-3 text-muted">{i.category}</td>
                  <td className="whitespace-nowrap py-1.5 pr-3 tabular-nums">{i.price !== null ? formatPrice(i.price, false, i.currency) : 'dohodou'}</td>
                  <td className="py-1.5 pr-3">{i.city}</td>
                  <td className="py-1.5 tabular-nums">{i.images} / {i.params}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {p.used > p.items.length && <p className="mt-1 text-xs text-muted">Ukázka prvních {p.items.length} (nejnovější).</p>}
        </div>
      )}
      <details>
        <summary className="cursor-pointer text-sm font-medium">Ukázka XML (první 2 položky)</summary>
        <pre className="mt-2 max-h-96 overflow-auto rounded-lg bg-surface-2 p-3 text-xs leading-relaxed">{p.xml}</pre>
      </details>
    </div>
  );
}

/** Formulář exportu – založení i úprava (s náhledem, co feed bude obsahovat). */
export function ExportEditor({ meta, feed }: { meta: ExportMeta; feed?: ExportFeed }) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState<ExportSettings>(feed ? pick(feed) : EMPTY_EXPORT);
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const set = (patch: Partial<ExportSettings>) => { setV({ ...v, ...patch }); setPreview(null); };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(null); }
  };
  const loadPreview = () => run('preview', async () => setPreview(await call<Preview>('/admin/exports/preview', 'POST', v)));
  const save = () => run('save', async () => {
    if (feed) {
      await call(`/admin/exports/${feed.id}`, 'PATCH', v);
      toast('Nastavení uloženo');
      router.refresh();
    } else {
      const r = await call<ExportFeed>('/admin/exports', 'POST', v);
      toast('Export založen');
      router.push(`/admin/xml-export/${r.id}`);
    }
  });
  const newKey = () => feed && confirm('Vygenerovat novou adresu feedu?\n\nStará adresa přestane fungovat (nejpozději do 15 minut). Novou adresu pak pošlete všem, kdo feed stahují.')
    && run('token', async () => { await call(`/admin/exports/${feed.id}/token`, 'POST'); toast('Nová adresa vygenerována'); router.refresh(); });
  const remove = () => feed && confirm(`Smazat export „${feed.name}“? Jeho adresa přestane fungovat.`)
    && run('delete', async () => { await call(`/admin/exports/${feed.id}`, 'DELETE'); toast('Export smazán'); router.push('/admin/xml-export'); router.refresh(); });

  return (
    <div className="space-y-6">
      {feed && (
        <section className="card space-y-3 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold">Adresa feedu</h2>
            {!feed.active && <span className="badge bg-surface-2">Vypnuto – adresa nic nevrací</span>}
          </div>
          <CopyUrl url={feed.url} />
          <p className="text-sm text-muted">
            Tuto adresu pošlete partnerovi nebo ji vložte do Google Merchant Center, Heureky či jiného srovnávače. Adresa obsahuje přístupový klíč – kdo ji zná, feed stáhne.
            Feed se obnovuje automaticky (nejpozději po 15 minutách).
          </p>
          <p className="text-sm">
            {feed.accessCount ? <>Staženo {feed.accessCount.toLocaleString('cs-CZ')}×, naposledy {new Date(feed.lastAccessAt!).toLocaleString('cs-CZ')}{feed.lastItemCount !== null && <> ({listingsWord(feed.lastItemCount)})</>}.</> : 'Zatím nikdo nestáhl.'}
          </p>
        </section>
      )}

      <section className="card space-y-4 p-5">
        <h2 className="text-lg font-bold">{feed ? 'Nastavení' : '1. Název a formát'}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="ex-name">Název exportu</label><input id="ex-name" className="input" value={v.name} maxLength={120} placeholder="Např. Google Nákupy – auta" onChange={(e) => set({ name: e.target.value })} /></div>
          <div>
            <label className="label" htmlFor="ex-format">Formát</label>
            <select id="ex-format" className="input" value={v.format} onChange={(e) => set({ format: e.target.value })}>{Object.entries(EXPORT_FORMAT_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <p className="mt-1 text-sm text-muted">{FORMAT_HINT[v.format]}</p>
          </div>
          <div><label className="label" htmlFor="ex-max">Nejvýše inzerátů (nejnovější)</label><input id="ex-max" className="input" inputMode="numeric" value={v.maxItems} onChange={(e) => set({ maxItems: Math.min(20000, Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1)) })} /></div>
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="text-lg font-bold">{feed ? 'Co se exportuje' : '2. Co se exportuje'}</h2>
        <p className="text-sm text-muted">Vždy jen zveřejněné a platné inzeráty. Kontakty (e-mail, telefon) ani jména soukromých osob se do feedu nedávají, jen u firem název firmy.</p>
        <div><div className="label">Kategorie</div><CategoryPicker value={v.categoryIds} set={(categoryIds) => set({ categoryIds })} meta={meta} /></div>
        <div><div className="label">Kraje</div><RegionPicker value={v.regions} set={(regions) => set({ regions })} meta={meta} /></div>
        <div className="space-y-3">
          <label className="flex items-start gap-3"><input type="checkbox" className="mt-0.5 size-5" checked={v.withImagesOnly} onChange={(e) => set({ withImagesOnly: e.target.checked })} /><span><span className="font-medium">Jen inzeráty s fotkou</span><span className="block text-sm text-muted">Srovnávače a Google bez fotky nabídku obvykle nezobrazí.</span></span></label>
          <label className="flex items-start gap-3"><input type="checkbox" className="mt-0.5 size-5" checked={v.businessOnly} onChange={(e) => set({ businessOnly: e.target.checked })} /><span><span className="font-medium">Jen inzeráty firem</span><span className="block text-sm text-muted">Bez soukromých inzerentů.</span></span></label>
          <label className="flex items-start gap-3"><input type="checkbox" className="mt-0.5 size-5" checked={v.includePartner} onChange={(e) => set({ includePartner: e.target.checked })} /><span><span className="font-medium">Zahrnout nabídky partnerů z XML importu</span><span className="block text-sm text-muted">Výchozí ne – nabídky patří partnerům a souhlasili jen se zveřejněním u nás.</span></span></label>
          <label className="flex items-start gap-3"><input type="checkbox" className="mt-0.5 size-5" checked={v.active} onChange={(e) => set({ active: e.target.checked })} /><span><span className="font-medium">Feed zapnutý</span><span className="block text-sm text-muted">Vypnutý feed na své adrese nic nevrací (nastavení zůstane).</span></span></label>
        </div>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="text-lg font-bold">{feed ? 'Náhled a uložení' : '3. Náhled a založení'}</h2>
        <p className="text-sm text-muted">Náhled ukáže, kolik inzerátů feed bude mít, a ukázku XML. Nic se neukládá.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-outline" onClick={loadPreview} disabled={!!busy}>{busy === 'preview' ? 'Načítám…' : 'Načíst náhled'}</button>
          <button className="btn btn-primary" onClick={save} disabled={!!busy || v.name.trim().length < 2}>{busy === 'save' ? 'Ukládám…' : feed ? 'Uložit nastavení' : 'Založit export'}</button>
        </div>
        {preview && <PreviewView p={preview} format={v.format} />}
      </section>

      {feed && (
        <section className="card flex flex-wrap gap-2 p-5">
          <button className="btn btn-outline btn-sm" onClick={newKey} disabled={!!busy}>Vygenerovat novou adresu</button>
          <button className="btn btn-danger btn-sm" onClick={remove} disabled={!!busy}>Smazat export</button>
        </section>
      )}
    </div>
  );
}
