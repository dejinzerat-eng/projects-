import { Prisma } from '@prisma/client';
import { parseSellerQuery } from '@dej/shared';

/**
 * Hledání účtů v administraci (Uživatelé, Firemní účty, Inzeráty): e-mail (i jen část), jméno, název firmy,
 * ID účtu a IČO. Mezery okolo (při kopírování) se ořežou; IČO se najde i zapsané s mezerami nebo
 * s předponou „IČO:“ („270 82 440“, „IČO: 27082440“) a stačí i jeho začátek („2708“).
 */
export function adminUserWhere(raw: string | undefined | null): Prisma.UserWhereInput | undefined {
  const q = (raw ?? '').trim();
  if (!q) return undefined;
  const or: Prisma.UserWhereInput[] = [
    { email: { contains: q, mode: 'insensitive' } },
    { name: { contains: q, mode: 'insensitive' } },
    { companyName: { contains: q, mode: 'insensitive' } },
    { id: q },
  ];
  const sq = parseSellerQuery(q);
  if (sq?.type === 'ico') or.push({ companyId: sq.value });
  else {
    const digits = q.replace(/^i[čc]o?\s*[:.]?\s*/i, '').replace(/\s/g, '');
    if (/^\d{3,8}$/.test(digits)) or.push({ companyId: { startsWith: digits } });
  }
  return { OR: or };
}
