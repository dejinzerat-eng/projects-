import type { Metadata } from 'next';
import Link from 'next/link';
import { Home, Search } from 'lucide-react';

const TITLE = 'Stránka nenalezena';
export const metadata: Metadata = { title: TITLE };

/** Česká stránka 404 (neexistující adresa, smazaný inzerát, neznámá kategorie…). Viz docs/STRANKA-404.md. */
export default function NotFound() {
  return (
    <div className="container-x flex flex-col items-center py-20 text-center md:py-24">
      <div className="h-display text-7xl font-bold text-brand" aria-hidden="true">404</div>
      <h1 className="mt-3 text-2xl font-bold">Stránka nenalezena</h1>
      <p className="mt-2 max-w-md text-muted">Tahle stránka tu není. Inzerát mohl být prodán nebo smazán, případně je v adrese překlep.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn btn-primary"><Home className="size-4" />Zpět na úvod</Link>
        <Link href="/hledat" className="btn btn-outline"><Search className="size-4" />Hledat inzeráty</Link>
      </div>
    </div>
  );
}
