import Link from 'next/link';
import { Plus } from 'lucide-react';
import { EXPORT_FORMAT_LABEL, listingsWord, type ExportFeed } from '@/components/admin/exports';
import { api } from '@/lib/api';
import { ago } from '@/lib/format';
import { access, NoAccess } from '../_access';

export default async function Page() {
  if (!(await access('businesses.manage')).ok) return <NoAccess />;
  const rows = await api<ExportFeed[]>('/admin/exports');
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="h-display text-3xl font-bold">XML export inzerátů</h1>
          <p className="mt-1 text-muted">Feed s inzeráty ke stažení pro partnery, srovnávače (Heureka, Zboží.cz) nebo Google Nákupy. Každý export má vlastní adresu a výběr kategorií a krajů.</p>
        </div>
        <Link href="/admin/xml-export/novy" className="btn btn-primary"><Plus className="size-4" />Nový export</Link>
      </div>
      {rows.length ? (
        <ul className="card divide-y divide-line">
          {rows.map((f) => (
            <li key={f.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/admin/xml-export/${f.id}`} className="font-semibold hover:underline">{f.name}</Link>
                  {f.active ? <span className="badge bg-brand-soft text-brand-ink">Zapnuto</span> : <span className="badge bg-surface-2">Vypnuto</span>}
                </div>
                <div className="text-sm text-muted">{EXPORT_FORMAT_LABEL[f.format] ?? f.format}</div>
                <div className="text-xs text-muted">
                  {f.categoryIds.length ? `${f.categoryIds.length} vybraných kategorií` : 'všechny kategorie'}
                  {' · '}{f.regions.length ? `${f.regions.length} krajů` : 'celá ČR a SR'}
                  {' · '}{f.lastAccessAt ? `staženo ${f.accessCount}×, naposledy ${ago(f.lastAccessAt)}${f.lastItemCount !== null ? ` (${listingsWord(f.lastItemCount)})` : ''}` : 'zatím nestaženo'}
                </div>
              </div>
              <Link href={`/admin/xml-export/${f.id}`} className="btn btn-outline btn-sm self-start sm:self-center">Otevřít</Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card space-y-2 p-10 text-center">
          <p className="font-medium">Zatím žádný export.</p>
          <p className="text-sm text-muted">Založte první – vyberte formát a kategorie a dostanete adresu feedu, kterou pošlete partnerovi nebo vložíte do srovnávače. Postup je v dokumentaci docs/XML-EXPORT.md.</p>
        </div>
      )}
    </div>
  );
}
