import 'server-only';
import type { Metadata } from 'next';
import { permanentRedirect } from 'next/navigation';
import { isListingRootSegment, listingNumberFromSegment } from '@dej/shared';
import { loadCategories, type SP } from '@/components/category-landing';
import { ListingDetail, listingDetailMetadata } from '@/components/listing-detail';
import { redirectOrNotFound } from '@/lib/redirects';

/**
 * Adresy inzerátů v nové podobě (docs/ADRESY-INZERATU.md):
 *   /auto-moto/osobni-auta/opel-meriva-1-4-turbo-10234   (app/[kategorie]/[druhy]/[treti])
 *   /auto-moto/opel-meriva-10234                         (app/[kategorie]/[druhy] – inzerát v hlavní kategorii)
 * Inzerát se pozná podle čísla na konci; kategorie a název jen popisují. Jakákoli jiná podoba
 * (jiný název, jiná kategorie, velká písmena…) trvale přesměruje na tu správnou.
 * Pevné stránky (/kategorie/…, /stranka/…, /uzivatel/… ) mají v Next.js přednost, sem se nedostanou.
 */
function parse(segments: string[]) {
  const path = `/${segments.join('/')}`;
  const number = isListingRootSegment(segments[0].toLowerCase()) ? listingNumberFromSegment(segments[segments.length - 1]) : null;
  return { path, number };
}

export function listingRouteQuery(sp: SP) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const x of Array.isArray(v) ? v : [v]) if (x !== undefined) q.append(k, x);
  const s = q.toString();
  return s ? `?${s}` : '';
}

export async function listingRouteMetadata(segments: string[]): Promise<Metadata> {
  const { number } = parse(segments);
  // Stejný titulek jako app/not-found.tsx (jinak by ho prohlížeč přepsal výchozím titulkem webu)
  if (!number) return { title: 'Stránka nenalezena' };
  return listingDetailMetadata(String(number));
}

export async function ListingRoute({ segments, searchParams }: { segments: string[]; searchParams: SP }) {
  const { path, number } = parse(segments);
  if (number) return <ListingDetail refId={String(number)} path={path} search={listingRouteQuery(searchParams)} />;
  // Kdo z adresy inzerátu umaže název (/auto-moto/osobni-auta), skončí ve výpisu té kategorie
  if (segments.length === 2) {
    const cat = (await loadCategories().catch(() => [])).find((c) => c.slug === segments[0]);
    if (cat?.children.some((s) => s.slug === segments[1])) permanentRedirect(`/kategorie/${segments[0]}/${segments[1]}${listingRouteQuery(searchParams)}`);
  }
  // Jinak tabulka přesměrování z administrace (Správa SEO), nebo česká stránka 404
  return redirectOrNotFound(path);
}
