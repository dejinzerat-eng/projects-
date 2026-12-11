'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { CheckSquare, Loader2, X } from 'lucide-react';
import { moderationReasonsFor, reasonFromHints, type Permission } from '@dej/shared';
import { call } from '@/lib/client';
import { ago, listingUrl, price, STATUS_LABEL } from '@/lib/format';
import { useAct, useReasonDialog } from './dialog';
import { useToast } from '../toast';
import { PhotoButton } from '../lightbox';
import { PromoteSwitches } from './promote-switches';
import { TeamMessageButton } from './team-message';
import { ChangeCategoryButton } from './change-category';

interface Row {
  id: string; slug: string; title: string; price: number | null; priceNegotiable: boolean; image: string | null; status: string; spamScore: number;
  riskReasons: string[]; riskLabels: string[]; images: { id: string; url: string; thumbUrl: string }[]; openReports: number;
  userEmail: string; userName: string; userId: string; userStatus: string; description: string; createdAt: number; city: string; categoryName: string; categoryId: string; parentCategoryName?: string | null;
  rejectReason: string | null; topUntil: string | null; highlightedUntil: string | null; currency?: string; offerType?: string;
}

const active = (v: string | null) => !!v && new Date(v) > new Date();
const until = (v: string) => new Date(v).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', timeZone: 'Europe/Prague' });

/** Pořadí stavů v přehledu jednoho uživatele (počty z API, prázdné stavy se nezobrazí). */
const USER_STATUSES = ['ACTIVE', 'PENDING', 'DRAFT', 'RESERVED', 'SOLD', 'EXPIRED', 'REJECTED', 'DELETED'];

type BulkAction = 'approve' | 'reject' | 'delete' | 'purge';
/** U kterých stavů má hromadná akce smysl (stejně jako tlačítka u jednoho inzerátu). */
const BULK_APPLIES: Record<BulkAction, (status: string) => boolean> = {
  approve: (s) => s !== 'ACTIVE',
  reject: (s) => s !== 'REJECTED' && s !== 'DELETED',
  delete: (s) => s !== 'DELETED',
  purge: (s) => s === 'DELETED' || s === 'REJECTED',
};
const BULK_DONE: Record<BulkAction, string> = { approve: 'Schváleno', reject: 'Zamítnuto', delete: 'Smazáno', purge: 'Smazáno natrvalo' };
/** 1 inzerát, 2–4 inzeráty, 5+ inzerátů */
const inzeratu = (n: number) => (n === 1 ? 'inzerát' : n >= 2 && n <= 4 ? 'inzeráty' : 'inzerátů');

/**
 * Seznam inzerátů v administraci. S `counts` (Admin › Uživatelé › Inzeráty) je to přehled jednoho uživatele:
 * stavy s počty včetně konceptů a smazaných a hledání jen v jeho inzerátech.
 */
