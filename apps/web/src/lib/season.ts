import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { activeSeason, seasonDef, type ActiveSeason } from '@dej/shared';
import { api } from './api';

/** Cookie náhledu z Administrace › Vzhled webu (jen v tomto prohlížeči; „zadny“ = náhled běžného vzhledu). */
export const SEASON_PREVIEW_COOKIE = 'dej_vzhled';

/** Zapnutý náhled (id tématu nebo „zadny“), jinak null. */
export async function getSeasonPreview(): Promise<string | null> {
  const v = (await cookies()).get(SEASON_PREVIEW_COOKIE)?.value;
  return v && (v === 'zadny' || seasonDef(v)) ? v : null;
}

/**
 * Sváteční téma pro aktuální požadavek (docs/SVATECNI-VZHLED.md). Nastavení se načítá s cache 60 s,
 * výběr podle data (český čas) proběhne při každém požadavku. Chyba API = běžný vzhled.
 */
export const getSeason = cache(async (): Promise<ActiveSeason | null> => {
  const [config, preview] = await Promise.all([
    api<unknown>('/settings/season', { revalidate: 60, auth: false }).catch(() => null),
    getSeasonPreview(),
  ]);
  if (preview === 'zadny') return null;
  return activeSeason(config, new Date(), preview);
});
