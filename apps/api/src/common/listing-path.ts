import { listingPath } from '@dej/shared';
import { config } from './config';

/** Co je potřeba načíst z databáze pro adresu inzerátu (docs/ADRESY-INZERATU.md). */
export const LISTING_PATH_SELECT = {
  id: true, slug: true, number: true,
  category: { select: { slug: true, parent: { select: { slug: true } } } },
} as const;

/** Celá adresa inzerátu na webu, např. https://www.dejinzerat.cz/auto-moto/osobni-auta/opel-10234 (do e-mailů a feedů). */
export function listingAbsUrl(l: Parameters<typeof listingPath>[0], origin = config.webOrigin): string {
  return `${origin.replace(/\/$/, '')}${listingPath(l)}`;
}