export function ModerationList({ rows, perms, counts }: { rows: Row[]; perms: Permission[]; counts?: Record<string, number> | null }) {
  const sp = useSearchParams()!; const router = useRouter(); const act = useAct(); const toast = useToast(); const { ask, dialog } = useReasonDialog();
  const [edit, setEdit] = useState<Row | null>(null);
  /** Právě probíhající akce („id:akce“) – tlačítko hned ukáže točící se kolečko a ostatní v řádku se zablokují. */
  const [busy, setBusy] = useState<string | null>(null);
  const canModerate = perms.includes('listings.moderate'), canEdit = perms.includes('listings.edit'), canPromote = perms.includes('listings.promote');
  /** Zaškrtnuté inzeráty pro hromadnou akci (jen ty, které jsou na právě zobrazené stránce). */
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState<BulkAction | null>(null);
  const selected = rows.filter((r) => picked.has(r.id));
  const allPicked = rows.length > 0 && selected.length === rows.length;
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = () => setPicked(allPicked ? new Set() : new Set(rows.map((r) => r.id)));

  /** Hromadná akce: jeden potvrzovací dialog (u zamítnutí a smazání s výběrem důvodu), pak všechny vybrané najednou. */
  async function bulk(action: BulkAction) {
    const targets = selected.filter((r) => BULK_APPLIES[action](r.status));
    if (!targets.length) return;
    const n = targets.length, word = inzeratu(n);
    const skipped = selected.length - n;
    const note = skipped ? ` ${skipped} ${inzeratu(skipped)} se přeskočí – tuto akci u nich nejde provést.` : '';
    let reason: string | undefined;
    if (action === 'reject' || action === 'delete') {
      const v = await ask({
        title: `${action === 'reject' ? 'Zamítnout' : 'Smazat'} ${n} ${word}`, label: 'Důvod pro autory',
        hint: `Vybraný důvod dostanou všichni autoři. Když nevyberete nic, uvidí obecný text „nesplňuje pravidla portálu“.${note}`,
        confirm: `${action === 'reject' ? 'Zamítnout' : 'Smazat'} (${n})`, danger: true, presets: moderationReasonsFor(action),
      });
      if (v === null) return;
      reason = v;
    } else if (action === 'purge') {
      const v = await ask({
        title: `Smazat natrvalo ${n} ${word}?`, label: 'Poznámka do auditního logu', danger: true, confirm: `Smazat natrvalo (${n})`,
        hint: `Inzeráty i jejich fotky se smažou úplně a nepůjdou vrátit. Autoři už další upozornění nedostanou.${note}`,
      });
      if (v === null) return;
      reason = v;
    } else {
      const v = await ask({ title: `Schválit ${n} ${word}?`, noText: true, hint: `Inzeráty se zveřejní (smazané se obnoví) a autoři dostanou upozornění.${note}`, confirm: `Schválit (${n})` });
      if (v === null) return;
    }
    setBulkBusy(action);
    try {
      const r = await call<{ done: number; failed: { id: string; error: string }[] }>('/admin/listings/bulk', 'POST', { ids: targets.map((x) => x.id), action, reason: reason || undefined });
      if (r.done) toast(`${BULK_DONE[action]}: ${r.done} ${inzeratu(r.done)}`);
      if (r.failed.length) toast(`${r.failed.length} ${inzeratu(r.failed.length)} se nepodařilo zpracovat: ${r.failed[0].error}`, 'error');
      setPicked(new Set(r.failed.map((f) => f.id)));
      router.refresh();
    } catch (e) { toast((e as Error).message, 'error'); }
    setBulkBusy(null);
  }

  async function moderate(r: Row, action: 'approve' | 'reject' | 'delete') {
    let reason: string | undefined;
    if (action !== 'approve') {
      // Hotové důvody k výběru; podle značek automatické kontroly se vhodný důvod rovnou předvybere.
      const v = await ask({
        title: action === 'reject' ? 'Zamítnout inzerát' : 'Smazat inzerát', label: 'Důvod pro autora',
        hint: 'Klepnutím vyberte jeden důvod ze seznamu, nebo napište vlastní text do pole dole. Když nevyberete nic, autor uvidí obecný text „nesplňuje pravidla portálu“.',
        confirm: action === 'reject' ? 'Zamítnout' : 'Smazat', danger: true,
        presets: moderationReasonsFor(action), initialPreset: reasonFromHints(r.riskReasons, action)?.id, initial: r.riskReasons[0] ?? '',
      });
      if (v === null) return;
      reason = v;
    }
    const restore = action === 'approve' && r.status === 'DELETED';
    setBusy(`${r.id}:${action}`);
    await act(() => call(`/admin/listings/${r.id}/moderate`, 'POST', { action, reason }), restore ? 'Obnoveno' : action === 'approve' ? 'Schváleno' : action === 'reject' ? 'Zamítnuto' : 'Smazáno');
    setBusy(null);
  }

  /** „Smazat natrvalo“ – jen u smazaných a zamítnutých; po potvrzení inzerát včetně fotek zmizí z databáze. */
  async function purge(r: Row) {
    const v = await ask({
      title: 'Smazat natrvalo?', label: 'Poznámka do auditního logu',
      hint: `Inzerát „${r.title}“ i jeho fotky se smažou úplně a nepůjdou vrátit. Autor už další upozornění nedostane. Případné zprávy lidí zůstanou.`,
      confirm: 'Smazat natrvalo', danger: true,
    });
    if (v === null) return;
    setBusy(`${r.id}:purge`);
    await act(() => call(`/admin/listings/${r.id}`, 'DELETE', v ? { reason: v } : {}), 'Smazáno natrvalo');
    setBusy(null);
  }

  /** Tlačítko akce s okamžitou odezvou: točící se kolečko u právě běžící akce, ostatní v řádku zablokované. */
  const actionButton = (r: Row, key: string, label: string, pendingLabel: string, className: string, onClick: () => void) => {
    const running = busy === `${r.id}:${key}`;
    return (
      <button key={key} type="button" onClick={onClick} disabled={!!busy && busy.startsWith(`${r.id}:`)} aria-busy={running} className={`btn btn-sm ${className} disabled:opacity-60`}>
        {running && <Loader2 className="size-4 animate-spin" aria-hidden />}{running ? pendingLabel : label}
      </button>
    );
  };

  const uzivatel = sp.get('uzivatel') ?? '';
  const status = sp.get('status') ?? (uzivatel ? 'ALL' : 'PENDING');
  /** Období „Vloženo“ (24 h / 7 / 30 dní) se při přepnutí stavu nebo hledání zachová. */
  const dni = sp.get('dni') ?? '';
  const propagace = sp.get('propagace') ?? '';
  const keep = `${dni ? `&dni=${dni}` : ''}${propagace ? `&propagace=${propagace}` : ''}${uzivatel ? `&uzivatel=${encodeURIComponent(uzivatel)}` : ''}`;
  const chips: [string, string][] = counts
    ? [['ALL', `Vše (${Object.values(counts).reduce((a, b) => a + b, 0)})`], ...USER_STATUSES.filter((s) => counts[s]).map((s): [string, string] => [s, `${STATUS_LABEL[s]} (${counts[s]})`])]
    : ['PENDING', 'ACTIVE', 'REJECTED', 'EXPIRED', 'DELETED', 'ALL'].map((s) => [s, s === 'ALL' ? 'Vše' : s === 'DELETED' ? 'Smazané' : STATUS_LABEL[s]]);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        {chips.map(([s, label]) => <Link key={s} href={`?status=${s}${keep}`} className={`chip ${status === s ? 'chip-active' : ''}`}>{label}</Link>)}
        <form className="w-full sm:ml-auto sm:w-auto"><input type="hidden" name="status" value={status} />{dni && <input type="hidden" name="dni" value={dni} />}{propagace && <input type="hidden" name="propagace" value={propagace} />}{uzivatel && <input type="hidden" name="uzivatel" value={uzivatel} />}<input name="q" defaultValue={sp.get('q') ?? ''} placeholder={uzivatel ? 'Hledat v inzerátech uživatele…' : 'Hledat název, ID, e-mail, IČO…'} aria-label="Hledat inzeráty" className="input h-9 w-full text-sm sm:w-60" /></form>
      </div>
      {!rows.length ? <div className="card p-10 text-center text-muted">Nic k zobrazení.</div> : (<>
        {canModerate && (
          <label className="mb-3 flex min-h-12 cursor-pointer select-none items-center gap-3 rounded-2xl border border-line bg-surface px-4 text-[15px] font-semibold transition active:scale-[.99]">
            <input type="checkbox" className="size-6 accent-[var(--brand)]" checked={allPicked} onChange={toggleAll} aria-label="Vybrat všechny inzeráty na stránce" />
            {allPicked ? 'Zrušit výběr všech' : `Vybrat vše na stránce (${rows.length})`}
            {selected.length > 0 && !allPicked && <span className="ml-auto text-sm font-normal text-muted">vybráno {selected.length}</span>}
          </label>
        )}
        <ul className={`space-y-3 ${selected.length ? 'pb-44 md:pb-28' : ''}`}>{rows.map((r) => {
          const isTop = active(r.topUntil), isHighlighted = active(r.highlightedUntil);
          const on = picked.has(r.id);
          return (
          <li key={r.id} className={`card space-y-3 p-4 transition ${on ? 'ring-2 ring-brand' : ''}`}>
            {canModerate && (
              <label className="-m-1 flex min-h-11 w-fit cursor-pointer select-none items-center gap-2.5 rounded-xl p-1 pr-3 text-[15px] font-semibold transition active:scale-[.98]">
                <input type="checkbox" data-listing={r.id} className="size-6 accent-[var(--brand)]" checked={on} onChange={() => toggle(r.id)} aria-label={`Vybrat inzerát ${r.title}`} />
                {on ? 'Vybráno' : 'Vybrat'}
              </label>
            )}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="badge bg-surface-2">{STATUS_LABEL[r.status]}</span>
              {r.spamScore > 0 && <span className={`badge ${r.spamScore >= 50 ? 'bg-danger-soft text-danger' : 'bg-top-soft'}`}>Riziko {r.spamScore}</span>}
              {r.openReports > 0 && <span className="badge bg-danger-soft text-danger">Nahlášeno {r.openReports}×</span>}
              {r.userStatus !== 'ACTIVE' && <span className="badge bg-danger-soft text-danger">{r.userStatus === 'RESTRICTED' ? 'Účet omezen' : 'Účet zablokován'}</span>}
              {isTop && <span className="badge bg-top-soft">Top do {until(r.topUntil!)}</span>}
              {isHighlighted && <span className="badge bg-top-soft">Zvýrazněno do {until(r.highlightedUntil!)}</span>}
              <span className="text-muted">{r.parentCategoryName ? `${r.parentCategoryName} › ` : ''}{r.categoryName} · {r.city} · {ago(r.createdAt)}</span>
            </div>
            {r.images.length > 0 ? (
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" aria-label={`Fotografie (${r.images.length})`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.images.map((i, k) => <PhotoButton key={i.id} images={r.images.map((x, j) => ({ url: x.url, alt: `${r.title} – fotka ${j + 1}` }))} start={k} label={`Fotografie ${k + 1} – zobrazit přes celou obrazovku`} className="shrink-0"><img src={i.thumbUrl} alt={`Fotografie ${k + 1}`} loading="lazy" className="h-24 w-32 rounded-xl object-cover" /></PhotoButton>)}
              </div>
            ) : <div className="text-xs text-muted">Bez fotografií</div>}
            <div className="min-w-0">
              {/* Smazaný inzerát už na webu nejde otevřít (ani pro tým) – název proto není odkaz. */}
              {r.status === 'DELETED'
                ? <p className="font-semibold">{r.title} – {price(r.price, r.priceNegotiable, r.currency, r.offerType)}</p>
                : <Link href={listingUrl(r)} target="_blank" className="block font-semibold hover:underline">{r.title} – {price(r.price, r.priceNegotiable, r.currency, r.offerType)}</Link>}
              <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-muted">{r.description}</p>
              {!uzivatel && <p className="mt-1 text-xs text-muted">{r.userName} · {r.userEmail} · <Link href={`/admin/uzivatele?q=${encodeURIComponent(r.userEmail)}`} className="underline">účet</Link> · <Link href={`/admin/inzeraty?uzivatel=${encodeURIComponent(r.userId)}`} className="underline">všechny jeho inzeráty</Link></p>}
              {(r.riskLabels.length > 0 || r.riskReasons.length > 0) && <p className="mt-1 text-xs text-danger">Automat: {[...r.riskReasons.filter((x) => !x.startsWith('Možný') && !x.startsWith('Znaky')), ...r.riskLabels].join(' · ')}</p>}
              {r.rejectReason && <p className="mt-1 text-xs text-danger">{r.status === 'DELETED' ? 'Důvod smazání' : 'Důvod zamítnutí'}: {r.rejectReason}</p>}
              {perms.includes('support.handle') && <div className="mt-2"><TeamMessageButton user={{ id: r.userId, name: r.userName, email: r.userEmail }} listing={{ id: r.id, title: r.title }} label="Napsat autorovi" /></div>}
            </div>
            {/* Smazaný inzerát: jen obnovit, nebo smazat natrvalo – topování, zamítnutí ani úprava u něj nedávají smysl. */}
            {canPromote && r.status !== 'DELETED' && <PromoteSwitches id={r.id} topUntil={r.topUntil} highlightedUntil={r.highlightedUntil} />}
            <div className="flex flex-wrap gap-2">
              {canModerate && r.status !== 'ACTIVE' && actionButton(r, 'approve', r.status === 'DELETED' ? 'Obnovit' : 'Schválit', r.status === 'DELETED' ? 'Obnovuji…' : 'Schvaluji…', 'bg-trust text-white', () => moderate(r, 'approve'))}
              {canModerate && r.status !== 'REJECTED' && r.status !== 'DELETED' && actionButton(r, 'reject', 'Zamítnout', 'Zamítám…', 'btn-outline', () => moderate(r, 'reject'))}
              {canEdit && r.status !== 'DELETED' && <button type="button" onClick={() => setEdit(r)} disabled={!!busy && busy.startsWith(`${r.id}:`)} className="btn btn-outline btn-sm disabled:opacity-60">Upravit</button>}
              {canEdit && r.status !== 'DELETED' && <ChangeCategoryButton listing={{ id: r.id, title: r.title, categoryId: r.categoryId }} />}
              {canModerate && r.status !== 'DELETED' && actionButton(r, 'delete', 'Smazat', 'Mažu…', 'btn-danger', () => moderate(r, 'delete'))}
              {canModerate && (r.status === 'DELETED' || r.status === 'REJECTED') && actionButton(r, 'purge', 'Smazat natrvalo', 'Mažu natrvalo…', 'btn-danger', () => purge(r))}
            </div>
          </li>
          );
        })}</ul>
      </>)}
      {canModerate && selected.length > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-50 px-3 pb-2 md:bottom-4 md:pb-0" style={{ marginBottom: 'env(safe-area-inset-bottom)' }} role="region" aria-label="Hromadné akce">
          <div className="animate-fade-up mx-auto max-w-3xl rounded-2xl border border-line bg-surface p-3 shadow-xl">
            <div className="mb-2 flex items-center gap-2">
              <CheckSquare className="size-5 text-brand" aria-hidden />
              <p className="text-[15px] font-bold" aria-live="polite">Vybráno {selected.length} {inzeratu(selected.length)}</p>
              <button type="button" onClick={() => setPicked(new Set())} disabled={!!bulkBusy} className="btn btn-ghost btn-sm ml-auto"><X className="size-4" aria-hidden />Zrušit výběr</button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {(['approve', 'reject', 'delete', 'purge'] as BulkAction[]).map((a) => {
                const n = selected.filter((r) => BULK_APPLIES[a](r.status)).length;
                if (!n) return null;
                const label = { approve: selected.every((r) => r.status === 'DELETED') ? 'Obnovit' : 'Schválit', reject: 'Zamítnout', delete: 'Smazat', purge: 'Smazat natrvalo' }[a];
                const cls = { approve: 'bg-trust text-white', reject: 'btn-outline', delete: 'btn-danger', purge: 'btn-danger' }[a];
                const running = bulkBusy === a;
                return (
                  <button key={a} type="button" onClick={() => bulk(a)} disabled={!!bulkBusy} aria-busy={running} className={`btn ${cls} disabled:opacity-60`}>
                    {running && <Loader2 className="size-4 animate-spin" aria-hidden />}{running ? 'Pracuji…' : `${label} (${n})`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {edit && <StaffEdit row={edit} onClose={() => setEdit(null)} />}
      {dialog}
    </div>
  );
}

/** Úprava cizího inzerátu – poznámka pro autora je nepovinná, autor dostane upozornění a změna se zapíše do auditu. */
function StaffEdit({ row, onClose }: { row: Row; onClose: () => void }) {
  const act = useAct();
  const [v, setV] = useState({ title: row.title, description: row.description, price: row.price == null ? '' : String(row.price), reason: '' });
  const priceVal = v.price.trim() === '' ? null : Number(v.price);
  return (
    <div className="fixed inset-0 z-[60] grid place-items-end sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby="edit-t">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <form className="relative max-h-[92dvh] w-full max-w-xl space-y-3 overflow-y-auto rounded-t-3xl bg-surface p-6 sm:rounded-3xl" onSubmit={async (e) => {
        e.preventDefault();
        const body: Record<string, unknown> = v.reason.trim() ? { reason: v.reason.trim() } : {};
        if (v.title !== row.title) body.title = v.title;
        if (v.description !== row.description) body.description = v.description;
        if (priceVal !== row.price) body.price = priceVal;
        if (await act(() => call(`/admin/listings/${row.id}`, 'PATCH', body), 'Inzerát upraven')) onClose();
      }}>
        <h2 id="edit-t" className="text-lg font-bold">Upravit inzerát uživatele</h2>
        <p className="text-sm text-muted">Autor ({row.userName}) dostane upozornění o úpravě. Změna se zapíše do auditního logu.</p>
        <div><label className="label" htmlFor="se-title">Název</label><input id="se-title" className="input" value={v.title} maxLength={90} onChange={(e) => setV({ ...v, title: e.target.value })} /></div>
        <div><label className="label" htmlFor="se-desc">Popis</label><textarea id="se-desc" rows={6} className="input" value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></div>
        <div><label className="label" htmlFor="se-price">Cena (Kč, prázdné = dohodou)</label><input id="se-price" inputMode="numeric" className="input" value={v.price} onChange={(e) => setV({ ...v, price: e.target.value.replace(/\D/g, '') })} /></div>
        <div><label className="label" htmlFor="se-reason">Poznámka pro autora (nepovinné)</label><input id="se-reason" maxLength={500} className="input" placeholder="Např. odstranění kontaktu z názvu" value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} /></div>
        <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="btn btn-ghost">Zrušit</button><button className="btn btn-dark">Uložit</button></div>
      </form>
    </div>
  );
}
