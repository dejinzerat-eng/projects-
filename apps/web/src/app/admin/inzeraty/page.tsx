import Link from 'next/link';
import { Suspense } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { ROLE_LABEL, type Role } from '@dej/shared';
import { LinkPending } from '@/components/admin/link-pending';
import { TeamMessageButton } from '@/components/admin/team-message';
import { ModerationList } from '@/components/admin/moderation';
import { api } from '@/lib/api';
import { ago, dateTime, plural } from '@/lib/format';
import { access, NoAccess } from '../_access';

/** Období „Vloženo“ – stejné jako na dlaždici „Nové inzeráty“ v Přehledu. */
const PERIODS = [['', 'Kdykoli'], ['1', 'Za 24 h'], ['7', 'Za 7 dní'], ['30', 'Za 30 dní']] as const;
/** Propagace – rychle najít topované a zvýrazněné inzeráty a propagaci vypnout. */
const PROMOS = [['', 'Vše'], ['ano', 'Topované i zvýrazněné'], ['top', 'Topované'], ['zvyrazneni', 'Zvýrazněné']] as const;

/** Majitel inzerátů, když admin otevře „Inzeráty uživatele“ (?uzivatel=ID) z Admin › Uživatelé. */
interface Owner {
  id: string; name: string; email: string; status: 'ACTIVE' | 'BLOCKED' | 'RESTRICTED'; role: Role; phone: string | null; city: string | null;
  isBusiness: boolean; companyName: string | null; companyId: string | null; createdAt: string; lastActiveAt: string | null;
  counts: Record<string, number>; total: number;
}
interface ListingsPage { rows: any[]; total: number; page: number; pages: number; owner?: Owner | null }

const ACCOUNT = { ACTIVE: 'Aktivní účet', BLOCKED: 'Zablokovaný účet', RESTRICTED: 'Omezený účet' };

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; dni?: string; propagace?: string; strana?: string; uzivatel?: string }> }) {
  const { ok, perms } = await access('listings.read');
  if (!ok) return <NoAccess />;
  const sp = await searchParams;
  const uzivatel = sp.uzivatel?.trim() ?? '';
  // U jednoho uživatele chce admin vidět všechno, co má na webu – výchozí je proto „Vše“, ne fronta ke schválení.
  const status = sp.status ?? (uzivatel ? 'ALL' : 'PENDING'); const q = sp.q ?? '';
  const dni = PERIODS.some(([k]) => k && k === sp.dni) ? sp.dni! : '';
  const propagace = PROMOS.some(([k]) => k && k === sp.propagace) ? sp.propagace! : '';
  const res = await api<ListingsPage>(`/admin/listings?${new URLSearchParams({ status, q, dni, propagace, ...(uzivatel && { uzivatel }), strana: sp.strana ?? '1' })}`);
  const owner = res.owner ?? null;
  /** Odkaz se zachovaným stavem, hledáním a obdobím. */
  const href = (o: { dni?: string; propagace?: string; strana?: number }) => {
    const u = new URLSearchParams({ status });
    if (uzivatel) u.set('uzivatel', uzivatel);
    if (q) u.set('q', q);
    const d = o.dni ?? dni;
    if (d) u.set('dni', d);
    const pr = o.propagace ?? propagace;
    if (pr) u.set('propagace', pr);
    if (o.strana && o.strana > 1) u.set('strana', String(o.strana));
    return `/admin/inzeraty?${u}`;
  };
  return (
    <div>
      <h1 className="h-display mb-4 text-3xl font-bold">{uzivatel ? 'Inzeráty uživatele' : 'Inzeráty'}</h1>
      {uzivatel && (owner ? (
        <section className="card mb-4 space-y-3 p-4" aria-label="Uživatel">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-lg font-bold">{owner.name}</span>
              {owner.role !== 'USER' && <span className="badge bg-trust-soft text-trust">{ROLE_LABEL[owner.role]}</span>}
              {owner.status !== 'ACTIVE' && <span className="badge bg-danger-soft text-danger">{ACCOUNT[owner.status]}</span>}
              {owner.isBusiness && <span className="badge bg-surface-2">Firma</span>}
            </div>
            <p className="break-words text-base">{owner.email}</p>
            <p className="break-words text-sm text-muted">
              Telefon: {owner.phone ?? '—'} · Město: {owner.city ?? '—'}{owner.companyName ? ` · ${owner.companyName}` : ''}{owner.companyId ? ` · IČO ${owner.companyId}` : ''}
            </p>
            <p className="text-sm text-muted">Registrace {dateTime(owner.createdAt)} · aktivní {owner.lastActiveAt ? ago(owner.lastActiveAt) : 'nikdy'} · celkem {plural(owner.total, 'inzerát', 'inzeráty', 'inzerátů')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/uzivatele?q=${encodeURIComponent(owner.email)}`} className="btn btn-outline btn-sm"><ChevronLeft className="size-4" />Zpět na účet<LinkPending /></Link>
            {perms.includes('support.handle') && <TeamMessageButton user={{ id: owner.id, name: owner.name, email: owner.email }} className="btn btn-primary btn-sm" />}
            <Link href={`/uzivatel/${owner.id}`} target="_blank" className="btn btn-ghost btn-sm">Veřejný profil</Link>
            <Link href="/admin/inzeraty" className="btn btn-ghost btn-sm"><X className="size-4" />Všechny inzeráty webu<LinkPending /></Link>
          </div>
        </section>
      ) : (
        <div className="card mb-4 p-4">
          <p>Tento účet neexistuje nebo byl smazán.</p>
          <Link href="/admin/uzivatele" className="btn btn-outline btn-sm mt-3"><ChevronLeft className="size-4" />Zpět na uživatele<LinkPending /></Link>
        </div>
      ))}
      {uzivatel ? (
        // U jednoho uživatele stačí stavy (níže) – období a propagace by tu jen překážely.
        <p className="mb-3 text-sm text-muted">Zobrazeno: {plural(res.total, 'inzerát', 'inzeráty', 'inzerátů')} · od nejnovějších{res.pages > 1 ? ` · strana ${res.page} z ${res.pages}` : ''}</p>
      ) : (<>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-sm text-muted">Vloženo:</span>
          {PERIODS.map(([k, l]) => <Link key={k || 'all'} href={href({ dni: k })} className={`chip ${dni === k ? 'chip-active' : ''}`}>{l}</Link>)}
        </div>
        <p className="text-sm text-muted">
          {plural(res.total, 'inzerát', 'inzeráty', 'inzerátů')}{dni ? ' · od nejnovějších' : ''}{res.pages > 1 ? ` · strana ${res.page} z ${res.pages}` : ''}
        </p>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-sm text-muted">Propagace:</span>
        {PROMOS.map(([k, l]) => <Link key={k || 'all'} href={href({ propagace: k })} className={`chip ${propagace === k ? 'chip-active' : ''}`}>{l}</Link>)}
      </div>
      </>)}
      <Suspense><ModerationList rows={res.rows} perms={perms} counts={owner?.counts} /></Suspense>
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
