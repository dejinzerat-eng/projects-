import type { SeasonId } from '@dej/shared';
import { seasonLogoImg } from '@/lib/img';

/**
 * Sváteční logo (docs/SVATECNI-VZHLED.md): v době svátku se místo běžného loga ukáže ilustrované sváteční logo.
 * Vánoce = předloha od Kose 2. 12. 2026 („Můžeš to dát tak, jak to je?“), ostatní témata vytvořená stejným principem
 * („A další sváteční a sezónní motivy udělej stejným principem“) – návrhy ve Figmě, originály v projektových souborech
 * dejinzerat/svatecni-vzhled/v3/logo-<téma>-original.png. Písmena loga jsou u všech témat ta z vánočního loga
 * (Kos: „samo logo tam dej původní … ale detaily nech“) – vložená skriptem slozit.py (tamtéž), ozdoby zůstaly z návrhu.
 * Obrázky mají průhledné pozadí (WebP, výška 168 px).
 */
export const SEASON_LOGOS: Record<SeasonId, { src: string; width: number; height: number }> = {
  vanoce: { src: '/img/sezona/logo-vanoce.webp', width: 627, height: 168 },
  silvestr: { src: '/img/sezona/logo-silvestr.webp', width: 556, height: 168 },
  valentyn: { src: '/img/sezona/logo-valentyn.webp', width: 611, height: 168 },
  velikonoce: { src: '/img/sezona/logo-velikonoce.webp', width: 576, height: 168 },
  leto: { src: '/img/sezona/logo-leto.webp', width: 517, height: 168 },
  halloween: { src: '/img/sezona/logo-halloween.webp', width: 561, height: 168 },
};

/** Sváteční logo jako obrázek. Je vyšší než běžné logo, výšku určuje className. */
export function SeasonLogo({ season, className, title }: { season: SeasonId; className?: string; title?: string }) {
  const l = SEASON_LOGOS[season];
  return (
    // eslint-disable-next-line @next/next/no-img-element -- statický obrázek s průhledným pozadím
    <img {...seasonLogoImg(l.src, l.width, l.height)} width={l.width} height={l.height} alt={title ?? ''} aria-hidden={title ? undefined : true}
      fetchPriority="high" decoding="async" className={`season-ornament ${className ?? ''}`} />
  );
}
