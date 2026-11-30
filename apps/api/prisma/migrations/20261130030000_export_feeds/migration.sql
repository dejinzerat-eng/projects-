-- XML export inzerátů (administrace › XML export, docs/XML-EXPORT.md). Jen nová tabulka, nic stávajícího nemění.
-- CreateTable
CREATE TABLE "ExportFeed" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "format" TEXT NOT NULL DEFAULT 'dejinzerat',
    "categoryIds" JSONB NOT NULL DEFAULT '[]',
    "regions" JSONB NOT NULL DEFAULT '[]',
    "businessOnly" BOOLEAN NOT NULL DEFAULT false,
    "withImagesOnly" BOOLEAN NOT NULL DEFAULT true,
    "includePartner" BOOLEAN NOT NULL DEFAULT false,
    "maxItems" INTEGER NOT NULL DEFAULT 5000,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "accessCount" INTEGER NOT NULL DEFAULT 0,
    "lastAccessAt" TIMESTAMP(3),
    "lastItemCount" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExportFeed_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ExportFeed_token_key" ON "ExportFeed"("token");

