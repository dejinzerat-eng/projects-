-- Hromadné e-maily z administrace + souhlas s novinkami (docs/HROMADNE-EMAILY.md). Jen přidává, nic nemaže.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "newsletter" BOOLEAN;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "newsletterAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "BulkEmail" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "buttonLabel" TEXT,
    "buttonUrl" TEXT,
    "audience" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SENDING',
    "total" INTEGER NOT NULL DEFAULT 0,
    "sent" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "lockedUntil" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    CONSTRAINT "BulkEmail_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "BulkEmail_createdAt_idx" ON "BulkEmail"("createdAt");

CREATE TABLE IF NOT EXISTS "BulkEmailRecipient" (
    "id" TEXT NOT NULL,
    "emailId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "error" TEXT,
    "sentAt" TIMESTAMP(3),
    CONSTRAINT "BulkEmailRecipient_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BulkEmailRecipient_token_key" ON "BulkEmailRecipient"("token");
CREATE UNIQUE INDEX IF NOT EXISTS "BulkEmailRecipient_emailId_userId_key" ON "BulkEmailRecipient"("emailId", "userId");
CREATE INDEX IF NOT EXISTS "BulkEmailRecipient_emailId_status_idx" ON "BulkEmailRecipient"("emailId", "status");
CREATE INDEX IF NOT EXISTS "BulkEmailRecipient_userId_idx" ON "BulkEmailRecipient"("userId");

DO $$ BEGIN
  ALTER TABLE "BulkEmailRecipient" ADD CONSTRAINT "BulkEmailRecipient_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "BulkEmail"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "BulkEmailRecipient" ADD CONSTRAINT "BulkEmailRecipient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
