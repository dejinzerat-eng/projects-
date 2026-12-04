'use client';
import Link from 'next/link';
import { CheckCircle2, Mail, MessageSquare, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { call } from '@/lib/client';
import { useToast } from '../toast';
import { LinkPending } from './link-pending';

/** Komu zprávu posíláme (z Admin › Uživatelé nebo z inzerátu). Bez `user` se e-mail zadá v okně (Admin › Podpora). */
export interface MessageTarget { id: string; name: string; email?: string }
interface Sent { id: string; ref: string; emailed: boolean; to: Required<MessageTarget> }

/** Na smazané účty a účty bez e-mailu (*.invalid) e-mail neodejde – zprávu uvidí jen na webu. */
const hasEmail = (email: string) => !/\.invalid$/i.test(email);
const HISTORY_KEY = 'dejMessageUser';

/**
 * Tlačítko „Napsat zprávu“ + okno s předmětem a textem. Zpráva přijde uživateli do Zpráv na webu, do zvonečku
 * a (když je zaškrtnuto) e-mailem; uživatel může odpovědět a odpověď přijde do Administrace › Podpora.
 * docs/ZPRAVY-OD-ADMINISTRACE.md
 */
export function TeamMessageButton({ user, listing, label = 'Napsat zprávu', className = 'btn btn-outline btn-sm' }: {
  user?: MessageTarget; listing?: { id: string; title: string }; label?: string; className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} aria-haspopup="dialog"><MessageSquare className="size-4" />{label}</button>
      {open && <MessageDialog user={user} listing={listing} onClose={() => setOpen(false)} />}
    </>
  );
}

function MessageDialog({ user, listing, onClose }: { user?: MessageTarget; listing?: { id: string; title: string }; onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState(listing ? `Váš inzerát „${listing.title.slice(0, 90)}“` : '');
  const [text, setText] = useState(`Dobrý den${user ? `, ${user.name}` : ''},\n\n`);
  const [sendEmail, setSendEmail] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const toast = useToast();
  const emailOk = !user?.email || hasEmail(user.email);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const inHistory = useRef(false);

  // Otevření = záznam v historii: Zpět v telefonu (tlačítko i gesto) okno jen zavře a stránka pod ním zůstane.
  useEffect(() => {
    if (!window.history.state?.[HISTORY_KEY]) window.history.pushState({ ...window.history.state, [HISTORY_KEY]: true }, '');
    inHistory.current = true;
    const onPop = () => { inHistory.current = false; onCloseRef.current(); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const close = () => {
    if (inHistory.current && window.history.state?.[HISTORY_KEY]) window.history.back();
    else onCloseRef.current();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) close(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const r = await call<Sent>('/admin/support/message', 'POST', {
        ...(user ? { userId: user.id } : { email: email.trim() }), ...(listing ? { listingId: listing.id } : {}),
        subject, message: text, sendEmail: sendEmail && emailOk,
      });
      setSent(r);
      toast(r.emailed ? 'Zpráva odeslána – na webu i e-mailem' : 'Zpráva odeslána – uživatel ji uvidí na webu');
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  const tooShort = subject.trim().length < 3 || text.replace(/^Dobrý den[^\n]*\n*/, '').trim().length < 5 || (!user && !email.includes('@'));
  return (
    <div className="fixed inset-0 z-[70] grid place-items-end sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby="msg-u-t">
      <div className="absolute inset-0 bg-ink/40" onClick={() => !busy && close()} />
      <div className="animate-fade-up relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-surface p-5 sm:rounded-3xl sm:p-6">
        <button type="button" onClick={close} disabled={busy} className="btn btn-ghost absolute right-3 top-3 size-11 p-0" aria-label="Zavřít"><X className="size-6" /></button>
        {sent ? (
          <div className="space-y-4 pr-8" role="status">
            <h2 id="msg-u-t" className="flex items-center gap-2 text-xl font-bold"><CheckCircle2 className="size-7 text-brand" />Zpráva odeslána</h2>
            <p className="text-[16px] leading-relaxed">
              <b>{sent.to.name}</b> ({sent.to.email}) ji uvidí na webu ve <b>Zprávách</b> a ve zvonečku upozornění
              {sent.emailed ? <>, a přišla mu i <b>e-mailem</b>.</> : <>. E-mailem neodešla{emailOk ? ' (nechali jste to vypnuté)' : ' – účet nemá skutečný e-mail'}.</>}
            </p>
            <p className="text-[15px] text-muted">Když odpoví, najdete odpověď v Administrace › Podpora (číslo {sent.ref}) a přijde vám upozornění e-mailem.</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link href={`/admin/podpora?dotaz=${sent.id}&stav=ALL`} className="btn btn-primary">Otevřít v Podpoře<LinkPending /></Link>
              <button type="button" onClick={close} className="btn btn-outline">Hotovo</button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="pr-10">
              <h2 id="msg-u-t" className="text-xl font-bold">Napsat zprávu uživateli</h2>
              {user && <p className="mt-1 break-words text-[16px]">Komu: <b>{user.name}</b>{user.email && <span className="text-muted"> ({user.email})</span>}</p>}
              {listing && <p className="mt-1 break-words text-[15px] text-muted">Týká se inzerátu: {listing.title}</p>}
            </div>
            {!user && (
              <div>
                <label htmlFor="msg-u-e" className="label">E-mail uživatele (musí mít u nás účet)</label>
                <input id="msg-u-e" type="email" inputMode="email" autoComplete="off" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jan.novak@seznam.cz" autoFocus />
              </div>
            )}
            <div>
              <label htmlFor="msg-u-s" className="label">Předmět</label>
              <input id="msg-u-s" className="input" maxLength={120} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Např. Doplňte prosím fotky k inzerátu" autoFocus={!!user && !listing} />
            </div>
            <div>
              <label htmlFor="msg-u-m" className="label">Zpráva</label>
              <textarea id="msg-u-m" rows={7} maxLength={4000} className="input text-[16px]" value={text} onChange={(e) => setText(e.target.value)} autoFocus={!!listing} />
            </div>
            <label className={`flex min-h-11 items-center gap-3 text-[16px] ${emailOk ? '' : 'text-muted'}`}>
              <input type="checkbox" className="size-6 accent-[var(--brand)]" checked={sendEmail && emailOk} disabled={!emailOk} onChange={(e) => setSendEmail(e.target.checked)} />
              <span className="inline-flex items-center gap-1.5"><Mail className="size-5" />Poslat i e-mailem{emailOk ? '' : ' (účet nemá e-mail)'}</span>
            </label>
            <p className="text-sm text-muted">Na webu zprávu uvidí vždy (Zprávy a zvoneček). Podepíše se jako „Tým DEJINZERAT.cz“, vaše jméno uvidí jen tým.</p>
            {error && <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-[15px] font-medium text-danger">{error}</p>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={close} disabled={busy} className="btn btn-ghost">Zrušit</button>
              <button className="btn btn-primary" disabled={busy || tooShort} aria-busy={busy}>
                {busy ? <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden /> : <Send className="size-5" />}
                {busy ? 'Odesílám…' : 'Odeslat zprávu'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
