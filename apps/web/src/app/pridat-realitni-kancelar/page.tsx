import { applyMetadata, PartnerApplyPage } from '@/components/partner-pages';

export const metadata = applyMetadata('REALITY');

export default function Page() {
  return <PartnerApplyPage kind="REALITY" />;
}
