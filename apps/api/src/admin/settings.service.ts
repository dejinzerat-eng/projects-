import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { config } from '../common/config';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { DEFAULT_FEED_BANNER_EVERY, defaultSeasonConfig, FEED_BANNER_CHOICES, isMonthDay, normalizeSeasonConfig, SEASON_EFFECT_SCOPES, SEASON_EFFECTS, SEASON_IDS } from '@dej/shared';
import { DEFAULT_EUR_RATE } from '../listings/price';

const num = (v: string | undefined, d: number) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
/** Kurz eura z prostředí – celé Kč v rozsahu nastavení (1–1000), jinak výchozí. */
const eurRateFromEnv = (v: string | undefined) => { const r = Math.round(num(v, DEFAULT_EUR_RATE)); return r >= 1 && r <= 1000 ? r : DEFAULT_EUR_RATE; };

const monthDay = z.string().refine(isMonthDay, 'Datum zadejte jako den a měsíc (např. 24. 12.).');
const SeasonThemeSchema = z.object({
  auto: z.boolean(),
  from: z.union([monthDay, z.literal('')]),
  to: z.union([monthDay, z.literal('')]),
  greeting: z.string().trim().max(140, 'Přání může mít nejvýše 140 znaků.'),
  effect: z.enum(SEASON_EFFECTS),
  logo: z.boolean(),
  scene: z.boolean(),
});
/** Sváteční vzhled webu (docs/SVATECNI-VZHLED.md). Upravuje se v Administraci › Motiv. */
export const SeasonConfigSchema = z.object({
  mode: z.enum(['off', 'auto', 'manual']),
  manual: z.enum(SEASON_IDS),
  effects: z.enum(SEASON_EFFECT_SCOPES),
  themes: z.object(Object.fromEntries(SEASON_IDS.map((id) => [id, SeasonThemeSchema])) as Record<(typeof SEASON_IDS)[number], typeof SeasonThemeSchema>),
});

/** Schéma všech nastavení. Výchozí hodnoty pocházejí z proměnných prostředí (záloha, když v DB nic není). */
export const SettingsSchema = z.object({
  premoderation: z.boolean(),
  listingDays: z.number().int().min(1, 'Platnost musí být alespoň 1 den.').max(365, 'Platnost může být nejvýše 365 dní.'),
  /** Nejvýše aktivních inzerátů zdarma pro soukromou osobu (0 = bez omezení). Ověřené firemní účty limit nemají. */
  freeActiveListings: z.number().int().min(0).max(100_000),
  maxListingsPerHour: z.number().int().min(1).max(1000),
  /** Pevný kurz Kč za 1 EUR pro řazení a filtr ceny (Listing.priceCzk) */
  eurRate: z.number().int('Kurz zadejte v celých korunách.').min(1, 'Kurz musí být alespoň 1 Kč.').max(1000, 'Kurz může být nejvýše 1000 Kč.'),
  supportEmail: z.union([z.email('Zadejte platný e-mail podpory.'), z.literal('')]),
  supportPhone: z.string().trim().max(30),
  operatorName: z.string().trim().max(120),
  operatorIco: z.string().trim().regex(/^(\d{8})?$/, 'IČO má 8 číslic.'),
  operatorAddress: z.string().trim().max(200),
  /** SEO úvodní stránky (prázdné = výchozí text webu). Upravuje se ve Správě SEO. */
  homeTitle: z.string().trim().max(70, 'Titulek může mít nejvýše 70 znaků.'),
  homeDescription: z.string().trim().max(300, 'Popis může mít nejvýše 300 znaků.'),
  /** Reklamní banner mezi inzeráty za každým N-tým inzerátem (0 = vypnuto). Upravuje se v Reklamních bannerech. */
  feedBannerEvery: z.number().int().refine((v) => (FEED_BANNER_CHOICES as readonly number[]).includes(v), `Vyberte z nabídky (${FEED_BANNER_CHOICES.join(', ')}).`),
  /** Sváteční vzhled webu. Upravuje se ve Vzhledu webu. */
  seasonTheme: SeasonConfigSchema,
});
export type Settings = z.infer<typeof SettingsSchema>;
export const PUBLIC_SETTING_KEYS = ['supportEmail', 'supportPhone', 'operatorName', 'operatorIco', 'operatorAddress', 'listingDays', 'freeActiveListings', 'homeTitle', 'homeDescription'] as const;
/** Formulář Systémová nastavení nepřepisuje SEO úvodní stránky (Správa SEO), bannery mezi inzeráty (Reklamní bannery) ani sváteční vzhled (Motiv). */
export const SystemSettingsDto = SettingsSchema.omit({ homeTitle: true, homeDescription: true, feedBannerEvery: true, seasonTheme: true }).partial();
export const SeasonThemeDto = SettingsSchema.pick({ seasonTheme: true });
export const FeedBannerDto = SettingsSchema.pick({ feedBannerEvery: true });
export const HomeSeoDto = SettingsSchema.pick({ homeTitle: true, homeDescription: true });

