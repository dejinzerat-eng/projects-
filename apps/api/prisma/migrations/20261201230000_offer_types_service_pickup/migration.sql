-- Nové typy nabídky „Služby“ a „Za odvoz“ (docs/TYPY-NABIDKY.md). Jen přidává hodnoty, nic nemění ani nemaže.
ALTER TYPE "OfferType" ADD VALUE IF NOT EXISTS 'SERVICE';
ALTER TYPE "OfferType" ADD VALUE IF NOT EXISTS 'PICKUP';
