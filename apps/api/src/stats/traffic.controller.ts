import { Body, Controller, Get, HttpCode, Post, Query, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { isStaff, listingNumberFromUrl, regionLabel, sectionOf, TRAFFIC_DEVICES, TRAFFIC_SECTIONS } from '@dej/shared';
import { Auth, AuthUser, CurrentUser } from '../common/auth.guard';
import { Can } from '../common/permissions';
import { PrismaService } from '../common/prisma.service';
import { addDays, dayToDate, pragueDay } from './seller-stats';
import { buildTrafficReport, GroupedRow, HitInput, hitRows, parseTrafficPeriod, recordTraffic } from './traffic';

/** Domény, ze kterých se návštěvy počítají (ostrý web). Náhledy Vercelu a dejinzerat.vercel.app se nepočítají – sdílejí ostrou databázi. */
export const trafficHosts = () => new Set((process.env.TRAFFIC_HOSTS ?? 'www.dejinzerat.cz,dejinzerat.cz').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean));

function hostOfHeader(v: unknown): string {
  if (typeof v !== 'string' || !v) return '';
  try { return new URL(v).hostname.toLowerCase(); } catch { return ''; }
}
const header = (req: Request, name: string) => {
  const v = req.headers[name];
  return typeof v === 'string' ? v : undefined;
};

/** Návštěvnost webu (docs/NAVSTEVNOST.md): příjem zobrazení stránek a přehled v administraci. */
@Controller()
export class TrafficController {
  constructor(private prisma: PrismaService) {}

  /** Zobrazení veřejné stránky – posílá prohlížeč na pozadí (sendBeacon). Vždy 204, i když se nezapočítá. */
  @Auth('optional')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Post('stats/hit')
  @HttpCode(204)
  async hit(@Body() body: HitInput, @Req() req: Request, @CurrentUser() u?: AuthUser) {
    if (u && isStaff(u.role)) return; // tým (administrátoři, moderátoři…) si návštěvnost nenafukuje
    const host = hostOfHeader(header(req, 'origin')) || hostOfHeader(header(req, 'referer'));
    if (!trafficHosts().has(host)) return;
    const rows = hitRows(body ?? {}, {
      userAgent: header(req, 'user-agent'),
      // Vercel u každého požadavku přidá zemi a kraj podle IP adresy; samotnou IP adresu neukládáme
      country: header(req, 'x-vercel-ip-country'), region: header(req, 'x-vercel-ip-country-region'),
    });
    if (rows) await recordTraffic(this.prisma, rows);
  }

  /** Přehled návštěvnosti pro administraci. `dny` = 1 (dnes) | 7 | 30 | 90 | 365. */
  @Can('stats.read')
  @Get('admin/traffic')
  async report(@Query('dny') dny?: string) {
    const days = parseTrafficPeriod(dny);
    const today = pragueDay();
    const from = addDays(today, -(days - 1));
    const prevFrom = addDays(from, -days);
    const [daily, grouped, prev, first] = await Promise.all([
      this.prisma.trafficDay.findMany({ where: { dim: 'all', day: { gte: dayToDate(from), lte: dayToDate(today) } }, select: { day: true, views: true, visits: true } }),
      this.prisma.$queryRaw<{ dim: string; key: string; views: number; visits: number }[]>`
        SELECT "dim", "key", SUM("views")::int AS views, SUM("visits")::int AS visits FROM "TrafficDay"
        WHERE "day" >= ${dayToDate(from)} AND "day" <= ${dayToDate(today)} AND "dim" <> 'all'
        GROUP BY "dim", "key"`,
      this.prisma.trafficDay.aggregate({ where: { dim: 'all', day: { gte: dayToDate(prevFrom), lt: dayToDate(from) } }, _sum: { views: true, visits: true } }),
      this.prisma.trafficDay.findFirst({ where: { dim: 'all' }, orderBy: { day: 'asc' }, select: { day: true } }),
    ]);
    return buildTrafficReport({
      days, today, daily, grouped: grouped as GroupedRow[], trackingSince: first?.day ?? null,
      previous: { views: prev._sum.views ?? 0, visits: prev._sum.visits ?? 0 },
      labels: { section: TRAFFIC_SECTIONS, device: TRAFFIC_DEVICES, region: regionLabel },
      pageTitles: await this.listingTitles(grouped),
    });
  }

  /** U adres inzerátů ukážeme místo adresy název inzerátu. */
  private async listingTitles(grouped: { dim: string; key: string; views: number; visits: number }[]) {
    const byNumber = new Map<number, string[]>();
    const top = grouped.filter((g) => (g.dim === 'page' || g.dim === 'landing') && sectionOf(g.key) === 'listing')
      .sort((a, b) => b.views + b.visits - (a.views + a.visits)).slice(0, 200);
    for (const g of top) {
      const n = listingNumberFromUrl(g.key);
      if (n) byNumber.set(n, [...(byNumber.get(n) ?? []), g.key]);
    }
    const titles = new Map<string, string>();
    if (!byNumber.size) return titles;
    const rows = await this.prisma.listing.findMany({ where: { number: { in: [...byNumber.keys()] } }, select: { number: true, title: true } });
    for (const r of rows) for (const k of byNumber.get(r.number) ?? []) titles.set(k, r.title);
    return titles;
  }
}
