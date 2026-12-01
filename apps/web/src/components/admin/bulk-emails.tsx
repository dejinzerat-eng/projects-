'use client';
import { AlertTriangle, CheckCircle2, Eye, Mail, Megaphone, Send, Square, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { call } from '@/lib/client';
import { useToast } from '../toast';

/** Administrace › Hromadné e-maily (docs/HROMADNE-EMAILY.md). */
type Kind = 'NEWS' | 'SERVICE';
type Group = 'all' | 'sellers' | 'business' | 'new';
export type AudienceInfo = {
  kind: Kind; label: string; inGroup: number; recipients: number;
  excluded: { blocked: number; unverified: number; noConsent: number };
  subscribers: number; unsubscribed: number; optIn: boolean; mailReady: boolean;
};
export type BulkHistoryRow = {
  id: string; kind: Kind; subject: string; status: 'SENDING' | 'DONE' | 'STOPPED'; audience: string;
  total: number; sent: number; failed: number; skipped: number; remaining: number; lastError: string | null;
  createdAt: string; finishedAt: string | null; author: string | null;
};
type Progress = { id: string; status: string; total: number; sent: number; failed: number; skipped: number; remaining: number; lastError?: string | null; error?: string };
type Detail = { html: string; problems: { status: string; error: string | null; email: string }[] };

const DEFAULT_BODY = 'Dobrý den,\n\n\n\nS pozdravem\nTým DEJINZERAT.cz';
const GROUPS: { value: Group; label: string }[] = [
  { value: 'all', label: 'Všichni uživatelé' },
  { value: 'sellers', label: 'Jen prodejci s aktivním inzerátem' },
  { value: 'business', label: 'Jen firmy' },
  { value: 'new', label: 'Nově registrovaní za posledních … dní' },
];
const KIND_LABEL: Record<Kind, string> = { NEWS: 'Novinky a nabídky', SERVICE: 'Důležité oznámení' };
const STATUS_LABEL: Record<BulkHistoryRow['status'], string> = { SENDING: 'Nedokončeno', DONE: 'Odesláno', STOPPED: 'Zastaveno' };

const lidem = (n: number) => (n === 1 ? '1 člověku' : `${n.toLocaleString('cs-CZ')} lidem`);
const fmt = (d: string) => new Date(d).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function BulkEmails({ initialInfo, history }: { initialInfo: AudienceInfo; history: BulkHistoryRow[] }) {
  const toast = useToast();
  const router = useRouter();
  const [kind, setKind] = useState<Kind>('NEWS');
  const [group, setGroup] = useState<Group>('all');
  const [days, setDays] = useState(30);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState(DEFAULT_BODY);
  const [btnLabel, setBtnLabel] = useState('');
  const [btnUrl, setBtnUrl] = useState('');
  const [info, setInfo] = useState<AudienceInfo>(initialInfo);
  const [counting, setCounting] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [tested, setTested] = useState<{ hash: string; to: string } | null>(null);
  const [checked, setChecked] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState<'preview' | 'test' | 'send' | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stopRef = useRef(false);

  const draft = { kind, subject: subject.trim(), body: body.trim(), buttonLabel: btnLabel.trim() || null, buttonUrl: btnUrl.trim() || null };
  const hash = JSON.stringify(draft);
  const audience = group === 'new' ? { group, days } : { group };
  const testFresh = tested?.hash === hash;
  const formOk = draft.subject.length >= 3 && draft.body.length >= 10 && draft.body !== DEFAULT_BODY.trim() && !draft.buttonLabel === !draft.buttonUrl;

  // počet příjemců se přepočítá při změně druhu nebo skupiny
  useEffect(() => {
    let alive = true;
    setCounting(true);
    const t = setTimeout(async () => {
      try { const r = await call<AudienceInfo>(`/admin/bulk-emails/audience?kind=${kind}&group=${group}${group === 'new' ? `&days=${Math.max(1, days || 1)}` : ''}`); if (alive) setInfo(r); } catch (e) { if (alive) toast((e as Error).message, 'error'); }
      if (alive) setCounting(false);
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [kind, group, days, toast]);

  // po úpravě textu je potřeba nová zkouška
  useEffect(() => { if (!testFresh) setChecked(false); }, [testFresh]);

  const showPreview = async () => {
    setBusy('preview');
    try { const r = await call<{ html: string }>('/admin/bulk-emails/preview', 'POST', draft); setPreview(r.html); } catch (e) { toast((e as Error).message, 'error'); }
    setBusy(null);
  };
  const sendTest = async () => {
    setBusy('test');
    try {
      const r = await call<{ to: string }>('/admin/bulk-emails/test', 'POST', draft);
      setTested({ hash, to: r.to });
      toast(`Zkušební e-mail odešel na ${r.to}`);
    } catch (e) { toast((e as Error).message, 'error'); }
    setBusy(null);
  };

  const runSending = async (id: string) => {
    stopRef.current = false;
    setError(null);
    for (let i = 0; i < 500 && !stopRef.current; i++) {
      const r = await call<Progress>(`/admin/bulk-emails/${id}/send`, 'POST', {});
      setProgress({ ...r, id });
      if (r.error) { setError(r.error); return r; }
      if (!r.remaining || r.status === 'DONE') return r;
    }
    return null;
  };

  const send = async () => {
    setConfirmOpen(false);
    setBusy('send');
    setError(null);
    try {
      const c = await call<{ id: string; total: number }>('/admin/bulk-emails', 'POST', { draft, audience, expected: info.recipients, confirm: true });
      setProgress({ id: c.id, status: 'SENDING', total: c.total, sent: 0, failed: 0, skipped: 0, remaining: c.total });
      const r = await runSending(c.id);
      if (r?.status === 'DONE') {
        toast(`Hotovo: odesláno ${r.sent} e-mailů`);
        setSubject(''); setBody(DEFAULT_BODY); setBtnLabel(''); setBtnUrl(''); setTested(null); setPreview(null);
      }
    } catch (e) { setError((e as Error).message); }
    setBusy(null);
    router.refresh();
  };

  const resume = async (id: string) => {
    setBusy('send');
    try {
      const r = await runSending(id);
      if (r?.status === 'DONE') toast(`Hotovo: odesláno ${r.sent} e-mailů`);
    } catch (e) { setError((e as Error).message); }
    setBusy(null);
    router.refresh();
  };

  const stop = async () => {
    if (!progress) return;
    stopRef.current = true;
    try { await call(`/admin/bulk-emails/${progress.id}/stop`, 'POST', {}); toast('Rozesílání zastaveno. Pokračovat můžete v Historii.'); } catch (e) { toast((e as Error).message, 'error'); }
  };

  const ex = info.excluded;
  const notReceiving = [
    kind === 'NEWS' && ex.noConsent ? `${ex.noConsent.toLocaleString('cs-CZ')} nemá zapnuté novinky` : null,
    ex.unverified ? `${ex.unverified.toLocaleString('cs-CZ')} nemá ověřený e-mail` : null,
    ex.blocked ? `${ex.blocked.toLocaleString('cs-CZ')} je zablokovaných` : null,
  ].filter(Boolean);
  const pct = progress && progress.total ? Math.round(((progress.total - progress.remaining) / progress.total) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="card p-3 sm:p-4"><div className="text-sm text-muted">Novinky odebírá</div><div className="mt-1 text-2xl font-bold tabular-nums">{info.subscribers.toLocaleString('cs-CZ')}</div></div>
        <div className="card p-3 sm:p-4"><div className="text-sm text-muted">Odhlášeno z novinek</div><div className="mt-1 text-2xl font-bold tabular-nums">{info.unsubscribed.toLocaleString('cs-CZ')}</div></div>
        <div className="card p-3 sm:p-4"><div className="text-sm text-muted">Hromadných rozesílek</div><div className="mt-1 text-2xl font-bold tabular-nums">{history.length.toLocaleString('cs-CZ')}</div></div>
      </div>

      <section className="card space-y-5 p-5 sm:p-6">
        <h2 className="text-xl font-bold">Nový e-mail</h2>

        <fieldset>
          <legend className="label">1. Co posíláte</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['NEWS', 'SERVICE'] as const).map((k) => (
              <label key={k} className={`flex cursor-pointer gap-3 rounded-xl border-2 p-4 ${kind === k ? 'border-brand bg-brand-soft/40' : 'border-line'}`}>
                <input type="radio" name="kind" className="mt-1 size-5 accent-[var(--brand)]" checked={kind === k} onChange={() => setKind(k)} />
                <span>
                  <span className="flex items-center gap-2 text-base font-bold">{k === 'NEWS' ? <Megaphone className="size-5" /> : <AlertTriangle className="size-5" />}{KIND_LABEL[k]}</span>
                  <span className="mt-1 block text-sm text-muted">
                    {k === 'NEWS'
                      ? (info.optIn ? 'Reklama, akce, nové funkce. Dostanou jen lidé, kteří si novinky zapnuli. V e-mailu bude odkaz na odhlášení.' : 'Reklama, akce, nové funkce. Dostanou všichni kromě odhlášených. V e-mailu bude odkaz na odhlášení.')
                      : 'Jen provozní věci: změna podmínek, bezpečnost, výpadek. Dostanou všichni. Nesmí obsahovat reklamu.'}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label className="label" htmlFor="be-group">2. Komu</label>
          <div className="flex flex-wrap items-center gap-2">
            <select id="be-group" className="input max-w-md" value={group} onChange={(e) => setGroup(e.target.value as Group)}>
              {GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
            </select>
            {group === 'new' && <label className="flex items-center gap-2 text-base"><input type="number" inputMode="numeric" min={1} max={3650} className="input w-24" value={days} onChange={(e) => setDays(Math.max(1, Number(e.target.value) || 1))} aria-label="Počet dní" /> dní</label>}
          </div>
          <div className={`mt-3 rounded-xl p-4 ${info.recipients ? 'bg-surface-2' : 'bg-danger-soft'}`} aria-live="polite">
            <p className="flex items-center gap-2 text-lg font-bold"><Users className="size-5" />{counting ? 'Počítám…' : `E-mail dostane ${lidem(info.recipients)}`}</p>
            {notReceiving.length > 0 && <p className="mt-1 text-sm text-muted">Ze skupiny „{info.label}“ ({info.inGroup.toLocaleString('cs-CZ')}) ho nedostane: {notReceiving.join(', ')}.</p>}
            {kind === 'NEWS' && info.optIn && <p className="mt-1 text-sm text-muted">Novinky si lidé zapínají při registraci a v Nastavení účtu. Bez souhlasu je posílat nesmíme (zákon 480/2004 Sb.).</p>}
          </div>
        </div>

        <div>
          <label className="label" htmlFor="be-subject">3. Předmět</label>
          <input id="be-subject" className="input text-base" maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={kind === 'NEWS' ? 'Např. Nově: topování inzerátu za 79 Kč' : 'Např. Změna podmínek používání od 1. 1. 2027'} />
        </div>
        <div>
          <label className="label" htmlFor="be-body">4. Text e-mailu</label>
          <textarea id="be-body" rows={12} className="input text-base" maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} />
          <p className="mt-1 text-sm text-muted">Prázdný řádek = nový odstavec. Adresy https://… budou klikací. **Takhle** napíšete tučně. Logo nahoře a patičku s odhlášením doplníme sami.</p>
        </div>
        <details className="rounded-xl border border-line p-4" open={!!(btnLabel || btnUrl)}>
          <summary className="cursor-pointer text-base font-semibold">Zelené tlačítko v e-mailu (nepovinné)</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="be-bl">Text tlačítka</label><input id="be-bl" className="input" maxLength={60} value={btnLabel} onChange={(e) => setBtnLabel(e.target.value)} placeholder="Např. Přidat inzerát" /></div>
            <div><label className="label" htmlFor="be-bu">Odkaz</label><input id="be-bu" className="input" type="url" inputMode="url" maxLength={500} value={btnUrl} onChange={(e) => setBtnUrl(e.target.value)} placeholder="https://www.dejinzerat.cz/pridat" /></div>
          </div>
        </details>

        <div className="space-y-3 border-t border-line pt-5">
          <h3 className="text-base font-bold">5. Kontrola a odeslání</h3>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-outline" onClick={showPreview} disabled={!formOk || !!busy}><Eye className="size-4" />{busy === 'preview' ? 'Připravuji náhled…' : 'Zobrazit náhled'}</button>
            {info.mailReady && <button type="button" className="btn btn-outline" onClick={sendTest} disabled={!formOk || !!busy}><Mail className="size-4" />{busy === 'test' ? 'Odesílám…' : testFresh ? 'Poslat zkoušku znovu' : 'Poslat zkušební e-mail mně'}</button>}
          </div>
          {!formOk && <p className="text-sm text-muted">Vyplňte předmět a text e-mailu{btnLabel.trim() || btnUrl.trim() ? ' (a u tlačítka text i odkaz)' : ''}.</p>}
          {preview && <iframe title="Náhled e-mailu" srcDoc={preview} sandbox="" className="h-[560px] w-full rounded-xl border border-line bg-white" />}
          {tested && testFresh && <p className="rounded-xl bg-trust-soft p-3 text-sm text-trust" role="status">Zkušební e-mail odešel na <b>{tested.to}</b>. Zkontrolujte ho v poště (i ve složce Spam / Hromadné).</p>}
          {tested && !testFresh && <p className="rounded-xl bg-surface-2 p-3 text-sm" role="status">Text jste po zkoušce změnili. Pošlete si prosím zkušební e-mail znovu.</p>}

          {!info.mailReady ? (
            <p className="rounded-xl bg-surface-2 p-3 text-sm">Odesílání e-mailů není na serveru zapnuté (chybí klíč <code>RESEND_API_KEY</code>), proto zatím nejde nic odeslat.</p>
          ) : (
            <>
              <label className={`flex items-start gap-3 text-base ${testFresh ? '' : 'opacity-60'}`}>
                <input type="checkbox" className="mt-1 size-5 accent-[var(--brand)]" checked={checked} disabled={!testFresh} onChange={(e) => setChecked(e.target.checked)} />
                <span>Zkušební e-mail mi přišel a vypadá dobře.{!testFresh && ' (nejdřív si pošlete zkušební e-mail)'}</span>
              </label>
              <button type="button" className="btn btn-primary btn-lg w-full sm:w-auto" disabled={!formOk || !checked || !testFresh || !info.recipients || counting || !!busy} onClick={() => setConfirmOpen(true)}>
                <Send className="size-5" />{busy === 'send' ? 'Odesílám… nechte stránku otevřenou' : `Rozeslat ${lidem(info.recipients)}`}
              </button>
            </>
          )}

          {progress && (
            <div className="space-y-2 rounded-xl border border-line p-4" aria-live="polite">
              <div className="flex items-center justify-between gap-3 text-base font-semibold">
                <span>{progress.status === 'DONE' ? <span className="inline-flex items-center gap-2 text-brand-ink"><CheckCircle2 className="size-5" />Hotovo</span> : busy === 'send' ? 'Odesílám… nechte stránku otevřenou' : 'Rozesílání stojí'}</span>
                <span className="tabular-nums">{progress.total - progress.remaining} / {progress.total}</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-surface-2"><div className="h-full bg-brand transition-all" style={{ width: `${pct}%` }} /></div>
              <p className="text-sm text-muted">Odesláno {progress.sent}{progress.failed ? `, chyba u ${progress.failed}` : ''}{progress.skipped ? `, přeskočeno ${progress.skipped} (mezitím se odhlásili nebo byli zablokováni)` : ''}.</p>
              {busy === 'send' && progress.status !== 'DONE' && <button type="button" className="btn btn-danger btn-sm" onClick={stop}><Square className="size-4" />Zastavit rozesílání</button>}
            </div>
          )}
          {error && <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger">{error}</p>}
        </div>
      </section>

      <History rows={history} onResume={resume} busy={busy === 'send'} />

      {confirmOpen && (
        <div className="fixed inset-0 z-[70] grid place-items-end sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby="be-confirm-t">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setConfirmOpen(false)} />
          <div className="animate-fade-up relative w-full max-w-md space-y-4 rounded-t-3xl bg-surface p-6 sm:rounded-3xl">
            <h2 id="be-confirm-t" className="text-xl font-bold">Opravdu rozeslat {lidem(info.recipients)}?</h2>
            <dl className="space-y-1 text-base">
              <div><dt className="inline text-muted">Předmět: </dt><dd className="inline font-semibold">{draft.subject}</dd></div>
              <div><dt className="inline text-muted">Druh: </dt><dd className="inline">{KIND_LABEL[kind]}</dd></div>
              <div><dt className="inline text-muted">Komu: </dt><dd className="inline">{info.label}</dd></div>
            </dl>
            <p className="text-sm text-muted">Odeslané e-maily nejde vzít zpět. Rozesílání trvá podle počtu lidí i několik minut, nechte prosím stránku otevřenou.</p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmOpen(false)}>Zpět</button>
              <button type="button" className="btn btn-primary" onClick={send}><Send className="size-4" />Ano, rozeslat</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function History({ rows, onResume, busy }: { rows: BulkHistoryRow[]; onResume: (id: string) => void; busy: boolean }) {
  const toast = useToast();
  const [open, setOpen] = useState<Record<string, Detail | 'loading'>>({});
  const toggle = async (id: string) => {
    if (open[id]) { setOpen(({ [id]: _, ...rest }) => rest); return; }
    setOpen((o) => ({ ...o, [id]: 'loading' }));
    try { const d = await call<Detail>(`/admin/bulk-emails/${id}`); setOpen((o) => ({ ...o, [id]: d })); } catch (e) { toast((e as Error).message, 'error'); setOpen(({ [id]: _, ...rest }) => rest); }
  };
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-xl font-bold">Historie rozesílek</h2>
      {!rows.length && <p className="mt-3 text-base text-muted">Zatím jste žádný hromadný e-mail neposlali.</p>}
      <ul className="mt-3 divide-y divide-line">
        {rows.map((r) => {
          const d = open[r.id];
          return (
            <li key={r.id} className="py-4 first:pt-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-base font-semibold break-words">{r.subject}</p>
                  <p className="mt-0.5 text-sm text-muted">{fmt(r.createdAt)} · {KIND_LABEL[r.kind]} · {r.audience}{r.author ? ` · ${r.author}` : ''}</p>
                </div>
                <span className={`badge ${r.status === 'DONE' ? 'bg-brand-soft text-brand-ink' : 'bg-top-soft text-ink-2'}`}>{STATUS_LABEL[r.status]}</span>
              </div>
              <p className="mt-1.5 text-base tabular-nums">
                Odesláno <b>{r.sent}</b> z {r.total}
                {r.failed > 0 && <span className="text-danger"> · chyba {r.failed}</span>}
                {r.skipped > 0 && <span className="text-muted"> · přeskočeno {r.skipped}</span>}
                {r.remaining > 0 && <span> · čeká {r.remaining}</span>}
              </p>
              {r.lastError && <p className="mt-1 text-sm text-danger">{r.lastError}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => toggle(r.id)}>{d === 'loading' ? 'Načítám…' : d ? 'Skrýt' : 'Zobrazit e-mail'}</button>
                {r.status !== 'DONE' && r.remaining > 0 && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => onResume(r.id)}><Send className="size-4" />Pokračovat v rozesílání ({r.remaining})</button>}
              </div>
              {d && d !== 'loading' && (
                <div className="mt-3 space-y-3">
                  <iframe title={`E-mail ${r.subject}`} srcDoc={d.html} sandbox="" className="h-[480px] w-full rounded-xl border border-line bg-white" />
                  {d.problems.length > 0 && (
                    <details className="rounded-xl border border-line p-3 text-sm">
                      <summary className="cursor-pointer font-semibold">Komu e-mail neodešel ({d.problems.length})</summary>
                      <ul className="mt-2 space-y-1">{d.problems.map((p) => <li key={p.email} className="break-all"><b>{p.email}</b> – {p.status === 'SKIPPED' ? 'přeskočeno' : 'chyba'}: {p.error}</li>)}</ul>
                    </details>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
