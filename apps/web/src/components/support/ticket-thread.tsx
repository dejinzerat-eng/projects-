'use client';
import Link from 'next/link';
import { ArrowLeft, ExternalLink, Send } from 'lucide-react';
import { TEAM_SENDER } from '@dej/shared';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { refreshUnread } from '@/lib/unread';
import { STATUS_TONE, statusLabel, topicLabel, when } from './my-tickets';
import { rememberTicket, storedTickets } from './support-store';

type Ticket = { ref: string; topic: string; status: string; email: string; createdAt: string; fromTeam?: boolean; subject?: string | null; about?: string | null; canEmail?: boolean; messages: { id: string; fromStaff: boolean; body: string; createdAt: string }[] };

/** Konverzace s podporou: zprávy uživatele vpravo, odpovědi podpory vlevo, pole pro doplnění. */
export function TicketThread({ ticketRef, accessKey }: { ticketRef: string; accessKey: string | null }) {
  const [key, setKey] = useState<string | null>(accessKey);
  const [t, setT] = useState<Ticket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    const k = accessKey ?? storedTickets().find((s) => s.ref === ticketRef)?.key ?? null;
    setKey(k);
    call<Ticket>(`/support/tickets/${encodeURIComponent(ticketRef)}${k ? `?k=${encodeURIComponent(k)}` : ''}`)
      .then((x) => { setT(x); if (k) rememberTicket(x.ref, k); void refreshUnread(); })
      .catch((e) => setError((e as Error).message));
  }, [ticketRef, accessKey]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setSendError(null);
    try {
      setT(await call<Ticket>(`/support/tickets/${encodeURIComponent(ticketRef)}/messages`, 'POST', { message: text, ...(key ? { key } : {}) }));
      setText('');
    } catch (err) { setSendError((err as Error).message); } finally { setBusy(false); }
  }

  if (error) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold">Dotaz se nepodařilo otevřít</h1>
        <p className="mt-2 text-[16px] text-muted">{error}</p>
        <Link href="/podpora" className="btn btn-outline mt-4">Moje dotazy</Link>
      </div>
    );
  }
  if (!t) return <p className="flex items-center gap-2 text-muted" role="status"><span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />Načítám dotaz…</p>;
  return (
    <div>
      <Link href="/podpora" className="inline-flex h-11 items-center gap-1.5 text-[15px] font-semibold text-brand-ink"><ArrowLeft className="size-5" />Moje dotazy</Link>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <h1 className="h-display break-words text-2xl font-bold sm:text-3xl">{t.fromTeam ? t.subject || 'Zpráva od DEJINZERAT.cz' : `Dotaz ${t.ref}`}</h1>
        <span className={`badge ${STATUS_TONE[t.status] ?? ''}`}>{statusLabel(t.status, t.fromTeam)}</span>
      </div>
      <p className="mt-1 text-[15px] text-muted">
        {t.fromTeam ? `Zpráva od týmu DEJINZERAT.cz · číslo ${t.ref}` : topicLabel(t.topic)}
        {t.canEmail === false ? '' : ` · odpovědi chodí i na ${t.email}`}
      </p>
      {t.about && <Link href={t.about} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-[16px] font-semibold text-brand-ink underline">Zobrazit inzerát, kterého se zpráva týká<ExternalLink className="size-4" /></Link>}

      <ol className="mt-6 space-y-3 text-[16px] leading-relaxed">
        {t.messages.map((m) => (
          <li key={m.id} className={`flex ${m.fromStaff ? 'justify-start' : 'justify-end'}`}>
            <div className={`max-w-[88%] rounded-2xl px-4 py-3 ${m.fromStaff ? 'rounded-bl-md border border-line bg-surface' : 'rounded-br-md bg-brand text-white'}`}>
              <p className={`mb-1 text-sm font-semibold ${m.fromStaff ? 'text-brand-ink' : 'text-white/85'}`}>{m.fromStaff ? (t.fromTeam ? TEAM_SENDER : 'Podpora DEJINZERAT.cz') : 'Vy'} · {when(m.createdAt)}</p>
              <p className="whitespace-pre-line break-words">{m.body}</p>
            </div>
          </li>
        ))}
      </ol>
      {t.status === 'OPEN' && <p className="mt-4 text-[15px] text-muted">Odpovíme co nejdříve. Odpověď přijde e-mailem a uvidíte ji i tady.</p>}

      <form onSubmit={send} className="card mt-6 space-y-3 p-4">
        <label htmlFor="tt-msg" className="label">{t.status === 'CLOSED' ? 'Potřebujete ještě něco? Napište a dotaz znovu otevřeme.' : t.fromTeam ? 'Odpovědět' : 'Doplnit zprávu'}</label>
        <textarea id="tt-msg" rows={4} maxLength={4000} className="input h-auto py-2.5" value={text} onChange={(e) => setText(e.target.value)} />
        {sendError && <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger">{sendError}</p>}
        <button className="btn btn-primary w-full sm:w-auto" disabled={busy || text.trim().length < 5}><Send className="size-5" />{busy ? 'Odesílám…' : 'Odeslat'}</button>
      </form>
    </div>
  );
}
