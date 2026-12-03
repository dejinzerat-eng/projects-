'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowLeft, ArrowUp, ChevronRight, ExternalLink, Pencil, Plus, Search, Send, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SUPPORT_ACTION_KEYS, SUPPORT_ACTIONS, supportTopicLabel, TEAM_SENDER, type SupportAction } from '@dej/shared';
import { call } from '@/lib/client';
import { ago } from '@/lib/format';
import { useToast } from '../toast';
import { LinkPending } from './link-pending';

export interface SupportRow {
  id: string; ref: string; topic: string; status: string; email: string; name: string | null; registered: boolean; createdAt: string; lastMessageAt: string;
  messages: number; lastFromStaff: boolean; preview: string; fromTeam?: boolean; subject?: string | null;
}
export interface SupportList { rows: SupportRow[]; total: number; page: number; pages: number; counts: Record<string, number>; status: string }
export interface SupportDetail {
  id: string; ref: string; topic: string; status: string; email: string; name: string | null; pageUrl: string | null; faqQuestion: string | null; createdAt: string; closedAt: string | null;
  fromTeam?: boolean; subject?: string | null;
  messages: { id: string; fromStaff: boolean; staffName: string | null; body: string; createdAt: string }[];
  account: { id: string; name: string; email: string; status: string; createdAt: string; verified: boolean; listings: number; linked: boolean } | null;
}

