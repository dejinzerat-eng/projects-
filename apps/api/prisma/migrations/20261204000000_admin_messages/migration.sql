-- Zprávy od administrace konkrétnímu uživateli (docs/ZPRAVY-OD-ADMINISTRACE.md).
-- Jen přidává dva sloupce s výchozí hodnotou – stávající dotazy na podporu se nemění.
ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "fromTeam" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "subject" TEXT;
