import Link from 'next/link';
import { ExportEditor, type ExportMeta } from '@/components/admin/exports';
import { api } from '@/lib/api';
import { access, NoAccess } from '../../_access';

export default async function Page() {
  if (!(await access('businesses.manage')).ok) return <NoAccess />;
  const meta = await api<ExportMeta>('/admin/exports/meta');
  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/xml-export" className="text-sm text-muted hover:underline">← XML export inzerátů</Link>
        <h1 className="h-display mt-1 text-3xl font-bold">Nový export</h1>
        <p className="mt-1 text-muted">Vyberte formát a co se má exportovat. Po založení dostanete adresu feedu.</p>
      </div>
      <ExportEditor meta={meta} />
    </div>
  );
}
