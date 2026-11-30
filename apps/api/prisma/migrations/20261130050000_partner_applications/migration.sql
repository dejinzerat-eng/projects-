-- Přihlášky autobazarů a realitních kanceláří (docs/PRIHLASKA-PARTNERU.md). Jen nová tabulka a nové nepovinné sloupce, nic stávajícího nemění.
-- AlterTable
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "partnerKind" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "website" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "User_partnerKind_idx" ON "User"("partnerKind");

-- CreateTable
CREATE TABLE "PartnerApplication" (
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "website" TEXT,
    "feedUrl" TEXT,
    "noFeed" BOOLEAN NOT NULL DEFAULT false,
    "city" TEXT,
    "listingCount" INTEGER,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "consentAt" TIMESTAMP(3) NOT NULL,
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT,
    "decisionNote" TEXT,
    "feedId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PartnerApplication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PartnerApplication_ref_key" ON "PartnerApplication"("ref");
CREATE INDEX "PartnerApplication_status_createdAt_idx" ON "PartnerApplication"("status", "createdAt");
CREATE INDEX "PartnerApplication_email_idx" ON "PartnerApplication"("email");

-- AddForeignKey
ALTER TABLE "PartnerApplication" ADD CONSTRAINT "PartnerApplication_feedId_fkey" FOREIGN KEY ("feedId") REFERENCES "PartnerFeed"("id") ON DELETE SET NULL ON UPDATE CASCADE;