const TABS: [string, string][] = [['OPEN', 'Čeká na nás'], ['ANSWERED', 'Odpověděli jsme'], ['CLOSED', 'Uzavřené'], ['ALL', 'Vše']];
const STATUS: Record<string, [string, string]> = { OPEN: ['Čeká na nás', 'bg-top-soft text-ink'], ANSWERED: ['Odpověděli jsme', 'bg-brand-soft text-brand-ink'], CLOSED: ['Uzavřeno', 'bg-surface-2'] };
const topicLabel = supportTopicLabel;
const when = (d: string) => new Date(d).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Seznam dotazů se záložkami podle stavu a hledáním (číslo dotazu, e-mail, jméno). */
export function SupportInbox({ data, q }: { data: SupportList; q: string }) {
  const router = useRouter();
  const [term, setTerm] = useState(q);
  const url = (o: { stav?: string; strana?: number }) => {
    const p = new URLSearchParams();
    const stav = o.stav ?? data.status;
    if (stav !== 'OPEN') p.set('stav', stav);
    if (q) p.set('q', q);
    if (o.strana && o.strana > 1) p.set('strana', String(o.strana));
    const s = p.toString();
    return s ? `/admin/podpora?${s}` : '/admin/podpora';
  };
  const all = Object.values(data.counts).reduce((a, b) => a + b, 0);
  return (
    <section className="space-y-4" aria-label="Dotazy na podporu">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Stav dotazů">
        {TABS.map(([k, l]) => (
          <Link key={k} href={url({ stav: k })} className={`chip ${data.status === k ? 'chip-active' : ''}`} aria-current={data.status === k ? 'true' : undefined}>
            {l}<span className={data.status === k ? '' : 'text-muted'}>{k === 'ALL' ? all : data.counts[k] ?? 0}</span><LinkPending />
          </Link>
        ))}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const p = new URLSearchParams(); if (data.status !== 'OPEN') p.set('stav', data.status); if (term.trim()) p.set('q', term.trim()); router.push(`/admin/podpora${p.size ? `?${p}` : ''}`); }}>
        <label htmlFor="sup-q" className="sr-only">Hledat dotaz</label>
        <input id="sup-q" className="input flex-1" placeholder="Číslo dotazu (PD-…), e-mail nebo jméno" value={term} onChange={(e) => setTerm(e.target.value)} />
        <button className="btn btn-outline shrink-0"><Search className="size-5" /><span className="hidden sm:inline">Hledat</span></button>
      </form>
      {data.rows.length ? (
        <ul className="card divide-y divide-line overflow-hidden">
          {data.rows.map((r) => {
            const [label, cls] = STATUS[r.status] ?? [r.status, 'bg-surface-2'];
            return (
              <li key={r.id}>
                <Link href={`/admin/podpora?dotaz=${r.id}${data.status !== 'OPEN' ? `&stav=${data.status}` : ''}`} className="flex items-center gap-3 p-4 hover:bg-surface-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold">{r.ref}</span>
                      <span className={`badge ${cls}`}>{label}</span>
                      {r.fromTeam ? <span className="badge bg-trust-soft text-trust">Zpráva od nás</span> : <span className="text-sm text-muted">{topicLabel(r.topic)}</span>}
                    </div>
                    {r.subject && <p className="mt-1 truncate text-[15px] font-semibold">{r.subject}</p>}
                    <p className="mt-1 truncate font-semibold">{r.name ? `${r.name} · ` : ''}{r.email}{!r.registered && <span className="font-normal text-muted"> (bez přihlášení)</span>}</p>
                    <p className="line-clamp-2 text-[15px] text-ink-2">{r.lastFromStaff ? <b>Vy: </b> : null}{r.preview}</p>
                    <p className="mt-0.5 text-sm text-muted">{ago(r.lastMessageAt)} · zpráv: {r.messages}</p>
                  </div>
                  <span className="shrink-0 text-muted"><LinkPending /><ChevronRight className="size-5" /></span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <p className="card p-6 text-center text-muted">{data.status === 'OPEN' && !q ? 'Žádný dotaz nečeká na odpověď. 🎉' : 'Nic nenalezeno.'}</p>}
      {data.pages > 1 && (
        <div className="flex items-center justify-between gap-3">
          {data.page > 1 ? <Link href={url({ strana: data.page - 1 })} className="btn btn-outline btn-sm">Předchozí<LinkPending /></Link> : <span />}
          <span className="text-sm text-muted">Strana {data.page} z {data.pages} · celkem {data.total}</span>
          {data.page < data.pages ? <Link href={url({ strana: data.page + 1 })} className="btn btn-outline btn-sm">Další<LinkPending /></Link> : <span />}
        </div>
      )}
    </section>
  );
}

/** Detail dotazu: celá konverzace, údaje o pisateli, odpověď a uzavření. */
export function SupportTicketDetail({ initial, back }: { initial: SupportDetail; back: string }) {
  const [t, setT] = useState(initial);
  const [text, setText] = useState('');
  const [close, setClose] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const router = useRouter();
  const [label, cls] = STATUS[t.status] ?? [t.status, 'bg-surface-2'];

  async function reply(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      setT(await call<SupportDetail>(`/admin/support/${t.id}/reply`, 'POST', { message: text, close }));
      setText(''); setClose(false);
      toast(close ? 'Odpověď odeslána a dotaz uzavřen' : 'Odpověď odeslána – přijde uživateli e-mailem');
      router.refresh();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  async function setStatus(status: 'OPEN' | 'CLOSED') {
    try { setT(await call<SupportDetail>(`/admin/support/${t.id}/status`, 'POST', { status })); toast(status === 'CLOSED' ? 'Dotaz uzavřen' : 'Dotaz znovu otevřen'); router.refresh(); } catch (err) { toast((err as Error).message, 'error'); }
  }

  return (
    <section className="space-y-4" aria-labelledby="sup-d-h">
      <Link href={back} className="inline-flex h-11 items-center gap-1.5 text-[15px] font-semibold text-brand-ink"><ArrowLeft className="size-5" />Zpět na dotazy<LinkPending /></Link>
      <div className="card space-y-2 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="sup-d-h" className="font-mono text-xl font-bold">{t.ref}</h2>
          <span className={`badge ${cls}`}>{label}</span>
          <span className="text-[15px] text-muted">{t.fromTeam ? 'Zprávu jsme začali my' : topicLabel(t.topic)} · {when(t.createdAt)}</span>
        </div>
        {t.subject && <p className="text-lg font-semibold">{t.subject}</p>}
        <p className="text-[15px]"><b>{t.name ?? 'Bez jména'}</b> · <a href={`mailto:${t.email}`} className="text-brand-ink underline">{t.email}</a></p>
        {t.account ? (
          <p className="text-[15px] text-ink-2">
            {t.fromTeam ? 'Komu' : t.account.linked ? 'Psal(a) přihlášený' : 'Psal(a) bez přihlášení, ale e-mail má u nás účet'}: <Link href={`/admin/uzivatele?q=${encodeURIComponent(t.account.email)}`} className="font-semibold text-brand-ink underline">{t.account.name}</Link>
            {' '}· inzerátů: <Link href={`/admin/inzeraty?uzivatel=${t.account.id}`} className="font-semibold text-brand-ink underline">{t.account.listings}</Link>
            {' '}· registrace {new Date(t.account.createdAt).toLocaleDateString('cs-CZ')}{t.account.verified ? '' : ' · e-mail neověřený'}{t.account.status !== 'ACTIVE' ? ` · účet ${t.account.status === 'BLOCKED' ? 'zablokovaný' : 'omezený'}` : ''}
          </p>
        ) : <p className="text-[15px] text-muted">Tento e-mail u nás nemá účet.</p>}
        {t.pageUrl && <p className="text-[15px] text-ink-2">{t.fromTeam ? 'Týká se inzerátu' : 'Psal(a) ze stránky'}: <a href={t.pageUrl} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-brand-ink underline">{t.pageUrl}<ExternalLink className="size-4" /></a></p>}
        {t.faqQuestion && <p className="text-[15px] text-ink-2">Předtím si přečetl(a) rychlou odpověď: „{t.faqQuestion}“</p>}
      </div>

      <ol className="space-y-3 text-[16px] leading-relaxed">
        {t.messages.map((m) => (
          <li key={m.id} className={`flex ${m.fromStaff ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[90%] rounded-2xl px-4 py-3 ${m.fromStaff ? 'rounded-br-md bg-brand-soft' : 'rounded-bl-md border border-line bg-surface'}`}>
              <p className="mb-1 text-sm font-semibold text-muted">{m.fromStaff ? `${t.fromTeam ? 'Zpráva' : 'Odpověď'} · ${m.staffName}` : (t.name ?? 'Uživatel')} · {when(m.createdAt)}</p>
              <p className="whitespace-pre-line break-words">{m.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <form onSubmit={reply} className="card space-y-3 p-4 sm:p-5">
        <label htmlFor="sup-reply" className="label">Odpověď uživateli</label>
        <textarea id="sup-reply" rows={6} maxLength={4000} className="input h-auto py-2.5" placeholder={`Dobrý den${t.name ? `, ${t.name}` : ''},\n\n`} value={text} onChange={(e) => setText(e.target.value)} />
        <p className="text-sm text-muted">Uživatel uvidí odesílatele „{t.fromTeam ? TEAM_SENDER : 'Podpora DEJINZERAT.cz'}“ (vaše jméno jen v administraci). Odpověď mu přijde e-mailem na {t.email} a uvidí ji i na webu.</p>
        <label className="flex items-center gap-3 text-[15px]"><input type="checkbox" className="size-5 accent-[var(--brand)]" checked={close} onChange={(e) => setClose(e.target.checked)} />Po odeslání dotaz uzavřít (vyřízeno)</label>
        {error && <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={busy || !text.trim()}><Send className="size-5" />{busy ? 'Odesílám…' : 'Odeslat odpověď'}</button>
          {t.status === 'CLOSED'
            ? <button type="button" onClick={() => setStatus('OPEN')} className="btn btn-outline">Znovu otevřít</button>
            : <button type="button" onClick={() => setStatus('CLOSED')} className="btn btn-outline">Uzavřít bez odpovědi</button>}
        </div>
      </form>
    </section>
  );
}

/* ---------- Rychlé odpovědi pomocníka ---------- */

interface Faq { id: string; question: string; answer: string; keywords: string; linkLabel: string | null; linkUrl: string | null; link2Label: string | null; link2Url: string | null; action: SupportAction | null; active: boolean; views: number; helpful: number; notHelpful: number }
type Draft = Omit<Faq, 'id' | 'views' | 'helpful' | 'notHelpful'>;
const EMPTY: Draft = { question: '', answer: '', keywords: '', linkLabel: '', linkUrl: '', link2Label: '', link2Url: '', action: null, active: true };

/** Úprava rychlých odpovědí: přidat, upravit, skrýt, smazat, pořadí. Akci lze vybrat jen z pevného seznamu. */
export function SupportFaqEditor() {
  const [rows, setRows] = useState<Faq[] | null>(null);
  const [edit, setEdit] = useState<{ id: string | null; d: Draft } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => { call<Faq[]>('/admin/support-faq').then(setRows, (e) => setError((e as Error).message)); }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit) return;
    setBusy(true); setError(null);
    try {
      const body = { ...edit.d, linkLabel: edit.d.linkLabel || undefined, linkUrl: edit.d.linkUrl || undefined, link2Label: edit.d.link2Label || undefined, link2Url: edit.d.link2Url || undefined };
      const f = edit.id ? await call<Faq>(`/admin/support-faq/${edit.id}`, 'PUT', body) : await call<Faq>('/admin/support-faq', 'POST', body);
      setRows((r) => (edit.id ? r!.map((x) => (x.id === f.id ? f : x)) : [...r!, f]));
      setEdit(null);
      toast('Uloženo – na webu se projeví hned');
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  async function remove(f: Faq) {
    if (!confirm(`Opravdu smazat rychlou odpověď „${f.question}“?`)) return;
    try { await call(`/admin/support-faq/${f.id}`, 'DELETE'); setRows((r) => r!.filter((x) => x.id !== f.id)); toast('Smazáno'); } catch (err) { toast((err as Error).message, 'error'); }
  }
  async function move(i: number, dir: -1 | 1) {
    const r = [...rows!]; const j = i + dir;
    if (j < 0 || j >= r.length) return;
    [r[i], r[j]] = [r[j], r[i]];
    setRows(r);
    try { setRows(await call<Faq[]>('/admin/support-faq/order', 'POST', { ids: r.map((x) => x.id) })); } catch (err) { toast((err as Error).message, 'error'); }
  }
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setEdit((e) => (e ? { ...e, d: { ...e.d, [k]: v } } : e));

  if (!rows) return error ? <p role="alert" className="card p-6 text-danger">{error}</p> : <p className="text-muted" role="status">Načítám…</p>;
  return (
    <section className="space-y-4" aria-label="Rychlé odpovědi">
      <p className="max-w-3xl text-[15px] text-ink-2">
        Okno Podpora začíná pozdravem „Dobrý den, čím Vám můžeme pomoci?“ a nabídne tyto otázky jako tlačítka (v tomto pořadí). Když člověk napíše vlastní otázku,
        hledá se shoda se slovy otázky a s klíčovými slovy. Nepomůže-li odpověď, jedním klepnutím napíše vám.
      </p>
      {!edit && <button type="button" onClick={() => setEdit({ id: null, d: EMPTY })} className="btn btn-primary"><Plus className="size-5" />Přidat rychlou odpověď</button>}
      {edit && (
        <form onSubmit={save} className="card space-y-4 p-4 sm:p-5" aria-label={edit.id ? 'Upravit rychlou odpověď' : 'Nová rychlá odpověď'}>
          <div><label htmlFor="fq-q" className="label">Otázka (text tlačítka)</label><input id="fq-q" className="input" maxLength={120} required value={edit.d.question} onChange={(e) => set('question', e.target.value)} /></div>
          <div><label htmlFor="fq-a" className="label">Odpověď</label><textarea id="fq-a" rows={5} maxLength={1500} required className="input h-auto py-2.5" value={edit.d.answer} onChange={(e) => set('answer', e.target.value)} /></div>
          <div>
            <label htmlFor="fq-k" className="label">Klíčová slova (nepovinné)</label>
            <input id="fq-k" className="input" maxLength={500} placeholder="např. heslo zapomněl přihlásit" value={edit.d.keywords} onChange={(e) => set('keywords', e.target.value)} />
            <p className="mt-1 text-sm text-muted">Slova, která lidé napíšou, když se ptají na totéž jinak. Diakritika ani tvary slov nevadí.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label htmlFor="fq-ll" className="label">Text odkazu (nepovinné)</label><input id="fq-ll" className="input" maxLength={60} placeholder="Ceník" value={edit.d.linkLabel ?? ''} onChange={(e) => set('linkLabel', e.target.value)} /></div>
            <div><label htmlFor="fq-lu" className="label">Adresa odkazu</label><input id="fq-lu" className="input" maxLength={500} placeholder="/cenik" value={edit.d.linkUrl ?? ''} onChange={(e) => set('linkUrl', e.target.value)} /></div>
            <div><label htmlFor="fq-ll2" className="label">Text druhého odkazu (nepovinné)</label><input id="fq-ll2" className="input" maxLength={60} placeholder="Přihláška realitní kanceláře" value={edit.d.link2Label ?? ''} onChange={(e) => set('link2Label', e.target.value)} /></div>
            <div><label htmlFor="fq-lu2" className="label">Adresa druhého odkazu</label><input id="fq-lu2" className="input" maxLength={500} placeholder="/pridat-realitni-kancelar" value={edit.d.link2Url ?? ''} onChange={(e) => set('link2Url', e.target.value)} /></div>
          </div>
          <div>
            <label htmlFor="fq-act" className="label">Co okno Podpora udělá rovnou (nepovinné)</label>
            <select id="fq-act" className="input" value={edit.d.action ?? ''} onChange={(e) => set('action', (e.target.value || null) as SupportAction | null)}>
              <option value="">Nic – jen odpověď</option>
              {SUPPORT_ACTION_KEYS.map((k) => <option key={k} value={k}>{SUPPORT_ACTIONS[k].label}</option>)}
            </select>
            <p className="mt-1 text-sm text-muted">Jen z tohoto seznamu. Akce se vždy týká jen účtu toho, kdo píše, a uživatel ji potvrdí tlačítkem.</p>
          </div>
          <label className="flex items-center gap-3 text-[15px]"><input type="checkbox" className="size-5 accent-[var(--brand)]" checked={edit.d.active} onChange={(e) => set('active', e.target.checked)} />Zobrazovat na webu</label>
          {error && <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger">{error}</p>}
          <div className="flex gap-2"><button className="btn btn-primary" disabled={busy}>{busy ? 'Ukládám…' : 'Uložit'}</button><button type="button" onClick={() => { setEdit(null); setError(null); }} className="btn btn-outline">Zrušit</button></div>
        </form>
      )}
      <ul className="space-y-3">
        {rows.map((f, i) => (
          <li key={f.id} className={`card p-4 ${f.active ? '' : 'opacity-60'}`}>
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{f.question}{!f.active && <span className="badge ml-2 bg-surface-2">Skryto</span>}</p>
                <p className="mt-1 line-clamp-3 whitespace-pre-line text-[15px] text-ink-2">{f.answer}</p>
                <p className="mt-1.5 text-sm text-muted">
                  {f.action && <>Umí rovnou: <b>{SUPPORT_ACTIONS[f.action]?.label ?? f.action}</b> · </>}
                  {f.linkUrl && <>Odkaz: {f.linkLabel} ({f.linkUrl}) · </>}
                  {f.link2Url && <>Odkaz 2: {f.link2Label} ({f.link2Url}) · </>}
                  Zobrazeno {f.views}× · pomohlo {f.helpful} · nepomohlo {f.notHelpful}
                </p>
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="btn btn-ghost btn-sm px-2" aria-label="Posunout nahoru"><ArrowUp className="size-5" /></button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} className="btn btn-ghost btn-sm px-2" aria-label="Posunout dolů"><ArrowDown className="size-5" /></button>
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => { setError(null); setEdit({ id: f.id, d: { question: f.question, answer: f.answer, keywords: f.keywords, linkLabel: f.linkLabel ?? '', linkUrl: f.linkUrl ?? '', link2Label: f.link2Label ?? '', link2Url: f.link2Url ?? '', action: f.action, active: f.active } }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="btn btn-outline btn-sm"><Pencil className="size-4" />Upravit</button>
              <button type="button" onClick={() => remove(f)} className="btn btn-danger btn-sm"><Trash2 className="size-4" />Smazat</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
