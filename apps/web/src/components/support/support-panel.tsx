'use client';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, ChevronRight, Send, UserRound, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { scoreFaq, SUPPORT_ACTIONS, SUPPORT_GREETING, SUPPORT_TOPIC_KEYS, SUPPORT_TOPICS, type SupportAction, type SupportTopic } from '@dej/shared';
import { Turnstile, useProviders } from '@/components/auth-forms';
import { call } from '@/lib/client';
import { rememberTicket } from './support-store';

export interface SupportMe { email: string; name: string; verified: boolean }
interface Faq { id: string; question: string; answer: string; keywords: string; linkLabel: string | null; linkUrl: string | null; link2Label?: string | null; link2Url?: string | null; action: SupportAction | null }
type Item =
  | { kind: 'us'; text: string }
  | { kind: 'me'; text: string }
  | { kind: 'answer'; faq: Faq }
  | { kind: 'suggest'; faqs: Faq[] }
  | { kind: 'thanks' };

/** Záznam v historii prohlížeče, aby systémové Zpět (Android, gesto na iPhonu) krokovalo okno a nezavřelo stránku. */
const HISTORY_KEY = 'dejSupport';

let faqCache: Promise<Faq[]> | undefined;
const loadFaq = () => (faqCache ??= call<Faq[]>('/support/faq').catch((e) => { faqCache = undefined; throw e; }));

