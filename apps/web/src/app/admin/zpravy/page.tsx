import Link from 'next/link';
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { api } from '@/lib/api';
import { ago, dateTime, listingUrl, plural } from '@/lib/format';
import { access, NoAccess } from '../_access';

export const metadata = { title: 'Zprávy', robots: { index: false } };

/** Období – stejné jako na dlaždici „Zprávy“ v Přehledu (výchozí 7 dní). */
const PERIODS = [['1', 'Za 24 h'], ['7', 'Za 7 dní'], ['30', 'Za 30 dní']] as const;

interface Person { id: string; name: string; email: string; status: string }
interface Row {
  id: string; createdAt: string; lastMessageAt: string;
  listing: { id: string; slug: string; title: string; status: string } | null; buyer: Person; seller: Person;
  messagesInPeriod: number; messagesTotal: number; reports: number; openReports: number;
}
interface MessagesPage { rows: Row[]; total: number; page: number; pages: number; summary: { messages: number; conversations: number; conversationsNew: number; days: number } }

function PersonLink({ p, role }: { p: Person; role: string }) {
  return (
    <span className="min-w-0">
      <span className="text-muted">{role}: </span>
      <Link href={`/admin/uzivatele?q=${encodeURIComponent(p.email)}`} className="font-medium hover:underline">{p.name || p.email}</Link>
      <span className="text-muted"> · {p.email}</span>
      {p.status !== 'ACTIVE' && <span className="badge ml-1.5 bg-danger-soft text-danger">{p.status === 'RESTRICTED' ? 'omezen' : 'zablokován'}</span>}
    </span>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ dni?: string; q?: string; nahlasene?: string; strana?: string }> }) {
  const { ok } = await access('reports.read');
  if (!ok) return <NoAccess />;
  const sp = await searchParams;
  const dni = PERIODS.some(([k]) => k === sp.dni) ? sp.dni! : '7';
  const q = sp.q ?? ''; const nahlasene = sp.nahlasene === '1';
  const res = await api<MessagesPage>(`/admin/messages?${new URLSearchParams({ dni, q, ...(nahlasene ? { nahlasene: '1' } : {}), strana: sp.strana ?? '1' })}`);
  /** Odkaz se zachovaným obdobím, hledáním a filtrem; výchozí hodnoty se do adresy nepíšou. */
  const href = (o: { dni?: string; nahlasene?: boolean; strana?: number }) => {
    const u = new URLSearchParams();
    const d = o.dni ?? dni;
    if (d !== '7') u.set('dni', d);
    if (q) u.set('q', q);
    if (o.nahlasene ?? nahlasene) u.set('nahlasene', '1');
    if (o.strana && o.strana > 1) u.set('strana', String(o.strana));
    return `/admin/zpravy${u.size ? `?${u}` : ''}`;
  };
  const s = res.summary;
  return (
    <div>
      <h1 className="h-display mb-4 text-3xl font-bold">Zprávy</h1>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {PERIODS.map(([k, l]) => <Link key={k} href={href({ dni: k })} className={`chip ${dni === k ? 'chip-active' : ''}`}>{l}</Link>)}
        <Link href={href({ nahlasene: !nahlasene })} className={`chip ${nahlasene ? 'chip-active' : ''}`}>Jen nahlášené</Link>
        <form className="w-full sm:ml-auto sm:w-auto">
          {dni !== '7' && <input type="hidden" name="dni" value={dni} />}
          {nahlasene && <input type="hidden" name="nahlasene" value="1" />}
          <input name="q" defaultValue={q} placeholder="Hledat účastníka: e-mail, jméno, IČO" aria-label="Hledat účastníka konverzace" className="input h-9 w-full text-sm sm:w-64" />
        </form>
      </div>
      <p className="mb-1 text-sm text-muted">
        {plural(s.messages, 'zpráva', 'zprávy', 'zpráv')} v {plural(s.conversations, 'konverzaci', 'konverzacích', 'konverzacích')} · z toho {plural(s.conversationsNew, 'nová konverzace', 'nové konverzace', 'nových konverzací')}
        {res.pages > 1 ? ` · strana ${res.page} z ${res.pages}` : ''}
      </p>
      <p className="mb-4 flex items-center gap-1.5 text-xs text-muted"><Lock className="size-3.5" aria-hidden />Obsah zpráv je soukromý. Přečíst jde jen konverzace, kterou někdo nahlásil.</p>
      {!res.rows.length ? <div className="card p-10 text-center text-muted">Za toto období žádné zprávy.</div> : (
        <ul className="space-y-3">
          {res.rows.map((c) => (
            <li key={c.id} className="card space-y-2 p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="badge bg-surface-2">{plural(c.messagesInPeriod, 'zpráva', 'zprávy', 'zpráv')} za období</span>
                <span className="text-muted">celkem {c.messagesTotal} · poslední {ago(c.lastMessageAt)} ({dateTime(c.lastMessageAt)}) · založeno {dateTime(c.createdAt)}</span>
                {c.openReports > 0 && <span className="badge bg-danger-soft text-danger">Nahlášeno {c.openReports}×</span>}
                {c.reports > 0 && c.openReports === 0 && <span className="badge bg-surface-2">Nahlášení vyřízeno</span>}
              </div>
              <div className="font-semibold">
                {c.listing ? <Link href={listingUrl(c.listing)} target="_blank" className="hover:underline">{c.listing.title}</Link> : <span>Přímá zpráva z profilu (bez inzerátu)</span>}
              </div>
              <div className="flex flex-col gap-0.5 text-sm">
                <PersonLink p={c.buyer} role="Zájemce" />
                <PersonLink p={c.seller} role="Inzerent" />
              </div>
              {c.reports > 0 && <Link href={`/admin/konverzace/${c.id}`} className="btn btn-outline btn-sm">Otevřít nahlášenou konverzaci</Link>}
            </li>
          ))}
        </ul>
      )}
      {res.pages > 1 && (
        <nav className="mt-6 flex items-center justify-center gap-2" aria-label="Stránkování">
          {res.page > 1 && <Link href={href({ strana: res.page - 1 })} className="btn btn-outline btn-sm"><ChevronLeft className="size-4" />Předchozí</Link>}
          <span className="px-3 text-sm text-muted">Strana {res.page} z {res.pages}</span>
          {res.page < res.pages && <Link href={href({ strana: res.page + 1 })} className="btn btn-outline btn-sm">Další<ChevronRight className="size-4" /></Link>}
        </nav>
      )}
    </div>
  );
}
