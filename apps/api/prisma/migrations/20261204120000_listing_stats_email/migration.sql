-- Statistiky pro prodejce (docs/STATISTIKY-PRODEJCE.md): k denním zobrazením a telefonům přibývá zobrazení e-mailu.
-- Jen přidává sloupec (žádná data se nemažou); IF NOT EXISTS, aby šla bezpečně pustit i opakovaně.
ALTER TABLE "ListingStatDay" ADD COLUMN IF NOT EXISTS "emailReveals" INTEGER NOT NULL DEFAULT 0;
