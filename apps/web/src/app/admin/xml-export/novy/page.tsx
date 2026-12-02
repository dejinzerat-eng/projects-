import { ExportEditor, type ExportMeta } from '@/components/admin/exports';
import { api } from '@/lib/api';
import { access, NoAccess } from '../../_access';
import { BackButton } from '@/components/back-button';

export default async function Page() {
  if (!(await access('businesses.manage')).ok) return <NoAccess />;
  const meta = await api<ExportMeta>('/admin/exports/meta');
  return (
    <div className="space-y-6">
      <div>
        <BackButton fallback="/admin/xml-export" />
        <h1 className="h-display text-3xl font-bold">Nový export</h1>
        <p className="mt-1 text-muted">Vyberte formát a co se má exportovat. Po založení dostanete adresu feedu.</p>
      </div>
      <ExportEditor meta={meta} />
    </div>
  );
}
