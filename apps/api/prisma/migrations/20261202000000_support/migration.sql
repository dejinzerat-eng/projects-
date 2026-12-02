-- Zákaznická podpora na webu: dotazy uživatelů, odpovědi a rychlé odpovědi pomocníka (docs/PODPORA.md). Jen přidává, nic nemaže.
CREATE TABLE IF NOT EXISTS "SupportTicket" (
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "userId" TEXT,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "topic" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "accessKey" TEXT NOT NULL,
    "pageUrl" TEXT,
    "faqId" TEXT,
    "userUnread" BOOLEAN NOT NULL DEFAULT false,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SupportTicket_ref_key" ON "SupportTicket"("ref");
CREATE UNIQUE INDEX IF NOT EXISTS "SupportTicket_accessKey_key" ON "SupportTicket"("accessKey");
CREATE INDEX IF NOT EXISTS "SupportTicket_status_lastMessageAt_idx" ON "SupportTicket"("status", "lastMessageAt");
CREATE INDEX IF NOT EXISTS "SupportTicket_userId_idx" ON "SupportTicket"("userId");
CREATE INDEX IF NOT EXISTS "SupportTicket_email_idx" ON "SupportTicket"("email");

CREATE TABLE IF NOT EXISTS "SupportMessage" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "fromStaff" BOOLEAN NOT NULL DEFAULT false,
    "staffId" TEXT,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SupportMessage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "SupportMessage_ticketId_createdAt_idx" ON "SupportMessage"("ticketId", "createdAt");

CREATE TABLE IF NOT EXISTS "SupportFaq" (
    "id" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "keywords" TEXT NOT NULL DEFAULT '',
    "linkLabel" TEXT,
    "linkUrl" TEXT,
    "action" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "views" INTEGER NOT NULL DEFAULT 0,
    "helpful" INTEGER NOT NULL DEFAULT 0,
    "notHelpful" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SupportFaq_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "SupportFaq_active_position_idx" ON "SupportFaq"("active", "position");

DO $$ BEGIN
  ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "SupportMessage" ADD CONSTRAINT "SupportMessage_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Výchozí rychlé odpovědi pomocníka (jen když tabulka je prázdná – správce je pak upravuje v administraci)
INSERT INTO "SupportFaq" ("id", "question", "answer", "keywords", "linkLabel", "linkUrl", "action", "position", "updatedAt")
SELECT * FROM (VALUES
  ('faq-default-01', 'Jak přidám inzerát?', 'Klepněte na zelené tlačítko + Přidat (na mobilu dole uprostřed). Vyberte kategorii, nahrajte až 20 fotek, napište název, popis a cenu a inzerát zveřejněte. Základní inzerát je zdarma a vložit ho můžete i bez registrace – stačí e-mail.', 'vložit vlozit přidat podat nový inzerát zveřejnit prodat nabídnout', 'Přidat inzerát', '/pridat', NULL, 0, CURRENT_TIMESTAMP),
  ('faq-default-02', 'Zapomněl(a) jsem heslo', 'Nic se neděje – pošleme vám e-mailem odkaz, přes který si nastavíte nové heslo. Když e-mail nepřijde do pár minut, podívejte se i do složky Spam nebo Hromadné.', 'heslo zapomněl zapomněla přihlásit přihlášení nejde login obnovit nové', 'Zapomenuté heslo', '/zapomenute-heslo', 'RESET_PASSWORD', 10, CURRENT_TIMESTAMP),
  ('faq-default-03', 'Nepřišel mi ověřovací e-mail', 'Zkontrolujte prosím složku Spam a Hromadné. Pokud tam e-mail není, pošleme vám ho znovu. Odkaz v něm platí 48 hodin.', 'ověření ověřovací ověřit e-mail email přišel nepřišel potvrzení potvrdit aktivace', NULL, NULL, 'RESEND_VERIFICATION', 20, CURRENT_TIMESTAMP),
  ('faq-default-04', 'Jak prodloužím inzerát?', 'Inzerát je zveřejněný 30 dní. Prodloužit ho můžete zdarma v Moje inzeráty (tři tečky u inzerátu › Prodloužit o 30 dní), nebo rovnou tady.', 'prodloužit prodloužení skončil vypršel expirace obnovit znovu zveřejnit končí', 'Moje inzeráty', '/muj-ucet/inzeraty', 'RENEW_LISTINGS', 30, CURRENT_TIMESTAMP),
  ('faq-default-05', 'Jak inzerát upravím nebo smažu?', 'V Moje inzeráty je u každého inzerátu tlačítko Upravit. Pod třemi tečkami najdete také Označit jako prodané a Smazat.', 'upravit změnit smazat odstranit zrušit prodáno prodané editace cena fotky', 'Moje inzeráty', '/muj-ucet/inzeraty', NULL, 40, CURRENT_TIMESTAMP),
  ('faq-default-06', 'Proč nevidím svůj inzerát?', 'Některé inzeráty před zveřejněním kontroluje moderátor. Stav inzerátu uvidíte v Moje inzeráty – když byl zamítnut, je tam i důvod a inzerát můžete opravit. Inzerát vložený bez registrace se zveřejní až po potvrzení odkazu z e-mailu.', 'nevidím není vidět schválení schválit zamítnut zamítnutý čeká moderace nezobrazuje zmizel', 'Moje inzeráty', '/muj-ucet/inzeraty', NULL, 50, CURRENT_TIMESTAMP),
  ('faq-default-07', 'Kolik stojí topování?', 'Základní inzerát je vždy zdarma. Topování posune inzerát mezi první ve výpisu, zvýraznění ho barevně odliší. Aktuální ceny najdete v Ceníku. Online platby právě připravujeme – máte-li zájem o topování už teď, napište nám.', 'topování topovat zvýraznění zvýraznit cena platba zaplatit ceník poplatek zdarma kolik stojí', 'Ceník', '/cenik', NULL, 60, CURRENT_TIMESTAMP),
  ('faq-default-08', 'Jak poznám podvodníka?', 'Neposílejte peníze předem neznámým lidem, neplaťte přes odkazy z SMS nebo zpráv a nikde nezadávejte údaje z platební karty kvůli „přijetí platby“. Podezřelý inzerát nahlaste tlačítkem Nahlásit přímo u inzerátu.', 'podvod podvodník podezřelý nahlásit záloha kurýr platba karta sms odkaz okraden zaplatil', 'Bezpečný nákup', '/stranka/bezpecny-nakup', NULL, 70, CURRENT_TIMESTAMP),
  ('faq-default-09', 'Jak zruším účet?', 'V Nastavení účtu úplně dole najdete tlačítko Smazat účet. Tam si také můžete stáhnout všechna svá data.', 'zrušit smazat účet odstranit registrace data gdpr osobní údaje', 'Nastavení účtu', '/muj-ucet/nastaveni', NULL, 80, CURRENT_TIMESTAMP),
  ('faq-default-10', 'Jsem autobazar nebo realitní kancelář', 'Firmy mohou nabídky načítat automaticky ze svého XML feedu, bez ručního vkládání. Stačí vyplnit krátkou přihlášku a ozveme se.', 'firma autobazar realitní kancelář reality xml feed import ičo hromadně', 'Přihláška autobazaru', '/pridat-autobazar', NULL, 90, CURRENT_TIMESTAMP)
) AS v("id", "question", "answer", "keywords", "linkLabel", "linkUrl", "action", "position", "updatedAt")
WHERE NOT EXISTS (SELECT 1 FROM "SupportFaq");
