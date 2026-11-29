-- Více variant (obrázků) jednoho reklamního banneru, které se na webu střídají.
-- Jen přidává: novou tabulku a sloupec s výchozí hodnotou. Stávající sloupce zůstávají,
-- takže dosavadní verze webu funguje dál i nad již převedenou databází.
ALTER TABLE "Banner" ADD COLUMN IF NOT EXISTS "rotateSeconds" INTEGER NOT NULL DEFAULT 6;

CREATE TABLE IF NOT EXISTS "BannerImage" (
    "id" TEXT NOT NULL,
    "bannerId" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BannerImage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "BannerImage_bannerId_position_idx" ON "BannerImage"("bannerId", "position");

DO $$ BEGIN
  ALTER TABLE "BannerImage" ADD CONSTRAINT "BannerImage_bannerId_fkey" FOREIGN KEY ("bannerId") REFERENCES "Banner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Dosavadní obrázek každého banneru se stane jeho první variantou (kliknutí se převedou k ní).
INSERT INTO "BannerImage" ("id", "bannerId", "imageUrl", "position", "clicks")
SELECT 'bi_' || b."id", b."id", b."imageUrl", 0, b."clicks"
FROM "Banner" b
WHERE NOT EXISTS (SELECT 1 FROM "BannerImage" i WHERE i."bannerId" = b."id");
