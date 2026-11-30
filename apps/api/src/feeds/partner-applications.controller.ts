import { BadRequestException, Body, Controller, Get, Logger, NotFoundException, Param, Post, Query, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import { isPartnerKind, PARTNER_KIND_KEYS, PARTNER_PROMO, partnerPromoUntil, type PartnerKind } from '@dej/shared';
import type { Request } from 'express';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service';
import { Auth, AuthUser, CurrentUser } from '../common/auth.guard';
import { verifyCaptcha } from '../common/captcha';
import { config } from '../common/config';
import { MailerService } from '../common/mailer.service';
import { Can } from '../common/permissions';
import { PrismaService } from '../common/prisma.service';
import { ZodPipe } from '../common/zod';
import { operatorFromEnv } from '../notices/operator';
import { checkUrl } from './feed-source';
import { ensurePartnerAccount } from './partner-account';
import { adminMail, applicantMail, applicationData, ApplyDto, type ApplyInput, makeApplicationRef, rejectedMail, STATUS_KEYS } from './partner-apply';

const log = new Logger('PartnerApplications');

const ApproveDto = z.object({
  name: z.string().trim().min(2, 'Zadejte název partnera.').max(120),
  url: z.string().trim().min(8, 'Zadejte adresu XML feedu.').max(2000).refine((u) => /^https?:\/\//i.test(u), 'Adresa feedu musí začínat https:// nebo http://.'),
  format: z.enum(['auto', 'heureka', 'google', 'generic']).default('auto'),
  defaultCity: z.string().trim().max(80).nullable().default(null),
  requireApproval: z.boolean().default(true),
  notify: z.boolean().default(true),
  /** Zaváděcí akce (prvních 10 firem na 2 roky zdarma), pokud jsou volná místa */
  promo: z.boolean().default(true),
  /** Ukazovat telefon firmy zákazníkům; bez hodnoty platí volba firmy z přihlášky („Neukazovat telefon“) */
  showPhone: z.boolean().optional(),
});
const RejectDto = z.object({ reason: z.string().trim().max(500).optional().transform((v) => v || null), notify: z.boolean().default(false) });

const notifyTo = () => (config.partnerNotifyEmail ?? operatorFromEnv().email).split(',').map((s) => s.trim()).filter((s) => s.includes('@'));
const replyTo = () => operatorFromEnv().email;

/**
 * Přihlášky autobazarů a realitních kanceláří k zveřejnění nabídek z XML feedu + veřejný seznam těchto firem.
 * Veřejně: POST /partner-applications, GET /partners?typ=AUTO|REALITY. Administrace: /admin/partner-applications (businesses.manage).
 */
@Controller()
export class PartnerApplicationsController {
  constructor(private prisma: PrismaService, private mailer: MailerService, private auth: AuthService) {}

  /** E-mail nesmí shodit už uloženou přihlášku (výpadek Resend apod.) – chybu jen zalogujeme. */
  private safeSend(to: string, m: { subject: string; html: string }) {
    return this.mailer.send(to, m.subject, m.html, { replyTo: replyTo() }).catch((e: unknown) => log.error(`E-mail „${m.subject}“ se nepodařilo odeslat: ${(e as Error).message}`));
  }

  @Auth('optional')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post('partner-applications')
  async apply(@Body(new ZodPipe(ApplyDto)) dto: ApplyInput, @Req() req: Request) {
    // Robot vyplnil skryté pole → tváříme se, že je hotovo, ale nic neukládáme ani neposíláme
    if (dto.fax) return { ref: makeApplicationRef(), updated: false };
    await verifyCaptcha(dto.captcha, req.ip);
    if (!dto.noFeed && dto.feedUrl) {
      try { await checkUrl(dto.feedUrl); } catch (e) { throw new BadRequestException({ message: `Odkaz na feed: ${(e as Error).message}`, field: 'feedUrl' }); }
    }
    const data = applicationData(dto);
    // Stejná firma posílá znovu (opravuje feed apod.) → aktualizujeme nevyřízenou žádost, žádné duplicity
    const open = await this.prisma.partnerApplication.findFirst({ where: { email: data.email, kind: data.kind, status: 'NEW' }, orderBy: { createdAt: 'desc' } });
    let app;
    if (open) app = await this.prisma.partnerApplication.update({ where: { id: open.id }, data });
    else {
      for (let attempt = 0; ; attempt++) {
        try { app = await this.prisma.partnerApplication.create({ data: { ...data, ref: makeApplicationRef() } }); break; } catch (e) {
          if (attempt < 3 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
          throw e;
        }
      }
    }
    const updated = !!open;
    await this.safeSend(app.email, applicantMail(app, updated));
    const adminUrl = `${config.webOrigin}/admin/partneri?zadost=${app.id}`;
    for (const to of notifyTo()) await this.safeSend(to, adminMail(app, adminUrl, updated));
    return { ref: app.ref, updated };
  }

  /** Obsazenost zaváděcí akce „prvních 10 firem na 2 roky zdarma“ podle typu firmy. */
  private async promoState() {
    const rows = await this.prisma.user.groupBy({ by: ['partnerKind'], where: { partnerKind: { in: PARTNER_KIND_KEYS }, partnerPromoUntil: { not: null } }, _count: true });
    return Object.fromEntries(PARTNER_KIND_KEYS.map((k) => {
      const used = rows.find((r) => r.partnerKind === k)?._count ?? 0;
      return [k, { limit: PARTNER_PROMO.limit, years: PARTNER_PROMO.years, used, left: Math.max(0, PARTNER_PROMO.limit - used) }];
    })) as Record<PartnerKind, { limit: number; years: number; used: number; left: number }>;
  }

  /** Veřejně: kolik míst v akci zbývá (web podle toho akci ukáže, nebo skryje). */
  @Get('partners/promo')
  promo() { return this.promoState(); }

  /**
   * Přidělí firmě akci, pokud ji ještě nemá, je stejného typu a místa nejsou obsazená. Zámek v transakci
   * zajistí, že ani dvě současná schválení nepřekročí limit 10.
   */
  private grantPromo(userId: string, kind: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(735201)`;
      const u = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { partnerKind: true, partnerPromoUntil: true } });
      if (u.partnerPromoUntil) return { until: u.partnerPromoUntil, granted: false };
      if (u.partnerKind !== kind) return { until: null, granted: false };
      const used = await tx.user.count({ where: { partnerKind: kind, partnerPromoUntil: { not: null } } });
      if (used >= PARTNER_PROMO.limit) return { until: null, granted: false };
      const until = partnerPromoUntil(new Date());
      await tx.user.update({ where: { id: userId }, data: { partnerPromoUntil: until } });
      return { until, granted: true, place: used + 1 };
    });
  }

  /** Veřejný seznam autobazarů / realitních kanceláří (firmy schválené správcem, s aspoň jednou zveřejněnou nabídkou). */
  @Get('partners')
  async partners(@Query('typ') typ?: string) {
    if (!isPartnerKind(typ)) throw new BadRequestException('Neznámý typ firmy.');
    const users = await this.prisma.user.findMany({
      where: { partnerKind: typ, status: { not: 'BLOCKED' } },
      select: { id: true, name: true, companyName: true, companyId: true, companyVerifiedAt: true, city: true, avatarUrl: true, website: true },
      take: 2000,
    });
    if (!users.length) return [];
    const counts = await this.prisma.listing.groupBy({ by: ['userId'], where: { userId: { in: users.map((u) => u.id) }, status: { in: ['ACTIVE', 'RESERVED'] } }, _count: true });
    const byUser = new Map(counts.map((c) => [c.userId, c._count]));
    return users
      .map((u) => ({
        id: u.id, name: u.name, city: u.city, avatarUrl: u.avatarUrl, website: u.website, count: byUser.get(u.id) ?? 0,
        verified: !!(u.companyVerifiedAt && u.companyId),
      }))
      .filter((u) => u.count > 0)
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'cs'));
  }

  // ——— administrace ———

  @Can('businesses.manage')
  @Get('admin/partner-applications')
  async list(@Query('stav') stav?: string) {
    const status = STATUS_KEYS.includes(stav as never) ? stav : stav === 'ALL' ? undefined : 'NEW';
    const [rows, groups] = await Promise.all([
      this.prisma.partnerApplication.findMany({ where: status ? { status } : {}, orderBy: { createdAt: 'desc' }, take: 200, include: { feed: { select: { id: true, name: true } } } }),
      this.prisma.partnerApplication.groupBy({ by: ['status'], _count: true }),
    ]);
    // Má firma s tímto e-mailem už účet? (schválení ho pak použije místo zakládání nového)
    const emails = [...new Set(rows.map((r) => r.email))];
    const existing = emails.length ? await this.prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true, email: true, status: true } }) : [];
    const acc = new Map(existing.map((u) => [u.email, u]));
    const counts = Object.fromEntries(STATUS_KEYS.map((k) => [k, groups.find((g) => g.status === k)?._count ?? 0]));
    return { rows: rows.map((r) => ({ ...r, account: acc.get(r.email) ?? null })), counts, status: status ?? 'ALL', promo: await this.promoState() };
  }

  /** Schválení: firemní účet (nový, nebo existující se stejným e-mailem) + partner s XML importem; první import do 24 h (cron) nebo hned ručně. */
  @Can('businesses.manage')
  @Post('admin/partner-applications/:id/approve')
  async approve(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body(new ZodPipe(ApproveDto)) dto: z.infer<typeof ApproveDto>) {
    const app = await this.prisma.partnerApplication.findUnique({ where: { id } });
    if (!app) throw new NotFoundException('Přihláška neexistuje.');
    if (app.status === 'APPROVED') throw new BadRequestException('Přihláška už je schválená.');
    try { await checkUrl(dto.url); } catch (e) { throw new BadRequestException({ message: (e as Error).message, field: 'url' }); }
    const exists = await this.prisma.user.findUnique({ where: { email: app.email }, select: { id: true } });
    const { userId, created } = await ensurePartnerAccount(this.prisma, u.id, {
      mode: exists ? 'existing' : 'new', email: app.email, companyName: app.companyName, companyId: app.companyId, phone: app.phone,
      city: app.city || dto.defaultCity, website: app.website, partnerKind: app.kind, showPhone: dto.showPhone ?? app.showPhone,
    });
    const feed = await this.prisma.partnerFeed.create({
      data: { name: dto.name, url: dto.url, format: dto.format, defaultCity: dto.defaultCity || app.city || null, requireApproval: dto.requireApproval, userId },
    });
    await this.prisma.partnerApplication.update({ where: { id }, data: { status: 'APPROVED', decidedAt: new Date(), decidedById: u.id, feedId: feed.id, decisionNote: null } });
    const promo = dto.promo ? await this.grantPromo(userId, app.kind) : { until: null, granted: false };
    await this.prisma.auditLog.create({ data: { actorId: u.id, action: 'partner_application.approve', targetType: 'feed', targetId: feed.id, meta: { ref: app.ref, userId, newAccount: created, url: dto.url, promoUntil: promo.until?.toISOString() ?? null } } });
    let mailed = false;
    if (dto.notify) {
      const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, email: true, name: true, passwordHash: true, googleId: true, appleId: true } });
      try {
        const invited = await this.auth.sendPartnerApproved(user, app.ref, promo.until ? { until: promo.until, kind: app.kind } : null);
        if (invited) await this.prisma.user.update({ where: { id: userId }, data: { partnerInvitedAt: new Date() } });
        mailed = true;
      } catch (e) { log.error(`E-mail o schválení ${app.ref} se nepodařilo odeslat: ${(e as Error).message}`); }
    }
    return { feedId: feed.id, userId, newAccount: created, mailed, promoUntil: promo.until, promoPlace: 'place' in promo ? promo.place : null };
  }

  @Can('businesses.manage')
  @Post('admin/partner-applications/:id/reject')
  async reject(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body(new ZodPipe(RejectDto)) dto: z.infer<typeof RejectDto>) {
    const app = await this.prisma.partnerApplication.findUnique({ where: { id } });
    if (!app) throw new NotFoundException('Přihláška neexistuje.');
    if (app.status !== 'NEW') throw new BadRequestException('Vyřídit jde jen novou přihlášku.');
    await this.prisma.partnerApplication.update({ where: { id }, data: { status: 'REJECTED', decidedAt: new Date(), decidedById: u.id, decisionNote: dto.reason } });
    await this.prisma.auditLog.create({ data: { actorId: u.id, action: 'partner_application.reject', targetType: 'partner_application', targetId: id, meta: { ref: app.ref, reason: dto.reason, notify: dto.notify } } });
    if (dto.notify) await this.safeSend(app.email, rejectedMail(app, dto.reason));
    return { ok: true };
  }

  /** Vrátit vyřízenou (zamítnutou) přihlášku mezi nové – třeba když firma mezitím dodala feed. */
  @Can('businesses.manage')
  @Post('admin/partner-applications/:id/reopen')
  async reopen(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    const app = await this.prisma.partnerApplication.findUnique({ where: { id } });
    if (!app) throw new NotFoundException('Přihláška neexistuje.');
    if (app.status !== 'REJECTED') throw new BadRequestException('Znovu otevřít jde jen zamítnutou přihlášku.');
    await this.prisma.partnerApplication.update({ where: { id }, data: { status: 'NEW', decidedAt: null, decidedById: null } });
    await this.prisma.auditLog.create({ data: { actorId: u.id, action: 'partner_application.reopen', targetType: 'partner_application', targetId: id, meta: { ref: app.ref } } });
    return { ok: true };
  }
}

