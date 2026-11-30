import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExportEditor, type ExportFeed, type ExportMeta } from '@/components/admin/exports';
import { api, ApiError } from '@/lib/api';
import { access, NoAccess } from '../../_access';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (!(await access('businesses.manage')).ok) return <NoAccess />;
  const { id } = await params;
  const [feed, meta] = await Promise.all([
    api<ExportFeed>(`/admin/exports/${encodeURIComponent(id)}`).catch((e) => { if (e instanceof ApiError && e.status === 404) notFound(); throw e; }),
    api<ExportMeta>('/admin/exports/meta'),
  ]);
  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/xml-export" className="text-sm text-muted hover:underline">← XML export inzerátů</Link>
        <h1 className="h-display mt-1 text-3xl font-bold">{feed.name}</h1>
      </div>
      {/* klíč = id + token: po vygenerování nové adresy se formulář načte znovu s novou adresou */}
      <ExportEditor key={`${feed.id}:${feed.token}`} meta={meta} feed={feed} />
    </div>
  );
}
