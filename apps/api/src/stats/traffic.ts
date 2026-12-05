import { Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  browserOf, classifySource, deviceOf, isBotUserAgent, isTrackedTrafficPath, normalizePath, osOf, regionKey, sectionOf,
  TRAFFIC_CHANNELS, TrafficDim,
} from '@dej/shared';
import type { PrismaService } from '../common/prisma.service';
import { addDays, dayToDate, pragueDay } from './seller-stats';

/**
 * Vlastní měření návštěvnosti (docs/NAVSTEVNOST.md).
 * Prohlížeč pošle při každém zobrazení veřejné stránky krátkou zprávu (POST /stats/hit) a server připočte
 * jedničku do denních součtů v tabulce TrafficDay. Nic o konkrétním návštěvníkovi se neukládá:
 * žádná IP adresa, cookie, identifikátor ani celá adresa, ze které přišel (jen doména).
 */

/** Zpráva z prohlížeče. Krátké názvy, ať je zpráva malá. */
export interface HitInput {
  /** cesta stránky (bez parametrů) */
  p?: unknown;
  /** doména předchozí stránky – jen u první stránky návštěvy (příchod zvenku) */
  r?: unknown;
  /** 1 = první stránka návštěvy (příchod na web zvenku) */
  e?: unknown;
  /** utm_source, utm_medium, utm_campaign */
  us?: unknown; um?: unknown; uc?: unknown;
  /** adresa obsahovala gclid / fbclid */
  g?: unknown; f?: unknown;
  /** dotyková obrazovka (iPad se hlásí jako Mac) */
  t?: unknown;
}
export interface HitContext { userAgent?: string; country?: string; region?: string; now?: Date }

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const flag = (v: unknown) => v === 1 || v === true || v === '1';

export interface TrafficRow { dim: TrafficDim; key: string; views: number; visits: number }

