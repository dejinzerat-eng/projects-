import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

// Stejný titulek jako app/not-found.tsx (jinak by ho prohlížeč po načtení přepsal výchozím titulkem webu).
export const metadata: Metadata = { title: 'Stránka nenalezena' };

/**
 * Zachytí každou adresu, pro kterou neexistuje žádná stránka (např. /neexistuje-xyz), a vykreslí
 * českou stránku app/not-found.tsx i s hlavičkou a patičkou (HTTP 404).
 *
 * Proč je potřeba: projekt má kvůli API i složku src/pages, a proto Next.js vyrábí i starou
 * anglickou stránku /404 z „pages“ routeru. Vercel ji pro neznámé adresy použije přednostně
 * (x-matched-path: /404), takže bez této stránky by návštěvník viděl holé „404 This page could
 * not be found“. Konkrétní stránky (/inzerat/…, /kategorie/… atd.) mají přednost, tato se
 * použije až nakonec. Podrobnosti: docs/STRANKA-404.md.
 */
export default function Nenalezeno(): never {
  notFound();
}
