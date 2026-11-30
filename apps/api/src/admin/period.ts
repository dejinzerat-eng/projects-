import { z } from 'zod';

/**
 * Období v administraci (počet dní zpět od teď) – stejné jako na dlaždicích v Přehledu:
 * 1 = posledních 24 h, 7 = posledních 7 dní, 30 = posledních 30 dní.
 */
export const PERIOD_DAYS = [1, 7, 30] as const;
export type PeriodDays = (typeof PERIOD_DAYS)[number];

const asPeriod = (v: unknown): PeriodDays | undefined => {
  const n = Number(v);
  return (PERIOD_DAYS as readonly number[]).includes(n) ? (n as PeriodDays) : undefined;
};
/** Období z adresy; neplatná nebo chybějící hodnota = `fallback`. */
export const period = (fallback: PeriodDays) => z.unknown().transform((v) => asPeriod(v) ?? fallback);
/** Nepovinné období z adresy; neplatná nebo chybějící hodnota = bez omezení. */
export const optionalPeriod = () => z.unknown().transform((v) => asPeriod(v));

/** Okamžik před `days` dny – stejný výpočet jako u čísel v Přehledu (GET /admin/stats). */
export const since = (days: number, now = new Date()) => new Date(now.getTime() - days * 86_400_000);
