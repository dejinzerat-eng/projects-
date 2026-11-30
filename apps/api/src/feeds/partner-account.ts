import { BadRequestException } from '@nestjs/common';
import { isValidIco, normalizeIco } from '@dej/shared';
import { cleanEmail, normalizePhone } from '../legacy/legacy-map';
import type { PrismaService } from '../common/prisma.service';

export interface PartnerAccountInput {
  mode: 'new' | 'existing'; email: string; companyName?: string; companyId?: string | null; phone?: string | null; city?: string | null;
  website?: string | null; partnerKind?: string | null;
}

/**
 * Firemní účet partnera s XML importem – sdílené pro ruční založení partnera i schválení přihlášky.
 * `new` založí firemní účet bez hesla (chyba, když e-mail už existuje), `existing` použije existující účet.
 * Typ partnera (seznam autobazarů / RK) a web se u existujícího účtu doplní jen tam, kde chybí.
 */
export async function ensurePartnerAccount(prisma: PrismaService, actorId: string, a: PartnerAccountInput): Promise<{ userId: string; created: boolean }> {
  const email = cleanEmail(a.email);
  if (!email) throw new BadRequestException({ message: 'Zadejte platný e-mail partnera.', field: 'email' });
  const found = await prisma.user.findUnique({ where: { email } });
  if (a.mode === 'existing') {
    if (!found) throw new BadRequestException({ message: 'Účet s tímto e-mailem neexistuje. Zvolte „Založit nový firemní účet“.', field: 'email' });
    if (found.status === 'BLOCKED') throw new BadRequestException({ message: 'Účet je zablokovaný.', field: 'email' });
    const extra = { ...(a.partnerKind && !found.partnerKind ? { partnerKind: a.partnerKind } : {}), ...(a.website && !found.website ? { website: a.website } : {}) };
    if (Object.keys(extra).length) await prisma.user.update({ where: { id: found.id }, data: extra });
    return { userId: found.id, created: false };
  }
  if (found) throw new BadRequestException({ message: 'Účet s tímto e-mailem už existuje – zvolte „Existující účet“.', field: 'email' });
  const companyName = a.companyName?.trim();
  if (!companyName || companyName.length < 2) throw new BadRequestException({ message: 'Zadejte název firmy.', field: 'companyName' });
  const ico = a.companyId ? normalizeIco(a.companyId) : null;
  if (ico && !isValidIco(ico)) throw new BadRequestException({ message: 'Neplatné IČO – nesedí kontrolní číslice.', field: 'companyId' });
  const created = await prisma.user.create({
    data: {
      email, name: companyName, isBusiness: true, companyName, companyId: ico,
      phone: normalizePhone(a.phone), city: a.city || null, showPhone: false, website: a.website || null, partnerKind: a.partnerKind || null,
    },
  });
  await prisma.auditLog.create({ data: { actorId, action: 'feed.partner_account', targetType: 'user', targetId: created.id, meta: { email, companyName, ico } } });
  return { userId: created.id, created: true };
}
