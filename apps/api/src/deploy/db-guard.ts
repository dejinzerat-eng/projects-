/**
 * Ochrana ostré databáze při sestavení na Vercelu (viz docs/ODDELENE-DATABAZE.md).
 *
 * Každá databáze nese značku v tabulce Setting (klíč `_dbEnvironment`): "production" = ostrý web,
 * "preview" = testovací databáze pro zkušební verze. Sestavení podle prostředí Vercelu (VERCEL_ENV)
 * a podle značky rozhodne, jestli smí spustit migrace a seed:
 * - ostrý web (production): migrace + seed, databázi označí "production"; testovací DB odmítne,
 * - zkušební verze (preview/development): migrace + seed jen v testovací (nebo úplně prázdné) databázi;
 *   ostrou nebo neoznačenou databázi s daty nechá být – build doběhne, ale migrace přeskočí.
 */
export const DB_MARKER_KEY = '_dbEnvironment';
export type DbMarker = 'production' | 'preview';

export interface DbState {
  /** Značka z tabulky Setting (null = tabulka nebo záznam neexistuje). */
  marker: DbMarker | null;
  /** V databázi už proběhly migrace (existuje tabulka _prisma_migrations). */
  migrated: boolean;
}

export interface DbPlan {
  migrate: boolean;
  seed: boolean;
  /** Značka, kterou po migracích zapsat. */
  mark?: DbMarker;
  /** Sestavení musí skončit chybou. */
  fail?: string;
  /** Upozornění do logu sestavení. */
  warn?: string;
}

export function parseMarker(value: unknown): DbMarker | null {
  return value === 'production' || value === 'preview' ? value : null;
}

export function planDbStep(vercelEnv: string | undefined, db: DbState): DbPlan {
  // Mimo Vercel (lokálně, CI): jako dřív, nic se neoznačuje
  if (!vercelEnv) return { migrate: true, seed: true };

  if (vercelEnv === 'production') {
    if (db.marker === 'preview') {
      return {
        migrate: false, seed: false,
        fail: 'Ostrý web je připojený k TESTOVACÍ databázi (značka "preview"). V nastavení Vercelu opravte DATABASE_URL a DIRECT_URL pro Production.',
      };
    }
    return { migrate: true, seed: true, mark: 'production' };
  }

  // preview / development
  if (db.marker === 'preview') return { migrate: true, seed: true, mark: 'preview' };
  if (db.marker === 'production') {
    return {
      migrate: false, seed: false,
      warn: 'Zkušební verze je připojená k OSTRÉ databázi – migrace a seed přeskakuji. Nastavte ve Vercelu pro Preview vlastní DATABASE_URL a DIRECT_URL (testovací databáze).',
    };
  }
  if (db.migrated) {
    return {
      migrate: false, seed: false,
      warn: 'Databáze zkušební verze už obsahuje data, ale není označená jako testovací – může to být ostrá databáze, migrace a seed přeskakuji. Testovací databázi označíte podle docs/ODDELENE-DATABAZE.md.',
    };
  }
  // Úplně prázdná databáze = nová testovací
  return { migrate: true, seed: true, mark: 'preview' };
}
