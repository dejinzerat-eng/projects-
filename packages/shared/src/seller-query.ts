import { normalizeIco } from './ico';

/**
 * Hledání podle prodejce: celý dotaz je e-mail nebo IČO („jan@seznam.cz“, „27082440“, „IČO: 270 82 440“).
 * Vyhledávání pak vrátí inzeráty prodejce s tímto e-mailem / IČO a inzeráty, kde je údaj přímo v textu.
 * E-mail se u účtu porovnává jen celý (ne část), aby se nedalo hádat, kdo je registrovaný.
 */
export type SellerQuery = { type: 'email'; value: string } | { type: 'ico'; value: string };

const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;
/** „IČO“, „IČ“, „ICO“, „ic“ s volitelnou dvojtečkou */
const ICO_PREFIX = /^i[čc]o?\s*[:.]?\s*/i;

export function parseSellerQuery(raw: string | undefined | null): SellerQuery | null {
  const q = (raw ?? '').trim().replace(/^mailto:/i, '');
  if (!q || q.length > 254) return null;
  if (EMAIL.test(q)) return { type: 'email', value: q.toLowerCase() };
  const prefixed = ICO_PREFIX.test(q);
  const digits = q.replace(ICO_PREFIX, '').replace(/[\s.-]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  // Bez slova „IČO“ jen přesně 8 číslic (kratší čísla jsou spíš rok, cena nebo model)
  if (digits.length === 8 || (prefixed && digits.length >= 6 && digits.length <= 8)) return { type: 'ico', value: normalizeIco(digits) };
  return null;
}
