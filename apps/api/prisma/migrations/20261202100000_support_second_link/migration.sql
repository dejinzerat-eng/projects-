-- Rychlé odpovědi Podpory: druhý (nepovinný) odkaz. Jen přidává sloupce.
ALTER TABLE "SupportFaq" ADD COLUMN IF NOT EXISTS "link2Label" TEXT;
ALTER TABLE "SupportFaq" ADD COLUMN IF NOT EXISTS "link2Url" TEXT;

-- Výchozí odpověď „Jsem autobazar nebo realitní kancelář“: k přihlášce autobazaru přidat i přihlášku realitní kanceláře.
-- Jen pokud ji v administraci nikdo nezměnil (stejný první odkaz, druhý ještě prázdný).
UPDATE "SupportFaq"
SET "link2Label" = 'Přihláška realitní kanceláře', "link2Url" = '/pridat-realitni-kancelar', "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'faq-default-10' AND "linkUrl" = '/pridat-autobazar' AND "link2Url" IS NULL;
