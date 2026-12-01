import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { randomBytes } from 'crypto';
import sharp from 'sharp';
import { z } from 'zod';
import { audit, diff } from '../admin/audit';
import { FeedBannerDto, SettingsService } from '../admin/settings.service';
import { AuthUser, CurrentUser } from '../common/auth.guard';
import { Can } from '../common/permissions';
import { PrismaService } from '../common/prisma.service';
import { ZodPipe } from '../common/zod';
import { StorageService } from '../media/storage.service';
import { BannerFields, DEFAULT_ROTATE_SECONDS, MAX_BANNER_BYTES, MAX_BANNER_IMAGES, moveInList, PUBLIC_BANNERS, variantsOf } from './banners.logic';

const IMAGES = { orderBy: [{ position: 'asc' as const }, { createdAt: 'asc' as const }] };
const Direction = z.object({ direction: z.enum(['up', 'down']) });

/** Aktivní bannery v pořadí (nejvýše 30), každý se svými variantami. `imageUrl` = první varianta (pro starší verzi webu). */
async function activeBanners(prisma: PrismaService) {
  const rows = await prisma.banner.findMany({
    where: { active: true }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], take: PUBLIC_BANNERS,
    select: { id: true, imageUrl: true, linkUrl: true, alt: true, rotateSeconds: true, images: { ...IMAGES, select: { id: true, imageUrl: true } } },
  });
  return rows.map(({ images, ...b }) => ({ ...b, imageUrl: variantsOf({ imageUrl: b.imageUrl, images })[0].imageUrl, images: variantsOf({ imageUrl: b.imageUrl, images }) }));
}

/** Veřejná část: bannery pro úvodní stránku, bannery mezi inzeráty a počítání kliknutí. */
@Controller('banners')
export class BannersController {
  constructor(private prisma: PrismaService, private settings: SettingsService) {}

  /**
   * Všechny aktivní bannery v pořadí (nejvýše 30), každý se svými variantami (obrázky). Web je ukazuje
   * ve 3 místech vedle sebe; je-li jich víc než 3, místa si je postupně předávají.
   * Prázdné pole = řada se na webu nezobrazí. `imageUrl` = první varianta (pro starší verzi webu).
   */
  @Get()
  list() {
    return activeBanners(this.prisma);
  }

  /**
   * Bannery pro úvodní stránku i pro mřížky inzerátů: `every` = banner za každým N-tým inzerátem
   * (0 = mezi inzeráty vypnuto; nastavení v administraci › Reklamní bannery), `banners` = totéž co GET /banners.
   */
  @Get('feed')
  async feed() {
    const [every, banners] = await Promise.all([this.settings.get('feedBannerEvery'), activeBanners(this.prisma)]);
    return { every, banners };
  }

  /** Kliknutí na banner (posílá prohlížeč na pozadí přes sendBeacon; odkaz vede přímo na cíl). `?v=` = id varianty. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post(':id/click')
  async click(@Param('id') id: string, @Query('v') v?: string) {
    const r = await this.prisma.banner.updateMany({ where: { id, active: true }, data: { clicks: { increment: 1 } } });
    if (r.count && typeof v === 'string' && v) await this.prisma.bannerImage.updateMany({ where: { id: v, bannerId: id }, data: { clicks: { increment: 1 } } });
    return { ok: true };
  }
}

/** Správa bannerů v administraci: nahrání obrázku, odkaz, popis, zapnutí/vypnutí, pořadí. */
@Controller('admin/banners')
export class BannersAdminController {
  constructor(private prisma: PrismaService, private storage: StorageService, private settings: SettingsService) {}

  /** Obrázek banneru: kontrola, že jde opravdu o obrázek, zmenšení na max. 1200 px a převod na WebP (animace GIF zůstane). */
  private async saveImage(file: Express.Multer.File | undefined) {
    if (!file) return null;
    if (file.size > MAX_BANNER_BYTES) throw new BadRequestException('Obrázek je příliš velký (max. 4 MB).');
    let out: Buffer;
    try {
      const meta = await sharp(file.buffer).metadata();
      if (!['jpeg', 'png', 'webp', 'gif', 'avif'].includes(meta.format ?? '')) throw new Error(meta.format);
      const animated = (meta.pages ?? 1) > 1;
      let img = sharp(file.buffer, { animated, failOn: 'error' });
      if (!animated) img = img.rotate();
      out = await img.resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
    } catch {
      throw new BadRequestException('Soubor není platný obrázek. Podporujeme JPG, PNG, WebP a GIF.');
    }
    return this.storage.put(`banners/${new Date().toISOString().slice(0, 7)}/${randomBytes(10).toString('hex')}.webp`, out, 'image/webp');
  }

