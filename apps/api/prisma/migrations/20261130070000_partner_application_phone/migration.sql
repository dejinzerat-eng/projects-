-- Přihláška firmy: volba „Neukazovat telefon“. Jen přidává sloupec.
-- Dosavadní přihlášky slibovaly, že se telefon na webu nezobrazí → u nich false; nové přihlášky výchozí true.
ALTER TABLE "PartnerApplication" ADD COLUMN IF NOT EXISTS "showPhone" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PartnerApplication" ALTER COLUMN "showPhone" SET DEFAULT true;
