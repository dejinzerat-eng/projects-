'use client';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SUPPORT_STATUS, supportTopicLabel, type SupportStatus } from '@dej/shared';
import { call } from '@/lib/client';
import { OpenSupportButton } from './open-support-button';
import { storedTickets } from './support-store';

type Row = { ref: string; topic: string; status: string; lastMessageAt: string; unread: boolean; preview: string; key?: string; fromTeam?: boolean; subject?: string | null };
type Full = { ref: string; topic: string; status: string; lastMessageAt: string; fromTeam?: boolean; subject?: string | null; messages: { fromStaff: boolean; body: string }[] };

export const STATUS_TONE: Record<string, string> = { OPEN: 'bg-top-soft text-ink', ANSWERED: 'bg-brand-soft text-brand-ink', CLOSED: 'bg-surface-2 text-muted' };
export const statusLabel = (s: string, fromTeam = false) => (s === 'OPEN' ? 'Čeká na naši odpověď' : fromTeam && s === 'ANSWERED' ? 'Zpráva od nás' : SUPPORT_STATUS[s as SupportStatus] ?? s);
export const topicLabel = supportTopicLabel;
export const when = (d: string) => new Date(d).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Seznam mých dotazů: z účtu (přihlášený) + napsané v tomto prohlížeči bez přihlášení. */
export function MyTickets({ loggedIn }: { loggedIn: boolean }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const mine = loggedIn ? await call<Row[]>('/support/tickets') : [];
      const known = new Set(mine.map((r) => r.ref));
      const local = await Promise.all(storedTickets().filter((t) => !known.has(t.ref)).map(async (t) => {
        try {
          const f = await call<Full>(`/support/tickets/${t.ref}?k=${encodeURIComponent(t.key)}`);
          const last = f.messages[f.messages.length - 1];
          return { ref: f.ref, topic: f.topic, status: f.status, lastMessageAt: f.lastMessageAt, unread: false, preview: last?.body.slice(0, 140) ?? '', key: t.key, fromTeam: f.fromTeam, subject: f.subject } satisfies Row;
        } catch { return null; }
      }));
      setRows([...mine, ...local.filter((r): r is NonNullable<typeof r> => !!r)].sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)));
    })().catch((e) => setError((e as Error).message));
  }, [loggedIn]);

  return (
    <div className="mt-6 space-y-4">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <p className="text-[16px]">Potřebujete poradit? Časté dotazy vyřešíte hned, jinak vám odpoví člověk.</p>
        <OpenSupportButton />
      </div>
      {error && <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger">{error}</p>}
      {!rows && !error && <p className="flex items-center gap-2 text-muted" role="status"><span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />Načítám vaše dotazy…</p>}
      {rows && !rows.length && (
        <p className="text-[16px] text-muted">
          Zatím tu nemáte žádný dotaz.{!loggedIn && <> Pokud jste psali z jiného zařízení, otevřete dotaz odkazem z e-mailu, nebo se <Link href="/prihlaseni?zpet=/podpora" className="font-semibold text-brand-ink underline">přihlaste</Link>.</>}
        </p>
      )}
      {rows && !!rows.length && (
        <ul className="card divide-y divide-line overflow-hidden">
          {rows.map((r) => (
            <li key={r.ref}>
              <Link href={`/podpora/${r.ref}${r.key ? `?k=${encodeURIComponent(r.key)}` : ''}`} className="flex items-center gap-3 p-4 hover:bg-surface-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold">{r.ref}</span>
                    <span className={`badge ${STATUS_TONE[r.status] ?? ''}`}>{statusLabel(r.status, r.fromTeam)}</span>
                    {r.unread && <span className="badge bg-brand text-white">{r.fromTeam ? 'Nepřečteno' : 'Nová odpověď'}</span>}
                  </div>
                  <p className="mt-1 font-semibold">{r.subject || topicLabel(r.topic)}</p>
                  <p className="truncate text-[15px] text-muted">{r.preview}</p>
                  <p className="mt-0.5 text-sm text-muted">{when(r.lastMessageAt)}</p>
                </div>
                <ChevronRight className="size-5 shrink-0 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
