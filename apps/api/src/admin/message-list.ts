import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { period, since } from './period';
import { adminUserWhere } from './user-search';

/** Kolik konverzací se v administraci › Zprávy ukáže na jedné stránce. */
export const CONVERSATIONS_PAGE_SIZE = 50;

export const MessagesQuery = z.object({
  /** Období jako na dlaždici „Zprávy“ v Přehledu (výchozí 7 dní). */
  dni: period(7),
  /** Hledání účastníka: e-mail, jméno, firma, IČO, ID účtu. */
  q: z.string().optional(),
  /** 1 = jen konverzace, které někdo nahlásil. */
  nahlasene: z.unknown().transform((v) => v === '1' || v === 'true' || v === true),
  strana: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});
export type MessagesQuery = z.infer<typeof MessagesQuery>;

/**
 * Přehled zpráv v administraci: konverzace, ve kterých za období přibyla aspoň jedna zpráva,
 * naposledy aktivní nahoře. Obsah zpráv zůstává soukromý – číst jde jen nahlášené konverzace.
 */
export function adminMessageList(query: MessagesQuery, reportedIds: string[] | null, now = new Date()) {
  const from = since(query.dni, now);
  const messageWhere: Prisma.MessageWhereInput = { createdAt: { gte: from } };
  const and: Prisma.ConversationWhereInput[] = [{ messages: { some: messageWhere } }];
  const who = adminUserWhere(query.q);
  if (who) and.push({ OR: [{ buyer: who }, { seller: who }] });
  if (reportedIds) and.push({ id: { in: reportedIds } });
  const where: Prisma.ConversationWhereInput = and.length === 1 ? and[0] : { AND: and };
  return {
    from, messageWhere, where,
    orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }] as Prisma.ConversationOrderByWithRelationInput[],
    skip: (query.strana - 1) * CONVERSATIONS_PAGE_SIZE, take: CONVERSATIONS_PAGE_SIZE,
  };
}
