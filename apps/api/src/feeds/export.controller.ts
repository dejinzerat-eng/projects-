import { Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Res } from '@nestjs/common';
import { REGIONS } from '@dej/shared';
import type { Response } from 'express';
import { z } from 'zod';
import { AuthUser, CurrentUser } from '../common/auth.guard';
import { Can } from '../common/permissions';
import { PrismaService } from '../common/prisma.service';
import { ZodPipe } from '../common/zod';
import { EXPORT_FORMATS } from './export-xml';
import { exportSettingsOf, exportUrl, FeedExportService, newExportToken } from './export.service';

const Settings = z.object({
  name: z.string().trim().min(2, 'Zadejte název exportu.').max(120),
  format: z.enum(EXPORT_FORMATS as [string, ...string[]]).default('dejinzerat'),
  categoryIds: z.array(z.string().max(40)).max(300).default([]),
  regions: z.array(z.enum(REGIONS.map((r) => r.code) as [string, ...string[]])).max(30).default([]),
  businessOnly: z.boolean().default(false),
  withImagesOnly: z.boolean().default(true),
  includePartner: z.boolean().default(false),
  maxItems: z.number().int().min(1, 'Alespoň 1 inzerát.').max(20_000, 'Nejvýše 20 000 inzerátů.').default(5000),
  active: z.boolean().default(true),
});
type SettingsDto = z.infer<typeof Settings>;
const PreviewDto = Settings.partial({ name: true });

/** Feed se ukládá do cache CDN (Vercel) na 15 minut – opakovaná stažení nezatěžují databázi. */
const CACHE = 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600';
const FILE = /^([A-Za-z0-9_-]{16,64})\.xml$/;

/**
 * Veřejný XML feed inzerátů: /xml/<token>.xml (web ho přesměruje na API). Na Vercelu dostane API při přesměrování
 * původní cestu (/xml/…), lokálně /export/… – proto obě.
 */
@Controller()
export class ExportPublicController {
  constructor(private prisma: PrismaService, private exports: FeedExportService) {}

  @Get(['export/:file', 'xml/:file'])
  async feed(@Param('file') file: string, @Res() res: Response) {
    const token = FILE.exec(file)?.[1];
    const feed = token ? await this.prisma.exportFeed.findUnique({ where: { token } }) : null;
    if (!feed || !feed.active) {
      res.status(404).setHeader('cache-control', 'no-store');
      res.type('text/plain; charset=utf-8').send('Feed neexistuje nebo je vypnutý.');
      return;
    }
    res.status(200);
    res.setHeader('content-type', 'application/xml; charset=utf-8');
    res.setHeader('cache-control', CACHE);
    res.setHeader('x-robots-tag', 'noindex');
    const count = await this.exports.write({ name: feed.name, ...exportSettingsOf(feed) }, (chunk) => { res.write(chunk); });
    res.end();
    await this.prisma.exportFeed.update({ where: { id: feed.id }, data: { accessCount: { increment: 1 }, lastAccessAt: new Date(), lastItemCount: count } }).catch(() => undefined);
  }
}

/** XML export inzerátů (administrace) – správce obchodních účtů a administrátoři (businesses.manage). */
@Controller('admin/exports')
export class ExportAdminController {
  constructor(private prisma: PrismaService, private exports: FeedExportService) {}

  private view<T extends { token: string }>(f: T) { return { ...f, url: exportUrl(f.token) }; }

  @Can('businesses.manage')
  @Get()
  async list() {
    const rows = await this.prisma.exportFeed.findMany({ orderBy: { createdAt: 'desc' } });
    return rows.map((r) => this.view(r));
  }

  /** Údaje pro formulář: strom kategorií a kraje. */
  @Can('businesses.manage')
  @Get('meta')
  async meta() {
    const cats = await this.prisma.category.findMany({ where: { active: true }, select: { id: true, name: true, parentId: true }, orderBy: [{ position: 'asc' }, { name: 'asc' }] });
    return {
      categories: cats.filter((c) => !c.parentId).map((p) => ({ id: p.id, name: p.name, children: cats.filter((c) => c.parentId === p.id).map((c) => ({ id: c.id, name: c.name })) })),
      regions: REGIONS.map((r) => ({ code: r.code, name: r.name, country: r.country })),
    };
  }

  @Can('businesses.manage')
  @Get(':id')
  async detail(@Param('id') id: string) {
    const f = await this.prisma.exportFeed.findUnique({ where: { id } });
    if (!f) throw new NotFoundException();
    return this.view(f);
  }

  @Can('businesses.manage')
  @Post('preview')
  preview(@Body(new ZodPipe(PreviewDto)) dto: z.infer<typeof PreviewDto>) {
    return this.exports.preview(exportSettingsOf(dto), dto.name);
  }

  @Can('businesses.manage')
  @Post()
  async create(@Body(new ZodPipe(Settings)) dto: SettingsDto, @CurrentUser() u: AuthUser) {
    const f = await this.prisma.exportFeed.create({ data: { ...dto, token: newExportToken() } });
    await this.prisma.auditLog.create({ data: { actorId: u.id, action: 'export.create', targetType: 'export', targetId: f.id, meta: { name: f.name, format: f.format } } });
    return this.view(f);
  }

  @Can('businesses.manage')
  @Patch(':id')
  async update(@Param('id') id: string, @Body(new ZodPipe(Settings.partial())) dto: Partial<SettingsDto>, @CurrentUser() u: AuthUser) {
    if (!(await this.prisma.exportFeed.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundException();
    const f = await this.prisma.exportFeed.update({ where: { id }, data: dto });
    await this.prisma.auditLog.create({ data: { actorId: u.id, action: 'export.update', targetType: 'export', targetId: id, meta: { fields: Object.keys(dto) } } });
    return this.view(f);
  }

  /** Nový přístupový klíč – stará adresa feedu přestane fungovat (cache CDN ji může vracet ještě do 15 minut). */
  @Can('businesses.manage')
  @Post(':id/token')
  async token(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    if (!(await this.prisma.exportFeed.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundException();
    const f = await this.prisma.exportFeed.update({ where: { id }, data: { token: newExportToken() } });
    await this.prisma.auditLog.create({ data: { actorId: u.id, action: 'export.token', targetType: 'export', targetId: id, meta: {} } });
    return this.view(f);
  }

  @Can('businesses.manage')
  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    const f = await this.prisma.exportFeed.findUnique({ where: { id } });
    if (!f) throw new NotFoundException();
    await this.prisma.exportFeed.delete({ where: { id } });
    await this.prisma.auditLog.create({ data: { actorId: u.id, action: 'export.delete', targetType: 'export', targetId: id, meta: { name: f.name } } });
    return { ok: true };
  }
}
