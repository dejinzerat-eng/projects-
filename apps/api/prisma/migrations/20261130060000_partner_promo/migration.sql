-- Zaváděcí akce „prvních 10 firem na 2 roky zdarma“ (docs/PRIHLASKA-PARTNERU.md). Jen nový nepovinný sloupec.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "partnerPromoUntil" TIMESTAMP(3);
