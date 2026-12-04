import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpException, HttpStatus, Logger, NotFoundException, Param, Post, Put, Query, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { listingPath, TEAM_MESSAGE_TOPIC } from '@dej/shared';
import { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { z } from 'zod';
import { audit } from '../admin/audit';
import { Auth, AuthUser, CurrentUser } from '../common/auth.guard';
import { verifyCaptcha } from '../common/captcha';
import { config } from '../common/config';
import { MailerService } from '../common/mailer.service';
import { Can } from '../common/permissions';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { ZodPipe } from '../common/zod';
import { operatorFromEnv } from '../notices/operator';
import { LISTING_PATH_SELECT } from '../common/listing-path';
import {
  canAccessTicket, canEmail, FaqDto, FaqFeedbackDto, type FaqInput, FaqOrderDto, isTicketRef, makeAccessKey, makeTicketRef, NewTicketDto, type NewTicketInput, receivedMail,
  ReplyDto, replyMail, replyNotification, safePagePath, staffMail, StaffReplyDto, StatusDto, SUPPORT_MAX_PER_HOUR, SUPPORT_REPLIES_PER_HOUR, supportEmail,
  TeamMessageDto, type TeamMessageInput, teamMessageMail, teamMessageNotification,
} from './support';

const log = new Logger('Support');
const notifyTo = () => (config.supportNotifyEmail ?? operatorFromEnv().email).split(',').map((s) => s.trim()).filter((s) => s.includes('@'));
const FAQ_PUBLIC = { id: true, question: true, answer: true, keywords: true, linkLabel: true, linkUrl: true, link2Label: true, link2Url: true, action: true } as const;
const STATUSES = ['OPEN', 'ANSWERED', 'CLOSED'] as const;

type Ticket = Prisma.SupportTicketGetPayload<{ include: { messages: true } }>;
/** Co z dotazu vidí uživatel: bez klíče, bez identity člena týmu. */
const publicTicket = (t: Ticket) => ({
  ref: t.ref, topic: t.topic, status: t.status, createdAt: t.createdAt, lastMessageAt: t.lastMessageAt, email: t.email,
  fromTeam: t.fromTeam, subject: t.subject, about: t.fromTeam ? t.pageUrl : null, canEmail: canEmail(t.email),
  messages: t.messages.map((m) => ({ id: m.id, fromStaff: m.fromStaff, body: m.body, createdAt: m.createdAt })),
});

/**
 * Zákaznická podpora: okno „Podpora“ na webu (rychlé odpovědi + dotaz člověku), stránka Moje dotazy
 * a Administrace › Podpora (oprávnění support.handle). docs/PODPORA.md
 */
@Controller()
export class SupportController {
  constructor(private prisma: PrismaService, private redis: RedisService, private mailer: MailerService) {}

  /** E-mail nesmí shodit už uložený dotaz (výpadek Resend apod.) – chybu jen zalogujeme. */
  private safeSend(to: string, m: { subject: string; html: string }, replyTo?: string) {
    return this.mailer.send(to, m.subject, m.html, replyTo ? { replyTo } : {}).catch((e: unknown) => log.error(`E-mail „${m.subject}“ se nepodařilo odeslat: ${(e as Error).message}`));
  }
  private async notifyStaff(t: Ticket | (Omit<Ticket, 'messages'>), text: string, isNew: boolean) {
    const m = staffMail(t, text, `${config.webOrigin}/admin/podpora?dotaz=${t.id}`, isNew);
    for (const to of notifyTo()) await this.safeSend(to, m, t.email);
  }
  private async tooMany(key: string, limit: number) {
    return (await this.redis.incr(key, 3600)) > limit;
  }

  // ——— okno Podpora: rychlé odpovědi ———

  @Get('support/faq')
  faq() {
    return this.prisma.supportFaq.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], select: FAQ_PUBLIC });
  }

  /** Počítadlo zobrazení rychlé odpovědi (správce vidí, na co se lidé ptají nejčastěji). */
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('support/faq/:id/view')
  async faqView(@Param('id') id: string) {
    await this.prisma.supportFaq.updateMany({ where: { id, active: true }, data: { views: { increment: 1 } } });
    return { ok: true };
  }

  /** „Pomohlo / Nepomohlo“ – jednou za den z jednoho připojení. */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('support/faq/:id/feedback')
  async faqFeedback(@Param('id') id: string, @Body(new ZodPipe(FaqFeedbackDto)) dto: z.infer<typeof FaqFeedbackDto>, @Req() req: Request) {
    if ((await this.redis.incr(`supportfb:${id}:${req.ip}`, 86_400)) > 1) return { ok: true };
    await this.prisma.supportFaq.updateMany({ where: { id }, data: dto.helpful ? { helpful: { increment: 1 } } : { notHelpful: { increment: 1 } } });
    return { ok: true };
  }

  // ——— dotazy uživatelů ———

  @Auth('optional')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('support/tickets')
  async create(@Body(new ZodPipe(NewTicketDto)) dto: NewTicketInput, @Req() req: Request, @CurrentUser() u?: AuthUser) {
    // Robot vyplnil skryté pole → tváříme se, že je hotovo, ale nic neukládáme ani neposíláme
    if (dto.fax) return { ref: makeTicketRef(), key: makeAccessKey() };
    const email = u ? u.email : supportEmail(dto.email);
    if (!email) throw new BadRequestException({ message: 'Zadejte e-mail, na který vám odpovíme.', field: 'email' });
    if (!u) await verifyCaptcha(dto.captcha, req.ip);
    if ((await this.tooMany(`support:ip:${req.ip}`, SUPPORT_MAX_PER_HOUR * 2)) || (await this.tooMany(`support:mail:${email}`, SUPPORT_MAX_PER_HOUR))) {
      throw new HttpException('Za poslední hodinu jsme od vás dostali už několik dotazů. Odpovíme na ně co nejdříve – nový můžete napsat za chvíli.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const faqId = dto.faqId && (await this.prisma.supportFaq.count({ where: { id: dto.faqId } })) ? dto.faqId : null;
    let t: Ticket | undefined;
    for (let attempt = 0; !t; attempt++) {
      try {
        t = await this.prisma.supportTicket.create({
          data: {
            ref: makeTicketRef(), accessKey: makeAccessKey(), userId: u?.id ?? null, email, name: u ? u.name : dto.name, topic: dto.topic,
            pageUrl: safePagePath(dto.pageUrl), faqId, messages: { create: { body: dto.message } },
          },
          include: { messages: true },
        });
      } catch (e) {
        if (attempt < 3 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
        throw e;
      }
    }
    await this.safeSend(email, receivedMail(t, dto.message, config.webOrigin), notifyTo()[0]);
    await this.notifyStaff(t, dto.message, true);
    return { ref: t.ref, key: t.accessKey };
  }

  /** Moje dotazy (přihlášený): vlastní + napsané dřív bez přihlášení na ověřený e-mail účtu. */
  @Auth()
  @Get('support/tickets')
  async mine(@CurrentUser() u: AuthUser) {
    const rows = await this.prisma.supportTicket.findMany({
      where: { OR: [{ userId: u.id }, ...(u.emailVerified ? [{ userId: null, email: { equals: u.email, mode: 'insensitive' as const } }] : [])] },
      orderBy: { lastMessageAt: 'desc' }, take: 50,
      include: { messages: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    return rows.map((t) => ({
      ref: t.ref, topic: t.topic, status: t.status, lastMessageAt: t.lastMessageAt, unread: t.userUnread, preview: t.messages[0]?.body.slice(0, 140) ?? '',
      fromTeam: t.fromTeam, subject: t.subject,
    }));
  }

  private async ticketFor(ref: string, u: AuthUser | undefined, key: string | undefined) {
    if (!isTicketRef(ref)) throw new NotFoundException('Dotaz nenalezen.');
    const t = await this.prisma.supportTicket.findUnique({ where: { ref }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
    // Cizí dotaz se tváří jako neexistující – nikdo nezjistí, která čísla existují
    if (!t || !canAccessTicket(t, u, key)) throw new NotFoundException('Dotaz nenalezen. Otevřete ho prosím odkazem z e-mailu, nebo se přihlaste.');
    return t;
  }

  @Auth('optional')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('support/tickets/:ref')
  async one(@Param('ref') ref: string, @Query('k') key: string | undefined, @CurrentUser() u?: AuthUser) {
    const t = await this.ticketFor(ref, u, key);
    if (t.userUnread) await this.prisma.supportTicket.update({ where: { id: t.id }, data: { userUnread: false } });
    if (u) await this.prisma.notification.updateMany({ where: { userId: u.id, type: 'support', link: `/podpora/${t.ref}`, readAt: null }, data: { readAt: new Date() } });
    return publicTicket(t);
  }

  /** Uživatel doplní dotaz (i uzavřený – tím se znovu otevře). */
  @Auth('optional')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('support/tickets/:ref/messages')
  async reply(@Param('ref') ref: string, @Body(new ZodPipe(ReplyDto)) dto: z.infer<typeof ReplyDto>, @CurrentUser() u?: AuthUser) {
    const t = await this.ticketFor(ref, u, dto.key);
    if (await this.tooMany(`support:reply:${t.id}`, SUPPORT_REPLIES_PER_HOUR)) {
      throw new HttpException('Do tohoto dotazu jste za poslední hodinu napsali už hodně zpráv. Odpovíme co nejdříve.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const now = new Date();
    const [, updated] = await this.prisma.$transaction([
      this.prisma.supportMessage.create({ data: { ticketId: t.id, body: dto.message } }),
      this.prisma.supportTicket.update({ where: { id: t.id }, data: { status: 'OPEN', closedAt: null, lastMessageAt: now }, include: { messages: { orderBy: { createdAt: 'asc' } } } }),
    ]);
    await this.notifyStaff(t, dto.message, false);
    return publicTicket(updated);
  }

  // ——— administrace ———

  @Can('support.handle')
  @Get('admin/support')
  async list(@Query('stav') stav?: string, @Query('q') q?: string, @Query('strana') strana?: string) {
    const status = (STATUSES as readonly string[]).includes(stav ?? '') ? stav : stav === 'ALL' ? undefined : 'OPEN';
    const term = (q ?? '').trim().slice(0, 100);
    const where: Prisma.SupportTicketWhereInput = {
      ...(status ? { status } : {}),
      ...(term ? { OR: [{ ref: { equals: term.toUpperCase() } }, { email: { contains: term, mode: 'insensitive' } }, { name: { contains: term, mode: 'insensitive' } }, { subject: { contains: term, mode: 'insensitive' } }] } : {}),
    };
    const page = Math.max(1, Math.min(1000, Number(strana) || 1));
    const take = 50;
    const [rows, total, groups] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where, orderBy: status === 'OPEN' ? { lastMessageAt: 'asc' } : { lastMessageAt: 'desc' }, skip: (page - 1) * take, take,
        include: { messages: { orderBy: { createdAt: 'desc' }, take: 1 }, _count: { select: { messages: true } } },
      }),
      this.prisma.supportTicket.count({ where }),
      this.prisma.supportTicket.groupBy({ by: ['status'], _count: true }),
    ]);
    const counts = Object.fromEntries(STATUSES.map((k) => [k, groups.find((g) => g.status === k)?._count ?? 0]));
    return {
      rows: rows.map((t) => ({
        id: t.id, ref: t.ref, topic: t.topic, status: t.status, email: t.email, name: t.name, registered: !!t.userId, createdAt: t.createdAt, lastMessageAt: t.lastMessageAt,
        fromTeam: t.fromTeam, subject: t.subject,
        messages: t._count.messages, lastFromStaff: t.messages[0]?.fromStaff ?? false, preview: t.messages[0]?.body.slice(0, 160) ?? '',
      })),
      total, page, pages: Math.max(1, Math.ceil(total / take)), counts, status: status ?? 'ALL',
    };
  }

  @Can('support.handle')
  @Get('admin/support/:id')
  async detail(@Param('id') id: string) {
    const t = await this.prisma.supportTicket.findUnique({ where: { id }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
    if (!t) throw new NotFoundException('Dotaz nenalezen.');
    // Účet pisatele (i když psal bez přihlášení, ale e-mail u nás účet má)
    const account = await this.prisma.user.findFirst({
      where: t.userId ? { id: t.userId } : { email: { equals: t.email, mode: 'insensitive' } },
      select: { id: true, name: true, email: true, status: true, createdAt: true, emailVerifiedAt: true, _count: { select: { listings: { where: { status: { not: 'DELETED' } } } } } },
    });
    const staffIds = [...new Set(t.messages.map((m) => m.staffId).filter((x): x is string => !!x))];
    const staff = staffIds.length ? await this.prisma.user.findMany({ where: { id: { in: staffIds } }, select: { id: true, name: true } }) : [];
    const staffName = new Map(staff.map((s) => [s.id, s.name]));
    const faq = t.faqId ? await this.prisma.supportFaq.findUnique({ where: { id: t.faqId }, select: { question: true } }) : null;
    const { accessKey: _k, messages, ...rest } = t;
    return {
      ...rest, faqQuestion: faq?.question ?? null,
      messages: messages.map((m) => ({ id: m.id, fromStaff: m.fromStaff, staffName: m.staffId ? staffName.get(m.staffId) ?? 'Člen týmu' : null, body: m.body, createdAt: m.createdAt })),
      account: account ? { id: account.id, name: account.name, email: account.email, status: account.status, createdAt: account.createdAt, verified: !!account.emailVerifiedAt, listings: account._count.listings, linked: account.id === t.userId } : null,
    };
  }

  @Can('support.handle')
  @Post('admin/support/:id/reply')
  async staffReply(@Param('id') id: string, @Body(new ZodPipe(StaffReplyDto)) dto: z.infer<typeof StaffReplyDto>, @CurrentUser() u: AuthUser) {
    const t = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!t) throw new NotFoundException('Dotaz nenalezen.');
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.supportMessage.create({ data: { ticketId: t.id, body: dto.message, fromStaff: true, staffId: u.id } }),
      this.prisma.supportTicket.update({ where: { id: t.id }, data: { status: dto.close ? 'CLOSED' : 'ANSWERED', closedAt: dto.close ? now : null, lastMessageAt: now, userUnread: true } }),
      ...(t.userId ? [this.prisma.notification.create({ data: { userId: t.userId, ...(t.fromTeam ? teamMessageNotification(t.ref, t.subject ?? '') : replyNotification(t.ref)) } })] : []),
    ]);
    await audit(this.prisma, u, 'support.reply', 'support', t.id, { ref: t.ref, close: dto.close });
    if (canEmail(t.email)) {
      const mail = t.fromTeam ? teamMessageMail({ ...t, subject: `Re: ${t.subject ?? t.ref}` }, dto.message, config.webOrigin) : replyMail(t, dto.message, config.webOrigin, dto.close);
      await this.safeSend(t.email, mail, notifyTo()[0]);
    }
    return this.detail(id);
  }

  /**
   * Zpráva od týmu konkrétnímu uživateli (Administrace › Uživatelé / Inzeráty / Podpora → „Napsat zprávu“).
   * Uloží se jako vlákno v Podpoře (uživatel ho vidí ve Zprávách a na /podpora a může odpovědět), přijde do zvonečku
   * a nepovinně e-mailem. docs/ZPRAVY-OD-ADMINISTRACE.md
   */
  @Can('support.handle')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('admin/support/message')
  async teamMessage(@Body(new ZodPipe(TeamMessageDto)) dto: TeamMessageInput, @CurrentUser() u: AuthUser) {
    const select = { id: true, name: true, email: true } as const;
    const user = dto.userId
      ? await this.prisma.user.findUnique({ where: { id: dto.userId }, select })
      : await this.prisma.user.findFirst({ where: { email: { equals: dto.email!.trim(), mode: 'insensitive' } }, select });
    if (!user) throw new NotFoundException({ message: dto.userId ? 'Uživatel nenalezen.' : 'Uživatel s tímto e-mailem u nás nemá účet.', field: 'email' });
    if (/^deleted-.*@dejinzerat\.invalid$/i.test(user.email)) throw new BadRequestException('Tento účet byl smazán – zprávu už nikdo nepřečte.');
    let pageUrl: string | null = null;
    if (dto.listingId) {
      const l = await this.prisma.listing.findFirst({ where: { id: dto.listingId, userId: user.id }, select: LISTING_PATH_SELECT });
      if (!l) throw new BadRequestException('Inzerát nepatří tomuto uživateli.');
      pageUrl = listingPath(l);
    }
    const emailed = dto.sendEmail && canEmail(user.email);
    let t: Ticket | undefined;
    for (let attempt = 0; !t; attempt++) {
      try {
        t = await this.prisma.supportTicket.create({
          data: {
            ref: makeTicketRef(), accessKey: makeAccessKey(), userId: user.id, email: user.email, name: user.name, topic: TEAM_MESSAGE_TOPIC,
            fromTeam: true, subject: dto.subject, pageUrl, status: 'ANSWERED', userUnread: true,
            messages: { create: { body: dto.message, fromStaff: true, staffId: u.id } },
          },
          include: { messages: true },
        });
      } catch (e) {
        if (attempt < 3 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
        throw e;
      }
    }
    await this.prisma.notification.create({ data: { userId: user.id, ...teamMessageNotification(t.ref, dto.subject) } });
    await audit(this.prisma, u, 'support.message', 'support', t.id, { ref: t.ref, userId: user.id, subject: dto.subject, listingId: dto.listingId ?? null, emailed });
    if (emailed) await this.safeSend(user.email, teamMessageMail({ ...t, subject: dto.subject }, dto.message, config.webOrigin), notifyTo()[0]);
    return { id: t.id, ref: t.ref, emailed, to: { id: user.id, name: user.name, email: user.email } };
  }

  @Can('support.handle')
  @Post('admin/support/:id/status')
  async setStatus(@Param('id') id: string, @Body(new ZodPipe(StatusDto)) dto: z.infer<typeof StatusDto>, @CurrentUser() u: AuthUser) {
    const t = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!t) throw new NotFoundException('Dotaz nenalezen.');
    await this.prisma.supportTicket.update({ where: { id }, data: { status: dto.status, closedAt: dto.status === 'CLOSED' ? new Date() : null } });
    await audit(this.prisma, u, dto.status === 'CLOSED' ? 'support.close' : 'support.reopen', 'support', id, { ref: t.ref });
    return this.detail(id);
  }

  // ——— administrace: rychlé odpovědi pomocníka ———

  @Can('support.handle')
  @Get('admin/support-faq')
  faqAdmin() { return this.prisma.supportFaq.findMany({ orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] }); }

  @Can('support.handle')
  @Post('admin/support-faq')
  async faqCreate(@Body(new ZodPipe(FaqDto)) dto: FaqInput, @CurrentUser() u: AuthUser) {
    const last = await this.prisma.supportFaq.aggregate({ _max: { position: true } });
    const f = await this.prisma.supportFaq.create({ data: { ...dto, position: (last._max.position ?? 0) + 10 } });
    await audit(this.prisma, u, 'support.faq.create', 'supportFaq', f.id, { question: f.question });
    return f;
  }

  @Can('support.handle')
  @Put('admin/support-faq/:id')
  async faqUpdate(@Param('id') id: string, @Body(new ZodPipe(FaqDto)) dto: FaqInput, @CurrentUser() u: AuthUser) {
    if (!(await this.prisma.supportFaq.count({ where: { id } }))) throw new NotFoundException('Rychlá odpověď nenalezena.');
    const f = await this.prisma.supportFaq.update({ where: { id }, data: dto });
    await audit(this.prisma, u, 'support.faq.update', 'supportFaq', id, { question: f.question, active: f.active });
    return f;
  }

  @Can('support.handle')
  @Delete('admin/support-faq/:id')
  async faqDelete(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    const f = await this.prisma.supportFaq.findUnique({ where: { id } });
    if (!f) throw new NotFoundException('Rychlá odpověď nenalezena.');
    await this.prisma.supportFaq.delete({ where: { id } });
    await audit(this.prisma, u, 'support.faq.delete', 'supportFaq', id, { question: f.question });
    return { ok: true };
  }

  /** Nové pořadí rychlých odpovědí (šipky nahoru/dolů v administraci). */
  @Can('support.handle')
  @Post('admin/support-faq/order')
  async faqOrder(@Body(new ZodPipe(FaqOrderDto)) dto: z.infer<typeof FaqOrderDto>) {
    const known = new Set((await this.prisma.supportFaq.findMany({ select: { id: true } })).map((f) => f.id));
    if (dto.ids.some((i) => !known.has(i))) throw new ConflictException('Seznam se mezitím změnil, obnovte stránku.');
    await this.prisma.$transaction(dto.ids.map((id, i) => this.prisma.supportFaq.update({ where: { id }, data: { position: (i + 1) * 10 } })));
    return this.faqAdmin();
  }
}