  /** Banner vytvořený starší verzí webu ještě nemá řádek varianty – doplní ho z `imageUrl`. */
  private async images(bannerId: string) {
    const b = await this.prisma.banner.findUnique({ where: { id: bannerId }, include: { images: IMAGES } });
    if (!b) throw new NotFoundException('Banner neexistuje.');
    if (b.images.length) return { banner: b, images: b.images };
    const first = await this.prisma.bannerImage.create({ data: { bannerId, imageUrl: b.imageUrl, position: 0, clicks: b.clicks } });
    return { banner: b, images: [first] };
  }

  /** `Banner.imageUrl` drží obrázek první varianty (čte ho i starší verze webu). */
  private async syncCover(bannerId: string) {
    const first = await this.prisma.bannerImage.findFirst({ where: { bannerId }, ...IMAGES });
    if (first) await this.prisma.banner.update({ where: { id: bannerId }, data: { imageUrl: first.imageUrl } });
  }

  private async renumber(ids: string[]) {
    await this.prisma.$transaction(ids.map((id, position) => this.prisma.bannerImage.update({ where: { id }, data: { position } })));
  }

  @Can('banners.manage')
  @Get()
  async list() {
    const rows = await this.prisma.banner.findMany({ orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], include: { images: IMAGES } });
    return Promise.all(rows.map(async (b) => (b.images.length ? b : { ...b, images: (await this.images(b.id)).images })));
  }

  /** Bannery mezi inzeráty: za každým N-tým inzerátem (0 = vypnuto). Před `PUT :id`, ať „feed“ nebere jako id banneru. */
  @Can('banners.manage')
  @Get('feed')
  async feedSettings() {
    return { feedBannerEvery: await this.settings.get('feedBannerEvery') };
  }

  @Can('banners.manage')
  @Put('feed')
  async setFeed(@CurrentUser() u: AuthUser, @Body(new ZodPipe(FeedBannerDto)) dto: z.infer<typeof FeedBannerDto>) {
    const { changed, settings } = await this.settings.update(dto);
    if (Object.keys(changed).length) await audit(this.prisma, u, 'banner.feed', 'setting', 'feedBannerEvery', changed);
    return { feedBannerEvery: settings.feedBannerEvery };
  }

