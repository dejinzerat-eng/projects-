import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { config } from '../common/config';
import { emailLayout, MailerService } from '../common/mailer.service';
import { PrismaService } from '../common/prisma.service';
import { operatorFromEnv } from '../notices/operator';
import {
  BATCH_SIZE, type Audience, type BulkDraft, type BulkKind, audienceLabel, bulkEmailHtml, bulkEmailSampleHtml, groupWhere, noConsentWhere,
  NEWS_REQUIRES_OPT_IN, REACHABLE, recipientsWhere, stillEligible, unsubscribeHeaders,
} from './bulk-email';

/** Jedno volání rozesílání běží nejvýš tolik ms (funkce na Vercelu má limit 60 s); web pak volá znovu. */
const SEND_BUDGET_MS = 40_000;
/** Zámek proti souběžnému rozesílání téhož e-mailu ze dvou oken. */
const LOCK_MS = 70_000;
/** Ochrana proti nechtěnému dvojímu odeslání: stejný předmět stejné skupině do 10 minut. */
const DUPLICATE_WINDOW_MS = 10 * 60_000;

export const newToken = () => randomBytes(24).toString('base64url');

/** Adresa odhlášení na webu (stránka s tlačítkem) a v API (odhlášení jedním kliknutím z poštovního programu). */
export const unsubscribePageUrl = (token: string) => `${config.webOrigin}/odhlaseni-novinek?t=${encodeURIComponent(token)}`;
export const unsubscribeApiUrl = (token: string) => `${config.webOrigin}/api/newsletter/unsubscribe?t=${encodeURIComponent(token)}`;

@Injectable()
export class BulkEmailService {
  private log = new Logger('BulkEmail');
  constructor(private prisma: PrismaService, private mailer: MailerService) {}

  private operator() { const o = operatorFromEnv(); return { name: o.name, ico: o.ico, address: o.address }; }

  /** Kolik lidí e-mail dostane a kolik a proč ne (pro administraci, než se cokoli odešle). */
  async audience(kind: BulkKind, a: Audience) {
    const group = groupWhere(a);
    const [inGroup, recipients, blocked, unverified, subscribers, unsubscribed] = await Promise.all([
      this.prisma.user.count({ where: group }),
      this.prisma.user.count({ where: recipientsWhere(kind, a) }),
      this.prisma.user.count({ where: { AND: [group, { status: 'BLOCKED' }] } }),
      this.prisma.user.count({ where: { AND: [group, { status: { not: 'BLOCKED' } }, { OR: [{ emailVerifiedAt: null }, { email: { endsWith: '.invalid' } }] }] } }),
      this.prisma.user.count({ where: { AND: [REACHABLE, { newsletter: true }] } }),
      this.prisma.user.count({ where: { newsletter: false } }),
    ]);
    const noConsent = kind === 'NEWS' ? this.prisma.user.count({ where: { AND: [group, REACHABLE, noConsentWhere()] } }) : 0;
    return {
      kind, audience: a, label: audienceLabel(a), inGroup, recipients, excluded: { blocked, unverified, noConsent: await noConsent },
      subscribers, unsubscribed, optIn: NEWS_REQUIRES_OPT_IN, mailReady: !!config.resendKey,
    };
  }

  /** Náhled e-mailu – nic se neodesílá. */
  preview(d: BulkDraft) {
    return { subject: d.subject, from: config.mailFrom, html: this.wrap(bulkEmailSampleHtml(d, { origin: config.webOrigin, operator: this.operator() })) };
  }

  /** Celý e-mail i s rámečkem a logem (pro náhled v iframe) – stejný rámeček jako při odeslání. */
  private wrap(content: string) { return emailLayout(content); }

