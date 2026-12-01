import { BulkEmails, type AudienceInfo, type BulkHistoryRow } from '@/components/admin/bulk-emails';
import { api } from '@/lib/api';
import { access, NoAccess } from '../_access';

export const metadata = { title: 'Hromadné e-maily' };

export default async function Page() {
  if (!(await access('emails.bulk')).ok) return <NoAccess />;
  const [info, history] = await Promise.all([
    api<AudienceInfo>('/admin/bulk-emails/audience?kind=NEWS&group=all'),
    api<BulkHistoryRow[]>('/admin/bulk-emails'),
  ]);
  return (
    <div>
      <h1 className="h-display mb-2 text-3xl font-bold">Hromadné e-maily</h1>
      <p className="mb-5 max-w-3xl text-base text-muted">
        E-mail všem uživatelům nebo jen vybrané skupině. Nejdřív si ho pošlete na zkoušku sobě, pak ho rozešlete. Každý dostane svůj vlastní e-mail
        (ostatní adresy neuvidí).
      </p>
      <BulkEmails initialInfo={info} history={history} />
    </div>
  );
}
