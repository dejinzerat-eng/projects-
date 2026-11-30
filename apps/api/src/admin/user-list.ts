import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { period, since } from './period';
import { adminUserWhere } from './user-search';

/** Kolik uživatelů se v administraci ukáže na jedné stránce. */
export const USERS_PAGE_SIZE = 50;
/** Filtr „Nejnovější“ = účty založené za posledních N dní. */
export const NEW_USER_DAYS = 7;

/** AKTIVNI = přihlášení uživatelé, kteří web použili za posledních `dni` dní (dlaždice „Aktivní uživatelé“). */
export const USER_FILTERS = ['ALL', 'NEW', 'AKTIVNI', 'ACTIVE', 'BLOCKED', 'RESTRICTED', 'STAFF'] as const;
/** Řazení: nejnovější registrace (výchozí), nejstarší, naposledy aktivní, nejvíc inzerátů, jméno A–Z. */
export const USER_SORTS = ['nejnovejsi', 'nejstarsi', 'aktivita', 'inzeraty', 'jmeno'] as const;

export const UsersQuery = z.object({
  q: z.string().optional(),
  stav: z.enum(USER_FILTERS).catch('ALL').default('ALL'),
  razeni: z.enum(USER_SORTS).catch('nejnovejsi').default('nejnovejsi'),
  strana: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  /** Jen pro stav=AKTIVNI: 1 = dnes (24 h), 7, 30 dní (výchozí). */
  dni: period(30),
});
export type UsersQuery = z.infer<typeof UsersQuery>;

/**
 * Podmínky a řazení seznamu Uživatelé v administraci. Každé řazení má jako poslední klíč `id`,
 * aby pořadí bylo stabilní a při stránkování se nikdo neopakoval ani nevypadl.
 */
export function adminUserList(query: UsersQuery, now = new Date()) {
  const { q, stav, razeni, strana, dni } = query;
  const filter: Prisma.UserWhereInput =
    stav === 'STAFF' ? { role: { not: 'USER' } }
    : stav === 'NEW' ? { createdAt: { gte: since(NEW_USER_DAYS, now) } }
    : stav === 'AKTIVNI' ? { lastActiveAt: { gte: since(dni, now) } }
    : stav !== 'ALL' ? { status: stav } : {};
  const search = adminUserWhere(q);
  const where: Prisma.UserWhereInput = search ? { AND: [search, filter] } : filter;
  const orderBy: Prisma.UserOrderByWithRelationInput[] = {
    nejnovejsi: [{ createdAt: 'desc' }, { id: 'desc' }],
    nejstarsi: [{ createdAt: 'asc' }, { id: 'asc' }],
    aktivita: [{ lastActiveAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }, { id: 'desc' }],
    inzeraty: [{ listings: { _count: 'desc' } }, { createdAt: 'desc' }, { id: 'desc' }],
    jmeno: [{ name: 'asc' }, { id: 'asc' }],
  }[razeni] as Prisma.UserOrderByWithRelationInput[];
  return { where, orderBy, skip: (strana - 1) * USERS_PAGE_SIZE, take: USERS_PAGE_SIZE };
}