  /** Zkušební e-mail na adresu přihlášeného administrátora, předmět začíná [ZKOUŠKA]. */
  async sendTest(actorId: string, d: BulkDraft) {
    if (!config.resendKey) throw new BadRequestException('Odesílání e-mailů není na serveru zapnuté (chybí klíč Resend).');
    const me = await this.prisma.user.findUniqueOrThrow({ where: { id: actorId }, select: { email: true } });
    try {
      await this.mailer.send(me.email, `[ZKOUŠKA] ${d.subject}`, bulkEmailSampleHtml(d, { origin: config.webOrigin, operator: this.operator() }), { strict: true });
    } catch (e) {
      throw new BadRequestException(`Zkušební e-mail se nepodařilo odeslat: ${(e as Error).message}`);
    }
    await this.prisma.auditLog.create({ data: { actorId, action: 'bulk_email.test', targetType: 'system', targetId: 'bulk-email', meta: { subject: d.subject, kind: d.kind } } });
    return { to: me.email };
  }

  /**
   * Uloží e-mail a seznam příjemců (od teď se nemění). `expected` = počet, který administrátor viděl a potvrdil –
   * když se mezitím změnil, nic se nevytvoří a administrátor uvidí nový počet.
   */
  async create(actorId: string, d: BulkDraft, a: Audience, expected: number) {
    if (!config.resendKey) throw new BadRequestException('Odesílání e-mailů není na serveru zapnuté (chybí klíč Resend).');
    const users = await this.prisma.user.findMany({ where: recipientsWhere(d.kind, a), select: { id: true }, orderBy: { createdAt: 'asc' } });
    if (!users.length) throw new BadRequestException('Tento e-mail by nedostal nikdo. Zkontrolujte, komu ho posíláte.');
    if (users.length !== expected) throw new ConflictException(`Počet příjemců se mezitím změnil na ${users.length}. Zkontrolujte ho a potvrďte znovu.`);
    const dup = await this.prisma.bulkEmail.findFirst({ where: { subject: d.subject, kind: d.kind, createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) } }, select: { id: true } });
    if (dup) throw new ConflictException('E-mail se stejným předmětem jste před chvílí už rozeslali. Pokračovat v něm můžete v Historii níže.');
    const email = await this.prisma.$transaction(async (tx) => {
      const e = await tx.bulkEmail.create({
        data: { kind: d.kind, subject: d.subject, body: d.body, buttonLabel: d.buttonLabel?.trim() || null, buttonUrl: d.buttonUrl?.trim() || null, audience: a as unknown as Prisma.InputJsonValue, total: users.length, createdById: actorId },
      });
      for (let i = 0; i < users.length; i += 1000) {
        await tx.bulkEmailRecipient.createMany({ data: users.slice(i, i + 1000).map((u) => ({ emailId: e.id, userId: u.id, token: newToken() })) });
      }
      return e;
    }, { timeout: 30_000 });
    await this.prisma.auditLog.create({ data: { actorId, action: 'bulk_email.create', targetType: 'bulk_email', targetId: email.id, meta: { subject: d.subject, kind: d.kind, audience: audienceLabel(a), total: users.length } } });
    return { id: email.id, total: users.length };
  }

  /**
   * Odešle další část e-mailů (dávky po BATCH_SIZE, nejvýš SEND_BUDGET_MS). Web volá opakovaně, dokud `remaining` > 0.
   * Kdo se mezitím odhlásil nebo byl zablokován, e-mail nedostane (přeskočen). Vadná adresa = chyba u jednoho příjemce,
   * rozesílání pokračuje. Chyba celé služby (klíč, doména) rozesílání zastaví – zbytek zůstane připravený na pokračování.
   */
  async sendNext(id: string, actorId: string, budgetMs = SEND_BUDGET_MS) {
    const email = await this.prisma.bulkEmail.findUnique({ where: { id } });
    if (!email) throw new NotFoundException('E-mail nenalezen.');
    if (email.status === 'DONE') return this.progress(id);
    if (!config.resendKey) throw new BadRequestException('Odesílání e-mailů není na serveru zapnuté (chybí klíč Resend).');
    const now = new Date();
    const locked = await this.prisma.bulkEmail.updateMany({
      where: { id, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
      data: { lockedUntil: new Date(now.getTime() + LOCK_MS), status: 'SENDING', lastError: null },
    });
    if (!locked.count) throw new ConflictException('Tento e-mail se už rozesílá v jiném okně. Počkejte prosím chvíli.');
    const started = Date.now();
    const kind = email.kind as BulkKind;
    const draft: BulkDraft = { kind, subject: email.subject, body: email.body, buttonLabel: email.buttonLabel, buttonUrl: email.buttonUrl };
    const operator = this.operator();
    let error: string | undefined;
    try {
      while (Date.now() - started < budgetMs) {
        const batch = await this.prisma.bulkEmailRecipient.findMany({
          where: { emailId: id, status: 'PENDING' }, take: BATCH_SIZE, orderBy: { id: 'asc' },
          select: { id: true, token: true, user: { select: { email: true, status: true, emailVerifiedAt: true, newsletter: true } } },
        });
        if (!batch.length) break;
        const skip = batch.map((r) => ({ r, why: stillEligible(kind, r.user) })).filter((x) => x.why);
        for (const { r, why } of skip) await this.prisma.bulkEmailRecipient.update({ where: { id: r.id }, data: { status: 'SKIPPED', error: why } });
        const go = batch.filter((r) => !skip.some((s) => s.r.id === r.id));
        if (go.length) {
          const results = await this.mailer.sendBatch(go.map((r) => ({
            to: r.user.email, subject: email.subject,
            html: bulkEmailHtml(draft, { origin: config.webOrigin, unsubscribeUrl: unsubscribePageUrl(r.token), operator }),
            ...(kind === 'NEWS' ? { headers: unsubscribeHeaders(unsubscribeApiUrl(r.token)) } : {}),
          })));
          const sentAt = new Date();
          const okIds = go.filter((_, i) => results[i].ok).map((r) => r.id);
          if (okIds.length) await this.prisma.bulkEmailRecipient.updateMany({ where: { id: { in: okIds } }, data: { status: 'SENT', sentAt } });
          for (const [i, r] of go.entries()) {
            const res = results[i];
            if (!res.ok) await this.prisma.bulkEmailRecipient.update({ where: { id: r.id }, data: { status: 'FAILED', error: res.error.slice(0, 300) } });
          }
        }
        await this.recount(id);
        if (config.mailIntervalMs > 0) await new Promise((ok) => setTimeout(ok, config.mailIntervalMs));
      }
    } catch (e) {
      error = `Rozesílání se zastavilo: ${(e as Error).message}`;
      this.log.error(error);
    }
    const counts = await this.recount(id);
    const done = counts.pending === 0;
    await this.prisma.bulkEmail.update({
      where: { id }, data: { lockedUntil: null, lastError: error ?? null, ...(done ? { status: 'DONE', finishedAt: new Date() } : {}) },
    });
    if (done) {
      await this.prisma.auditLog.create({ data: { actorId, action: 'bulk_email.done', targetType: 'bulk_email', targetId: id, meta: { subject: email.subject, sent: counts.sent, failed: counts.failed, skipped: counts.skipped } } });
    }
    return { ...(await this.progress(id)), ...(error ? { error } : {}) };
  }

  /** Zastaví rozesílání – zbytek zůstane neodeslaný, později jde pokračovat. */
  async stop(id: string, actorId: string) {
    const r = await this.prisma.bulkEmail.updateMany({ where: { id, status: 'SENDING' }, data: { status: 'STOPPED' } });
    if (!r.count) throw new BadRequestException('Tento e-mail se už nerozesílá.');
    await this.prisma.auditLog.create({ data: { actorId, action: 'bulk_email.stop', targetType: 'bulk_email', targetId: id } });
    return this.progress(id);
  }

  /** Přepočítá počty podle příjemců (spolehlivé i po přerušení). */
  private async recount(id: string) {
    const rows = await this.prisma.bulkEmailRecipient.groupBy({ by: ['status'], where: { emailId: id }, _count: { _all: true } });
    const n = (s: string) => rows.find((r) => r.status === s)?._count._all ?? 0;
    const c = { sent: n('SENT'), failed: n('FAILED'), skipped: n('SKIPPED'), pending: n('PENDING') };
    await this.prisma.bulkEmail.update({ where: { id }, data: { sent: c.sent, failed: c.failed, skipped: c.skipped } });
    return c;
  }

  async progress(id: string) {
    const e = await this.prisma.bulkEmail.findUnique({ where: { id }, select: { id: true, status: true, total: true, sent: true, failed: true, skipped: true, lastError: true } });
    if (!e) throw new NotFoundException('E-mail nenalezen.');
    return { ...e, remaining: Math.max(0, e.total - e.sent - e.failed - e.skipped) };
  }

  /** Historie rozesílek (nejnovější nahoře). */
  async history(take = 30) {
    const rows = await this.prisma.bulkEmail.findMany({ orderBy: { createdAt: 'desc' }, take, omit: { body: true } });
    const authors = await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.createdById).filter((x): x is string => !!x) } }, select: { id: true, name: true } });
    return rows.map((r) => ({
      id: r.id, kind: r.kind, subject: r.subject, status: r.status, audience: audienceLabel(r.audience as unknown as Audience),
      total: r.total, sent: r.sent, failed: r.failed, skipped: r.skipped, remaining: Math.max(0, r.total - r.sent - r.failed - r.skipped),
      lastError: r.lastError, createdAt: r.createdAt, finishedAt: r.finishedAt, author: authors.find((a) => a.id === r.createdById)?.name ?? null,
    }));
  }

  /** Detail: odeslaný text (náhled) a příjemci s chybou / přeskočení. */
  async detail(id: string) {
    const e = await this.prisma.bulkEmail.findUnique({ where: { id } });
    if (!e) throw new NotFoundException('E-mail nenalezen.');
    const problems = await this.prisma.bulkEmailRecipient.findMany({
      where: { emailId: id, status: { in: ['FAILED', 'SKIPPED'] } }, take: 200, orderBy: { id: 'asc' },
      select: { status: true, error: true, user: { select: { id: true, email: true } } },
    });
    const draft: BulkDraft = { kind: e.kind as BulkKind, subject: e.subject, body: e.body, buttonLabel: e.buttonLabel, buttonUrl: e.buttonUrl };
    return {
      id: e.id, subject: e.subject, body: e.body, kind: e.kind, buttonLabel: e.buttonLabel, buttonUrl: e.buttonUrl, audience: e.audience,
      // skutečný text bez žluté poznámky; odkaz na odhlášení je jen ukázkový (každý příjemce měl svůj)
      html: this.wrap(bulkEmailHtml(draft, { origin: config.webOrigin, unsubscribeUrl: unsubscribePageUrl('ZKOUSKA'), operator: this.operator() })), problems: problems.map((p) => ({ status: p.status, error: p.error, userId: p.user.id, email: p.user.email })),
    };
  }

  /** Odhlášení z novinek odkazem z e-mailu (bez přihlášení). Vrací, zda klíč platí. */
  async unsubscribe(token: string, subscribe = false) {
    const r = await this.prisma.bulkEmailRecipient.findUnique({ where: { token }, select: { userId: true, user: { select: { email: true } } } });
    if (!r) return null;
    await this.prisma.user.update({ where: { id: r.userId }, data: { newsletter: subscribe, newsletterAt: new Date() } });
    await this.prisma.auditLog.create({ data: { actorId: r.userId, action: subscribe ? 'newsletter.resubscribe' : 'newsletter.unsubscribe', targetType: 'user', targetId: r.userId, meta: { via: 'email-link' } } });
    return { email: maskEmail(r.user.email), newsletter: subscribe };
  }
}

/** jan.novak@seznam.cz → ja•••@seznam.cz (stránka odhlášení neukáže celou adresu). */
export function maskEmail(e: string) {
  const [name, domain] = e.split('@');
  return `${name.slice(0, 2)}•••@${domain ?? ''}`;
}