/** Z jedné zprávy prohlížeče udělá řádky součtů, které se připočtou. null = nepočítat (robot, soukromá stránka). */
export function hitRows(input: HitInput, ctx: HitContext): TrafficRow[] | null {
  const ua = ctx.userAgent ?? '';
  if (isBotUserAgent(ua)) return null;
  const raw = str(input.p, 400);
  if (!raw.startsWith('/') || !isTrackedTrafficPath(raw.split(/[?#]/)[0])) return null;
  const path = normalizePath(raw);
  const entry = flag(input.e);
  const touch = flag(input.t);
  const v = entry ? 1 : 0;
  const rows: TrafficRow[] = [
    { dim: 'all', key: '', views: 1, visits: v },
    { dim: 'page', key: path, views: 1, visits: v },
    { dim: 'section', key: sectionOf(path), views: 1, visits: v },
    { dim: 'device', key: deviceOf(ua, touch), views: 1, visits: v },
    { dim: 'os', key: osOf(ua, touch), views: 1, visits: v },
    { dim: 'browser', key: browserOf(ua), views: 1, visits: v },
    { dim: 'region', key: regionKey(ctx.country, ctx.region), views: 1, visits: v },
  ];
  if (entry) {
    const s = classifySource({ referrer: str(input.r, 200), utmSource: str(input.us, 60), utmMedium: str(input.um, 40), gclid: flag(input.g), fbclid: flag(input.f) });
    rows.push({ dim: 'channel', key: s.channel, views: 0, visits: 1 }, { dim: 'source', key: s.source, views: 0, visits: 1 }, { dim: 'landing', key: path, views: 0, visits: 1 });
    if (s.referrer) rows.push({ dim: 'referrer', key: s.referrer, views: 0, visits: 1 });
    const campaign = str(input.uc, 80).trim().toLowerCase().replace(/[^\p{L}\p{N}_\-. ]/gu, '');
    if (campaign) rows.push({ dim: 'campaign', key: campaign, views: 0, visits: 1 });
  }
  return rows;
}

const log = new Logger('Traffic');

/** Připočte řádky do dnešního dne (podle pražského času) jedním atomickým příkazem. Chyba měření nikdy nerozbije web. */
export async function recordTraffic(prisma: PrismaService, rows: TrafficRow[], now = new Date()) {
  if (!rows.length) return;
  const day = dayToDate(pragueDay(now));
  const values = Prisma.join(rows.map((r) => Prisma.sql`(${day}, ${r.dim}, ${r.key}, ${r.views}, ${r.visits})`));
  try {
    await prisma.$executeRaw`INSERT INTO "TrafficDay" ("day", "dim", "key", "views", "visits") VALUES ${values}
      ON CONFLICT ("day", "dim", "key") DO UPDATE SET "views" = "TrafficDay"."views" + EXCLUDED."views", "visits" = "TrafficDay"."visits" + EXCLUDED."visits"`;
  } catch (e) {
    log.warn(`Návštěvu se nepodařilo uložit: ${(e as Error).message}`);
  }
}

/** Období v přehledu návštěvnosti: dnes, 7, 30, 90 dní a rok. */
export const TRAFFIC_PERIODS = [1, 7, 30, 90, 365] as const;
export type TrafficPeriod = (typeof TRAFFIC_PERIODS)[number];
export const parseTrafficPeriod = (v: unknown): TrafficPeriod =>
  (TRAFFIC_PERIODS as readonly number[]).includes(Number(v)) ? (Number(v) as TrafficPeriod) : 30;

export interface TrafficItem { key: string; label: string; views: number; visits: number; href?: string }
export interface TrafficReport {
  days: TrafficPeriod; from: string; to: string;
  totals: { views: number; visits: number; viewsPerVisit: number | null };
  previous: { from: string; to: string; views: number; visits: number };
  daily: { date: string; views: number; visits: number }[];
  /** Odkud přišli (jen návštěvy) */
  channels: TrafficItem[]; sources: TrafficItem[]; referrers: TrafficItem[]; campaigns: TrafficItem[]; landings: TrafficItem[];
  /** Co si prohlížejí (zobrazení) */
  pages: TrafficItem[]; sections: TrafficItem[];
  /** Kdo (zobrazení i návštěvy) */
  devices: TrafficItem[]; os: TrafficItem[]; browsers: TrafficItem[]; regions: TrafficItem[];
  trackingSince: string | null;
}

export interface GroupedRow { dim: string; key: string; views: number; visits: number }

/** Kolik položek se v každém seznamu ukáže. */
export const TOP = { pages: 20, landings: 15, sources: 15, referrers: 15, campaigns: 10, regions: 20 } as const;

/**
 * Sestaví přehled pro administraci z denních součtů. Čistá funkce (bez DB), aby šla otestovat.
 * `daily` = řádky dim 'all' za období, `grouped` = součty za období podle dim + key, `previous` = stejně dlouhé období před ním.
 */
export function buildTrafficReport(input: {
  days: TrafficPeriod; today: string; daily: { day: Date; views: number; visits: number }[]; grouped: GroupedRow[];
  previous: { views: number; visits: number }; trackingSince: Date | null;
  labels: { section: Record<string, string>; device: Record<string, string>; region: (k: string) => string };
  pageTitles?: Map<string, string>;
}): TrafficReport {
  const { days, today } = input;
  const from = addDays(today, -(days - 1));
  const series = Array.from({ length: days }, (_, i) => ({ date: addDays(from, i), views: 0, visits: 0 }));
  const byDate = new Map(series.map((d) => [d.date, d]));
  for (const r of input.daily) {
    const d = byDate.get(r.day.toISOString().slice(0, 10));
    if (d) { d.views += r.views; d.visits += r.visits; }
  }
  const views = series.reduce((a, d) => a + d.views, 0);
  const visits = series.reduce((a, d) => a + d.visits, 0);

  const list = (dim: string, by: 'views' | 'visits', top: number, label: (k: string) => string = (k) => k) =>
    input.grouped
      .filter((r) => r.dim === dim && (r[by] > 0))
      .sort((a, b) => b[by] - a[by] || b.views - a.views || a.key.localeCompare(b.key, 'cs'))
      .slice(0, top)
      .map((r) => ({ key: r.key, label: label(r.key), views: r.views, visits: r.visits }));
  const page = (k: string) => input.pageTitles?.get(k) ?? (k === '/' ? 'Úvodní stránka' : k);
  const withHref = (items: TrafficItem[]) => items.map((i) => (i.key.startsWith('/') ? { ...i, href: i.key } : i));

  return {
    days, from, to: today,
    totals: { views, visits, viewsPerVisit: visits ? Math.round((views / visits) * 10) / 10 : null },
    previous: { from: addDays(from, -days), to: addDays(from, -1), ...input.previous },
    daily: series,
    channels: list('channel', 'visits', 20, (k) => (TRAFFIC_CHANNELS as Record<string, string>)[k] ?? k),
    sources: list('source', 'visits', TOP.sources),
    referrers: list('referrer', 'visits', TOP.referrers),
    campaigns: list('campaign', 'visits', TOP.campaigns),
    landings: withHref(list('landing', 'visits', TOP.landings, page)),
    pages: withHref(list('page', 'views', TOP.pages, page)),
    sections: list('section', 'views', 20, (k) => input.labels.section[k] ?? k),
    devices: list('device', 'views', 10, (k) => input.labels.device[k] ?? k),
    os: list('os', 'views', 10),
    browsers: list('browser', 'views', 10),
    regions: list('region', 'views', TOP.regions, input.labels.region),
    trackingSince: input.trackingSince ? input.trackingSince.toISOString().slice(0, 10) : null,
  };
}
