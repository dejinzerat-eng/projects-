import { directoryMetadata, PartnerDirectoryPage } from '@/components/partner-pages';

export const metadata = directoryMetadata('AUTO');

export default function Page() {
  return <PartnerDirectoryPage kind="AUTO" />;
}
