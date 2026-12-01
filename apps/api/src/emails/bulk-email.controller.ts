import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { Auth, AuthUser, CurrentUser } from '../common/auth.guard';
import { Can } from '../common/permissions';
import { PrismaService } from '../common/prisma.service';
import { ZodPipe } from '../common/zod';
import { AUDIENCE_GROUPS, BULK_KINDS, safeButtonUrl } from './bulk-email';
import { BulkEmailService } from './bulk-email.service';

const AudienceDto = z.object({ group: z.enum(AUDIENCE_GROUPS), days: z.number().int().min(1, 'Zadejte aspoň 1 den.').max(3650).optional() });
const DraftDto = z.object({
  kind: z.enum(BULK_KINDS),
  subject: z.string().trim().min(3, 'Napište předmět (aspoň 3 znaky).').max(150, 'Předmět je moc dlouhý (nejvýš 150 znaků).'),
  body: z.string().trim().min(10, 'Napište text e-mailu.').max(20_000, 'Text je moc dlouhý.'),
  buttonLabel: z.string().trim().max(60).nullish(),
  buttonUrl: z.string().trim().max(500).nullish(),
}).refine((d) => !d.buttonUrl || safeButtonUrl(d.buttonUrl), { message: 'Odkaz tlačítka musí začínat https://', path: ['buttonUrl'] })
  .refine((d) => !d.buttonUrl === !d.buttonLabel?.trim(), { message: 'U tlačítka vyplňte text i odkaz (nebo nechte obojí prázdné).', path: ['buttonLabel'] });
/** ?kind=NEWS&group=new&days=30 */
const AudienceQuery = z.object({ kind: z.enum(BULK_KINDS), group: z.enum(AUDIENCE_GROUPS), days: z.coerce.number().int().min(1).max(3650).optional() });
const CreateDto = z.object({ draft: DraftDto, audience: AudienceDto, expected: z.number().int().min(1), confirm: z.literal(true, { error: 'Potvrďte rozeslání.' }) });

/** Administrace › Hromadné e-maily (oprávnění emails.bulk = administrátor). docs/HROMADNE-EMAILY.md */
@Controller('admin/bulk-emails')
export class BulkEmailAdminController {
  constructor(private bulk: BulkEmailService) {}

  @Can('emails.bulk')
  @Get()
  history() { return this.bulk.history(); }

  @Can('emails.bulk')
  @Get('audience')
  audience(@Query(new ZodPipe(AudienceQuery)) q: z.infer<typeof AudienceQuery>) {
    return this.bulk.audience(q.kind, q.group === 'new' ? { group: q.group, days: q.days ?? 30 } : { group: q.group });
  }

  @Can('emails.bulk')
  @Post('preview')
  @HttpCode(200)
  preview(@Body(new ZodPipe(DraftDto)) dto: z.infer<typeof DraftDto>) { return this.bulk.preview(dto); }

  @Can('emails.bulk')
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  @Post('test')
  test(@CurrentUser() u: AuthUser, @Body(new ZodPipe(DraftDto)) dto: z.infer<typeof DraftDto>) { return this.bulk.sendTest(u.id, dto); }

  @Can('emails.bulk')
  @Post()
  create(@CurrentUser() u: AuthUser, @Body(new ZodPipe(CreateDto)) dto: z.infer<typeof CreateDto>) { return this.bulk.create(u.id, dto.draft, dto.audience, dto.expected); }

  @Can('emails.bulk')
  @Get(':id')
  detail(@Param('id') id: string) { return this.bulk.detail(id); }

  @Can('emails.bulk')
  @Post(':id/send')
  @HttpCode(200)
  send(@CurrentUser() u: AuthUser, @Param('id') id: string) { return this.bulk.sendNext(id, u.id); }

  @Can('emails.bulk')
  @Post(':id/stop')
  @HttpCode(200)
  stop(@CurrentUser() u: AuthUser, @Param('id') id: string) { return this.bulk.stop(id, u.id); }
}

const Token = z.string().trim().min(10).max(100);
const TokenDto = z.object({ t: Token });
const PrefDto = z.object({ newsletter: z.boolean() });

/**
 * Odběr novinek: odhlášení odkazem z e-mailu (bez přihlášení, chráněno náhodným klíčem příjemce)
 * a volba „Chci dostávat novinky“ v Nastavení účtu.
 */
@Controller()
export class NewsletterController {
  constructor(private bulk: BulkEmailService, private prisma: PrismaService) {}

  /**
   * Odhlášení. Volá ho stránka /odhlaseni-novinek (tlačítko) i poštovní program tlačítkem „Odhlásit“
   * (List-Unsubscribe-Post, RFC 8058 – posílá POST bez cookie a bez Origin, proto je v csrf.ts výjimka).
   */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('newsletter/unsubscribe')
  @HttpCode(200)
  async unsubscribe(@Query('t') qt: string | undefined, @Body() body: { t?: unknown } | undefined) {
    const parsed = Token.safeParse(qt ?? body?.t);
    if (!parsed.success) throw new BadRequestException('Odkaz pro odhlášení je neplatný.');
    const r = await this.bulk.unsubscribe(parsed.data, false);
    if (!r) throw new BadRequestException('Odkaz pro odhlášení je neplatný nebo starý. Odběr novinek vypnete v Nastavení účtu.');
    return { ok: true, ...r };
  }

  /** Vrácení odběru („Odhlásil jsem se omylem“) – jen ze stránky odhlášení. */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('newsletter/subscribe')
  @HttpCode(200)
  async resubscribe(@Body(new ZodPipe(TokenDto)) dto: z.infer<typeof TokenDto>) {
    const r = await this.bulk.unsubscribe(dto.t, true);
    if (!r) throw new BadRequestException('Odkaz je neplatný. Novinky si zapnete v Nastavení účtu.');
    return { ok: true, ...r };
  }

  @Auth()
  @Get('me/email-settings')
  async settings(@CurrentUser() u: AuthUser) {
    const x = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { newsletter: true, newsletterAt: true } });
    return { newsletter: x.newsletter, newsletterAt: x.newsletterAt };
  }

  @Auth()
  @Put('me/email-settings')
  async save(@CurrentUser() u: AuthUser, @Body(new ZodPipe(PrefDto)) dto: z.infer<typeof PrefDto>) {
    await this.prisma.user.update({ where: { id: u.id }, data: { newsletter: dto.newsletter, newsletterAt: new Date() } });
    await this.prisma.auditLog.create({ data: { actorId: u.id, action: dto.newsletter ? 'newsletter.subscribe' : 'newsletter.unsubscribe', targetType: 'user', targetId: u.id, meta: { via: 'settings' } } });
    return { ok: true, newsletter: dto.newsletter };
  }
}