  /**
   * Nový banner s první variantou – formulář s obrázkem (multipart: file, alt, linkUrl, active, rotateSeconds).
   * Zařadí se na konec. Další varianty se přidají přes POST /admin/banners/:id/images (po jedné kvůli limitu velikosti požadavku).
   */
  @Can('banners.manage')
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BANNER_BYTES } }))
  async create(@CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File | undefined, @Body(new ZodPipe(BannerFields)) dto: z.infer<typeof BannerFields>) {
    if (!file) throw new BadRequestException('Vyberte obrázek banneru.');
    const imageUrl = (await this.saveImage(file))!;
    const last = await this.prisma.banner.aggregate({ _max: { position: true } });
    const b = await this.prisma.banner.create({
      data: {
        imageUrl, alt: dto.alt, linkUrl: dto.linkUrl ?? null, active: dto.active ?? true, rotateSeconds: dto.rotateSeconds ?? DEFAULT_ROTATE_SECONDS,
        position: (last._max.position ?? -1) + 1, images: { create: { imageUrl, position: 0 } },
      },
      include: { images: IMAGES },
    });
    await audit(this.prisma, u, 'banner.create', 'banner', b.id, { alt: b.alt, linkUrl: b.linkUrl, active: b.active, rotateSeconds: b.rotateSeconds });
    return b;
  }

  /** Úprava: text, odkaz, zapnutí/vypnutí, střídání, případně nový obrázek první varianty (starý soubor se smaže). */
  @Can('banners.manage')
  @Put(':id')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BANNER_BYTES } }))
  async update(@Param('id') id: string, @CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File | undefined, @Body(new ZodPipe(BannerFields.partial())) dto: Partial<z.infer<typeof BannerFields>>) {
    const before = await this.prisma.banner.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Banner neexistuje.');
    const data = {
      ...(dto.alt !== undefined ? { alt: dto.alt } : {}), ...(dto.linkUrl !== undefined ? { linkUrl: dto.linkUrl } : {}),
      ...(dto.active !== undefined ? { active: dto.active } : {}), ...(dto.rotateSeconds !== undefined ? { rotateSeconds: dto.rotateSeconds } : {}),
    };
    if (file) {
      const { images } = await this.images(id);
      await this.replaceImage(images[0], file);
      await this.syncCover(id);
    }
    const b = await this.prisma.banner.update({ where: { id }, data });
    await audit(this.prisma, u, 'banner.update', 'banner', id, { ...diff(before, data), ...(file ? { image: 'replaced' } : {}) });
    return b;
  }

  /** Posun v pořadí o jedno místo (prohození s vedlejším bannerem). */
  @Can('banners.manage')
  @Post(':id/move')
  async move(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body(new ZodPipe(Direction)) dto: z.infer<typeof Direction>) {
    const all = await this.prisma.banner.findMany({ orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], select: { id: true } });
    const order = moveInList(all.map((b) => b.id), id, dto.direction);
    if (!order) throw new NotFoundException('Banner neexistuje.');
    // Přečíslování 0..n zároveň srovná případné shodné pozice
    await this.prisma.$transaction(order.map((bid, pos) => this.prisma.banner.update({ where: { id: bid }, data: { position: pos } })));
    await audit(this.prisma, u, 'banner.move', 'banner', id, { direction: dto.direction });
    return { ok: true };
  }

  @Can('banners.manage')
  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    const b = await this.prisma.banner.findUnique({ where: { id }, include: { images: true } });
    if (!b) throw new NotFoundException('Banner neexistuje.');
    await this.prisma.banner.delete({ where: { id } });
    for (const url of new Set([b.imageUrl, ...b.images.map((i) => i.imageUrl)])) await this.storage.delete(url).catch(() => false);
    await audit(this.prisma, u, 'banner.delete', 'banner', id, { alt: b.alt, linkUrl: b.linkUrl, clicks: b.clicks, images: b.images.length || 1 });
    return { ok: true };
  }

  // ---------- Varianty (obrázky) banneru, které se na webu střídají ----------

  private async replaceImage(img: { id: string; imageUrl: string }, file: Express.Multer.File) {
    const imageUrl = (await this.saveImage(file))!;
    await this.prisma.bannerImage.update({ where: { id: img.id }, data: { imageUrl, clicks: 0 } });
    // Soubor smažeme, jen když ho nepoužívá jiný záznam (např. banner ze starší verze webu)
    const still = await this.prisma.bannerImage.count({ where: { imageUrl: img.imageUrl } });
    if (!still) await this.storage.delete(img.imageUrl).catch(() => false);
  }

  private async variant(bannerId: string, imageId: string) {
    const { images } = await this.images(bannerId);
    const img = images.find((i) => i.id === imageId);
    if (!img) throw new NotFoundException('Varianta banneru neexistuje.');
    return { images, img };
  }

  /** Přidání varianty (multipart: file) – zařadí se na konec. */
  @Can('banners.manage')
  @Post(':id/images')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BANNER_BYTES } }))
  async addImage(@Param('id') id: string, @CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException('Vyberte obrázek varianty.');
    const { images } = await this.images(id);
    if (images.length >= MAX_BANNER_IMAGES) throw new BadRequestException(`Banner může mít nejvýše ${MAX_BANNER_IMAGES} variant.`);
    const imageUrl = (await this.saveImage(file))!;
    const img = await this.prisma.bannerImage.create({ data: { bannerId: id, imageUrl, position: (images.at(-1)?.position ?? -1) + 1 } });
    await this.prisma.banner.update({ where: { id }, data: { updatedAt: new Date() } });
    await audit(this.prisma, u, 'banner.image.add', 'banner', id, { imageId: img.id, count: images.length + 1 });
    return img;
  }

  /** Výměna obrázku varianty (multipart: file); kliknutí varianty se vynulují. */
  @Can('banners.manage')
  @Put(':id/images/:imageId')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BANNER_BYTES } }))
  async replace(@Param('id') id: string, @Param('imageId') imageId: string, @CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException('Vyberte nový obrázek.');
    const { img } = await this.variant(id, imageId);
    await this.replaceImage(img, file);
    await this.syncCover(id);
    await audit(this.prisma, u, 'banner.image.replace', 'banner', id, { imageId });
    return { ok: true };
  }

  /** Posun varianty v pořadí (první varianta je „hlavní“ – ukáže se i ve starší verzi webu). */
  @Can('banners.manage')
  @Post(':id/images/:imageId/move')
  async moveImage(@Param('id') id: string, @Param('imageId') imageId: string, @CurrentUser() u: AuthUser, @Body(new ZodPipe(Direction)) dto: z.infer<typeof Direction>) {
    const { images } = await this.variant(id, imageId);
    await this.renumber(moveInList(images.map((i) => i.id), imageId, dto.direction)!);
    await this.syncCover(id);
    await audit(this.prisma, u, 'banner.image.move', 'banner', id, { imageId, direction: dto.direction });
    return { ok: true };
  }

  /** Smazání varianty; poslední variantu smazat nejde (smaže se celý banner). */
  @Can('banners.manage')
  @Delete(':id/images/:imageId')
  async removeImage(@Param('id') id: string, @Param('imageId') imageId: string, @CurrentUser() u: AuthUser) {
    const { images, img } = await this.variant(id, imageId);
    if (images.length <= 1) throw new BadRequestException('Banner musí mít aspoň jeden obrázek. Pokud ho už nechcete, smažte celý banner.');
    await this.prisma.bannerImage.delete({ where: { id: imageId } });
    await this.renumber(images.filter((i) => i.id !== imageId).map((i) => i.id));
    await this.syncCover(id);
    const still = await this.prisma.bannerImage.count({ where: { imageUrl: img.imageUrl } });
    if (!still) await this.storage.delete(img.imageUrl).catch(() => false);
    await audit(this.prisma, u, 'banner.image.delete', 'banner', id, { imageId, clicks: img.clicks });
    return { ok: true };
  }
}
