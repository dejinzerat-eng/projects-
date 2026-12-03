import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { optionalPeriod, since } from './period';
import { adminUserWhere } from './user-search';

/** Kolik inzerátů se v administraci ukáže na jedné stránce. */
export const LISTINGS_PAGE_SIZE = 100;
export const LISTING_STATUSES = ['DRAFT', 'PENDING', 'ACTIVE', 'RESERVED', 'SOLD', 'EXPIRED', 'REJECTED', 'DELETED'] as const;

export const ListingsQuery = z.object({
  status: z.enum([...LISTING_STATUSES, 'ALL']).catch('PENDING').default('PENDING'),
  q: z.string().optional(),
  /** Nové inzeráty: jen vložené za posledních 1 / 7 / 30 dní (dlaždice „Nové inzeráty“), seřazené od nejnovějších. */
  dni: optionalPeriod(),
  /** Jen propagované: `top` = topované, `zvyrazneni` = zvýrazněné, `ano` = topované nebo zvýrazněné (právě běžící). */
  propagace: z.enum(['ano', 'top', 'zvyrazneni']).optional().catch(undefined),
  /** Jen inzeráty jednoho uživatele (ID účtu) – „všechen obsah uživatele“ z Admin › Uživatelé, od nejnovějších. */
  uzivatel: z.string().trim().max(64).optional().catch('-'),
  strana: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});
export type ListingsQuery = z.infer<typeof ListingsQuery>;

/**
 * Podmínky a řazení seznamu Inzeráty v administraci.
 * Bez období: nejrizikovější nahoře (fronta ke schválení). S obdobím (`dni`) nebo pro jednoho uživatele (`uzivatel`): nejnovější nahoře.
 * S filtrem propagace: nejdřív ty, kterým propagace skončí nejpozději.
 * Poslední klíč řazení je vždy `id`, aby se při stránkování nic neopakovalo.
 * „Vše“ bez uživatele = všechny stavy kromě smazaných (ty jsou pod `status=DELETED`).
 */
export function adminListingList(query: ListingsQuery, now = new Date()) {
  const { status, q, dni, propagace, uzivatel, strana } = query;
  const and: Prisma.ListingWhereInput[] = [];
  if (uzivatel) and.push({ userId: uzivatel });
  if (status !== 'ALL') and.push({ status });
  // „Vše“ v hlavním seznamu neukazuje smazané (mají vlastní záložku „Smazané“) – jinak by smazaný spam s vysokým
  // rizikem visel úplně nahoře. U jednoho uživatele „Vše“ smazané ukazuje (je to přehled všeho, co kdy vložil).
  if (status === 'ALL' && !uzivatel) and.push({ status: { not: 'DELETED' } });
  if (dni) and.push({ createdAt: { gte: since(dni, now) } });
  if (propagace === 'top') and.push({ topUntil: { gt: now } });
  if (propagace === 'zvyrazneni') and.push({ highlightedUntil: { gt: now } });
  if (propagace === 'ano') and.push({ OR: [{ topUntil: { gt: now } }, { highlightedUntil: { gt: now } }] });
  const text = q?.trim();
  if (text) and.push({ OR: [{ title: { contains: text, mode: 'insensitive' } }, { id: text }, { user: adminUserWhere(text) }] });
  const where: Prisma.ListingWhereInput = and.length === 0 ? {} : and.length === 1 ? and[0] : { AND: and };
  const orderBy: Prisma.ListingOrderByWithRelationInput[] = propagace === 'zvyrazneni'
    ? [{ highlightedUntil: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }]
    : propagace
    ? [{ topUntil: { sort: 'desc', nulls: 'last' } }, { highlightedUntil: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }]
    : dni || uzivatel
    ? [{ createdAt: 'desc' }, { id: 'desc' }]
    : [{ spamScore: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }];
  return { where, orderBy, skip: (strana - 1) * LISTINGS_PAGE_SIZE, take: LISTINGS_PAGE_SIZE };
}
