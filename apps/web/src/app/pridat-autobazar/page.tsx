import { applyMetadata, PartnerApplyPage } from '@/components/partner-pages';

export const metadata = applyMetadata('AUTO');

export default function Page() {
  return <PartnerApplyPage kind="AUTO" />;
}
