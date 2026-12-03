import type { ListingStatus } from '@prisma/client';

/** Skóre, od kterého jde importovaný inzerát (XML feed, starý web) ke schválení a které přičítá shoda s cizím inzerátem. */
export const REVIEW_SCORE = 50;
/**
 * Inzerát vložený uživatelem (docs/KONTROLA-RIZIKA.md):
 * - riziko 0 → zveřejní se hned,
 * - riziko 1–50 → jde k moderátorovi ke schválení (uživatel uvidí číslo rizika),
 * - riziko nad 50 → nezveřejní se vůbec, uživatel hned uvidí hlášku o podezřelém obsahu.
 */
export const BLOCK_ABOVE_SCORE = 50;
export const RISKY_CONTENT_MESSAGE = 'Podle pravidel portálu jde o podezřelý obsah, proto inzerát nezveřejníme. Upravte prosím text inzerátu. Pokud jde o omyl, napište nám přes Podporu.';
export const RISKY_CONTENT_CODE = 'RISKY_CONTENT';

/** Riziko nad hranicí: inzerát se nesmí zveřejnit (ani uložit jako zveřejňovaný). */
export function isBlockedRisk(score: number) { return score > BLOCK_ABOVE_SCORE; }

/**
 * Stav inzerátu po vložení nebo úpravě.
 * - koncept zůstává konceptem, dokud ho autor nezveřejní,
 * - zamítnutý inzerát se po opravě znovu posoudí (s předběžnou moderací jde vždy ke schválení),
 * - viditelný inzerát jde po úpravě ke schválení, když úprava riziko zvýšila (už schválené riziko se znovu neschvaluje).
 * Riziko nad BLOCK_ABOVE_SCORE sem nedojde – takový inzerát se odmítne dřív (isBlockedRisk).
 */
export function nextStatus(input: { current?: ListingStatus; publish: boolean; premoderation: boolean; score: number; previousScore?: number | null }): ListingStatus {
  const { current, publish, premoderation, score } = input;
  const review = premoderation || score > 0;
  if (!current || current === 'DRAFT') return publish ? (review ? 'PENDING' : 'ACTIVE') : 'DRAFT';
  if (current === 'REJECTED') return review ? 'PENDING' : 'ACTIVE';
  if (['ACTIVE', 'RESERVED', 'SOLD'].includes(current) && score > 0 && score > (input.previousScore ?? 0)) return 'PENDING';
  return current;
}

/**
 * Nová platnost: zveřejnění konceptu nebo znovu posouzený zamítnutý inzerát dostane plnou dobu,
 * jinak platnost zůstává (prodlužuje se tlačítkem Prodloužit).
 */
export function nextExpiry(input: { before?: ListingStatus; after: ListingStatus; expiresAt: Date | null; now: Date; days: number }): Date | null {
  const { before, after, expiresAt, now, days } = input;
  if (after === 'DRAFT') return null;
  const fresh = new Date(now.getTime() + days * 864e5);
  if (!before || before === 'DRAFT') return fresh;
  if (['ACTIVE', 'PENDING'].includes(after) && (!expiresAt || expiresAt.getTime() <= now.getTime() || before === 'REJECTED')) return fresh;
  return expiresAt;
}
