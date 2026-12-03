import type { SeasonId } from '@dej/shared';

/**
 * Sváteční logo (docs/SVATECNI-VZHLED.md): v době svátku se místo běžného loga ukáže ilustrované sváteční logo.
 * Vánoce = předloha od Kose 2. 12. 2026 („Můžeš to dát tak, jak to je?“), ostatní témata vytvořená stejným principem
 * („A další sváteční a sezónní motivy udělej stejným principem“) – návrhy ve Figmě, originály v projektových souborech
 * dejinzerat/svatecni-vzhled/v3/logo-<téma>-original.png. Písmena loga jsou u všech témat ta z vánočního loga
 * (Kos: „samo logo tam dej původní … ale detaily nech“) – vložená skriptem slozit.py (tamtéž), ozdoby zůstaly z návrhu.
 * Skromná verze (Kos 3. 12. 2026 „trochu uskromnit“): jen čepice na D a jedna drobnost u .cz – skript skromne.py (tamtéž).
 * Obrázky mají průhledné pozadí (WebP, výška 168 px).
 */
export const SEASON_LOGOS: Record<SeasonId, { src: string; width: number; height: number }> = {
  vanoce: { src: '/img/sezona/logo-vanoce.webp', width: 787, height: 168 },
  silvestr: { src: '/img/sezona/logo-silvestr.webp', width: 619, height: 168 },
  valentyn: { src: '/img/sezona/logo-valentyn.webp', width: 679, height: 168 },
  velikonoce: { src: '/img/sezona/logo-velikonoce.webp', width: 669, height: 168 },
  leto: { src: '/img/sezona/logo-leto.webp', width: 692, height: 168 },
  halloween: { src: '/img/sezona/logo-halloween.webp', width: 705, height: 168 },
};

/** Sváteční logo jako obrázek. Je vyšší než běžné logo, výšku určuje className. */
export function SeasonLogo({ season, className, title }: { season: SeasonId; className?: string; title?: string }) {
  const l = SEASON_LOGOS[season];
  return (
    // eslint-disable-next-line @next/next/no-img-element -- statický obrázek s průhledným pozadím
    <img src={l.src} width={l.width} height={l.height} alt={title ?? ''} aria-hidden={title ? undefined : true}
      fetchPriority="high" decoding="async" className={`season-ornament ${className ?? ''}`} />
  );
}
