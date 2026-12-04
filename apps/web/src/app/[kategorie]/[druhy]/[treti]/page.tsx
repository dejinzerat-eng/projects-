import type { Metadata } from 'next';
import type { SP } from '@/components/category-landing';
import { ListingRoute, listingRouteMetadata } from '@/components/listing-route';

/** Adresa inzerátu: /auto-moto/osobni-auta/opel-meriva-1-4-turbo-10234 (docs/ADRESY-INZERATU.md). */
type Props = { params: Promise<{ kategorie: string; druhy: string; treti: string }>; searchParams: Promise<SP> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await params;
  return listingRouteMetadata([p.kategorie, p.druhy, p.treti]);
}

export default async function Page({ params, searchParams }: Props) {
  const p = await params;
  return <ListingRoute segments={[p.kategorie, p.druhy, p.treti]} searchParams={await searchParams} />;
}
