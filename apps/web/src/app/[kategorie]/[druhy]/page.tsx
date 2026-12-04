import type { Metadata } from 'next';
import type { SP } from '@/components/category-landing';
import { ListingRoute, listingRouteMetadata } from '@/components/listing-route';

/** Inzerát přímo v hlavní kategorii: /auto-moto/opel-meriva-10234 (docs/ADRESY-INZERATU.md). */
type Props = { params: Promise<{ kategorie: string; druhy: string }>; searchParams: Promise<SP> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await params;
  return listingRouteMetadata([p.kategorie, p.druhy]);
}

export default async function Page({ params, searchParams }: Props) {
  const p = await params;
  return <ListingRoute segments={[p.kategorie, p.druhy]} searchParams={await searchParams} />;
}
