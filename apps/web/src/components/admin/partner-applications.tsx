'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ExternalLink, Mail, Phone } from 'lucide-react';
import { PARTNER_KINDS, yearsCs } from '@dej/shared';
import { call } from '@/lib/client';
import { ago } from '@/lib/format';
import { useToast } from '../toast';

/** Přihlášky autobazarů a realitních kanceláří (veřejný formulář) – schválení založí partnera s XML importem. docs/PRIHLASKA-PARTNERU.md */
export interface Application {
  id: string; ref: string; kind: string; companyName: string; companyId: string; contactName: string; email: string; phone: string; showPhone: boolean; website: string | null;
  feedUrl: string | null; noFeed: boolean; city: string | null; listingCount: number | null; note: string | null; status: string; createdAt: string; updatedAt: string;
  decidedAt: string | null; decisionNote: string | null; feed: { id: string; name: string } | null; account: { id: string; status: string } | null;
}
export type PromoState = Record<string, { limit: number; years: number; used: number; left: number }>;
export interface ApplicationList { rows: Application[]; counts: Record<string, number>; status: string; promo: PromoState }

const TABS: [string, string][] = [['NEW', 'Nové'], ['APPROVED', 'Schválené'], ['REJECTED', 'Zamítnuté'], ['ALL', 'Vše']];
const STATUS: Record<string, [string, string]> = { NEW: ['Nová', 'bg-top-soft text-ink'], APPROVED: ['Schválená', 'bg-brand-soft text-brand-ink'], REJECTED: ['Zamítnutá', 'bg-surface-2'] };
const kindLabel = (k: string) => (PARTNER_KINDS as Record<string, { label: string }>)[k]?.label ?? k;
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

interface FeedCheck { total: number; format: string; categories: { text: string; count: number; label: string }[]; errorCount: number }

