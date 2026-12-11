'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertTriangle, FolderInput, Loader2 } from 'lucide-react';
import { call } from '@/lib/client';
import { useToast } from '../toast';

interface Sub { id: string; slug: string; name: string }
interface Cat { id: string; slug: string; name: string; children: Sub[] }
interface Preview { from: string; to: string; oldPath: string; path: string; dropped: { key: string; label: string; value: unknown }[] }

/** Inzerát, kterému měníme kategorii (`categoryId` = jeho současná podkategorie). */
export interface CategoryTarget { id: string; title: string; categoryId: string }

/**
 * Tlačítko „Změnit kategorii“ + okno s výběrem hlavní kategorie a podkategorie (docs/ZMENA-KATEGORIE.md).
 * Používá Administrace › Inzeráty i lišta „Administrace“ na stránce inzerátu. `navigate`: po přesunu otevřít
 * inzerát na nové adrese (na stránce inzerátu); jinak se jen obnoví seznam.
 */
export function ChangeCategoryButton({ listing, navigate = false, className = 'btn btn-outline btn-sm' }: { listing: CategoryTarget; navigate?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} aria-haspopup="dialog"><FolderInput className="size-4" />Změnit kategorii</button>
      {open && <ChangeCategoryDialog listing={listing} navigate={navigate} onClose={() => setOpen(false)} />}
    </>
  );
}

const fmt = (v: unknown) => (Array.isArray(v) ? v.join(', ') : v === true ? 'Ano' : String(v));

function ChangeCategoryDialog({ listing, navigate, onClose }: { listing: CategoryTarget; navigate: boolean; onClose: () => void }) {
  const router = useRouter(); const toast = useToast();
  const [cats, setCats] = useState<Cat[] | null>(null);
  const [main, setMain] = useState('');
  const [sub, setSub] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [checking, setChecking] = useState(false);
  const [notify, setNotify] = useState(true);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Strom kategorií; předvybere se ta, ve které inzerát je teď
  useEffect(() => {
    call<Cat[]>('/categories').then((all) => {
      setCats(all);
      const cur = all.find((c) => c.id === listing.categoryId || c.children.some((s) => s.id === listing.categoryId));
      if (cur) { setMain(cur.id); setSub(cur.children.some((s) => s.id === listing.categoryId) ? listing.categoryId : ''); }
    }).catch((e) => setError((e as Error).message));
  }, [listing.categoryId]);

  // Po výběru jiné podkategorie se hned ukáže nová adresa a parametry, které se nepřenesou
  useEffect(() => {
    setPreview(null); setError(null);
    if (!sub || sub === listing.categoryId) return;
    let live = true;
    setChecking(true);
    call<Preview>(`/admin/listings/${listing.id}/category`, 'POST', { categoryId: sub, dryRun: true })
      .then((p) => { if (live) setPreview(p); })
      .catch((e) => { if (live) setError((e as Error).message); })
      .finally(() => { if (live) setChecking(false); });
    return () => { live = false; };
  }, [sub, listing.id, listing.categoryId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const mainCat = cats?.find((c) => c.id === main);
  const same = sub === listing.categoryId;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!sub || same) return;
    setBusy(true); setError(null);
    try {
      const r = await call<Preview>(`/admin/listings/${listing.id}/category`, 'POST', { categoryId: sub, notify, reason: reason.trim() || undefined });
      toast(`Přesunuto do kategorie ${r.to}`);
      onClose();
      if (navigate) router.replace(r.path); else router.refresh();
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-[70] grid place-items-end sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby="cat-t">
      <div className="absolute inset-0 bg-ink/40" onClick={() => !busy && onClose()} />
      <form onSubmit={submit} className="animate-fade-up relative max-h-[94dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-3xl bg-surface p-6 pb-0 sm:rounded-3xl">
        <div>
          <h2 id="cat-t" className="text-lg font-bold">Změnit kategorii</h2>
          <p className="mt-1 line-clamp-2 text-sm text-muted">„{listing.title}“</p>
        </div>
        {!cats && !error && <p className="flex items-center gap-2 text-base text-muted"><Loader2 className="size-5 animate-spin" />Načítám kategorie…</p>}
        {cats && (
          <>
            <div>
              <label className="label" htmlFor="cat-main">Hlavní kategorie</label>
              <select id="cat-main" className="input h-12 text-base" value={main} onChange={(e) => { setMain(e.target.value); setSub(''); }}>
                <option value="" disabled>Vyberte…</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="cat-sub">Podkategorie</label>
              <select id="cat-sub" className="input h-12 text-base" value={sub} disabled={!mainCat} onChange={(e) => setSub(e.target.value)}>
                <option value="" disabled>Vyberte…</option>
                {mainCat?.children.map((s) => <option key={s.id} value={s.id}>{s.name}{s.id === listing.categoryId ? ' (teď)' : ''}</option>)}
              </select>
            </div>
          </>
        )}
        {same && <p className="text-sm text-muted">Inzerát v této podkategorii už je – vyberte jinou.</p>}
        {checking && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" />Kontroluji parametry…</p>}
        {preview && (
          <div className="space-y-2 rounded-2xl border border-line bg-surface-2 p-3 text-sm">
            <p><span className="text-muted">Z:</span> {preview.from}<br /><span className="text-muted">Do:</span> <b>{preview.to}</b></p>
            <p className="text-muted">Nová adresa: <span className="break-all">{preview.path}</span><br />Stará adresa bude automaticky přesměrovávat.</p>
            {preview.dropped.length > 0 && (
              <div className="flex gap-2 rounded-xl bg-top-soft p-2.5">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <p>Tyto parametry do nové kategorie nepatří a odeberou se: {preview.dropped.map((d) => `${d.label} (${fmt(d.value)})`).join(', ')}.</p>
              </div>
            )}
          </div>
        )}
        <label className="flex min-h-12 cursor-pointer items-center gap-3 text-base">
          <input type="checkbox" className="size-6 accent-[var(--brand)]" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
          Upozornit prodejce
        </label>
        {notify && (
          <div>
            <label className="label" htmlFor="cat-reason">Poznámka pro prodejce (nepovinné)</label>
            <input id="cat-reason" maxLength={500} className="input h-12 text-base" placeholder="Např. inzerát patří spíše sem" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="sticky bottom-0 -mx-6 flex justify-end gap-2 border-t border-line bg-surface px-6 py-4">
          <button type="button" onClick={onClose} disabled={busy} className="btn btn-ghost">Zrušit</button>
          <button disabled={busy || !preview || checking} className="btn btn-dark min-w-32 disabled:opacity-50">
            {busy ? <><Loader2 className="size-4 animate-spin" />Přesouvám…</> : 'Přesunout'}
          </button>
        </div>
      </form>
    </div>
  );
}
