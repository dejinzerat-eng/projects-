import Link from 'next/link';
import { Suspense } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ModerationList } from '@/components/admin/moderation';
import { api } from '@/lib/api';
import { plural } from '@/lib/format';
import { access, NoAccess } from '../_access';

/** Období „Vloženo“ – stejné jako na dlaždici „Nové inzeráty“ v Přehledu. */
const PERIODS = [['', 'Kdykoli'], ['1', 'Za 24 h'], ['7', 'Za 7 dní'], ['30', 'Za 30 dní']] as const;
/** Propagace – rychle najít topované a zvýrazněné inzeráty a propagaci vypnout. */
const PROMOS = [['', 'Vše'], ['ano', 'Topované i zvýrazněné'], ['top', 'Topované'], ['zvyrazneni', 'Zvýrazněné']] as const;

interface ListingsPage { rows: any[]; total: number; page: number; pages: number }

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; dni?: string; propagace?: string; strana?: string }> }) {
  const { ok, perms } = await access('listings.read');
  if (!ok) return <NoAccess />;
  const sp = await searchParams;
  const status = sp.status ?? 'PENDING'; const q = sp.q ?? '';
  const dni = PERIODS.some(([k]) => k && k === sp.dni) ? sp.dni! : '';
  const propagace = PROMOS.some(([k]) => k && k === sp.propagace) ? sp.propagace! : '';
  const res = await api<ListingsPage>(`/admin/listings?${new URLSearchParams({ status, q, dni, propagace, strana: sp.strana ?? '1' })}`);
  /** Odkaz se zachovaným stavem, hledáním a obdobím. */
  const href = (o: { dni?: string; propagace?: string; strana?: number }) => {
    const u = new URLSearchParams({ status });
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
      <h1 className="h-display mb-4 text-3xl font-bold">Inzeráty</h1>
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
      <Suspense><ModerationList rows={res.rows} perms={perms} /></Suspense>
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
