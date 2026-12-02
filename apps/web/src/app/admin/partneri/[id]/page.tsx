import { notFound } from 'next/navigation';
import { PartnerDetail, type FeedDetail, type FeedMeta } from '@/components/admin/partners';
import { api, ApiError } from '@/lib/api';
import { access, NoAccess } from '../../_access';
import { BackButton } from '@/components/back-button';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (!(await access('businesses.manage')).ok) return <NoAccess />;
  const { id } = await params;
  const [feed, meta] = await Promise.all([
    api<FeedDetail>(`/admin/feeds/${encodeURIComponent(id)}`).catch((e) => { if (e instanceof ApiError && e.status === 404) notFound(); throw e; }),
    api<FeedMeta>('/admin/feeds/meta'),
  ]);
  return (
    <div className="space-y-6">
      <div>
        <BackButton fallback="/admin/partneri" />
        <h1 className="h-display text-3xl font-bold">{feed.name}</h1>
        <p className="mt-1 break-all text-sm text-muted">{feed.url}</p>
      </div>
      <PartnerDetail key={feed.id} feed={feed} meta={meta} />
    </div>
  );
}
