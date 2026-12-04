-- Krátké číslo inzerátu do adresy /kategorie/podkategorie/nazev-CISLO (docs/ADRESY-INZERATU.md).
-- Jen přidává sloupec (nic se nemaže). Stávající inzeráty dostanou čísla od 10001 podle data vložení,
-- nové pak pokračují řadou. Starý kód sloupec nezná a při vkládání použije výchozí hodnotu z řady.
CREATE SEQUENCE IF NOT EXISTS "Listing_number_seq" AS INTEGER START WITH 10001;
ALTER TABLE "Listing" ADD COLUMN IF NOT EXISTS "number" INTEGER;
UPDATE "Listing" l SET "number" = s.n
  FROM (SELECT id, 10000 + row_number() OVER (ORDER BY "createdAt", id) AS n FROM "Listing" WHERE "number" IS NULL) s
  WHERE l.id = s.id;
SELECT setval('"Listing_number_seq"', GREATEST(10000, (SELECT COALESCE(MAX("number"), 10000) FROM "Listing")));
ALTER TABLE "Listing" ALTER COLUMN "number" SET DEFAULT nextval('"Listing_number_seq"');
ALTER TABLE "Listing" ALTER COLUMN "number" SET NOT NULL;
ALTER SEQUENCE "Listing_number_seq" OWNED BY "Listing"."number";
CREATE UNIQUE INDEX IF NOT EXISTS "Listing_number_key" ON "Listing"("number");
