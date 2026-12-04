import type { Metadata } from 'next';
import type { SP } from '@/components/category-landing';
import { ListingDetail, listingDetailMetadata } from '@/components/listing-detail';
import { listingRouteQuery } from '@/components/listing-route';

/**
 * Stará adresa inzerátu /inzerat/<id>/<nazev> – trvale přesměruje na novou
 * /kategorie/podkategorie/nazev-CISLO (docs/ADRESY-INZERATU.md). Vykreslí se jen u inzerátů,
 * jejichž hlavní kategorie má vyhrazenou adresu (pak je tato podoba pořád ta správná).
 */
type Props = { params: Promise<{ id: string; slug: string }>; searchParams: Promise<SP> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return listingDetailMetadata((await params).id);
}

export default async function Page({ params, searchParams }: Props) {
  const { id, slug } = await params;
  return <ListingDetail refId={id} path={`/inzerat/${id}/${slug}`} search={listingRouteQuery(await searchParams)} />;
}
