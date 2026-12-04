import type { PrismaClient } from '@prisma/client';

/**
 * Počty nepřečtených zpráv a upozornění pro odznaky v hlavičce. Do zpráv se počítají i nepřečtené zprávy
 * od týmu DEJINZERAT.cz (vlákna v Podpoře s `userUnread`) – ukazují se nahoře ve Zprávách. docs/ZPRAVY-OD-ADMINISTRACE.md
 */
export async function unreadCounts(db: Pick<PrismaClient, 'message' | 'notification' | 'supportTicket'>, userId: string) {
  const [messages, team, notifications] = await Promise.all([
    db.message.count({ where: { readAt: null, senderId: { not: userId }, conversation: { OR: [{ buyerId: userId }, { sellerId: userId }] } } }),
    db.supportTicket.count({ where: { userId, userUnread: true } }),
    db.notification.count({ where: { userId, readAt: null } }),
  ]);
  return { messages: messages + team, notifications };
}
