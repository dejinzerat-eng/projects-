import Link from 'next/link';
import { Suspense } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { UsersTable } from '@/components/admin/users';
import { UsersSort } from '@/components/admin/users-sort';
import { api } from '@/lib/api';
import { plural } from '@/lib/format';
import { access, NoAccess } from '../_access';

const FILTERS = [['ALL', 'Všichni'], ['NEW', 'Nejnovější (7 dní)'], ['RESTRICTED', 'Omezení'], ['BLOCKED', 'Zablokovaní'], ['STAFF', 'Tým']] as const;
const SORTS = ['nejnovejsi', 'nejstarsi', 'aktivita', 'inzeraty', 'jmeno'];

interface UsersPage { rows: any[]; total: number; page: number; pages: number }

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; stav?: string; razeni?: string; strana?: string }> }) {
  const { ok, perms, me } = await access('users.read');
  if (!ok || !me) return <NoAccess />;
  const sp = await searchParams;
  const q = sp.q ?? ''; const stav = sp.stav ?? 'ALL';
  const razeni = SORTS.includes(sp.razeni ?? '') ? sp.razeni! : 'nejnovejsi';
  const res = await api<UsersPage>(`/admin/users?${new URLSearchParams({ q, stav, razeni, strana: sp.strana ?? '1' })}`);
  /** Odkaz se zachovaným hledáním a řazením; výchozí hodnoty se do adresy nepíšou. */
  const href = (o: { stav?: string; strana?: number }) => {
    const u = new URLSearchParams();
    const s = o.stav ?? stav;
    if (s !== 'ALL') u.set('stav', s);
    if (q) u.set('q', q);
    if (razeni !== 'nejnovejsi') u.set('razeni', razeni);
    if (o.strana && o.strana > 1) u.set('strana', String(o.strana));
    return `/admin/uzivatele${u.size ? `?${u}` : ''}`;
  };
  return (
    <div>
      <h1 className="h-display mb-4 text-3xl font-bold">Uživatelé</h1>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {FILTERS.map(([k, l]) => <Link key={k} href={href({ stav: k })} className={`chip ${stav === k ? 'chip-active' : ''}`}>{l}</Link>)}
        <form className="w-full sm:ml-auto sm:w-auto">
          {stav !== 'ALL' && <input type="hidden" name="stav" value={stav} />}
          {razeni !== 'nejnovejsi' && <input type="hidden" name="razeni" value={razeni} />}
          <input name="q" defaultValue={q} placeholder="Hledat e-mail, jméno, firmu, IČO" aria-label="Hledat uživatele" className="input h-9 w-full text-sm sm:w-64" />
        </form>
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{plural(res.total, 'uživatel', 'uživatelé', 'uživatelů')}{res.pages > 1 ? ` · strana ${res.page} z ${res.pages}` : ''}</p>
        <Suspense><UsersSort value={razeni} /></Suspense>
      </div>
      <UsersTable rows={res.rows} perms={perms} meId={me.id} />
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