export function envDefaults(env: NodeJS.ProcessEnv = process.env): Settings {
  return {
    premoderation: config.premoderation,
    listingDays: config.listingDays,
    freeActiveListings: num(env.FREE_ACTIVE_LISTINGS, 0),
    maxListingsPerHour: num(env.MAX_LISTINGS_PER_HOUR, 20),
    // Kurz z prostředí jen jako platné celé číslo (jinak by uložení formuláře nastavení selhalo na validaci)
    eurRate: eurRateFromEnv(env.EUR_RATE),
    supportEmail: env.SUPPORT_EMAIL ?? 'podpora@dejinzerat.cz',
    supportPhone: env.SUPPORT_PHONE ?? '',
    operatorName: env.OPERATOR_NAME ?? '',
    operatorIco: env.OPERATOR_ICO ?? '',
    operatorAddress: env.OPERATOR_ADDRESS ?? '',
    homeTitle: '',
    homeDescription: '',
    feedBannerEvery: DEFAULT_FEED_BANNER_EVERY,
    seasonTheme: defaultSeasonConfig(),
  };
}

/** Sloučí uložené hodnoty s výchozími; neplatné nebo neznámé klíče ignoruje. */
export function mergeSettings(defaults: Settings, rows: { key: string; value: unknown }[]): Settings {
  const out: Record<string, unknown> = { ...defaults };
  for (const r of rows) {
    // Sváteční vzhled: neúplné nebo starší uložené nastavení se doplní výchozími hodnotami (nové téma nesmaže ostatní)
    if (r.key === 'seasonTheme') { out[r.key] = normalizeSeasonConfig(r.value); continue; }
    const field = SettingsSchema.shape[r.key as keyof Settings];
    if (field && field.safeParse(r.value).success) out[r.key] = r.value;
  }
  return out as Settings;
}

const CACHE_KEY = 'settings:v2';

/**
 * Systémová nastavení z tabulky Setting (s cache 30 s v Redisu, bez Redisu v paměti instance).
 * Bez záznamu v DB platí hodnoty z prostředí (PREMODERATION, LISTING_DAYS, …).
 */
@Injectable()
export class SettingsService {
  constructor(private prisma: PrismaService, private redis: RedisService) {}

  async all(): Promise<Settings> {
    const cached = await this.redis.get(CACHE_KEY).catch(() => null);
    // Výchozí hodnoty pod cache: nový klíč (např. eurRate) nechybí ani v cache uložené starší verzí aplikace
    if (cached) { try { return { ...envDefaults(), ...(JSON.parse(cached) as Partial<Settings>) }; } catch { /* poškozená cache */ } }
    const rows = await this.prisma.setting.findMany();
    const s = mergeSettings(envDefaults(), rows);
    await this.redis.set(CACHE_KEY, JSON.stringify(s), 30).catch(() => undefined);
    return s;
  }

  async get<K extends keyof Settings>(key: K): Promise<Settings[K]> { return (await this.all())[key]; }

  async publicSettings() {
    const s = await this.all();
    return Object.fromEntries(PUBLIC_SETTING_KEYS.map((k) => [k, s[k]]));
  }

  /** Uloží změněné klíče; vrátí původní a nové hodnoty pro auditní log. */
  async update(patch: Partial<Settings>) {
    const before = await this.all();
    const same = (a: unknown, b: unknown) => a === b || (typeof a === 'object' && a !== null && JSON.stringify(a) === JSON.stringify(b));
    const changed = (Object.keys(patch) as (keyof Settings)[]).filter((k) => patch[k] !== undefined && !same(patch[k], before[k]));
    await this.prisma.$transaction(changed.map((key) => this.prisma.setting.upsert({ where: { key }, create: { key, value: patch[key] as Prisma.InputJsonValue }, update: { value: patch[key] as Prisma.InputJsonValue } })));
    await this.redis.del(CACHE_KEY).catch(() => undefined);
    // Nový kurz eura: přepočítat cenu v Kč u všech inzerátů v EUR (řazení a filtr ceny)
    if (changed.includes('eurRate')) await this.prisma.$executeRaw`UPDATE "Listing" SET "priceCzk" = LEAST(2147483647, ROUND("price" * ${patch.eurRate}::numeric))::int WHERE "currency" = 'EUR' AND "price" IS NOT NULL`;
    return { changed: Object.fromEntries(changed.map((k) => [k, { from: before[k], to: patch[k] }])), settings: await this.all() };
  }
}