export function PartnerApplications({ data, highlight, mailReady }: { data: ApplicationList; highlight?: string; mailReady: boolean }) {
  const [approving, setApproving] = useState<Application | null>(null);
  const [rejecting, setRejecting] = useState<Application | null>(null);
  const router = useRouter();
  const toast = useToast();
  useEffect(() => { if (highlight) document.getElementById(`zadost-${highlight}`)?.scrollIntoView({ block: 'center' }); }, [highlight]);

  const reopen = async (a: Application) => {
    try { await call(`/admin/partner-applications/${a.id}/reopen`, 'POST'); toast('Přihláška je zase mezi novými'); router.refresh(); } catch (e) { toast((e as Error).message, 'error'); }
  };

  return (
    <section className="space-y-3" aria-labelledby="zadosti-h">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="zadosti-h" className="text-xl font-bold">Přihlášky firem</h2>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Stav přihlášek">
          {TABS.map(([k, l]) => {
            const n = k === 'ALL' ? Object.values(data.counts).reduce((a, b) => a + b, 0) : data.counts[k] ?? 0;
            return <Link key={k} href={k === 'NEW' ? '/admin/partneri' : `/admin/partneri?zadosti=${k}`} className={`chip ${data.status === k ? 'chip-active' : ''}`} aria-current={data.status === k ? 'true' : undefined}>{l}<span className={data.status === k ? '' : 'text-muted'}>{n}</span></Link>;
          })}
        </div>
      </div>
      <p className="text-sm text-ink-2">Akce „prvních {data.promo.AUTO?.limit ?? 10} firem na {yearsCs(data.promo.AUTO?.years ?? 1)} zdarma“: autobazary {data.promo.AUTO?.used ?? 0}/{data.promo.AUTO?.limit ?? 10}, realitní kanceláře {data.promo.REALITY?.used ?? 0}/{data.promo.REALITY?.limit ?? 10} míst obsazeno.</p>
      <p className="text-sm text-muted">Autobazary a realitní kanceláře se hlásí tlačítkem „Přidat autobazar“ / „Přidat realitní kancelář“ v kategoriích Auto-moto a Reality. Schválením vznikne firemní účet a partner s XML importem.</p>
      {data.rows.length ? (
        <ul className="space-y-3">
          {data.rows.map((a) => {
            const [label, cls] = STATUS[a.status] ?? [a.status, 'bg-surface-2'];
            return (
              <li key={a.id} id={`zadost-${a.id}`} className={`card p-4 sm:p-5 ${highlight === a.id ? 'ring-2 ring-brand' : ''}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{a.companyName}</span>
                  <span className="badge bg-surface-2">{kindLabel(a.kind)}</span>
                  <span className={`badge ${cls}`}>{label}</span>
                  <span className="text-xs text-muted">{a.ref} · {ago(a.createdAt)}{a.updatedAt !== a.createdAt && a.status === 'NEW' ? ' · firma ji znovu odeslala' : ''}</span>
                </div>
                <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                  <div><dt className="inline text-muted">IČO: </dt><dd className="inline tabular-nums">{a.companyId}</dd>{' · '}<a className="text-muted hover:underline" href={`https://ares.gov.cz/ekonomicke-subjekty?ico=${a.companyId}`} target="_blank" rel="noopener noreferrer">ARES</a></div>
                  <div><dt className="inline text-muted">Kontakt: </dt><dd className="inline">{a.contactName}</dd></div>
                  <div className="flex flex-wrap gap-x-3"><a href={`mailto:${a.email}`} className="inline-flex items-center gap-1 hover:underline"><Mail className="size-3.5" />{a.email}</a><a href={`tel:${a.phone}`} className="inline-flex items-center gap-1 hover:underline"><Phone className="size-3.5" />{a.phone}</a>{!a.showPhone && <span className="text-muted">(na webu neukazovat)</span>}</div>
                  <div><dt className="inline text-muted">Místo: </dt><dd className="inline">{a.city ?? '–'}{a.listingCount != null ? ` · cca ${a.listingCount} nabídek` : ''}</dd></div>
                  <div className="sm:col-span-2"><dt className="inline text-muted">XML feed: </dt><dd className="inline break-all">{a.noFeed ? <span className="font-medium text-danger">zatím nemá – zavolat a domluvit</span> : <a href={a.feedUrl!} target="_blank" rel="noopener noreferrer" className="hover:underline">{a.feedUrl}</a>}</dd></div>
                  {a.website && <div className="sm:col-span-2"><dt className="inline text-muted">Web: </dt><dd className="inline"><a href={a.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">{host(a.website)}<ExternalLink className="size-3" /></a></dd></div>}
                  {a.note && <div className="sm:col-span-2"><dt className="text-muted">Poznámka:</dt><dd className="whitespace-pre-line">{a.note}</dd></div>}
                  {a.account && a.status === 'NEW' && <div className="sm:col-span-2 text-muted">Účet s tímto e-mailem už existuje – schválení nabídky přidá k němu{a.account.status === 'BLOCKED' ? ' (účet je ale zablokovaný)' : ''}.</div>}
                  {a.status === 'REJECTED' && a.decisionNote && <div className="sm:col-span-2 text-muted">Důvod zamítnutí: {a.decisionNote}</div>}
                </dl>
                <div className="mt-3 flex flex-wrap gap-2">
                  {a.status === 'NEW' && <>
                    <button className="btn btn-primary btn-sm" onClick={() => setApproving(a)}>Schválit…</button>
                    <button className="btn btn-outline btn-sm" onClick={() => setRejecting(a)}>Zamítnout…</button>
                  </>}
                  {a.status === 'APPROVED' && a.feed && <Link href={`/admin/partneri/${a.feed.id}`} className="btn btn-outline btn-sm">Otevřít partnera</Link>}
                  {a.status === 'REJECTED' && <button className="btn btn-outline btn-sm" onClick={() => reopen(a)}>Vrátit mezi nové</button>}
                </div>
              </li>
            );
          })}
        </ul>
      ) : <div className="card p-6 text-center text-sm text-muted">{data.status === 'NEW' ? 'Žádné nové přihlášky.' : 'Nic tu není.'}</div>}
      {approving && <ApproveDialog a={approving} mailReady={mailReady} promo={data.promo[approving.kind]} onClose={() => setApproving(null)} />}
      {rejecting && <RejectDialog a={rejecting} mailReady={mailReady} onClose={() => setRejecting(null)} />}
    </section>
  );
}

function Modal({ title, children, onClose, labelId }: { title: string; children: React.ReactNode; onClose: () => void; labelId: string }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-end sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby={labelId}>
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div className="animate-fade-up relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-surface p-6 sm:rounded-3xl">
        <h2 id={labelId} className="text-lg font-bold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function ApproveDialog({ a, mailReady, promo, onClose }: { a: Application; mailReady: boolean; promo?: PromoState[string]; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const promoLeft = promo?.left ?? 0;
  const [v, setV] = useState({ name: a.companyName, url: a.feedUrl ?? '', format: 'auto', defaultCity: a.city ?? '', requireApproval: true, notify: true, promo: promoLeft > 0, hidePhone: !a.showPhone });
  const [check, setCheck] = useState<FeedCheck | null>(null);
  const [busy, setBusy] = useState<'' | 'check' | 'save'>('');

  const runCheck = async () => {
    setBusy('check'); setCheck(null);
    try { setCheck(await call<FeedCheck>('/admin/feeds/preview', 'POST', { url: v.url, format: v.format, defaultCity: v.defaultCity || null })); } catch (e) { toast((e as Error).message, 'error'); }
    setBusy('');
  };
  const approve = async () => {
    setBusy('save');
    try {
      const r = await call<{ feedId: string; newAccount: boolean; mailed: boolean; promoUntil: string | null }>(`/admin/partner-applications/${a.id}/approve`, 'POST', { ...v, hidePhone: undefined, showPhone: !v.hidePhone, defaultCity: v.defaultCity.trim() || null });
      toast(`Partner založen${r.newAccount ? ' i s novým firemním účtem' : ''}${r.promoUntil ? `, akce zdarma do ${new Date(r.promoUntil).toLocaleDateString('cs-CZ')}` : ''}${r.mailed ? ', firmě odešel e-mail' : ''}. Teď spusťte první synchronizaci.`);
      router.push(`/admin/partneri/${r.feedId}`);
    } catch (e) { toast((e as Error).message, 'error'); setBusy(''); }
  };

  return (
    <Modal title={`Schválit: ${a.companyName}`} onClose={onClose} labelId="approve-t">
      <p className="mt-1 text-sm text-muted">Vznikne {a.account ? 'partner u existujícího účtu' : 'nový firemní účet (bez hesla)'} {a.email} a partner s XML importem. Firma bude v seznamu „{(PARTNER_KINDS as Record<string, { plural: string }>)[a.kind]?.plural}“.</p>
      <div className="mt-4 space-y-3">
        <div><label className="label" htmlFor="ap-name">Název partnera</label><input id="ap-name" className="input" value={v.name} maxLength={120} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
        <div>
          <label className="label" htmlFor="ap-url">Adresa XML feedu</label>
          <input id="ap-url" className="input" type="url" inputMode="url" value={v.url} placeholder="https://…/feed.xml" onChange={(e) => { setV({ ...v, url: e.target.value }); setCheck(null); }} />
          {a.noFeed && !v.url && <p className="mt-1.5 text-xs text-danger">Firma feed neuvedla – doplňte ho po domluvě s firmou.</p>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="ap-format">Formát</label>
            <select id="ap-format" className="input" value={v.format} onChange={(e) => { setV({ ...v, format: e.target.value }); setCheck(null); }}>
              <option value="auto">Rozpoznat automaticky</option><option value="heureka">Heureka / Zboží.cz</option><option value="google">Google Nákupy</option><option value="generic">Obecné XML</option>
            </select>
          </div>
          <div><label className="label" htmlFor="ap-city">Místo, když ho nabídka neuvádí</label><input id="ap-city" className="input" value={v.defaultCity} maxLength={80} onChange={(e) => setV({ ...v, defaultCity: e.target.value })} /></div>
        </div>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 size-5" checked={v.requireApproval} onChange={(e) => setV({ ...v, requireApproval: e.target.checked })} /><span><span className="font-medium">Nové nabídky schvalovat ručně</span><span className="block text-muted">Doporučeno u nového partnera.</span></span></label>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 size-5 shrink-0" checked={v.hidePhone} onChange={(e) => setV({ ...v, hidePhone: e.target.checked })} /><span><span className="font-medium">Neukazovat telefon {a.phone}</span><span className="block text-muted">{a.showPhone ? 'Firma chce telefon u nabídek a v profilu ukazovat.' : 'Firma v přihlášce zaškrtla „Neukazovat telefon“.'} Změnit to jde i později v detailu partnera.</span></span></label>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 size-5 shrink-0" checked={v.promo} disabled={!promoLeft} onChange={(e) => setV({ ...v, promo: e.target.checked })} /><span><span className="font-medium">Zařadit do akce: {(PARTNER_KINDS as Record<string, { promo: string }>)[a.kind]?.promo}</span><span className="block text-muted">{promoLeft ? `Volná místa: ${promoLeft} z ${promo!.limit}. Firma dostane zdarma na ${yearsCs(promo!.years)} (zapíše se k účtu; pokud ji už má, nic se nezmění).` : 'Všechna místa v akci jsou obsazená.'}</span></span></label>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 size-5" checked={v.notify && mailReady} disabled={!mailReady} onChange={(e) => setV({ ...v, notify: e.target.checked })} /><span><span className="font-medium">Poslat firmě e-mail o schválení</span><span className="block text-muted">{mailReady ? 'S odkazem na nastavení hesla k firemnímu účtu (platí 14 dní).' : 'Odesílání e-mailů zatím není nastavené.'}</span></span></label>
        {check && (
          <div className="rounded-xl bg-surface-2 p-3 text-sm" aria-live="polite">
            <p className="font-medium">Feed funguje: {check.total} nabídek{check.errorCount ? `, ${check.errorCount} nejde použít` : ''}.</p>
            {check.categories.length > 0 && <ul className="mt-1 text-muted">{check.categories.slice(0, 5).map((c) => <li key={c.text}>{c.text || '(bez kategorie)'} → {c.label} ({c.count})</li>)}</ul>}
            <p className="mt-1 text-xs text-muted">Kategorie a pole doladíte po založení v detailu partnera.</p>
          </div>
        )}
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onClose}>Zrušit</button>
        <button type="button" className="btn btn-outline" onClick={runCheck} disabled={!!busy || !v.url}>{busy === 'check' ? 'Načítám feed…' : 'Zkontrolovat feed'}</button>
        <button type="button" className="btn btn-primary" onClick={approve} disabled={!!busy || !v.url || v.name.trim().length < 2}>{busy === 'save' ? 'Zakládám…' : 'Schválit a založit partnera'}</button>
      </div>
    </Modal>
  );
}

function RejectDialog({ a, mailReady, onClose }: { a: Application; mailReady: boolean; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [notify, setNotify] = useState(false);
  const [busy, setBusy] = useState(false);
  const reject = async () => {
    setBusy(true);
    try { await call(`/admin/partner-applications/${a.id}/reject`, 'POST', { reason, notify: notify && mailReady }); toast('Přihláška zamítnuta'); onClose(); router.refresh(); } catch (e) { toast((e as Error).message, 'error'); setBusy(false); }
  };
  return (
    <Modal title={`Zamítnout: ${a.companyName}`} onClose={onClose} labelId="reject-t">
      <div className="mt-4 space-y-3">
        <div><label className="label" htmlFor="rj-reason">Důvod (nepovinné)</label><textarea id="rj-reason" rows={3} maxLength={500} className="input h-auto py-2.5" placeholder="Např. feed nejde stáhnout, firma neexistuje, spam…" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 size-5" checked={notify && mailReady} disabled={!mailReady} onChange={(e) => setNotify(e.target.checked)} /><span><span className="font-medium">Poslat firmě e-mail se zamítnutím</span><span className="block text-muted">U spamu nechte nezaškrtnuté.</span></span></label>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onClose}>Zrušit</button>
        <button type="button" className="btn btn-danger" onClick={reject} disabled={busy}>{busy ? 'Ukládám…' : 'Zamítnout'}</button>
      </div>
    </Modal>
  );
}
