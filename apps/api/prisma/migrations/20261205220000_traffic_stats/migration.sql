-- Návštěvnost webu v administraci (docs/NAVSTEVNOST.md): denní součty zobrazení stránek a návštěv podle zdroje, stránky, zařízení a kraje.
-- Jen přidává novou tabulku (žádná existující data se nemění); IF NOT EXISTS, aby šla bezpečně pustit i opakovaně.
CREATE TABLE IF NOT EXISTS "TrafficDay" (
    "day" DATE NOT NULL,
    "dim" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "visits" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "TrafficDay_pkey" PRIMARY KEY ("day","dim","key")
);
CREATE INDEX IF NOT EXISTS "TrafficDay_dim_day_idx" ON "TrafficDay"("dim", "day");
