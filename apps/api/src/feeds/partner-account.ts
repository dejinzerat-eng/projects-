import { BadRequestException } from '@nestjs/common';
import { isValidIco, normalizeIco } from '@dej/shared';
import { cleanEmail, normalizePhone } from '../legacy/legacy-map';
import type { PrismaService } from '../common/prisma.service';
import { keepsPhoneConsent } from '../users/phone-consent';

export interface PartnerAccountInput {
  mode: 'new' | 'existing'; email: string; companyName?: string; companyId?: string | null; phone?: string | null; city?: string | null;
  website?: string | null; partnerKind?: string | null;
  /** Ukazovat telefon zákazníkům u nabídek a v profilu (firma v přihlášce nezaškrtla „Neukazovat telefon“) */
  showPhone?: boolean;
}

/**
 * Telefon firmy z přihlášky nebo z ručního založení partnera: co zapsat do účtu (`null` = nic).
 * - nový účet / účet bez telefonu: číslo se uloží a ukazuje se podle volby firmy,
 * - účet má stejné číslo: platí volba z přihlášky (ukázat / neukazovat),
 * - účet má jiné číslo: zůstává číslo i volba, které si firma nastavila sama.
 */
export function partnerPhoneUpdate(cur: { phone: string | null; showPhone: boolean } | null, raw: string | null | undefined, show: boolean) {
  const phone = normalizePhone(raw);
  if (!phone) return null;
  if (!cur?.phone) return { phone, showPhone: show };
  if (keepsPhoneConsent(cur.phone, phone)) return cur.showPhone !== show ? { showPhone: show } : null;
  return null;
}

/** Číslo ověřené u jiného účtu firmě nepřiřadíme (stejné pravidlo jako v nastavení účtu). */
async function phoneTakenElsewhere(prisma: PrismaService, phone: string, userId: string | null) {
  return !!await prisma.user.findFirst({ where: { phone, phoneVerifiedAt: { not: null }, ...(userId ? { id: { not: userId } } : {}) }, select: { id: true } });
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
    let phone = partnerPhoneUpdate(found, a.phone, a.showPhone ?? false);
    if (phone && 'phone' in phone && phone.phone && await phoneTakenElsewhere(prisma, phone.phone, found.id)) phone = null;
    const extra = {
      ...(a.partnerKind && !found.partnerKind ? { partnerKind: a.partnerKind } : {}), ...(a.website && !found.website ? { website: a.website } : {}),
      ...(phone ?? {}),
    };
    if (Object.keys(extra).length) await prisma.user.update({ where: { id: found.id }, data: extra });
    return { userId: found.id, created: false };
  }
  if (found) throw new BadRequestException({ message: 'Účet s tímto e-mailem už existuje – zvolte „Existující účet“.', field: 'email' });
  const companyName = a.companyName?.trim();
  if (!companyName || companyName.length < 2) throw new BadRequestException({ message: 'Zadejte název firmy.', field: 'companyName' });
  const ico = a.companyId ? normalizeIco(a.companyId) : null;
  if (ico && !isValidIco(ico)) throw new BadRequestException({ message: 'Neplatné IČO – nesedí kontrolní číslice.', field: 'companyId' });
  const raw = normalizePhone(a.phone);
  const phone = raw && !(await phoneTakenElsewhere(prisma, raw, null)) ? raw : null;
  const created = await prisma.user.create({
    data: {
      email, name: companyName, isBusiness: true, companyName, companyId: ico,
      phone, showPhone: !!phone && !!a.showPhone, city: a.city || null, website: a.website || null, partnerKind: a.partnerKind || null,
    },
  });
  await prisma.auditLog.create({ data: { actorId, action: 'feed.partner_account', targetType: 'user', targetId: created.id, meta: { email, companyName, ico } } });
  return { userId: created.id, created: true };
}