/** Odkaz z rychlé odpovědi jen na náš web nebo https (stejné pravidlo jako v API). */
const safeLink = (u: string | null) => (u && (/^\/(?![/\\])/.test(u) || /^https:\/\//i.test(u)) ? u : null);

/**
 * Okno „Podpora DEJINZERAT.cz“: pozdrav, rychlé odpovědi (tlačítka i napsaná otázka), pár akcí, které jdou udělat
 * rovnou (vždy přes běžné API a jen pro vlastní účet), a „Napsat člověku“ → dotaz do Administrace › Podpora.
 */
export function SupportPanel({ open, onClose, me, page }: { open: boolean; onClose: () => void; me: SupportMe | null; page: string }) {
  const [faqs, setFaqs] = useState<Faq[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [text, setText] = useState('');
  const [view, setView] = useState<'chat' | 'form'>('chat');
  const [draft, setDraft] = useState<{ message: string; topic: SupportTopic | null; faqId?: string }>({ message: '', topic: null });
  const end = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const lastFaq = useRef<string | undefined>(undefined);
  const inHistory = useRef(false);
  const closing = useRef(false);
  const deep = view === 'form' || items.length > 0;
  const nav = useRef({ deep, back: () => {}, close: () => {}, onClose });

  useEffect(() => { loadFaq().then(setFaqs, () => setFailed(true)); }, []);
  useEffect(() => { if (open) closeBtn.current?.focus(); }, [open]);

  /** Krok zpět uvnitř okna: z formuláře zpět k odpovědím, z odpovědí zpět na seznam otázek. */
  function back() {
    if (view === 'form') setView('chat');
    else { setItems([]); lastFaq.current = undefined; }
  }
  /** Zavřít okno (křížek, Esc, klepnutí vedle) – i se záznamem v historii, aby v ní nezůstal prázdný krok. */
  function close() {
    if (inHistory.current && window.history.state?.[HISTORY_KEY]) { closing.current = true; window.history.back(); }
    else { inHistory.current = false; onClose(); }
  }
  nav.current = { deep, back, close, onClose };

  useEffect(() => {
    if (!open) return;
    closing.current = false;
    if (!window.history.state?.[HISTORY_KEY]) window.history.pushState({ [HISTORY_KEY]: true }, '');
    inHistory.current = true;
    // Systémové Zpět: nejdřív o krok zpět v okně, teprve na začátku okno zavře
    const onPop = () => {
      inHistory.current = false;
      if (!closing.current && nav.current.deep) {
        nav.current.back();
        window.history.pushState({ [HISTORY_KEY]: true }, '');
        inHistory.current = true;
      } else { closing.current = false; nav.current.onClose(); }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') nav.current.close(); };
    window.addEventListener('keydown', esc);
    // Na mobilu se pod oknem nehýbe stránka
    const prev = document.body.style.overflow;
    if (window.matchMedia('(max-width: 767px)').matches) document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', esc); document.body.style.overflow = prev; };
  }, [open]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [items, view]);

  const push = (...x: Item[]) => setItems((cur) => [...cur, ...x]);
  function showAnswer(f: Faq) {
    lastFaq.current = f.id;
    push({ kind: 'me', text: f.question }, { kind: 'answer', faq: f });
    void call(`/support/faq/${f.id}/view`, 'POST').catch(() => undefined);
  }
  function ask(e: React.FormEvent) {
    e.preventDefault();
    const q = text.trim();
    if (!q) return;
    setText('');
    const found = scoreFaq(q, faqs ?? []);
    // Jistá shoda (klíčové slovo a žádná stejně dobrá další) → rovnou odpověď, jinak nabídka 1–3 otázek
    const sure = found.length && found[0].score >= 2 && (found.length === 1 || found[1].score < found[0].score);
    if (sure) { const f = found[0].faq; lastFaq.current = f.id; push({ kind: 'me', text: q }, { kind: 'answer', faq: f }); void call(`/support/faq/${f.id}/view`, 'POST').catch(() => undefined); }
    else if (found.length) push({ kind: 'me', text: q }, { kind: 'suggest', faqs: found.map((x) => x.faq) });
    else {
      push({ kind: 'me', text: q }, { kind: 'us', text: 'Na tohle vám rádi odpovíme osobně. Zkontrolujte prosím zprávu níže a odešlete ji.' });
      toHuman(q);
    }
  }
  function toHuman(message = '', faqId = lastFaq.current) {
    if (faqId && !message) void call(`/support/faq/${faqId}/feedback`, 'POST', { helpful: false }).catch(() => undefined);
    const lastAsked = [...items].reverse().find((i): i is { kind: 'me'; text: string } => i.kind === 'me');
    setDraft({ message: message || (lastAsked && !faqs?.some((f) => f.question === lastAsked.text) ? lastAsked.text : ''), topic: null, faqId });
    setView('form');
  }
  function helped(faqId: string) {
    void call(`/support/faq/${faqId}/feedback`, 'POST', { helpful: true }).catch(() => undefined);
    push({ kind: 'thanks' });
  }

  if (!open) return null;
  return (
    <>
      <div className="fixed inset-0 z-[64] bg-black/30 md:hidden" onClick={close} aria-hidden />
      <section
        role="dialog" aria-modal="true" aria-labelledby="sp-title"
        className="animate-fade-up fixed inset-x-0 bottom-0 z-[65] flex h-[min(88dvh,720px)] flex-col overflow-hidden rounded-t-3xl border border-line bg-paper shadow-pop md:inset-x-auto md:bottom-6 md:right-6 md:h-[min(640px,calc(100dvh-3rem))] md:w-[400px] md:rounded-3xl"
      >
        <header className="flex items-center gap-3 border-b border-line bg-surface px-4 py-3">
          {deep
            ? <button type="button" onClick={back} className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 active:scale-95" aria-label={view === 'form' ? 'Zpět' : 'Zpět na otázky'} title="Zpět"><ArrowLeft className="size-6" /></button>
            // eslint-disable-next-line @next/next/no-img-element
            : <img src="/icon.svg" alt="" className="size-10 rounded-xl" />}
          <div className="min-w-0 flex-1">
            <h2 id="sp-title" className="text-[17px] font-bold leading-tight">Podpora DEJINZERAT.cz</h2>
            <p className="text-sm text-muted">{view === 'form' ? 'Napište nám, odpoví vám člověk' : 'Rádi poradíme'}</p>
          </div>
          <button ref={closeBtn} type="button" onClick={close} className="grid size-11 place-items-center rounded-full hover:bg-surface-2" aria-label="Zavřít podporu"><X className="size-6" /></button>
        </header>

        {view === 'chat' ? (
          <>
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 text-[16px] leading-relaxed" aria-live="polite">
              <Bubble>{SUPPORT_GREETING}</Bubble>
              {!faqs && !failed && <p className="flex items-center gap-2 text-muted"><span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />Načítám časté dotazy…</p>}
              {failed && <Bubble>Časté dotazy se teď nepodařilo načíst. Napište nám prosím přímo – odpoví vám člověk z podpory.</Bubble>}
              {faqs && !items.length && <Chips faqs={faqs} onPick={showAnswer} />}
              {items.map((it, i) => {
                if (it.kind === 'me') return <div key={i} className="flex justify-end"><p className="max-w-[85%] rounded-2xl rounded-br-md bg-brand px-3.5 py-2.5 text-white">{it.text}</p></div>;
                if (it.kind === 'us') return <Bubble key={i}>{it.text}</Bubble>;
                if (it.kind === 'thanks') return (
                  <div key={i} className="space-y-3">
                    <Bubble>Rádi jsme pomohli. Potřebujete ještě něco?</Bubble>
                    {faqs && <Chips faqs={faqs} onPick={showAnswer} />}
                  </div>
                );
                if (it.kind === 'suggest') return (
                  <div key={i} className="space-y-3">
                    <Bubble>Tohle by vám mohlo pomoct:</Bubble>
                    <Chips faqs={it.faqs} onPick={showAnswer} />
                    <button type="button" onClick={() => toHuman()} className="btn btn-outline w-full"><UserRound className="size-5" />Nic z toho – napsat člověku</button>
                    <button type="button" onClick={back} className="btn btn-outline w-full"><ArrowLeft className="size-5" />Zpět na otázky</button>
                  </div>
                );
                return <Answer key={i} faq={it.faq} me={me} page={page} last={i === items.length - 1} onHelped={() => helped(it.faq.id)} onHuman={() => toHuman('', it.faq.id)} onBack={back} onClose={onClose} />;
              })}
              <div ref={end} />
            </div>
            <div className="border-t border-line bg-surface p-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
              <form onSubmit={ask} className="flex gap-2">
                <label htmlFor="sp-q" className="sr-only">Napište svůj dotaz</label>
                <input id="sp-q" className="input flex-1" placeholder="Napište svůj dotaz…" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} autoComplete="off" enterKeyHint="send" />
                <button className="btn btn-primary w-12 shrink-0 px-0" aria-label="Odeslat dotaz" disabled={!text.trim()}><Send className="size-5" /></button>
              </form>
              <button type="button" onClick={() => toHuman()} className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold text-brand-ink hover:bg-surface-2"><UserRound className="size-5" />Napsat člověku z podpory</button>
            </div>
          </>
        ) : (
          <TicketForm me={me} page={page} draft={draft} onClose={onClose} />
        )}
      </section>
    </>
  );
}

function Bubble({ children }: { children: React.ReactNode }) {
  return <div className="max-w-[90%] rounded-2xl rounded-bl-md bg-surface px-3.5 py-2.5 shadow-[var(--shadow-card)]">{children}</div>;
}

function Chips({ faqs, onPick }: { faqs: Faq[]; onPick: (f: Faq) => void }) {
  return (
    <ul className="space-y-2" aria-label="Časté dotazy">
      {faqs.map((f) => (
        <li key={f.id}>
          <button type="button" onClick={() => onPick(f)} className="flex min-h-12 w-full items-center gap-2 rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-left text-[16px] font-medium transition hover:border-ink-2 active:scale-[0.98]">
            <span className="flex-1">{f.question}</span><ChevronRight className="size-5 shrink-0 text-muted" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Answer({ faq, me, page, last, onHelped, onHuman, onBack, onClose }: { faq: Faq; me: SupportMe | null; page: string; last: boolean; onHelped: () => void; onHuman: () => void; onBack: () => void; onClose: () => void }) {
  const links = [[faq.linkLabel, safeLink(faq.linkUrl)], [faq.link2Label, safeLink(faq.link2Url ?? null)]]
    .filter((l): l is [string, string] => !!l[0] && !!l[1]);
  return (
    <div className="space-y-3">
      <Bubble>
        <p className="whitespace-pre-line">{faq.answer}</p>
        {links.length > 0 && (
          <span className="mt-1 flex flex-col items-start">
            {links.map(([label, href]) => href.startsWith('/')
              ? <Link key={href} href={href} onClick={onClose} className="inline-flex min-h-11 items-center gap-1 font-semibold text-brand-ink underline">{label}<ChevronRight className="size-4" /></Link>
              : <a key={href} href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold text-brand-ink underline">{label}<ChevronRight className="size-4" /></a>)}
          </span>
        )}
      </Bubble>
      {faq.action && <ActionBox action={faq.action} me={me} page={page} />}
      {last && (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-muted">Pomohlo vám to?</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={onHelped} className="btn btn-outline">Ano, děkuji</button>
            <button type="button" onClick={onHuman} className="btn btn-outline"><UserRound className="size-5" />Napsat člověku</button>
          </div>
          <button type="button" onClick={onBack} className="btn btn-outline w-full"><ArrowLeft className="size-5" />Zpět na otázky</button>
        </div>
      )}
    </div>
  );
}

/* ---------- Akce, které jdou udělat rovnou (jen vlastní účet, běžné API, klepnutí = potvrzení) ---------- */

function ActionBox({ action, me, page }: { action: SupportAction; me: SupportMe | null; page: string }) {
  const def = SUPPORT_ACTIONS[action];
  if (def.needsLogin && !me) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-3.5">
        <p className="text-[15px]">Tohle za vás uděláme rovnou, jen se nejdřív přihlaste.</p>
        <Link href={`/prihlaseni?zpet=${encodeURIComponent(`${page}#podpora`)}`} className="btn btn-primary mt-3 w-full">Přihlásit se</Link>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-brand/40 bg-brand-soft/60 p-3.5">
      {action === 'RESET_PASSWORD' && <ResetPassword me={me} />}
      {action === 'RESEND_VERIFICATION' && me && <ResendVerification me={me} />}
      {action === 'RENEW_LISTINGS' && <RenewListings />}
    </div>
  );
}

function useRun() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return { busy, error, run };
}
const Err = ({ error }: { error: string | null }) => (error ? <p role="alert" className="mt-2 rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-danger">{error}</p> : null);
const Done = ({ children }: { children: React.ReactNode }) => <p role="status" className="flex items-start gap-2 text-[15px] font-medium"><CheckCircle2 className="mt-0.5 size-5 shrink-0 text-brand" /><span>{children}</span></p>;

function ResetPassword({ me }: { me: SupportMe | null }) {
  const providers = useProviders();
  const siteKey = providers?.captchaSiteKey;
  const [email, setEmail] = useState(me?.email ?? '');
  const [captcha, setCaptcha] = useState('');
  const [reset, setReset] = useState(0);
  const [done, setDone] = useState(false);
  const { busy, error, run } = useRun();
  if (done) return <Done>Pokud u nás účet s e-mailem {email} máme, právě jsme na něj poslali odkaz na nové heslo. Platí 1 hodinu.</Done>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); void run(async () => {
      if (siteKey && !captcha) throw new Error('Potvrďte prosím, že nejste robot.');
      try { await call('/auth/password/forgot', 'POST', { email, ...(captcha ? { captcha } : {}) }); } catch (err) { if (siteKey) setReset((n) => n + 1); throw err; }
      setDone(true);
    }); }} className="space-y-3">
      {me
        ? <p className="text-[15px]">Pošleme odkaz na nové heslo na <b>{me.email}</b>.</p>
        : <div><label htmlFor="sp-reset" className="label">Váš e-mail</label><input id="sp-reset" type="email" required autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>}
      {siteKey && <Turnstile siteKey={siteKey} onToken={setCaptcha} resetKey={reset} />}
      <button className="btn btn-primary w-full" disabled={busy || providers === null || !email.trim()}>{busy ? 'Posílám…' : SUPPORT_ACTIONS.RESET_PASSWORD.label}</button>
      <Err error={error} />
    </form>
  );
}

function ResendVerification({ me }: { me: SupportMe }) {
  const [done, setDone] = useState(false);
  const { busy, error, run } = useRun();
  if (me.verified) return <Done>Váš e-mail {me.email} už je ověřený, není potřeba nic dělat.</Done>;
  if (done) return <Done>Hotovo, ověřovací e-mail jsme poslali na {me.email}. Odkaz v něm platí 48 hodin.</Done>;
  return (
    <>
      <p className="text-[15px]">Pošleme ověřovací e-mail znovu na <b>{me.email}</b>.</p>
      <button type="button" onClick={() => void run(async () => { await call('/auth/resend-verification', 'POST'); setDone(true); })} className="btn btn-primary mt-3 w-full" disabled={busy}>{busy ? 'Posílám…' : SUPPORT_ACTIONS.RESEND_VERIFICATION.label}</button>
      <Err error={error} />
    </>
  );
}

type MyListing = { id: string; title: string; status: string; expiresAt: string | null };
const SOON_MS = 7 * 864e5;
function RenewListings() {
  const [rows, setRows] = useState<MyListing[] | null>(null);
  const [renewed, setRenewed] = useState<Set<string>>(new Set());
  const { busy, error, run } = useRun();
  const [busyId, setBusyId] = useState<string | null>(null);
  useEffect(() => {
    void run(async () => {
      const all = await call<MyListing[]>('/me/listings');
      setRows(all.filter((l) => l.status === 'EXPIRED' || (['ACTIVE', 'RESERVED'].includes(l.status) && l.expiresAt && new Date(l.expiresAt).getTime() - Date.now() < SOON_MS)));
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows) return error ? <Err error={error} /> : <p className="flex items-center gap-2 text-[15px] text-muted"><span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />Hledám vaše inzeráty…</p>;
  if (!rows.length) return <Done>Žádný váš inzerát teď prodloužení nepotřebuje – všem zbývá víc než 7 dní.</Done>;
  return (
    <div>
      <p className="text-[15px]">Tyto inzeráty brzy končí nebo už skončily. Klepnutím je prodloužíte o 30 dní zdarma:</p>
      <ul className="mt-3 space-y-2">
        {rows.map((l) => (
          <li key={l.id} className="rounded-xl bg-surface p-3">
            <p className="font-semibold">{l.title}</p>
            <p className="text-sm text-muted">{l.status === 'EXPIRED' ? 'Skončil' : `Končí ${new Date(l.expiresAt!).toLocaleDateString('cs-CZ')}`}</p>
            {renewed.has(l.id)
              ? <p className="mt-2"><Done>Prodlouženo o 30 dní</Done></p>
              : <button type="button" disabled={busy} onClick={() => { setBusyId(l.id); void run(async () => { await call(`/listings/${l.id}/renew`, 'POST'); setRenewed((s) => new Set(s).add(l.id)); }).finally(() => setBusyId(null)); }} className="btn btn-primary btn-sm mt-2 w-full">{busyId === l.id ? 'Prodlužuji…' : 'Prodloužit o 30 dní'}</button>}
          </li>
        ))}
      </ul>
      <Err error={error} />
    </div>
  );
}

/* ---------- Napsat člověku ---------- */

function TicketForm({ me, page, draft, onClose }: { me: SupportMe | null; page: string; draft: { message: string; topic: SupportTopic | null; faqId?: string }; onClose: () => void }) {
  const providers = useProviders();
  const siteKey = me ? null : providers?.captchaSiteKey;
  const [topic, setTopic] = useState<SupportTopic | null>(draft.topic);
  const [message, setMessage] = useState(draft.message);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [captcha, setCaptcha] = useState('');
  const [reset, setReset] = useState(0);
  const [sent, setSent] = useState<{ ref: string; key: string } | null>(null);
  const { busy, error, run } = useRun();
  const fax = useRef<HTMLInputElement>(null);

  if (sent) {
    return (
      <div className="flex-1 overflow-y-auto px-5 py-6 text-[16px]" role="status">
        <CheckCircle2 className="size-12 text-brand" />
        <h3 className="mt-3 text-xl font-bold">Děkujeme, zprávu máme</h3>
        <p className="mt-2">Číslo vašeho dotazu je <b className="select-all font-mono">{sent.ref}</b>. Odpoví vám člověk z podpory co nejdříve – odpověď přijde na e-mail <b>{me?.email ?? email}</b> a uvidíte ji i tady na webu.</p>
        <Link href={`/podpora/${sent.ref}?k=${encodeURIComponent(sent.key)}`} onClick={onClose} className="btn btn-primary mt-6 w-full">Zobrazit můj dotaz</Link>
        <button type="button" onClick={onClose} className="btn btn-outline mt-2 w-full">Zavřít</button>
      </div>
    );
  }
  return (
    <form className="flex flex-1 flex-col overflow-hidden" noValidate onSubmit={(e) => { e.preventDefault(); void run(async () => {
      if (!topic) throw new Error('Vyberte prosím, čeho se dotaz týká.');
      if (siteKey && !captcha) throw new Error('Potvrďte prosím, že nejste robot.');
      try {
        const r = await call<{ ref: string; key: string }>('/support/tickets', 'POST', {
          topic, message, pageUrl: page, faqId: draft.faqId, ...(me ? {} : { email, name }), ...(captcha ? { captcha } : {}), ...(fax.current?.value ? { fax: fax.current.value } : {}),
        });
        rememberTicket(r.ref, r.key);
        setSent(r);
      } catch (err) { if (siteKey) setReset((n) => n + 1); throw err; }
    }); }}>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 text-[16px]">
        <Bubble>Teď vám odpoví člověk z podpory. Napište, s čím potřebujete pomoct – odpověď vám pošleme e-mailem a uvidíte ji i tady na webu.</Bubble>
        <fieldset>
          <legend className="label">Čeho se dotaz týká?</legend>
          <div className="flex flex-wrap gap-2">
            {SUPPORT_TOPIC_KEYS.map((k) => (
              <button key={k} type="button" aria-pressed={topic === k} onClick={() => setTopic(k)} className={`chip ${topic === k ? 'chip-active' : ''}`}>{SUPPORT_TOPICS[k]}</button>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="sp-msg" className="label">Vaše zpráva</label>
          <textarea id="sp-msg" required rows={5} maxLength={4000} className="input h-auto py-2.5" placeholder="Např. odkaz na inzerát a co přesně nejde." value={message} onChange={(e) => setMessage(e.target.value)} />
        </div>
        {me ? (
          <p className="text-[15px] text-muted">Odpověď pošleme na <b className="text-ink">{me.email}</b>.</p>
        ) : (
          <>
            <div><label htmlFor="sp-email" className="label">Váš e-mail (sem pošleme odpověď)</label><input id="sp-email" type="email" required autoComplete="email" inputMode="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div><label htmlFor="sp-name" className="label">Jméno (nepovinné)</label><input id="sp-name" autoComplete="name" maxLength={60} className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
          </>
        )}
        {/* Past na roboty – člověk pole nevidí ani nevyplní */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden"><label htmlFor="sp-fax">Fax</label><input id="sp-fax" ref={fax} tabIndex={-1} autoComplete="off" /></div>
        {siteKey && <Turnstile siteKey={siteKey} onToken={setCaptcha} resetKey={reset} />}
        <p className="text-sm text-muted">Údaje použijeme jen k vyřízení dotazu a po 12 měsících je smažeme. <Link href="/stranka/ochrana-udaju" target="_blank" className="underline">Ochrana osobních údajů</Link></p>
      </div>
      <div className="border-t border-line bg-surface p-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <Err error={error} />
        <button className="btn btn-primary mt-0 w-full" disabled={busy || (!me && providers === null)}>{busy ? 'Odesílám…' : 'Odeslat podpoře'}</button>
      </div>
    </form>
  );
}
