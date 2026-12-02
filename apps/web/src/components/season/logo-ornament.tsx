import type { SeasonId } from '@dej/shared';

/**
 * Sváteční ozdoba loga (docs/SVATECNI-VZHLED.md). Kreslí se do stejného SVG jako logo (souřadnice loga,
 * viewBox 4 10 311 44) a smí přesahovat přes okraj (overflow: visible). Tvary písmen loga se nemění.
 *
 * Vánoce mají vlastní obrázek celého loga (CHRISTMAS_LOGO). Ostatní témata – Kos 2. 12. 2026: „logo ozdoby úplně předělat na hezčí a aby to z dálky šlo vidět“ → dvě velké, výrazné ozdoby:
 * plastická čepice / klobouk na prvním „D“ a 3D ilustrace za štítkem .CZ (Microsoft Fluent Emoji, MIT, stejný styl
 * jako ikony kategorií). Drobné detaily (vločky, světýlka) z dálky nejsou vidět, proto tu nejsou.
 */

/** 3D ilustrace za štítkem .CZ: vystupuje nad i pod logo, aby byla vidět i na telefonu. */
const AFTER_CZ: Record<Exclude<SeasonId, 'vanoce'>, string> = {
  silvestr: 'silvestr-1', valentyn: 'valentyn-1', velikonoce: 'velikonoce-2', leto: 'leto-2', halloween: 'halloween-1',
};
/** Klobouky z Fluent Emoji (cylindr, letní klobouk se stuhou, dvě srdíčka) – ostatní čepice jsou kreslené níže. */
const HAT_IMG: Partial<Record<SeasonId, string>> = { silvestr: 'logo-cylindr', leto: 'logo-klobouk', valentyn: 'logo-srdicka' };

function Img({ name, x, y, size, rotate = 0 }: { name: string; x: number; y: number; size: number; rotate?: number }) {
  return (
    <image href={`/img/sezona/${name}.webp`} x={x} y={y} width={size} height={size} preserveAspectRatio="xMidYMid meet"
      transform={rotate ? `rotate(${rotate} ${x + size / 2} ${y + size / 2})` : undefined} />
  );
}

/** Čarodějnický klobouk: fialový s přechodem, široká krempa, oranžová páska se zlatou přezkou. */
function WitchHat() {
  return (
    <g>
      <ellipse cx="0" cy="1.5" rx="20" ry="4.4" fill="url(#sz-witch-brim)" />
      <path d="M-10.5 1C-8.5-6-6.5-13-3.5-18.5C-1.2-22.8 3-25.5 9.5-24.8C6.6-23.2 5-21 4.6-17.6C6.6-11.4 9.2-5 11 1Z" fill="url(#sz-witch)" />
      <path d="M-9.6-3.6H10L11 .8H-10.8Z" fill="#f76707" />
      <rect x="-2.4" y="-4.4" width="5" height="5.4" rx=".8" fill="none" stroke="#fcc419" strokeWidth="1.3" />
    </g>
  );
}

/** Zaječí uši: bílé s jemným stínem a růžovým vnitřkem (pata uší 0 0). */
function BunnyEars() {
  const ear = (rot: number, dx: number) => (
    <g transform={`translate(${dx} 0) rotate(${rot})`}>
      <ellipse cx="0" cy="-12" rx="5.2" ry="13" fill="url(#sz-ear)" stroke="#d7d0c4" strokeWidth=".6" />
      <ellipse cx="0" cy="-11" rx="2.6" ry="9" fill="url(#sz-ear-in)" />
    </g>
  );
  return <g>{ear(-14, -5.5)}{ear(12, 5.5)}</g>;
}


function Defs() {
  return (
    <defs>
      <linearGradient id="sz-witch" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6e56cf" /><stop offset="1" stopColor="#2b1f4d" /></linearGradient>
      <radialGradient id="sz-witch-brim" cx=".4" cy=".3" r=".8"><stop offset="0" stopColor="#5b46b0" /><stop offset="1" stopColor="#231a40" /></radialGradient>
      <linearGradient id="sz-ear" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#e6e1d8" /></linearGradient>
      <linearGradient id="sz-ear-in" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffc9d9" /><stop offset="1" stopColor="#f48fb1" /></linearGradient>
      <filter id="sz-shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1.2" stdDeviation="1.1" floodColor="#000" floodOpacity=".25" /></filter>
    </defs>
  );
}

/**
 * Vánoce: celé sváteční logo jako obrázek – předloha od Kose 2. 12. 2026 („Můžeš to dát tak, jak to je?“),
 * jen s odstraněným bílým pozadím (public/img/sezona/logo-vanoce.webp, 627 × 168 px).
 */
export const CHRISTMAS_LOGO = { src: '/img/sezona/logo-vanoce.webp', width: 627, height: 168 } as const;

export function LogoOrnament({ season }: { season: Exclude<SeasonId, 'vanoce'> }) {
  const hatImg = HAT_IMG[season];
  return (
    <g className="season-ornament">
      <Defs />
      <g filter="url(#sz-shadow)">
        {/* Na prvním „D“ (střed 16.5, horní hrana ~13) */}
        {season === 'halloween' && <g transform="translate(16 13.5) rotate(-9) scale(1.15)"><WitchHat /></g>}
        {season === 'velikonoce' && <g transform="translate(16.5 15) scale(1.15)"><BunnyEars /></g>}
        {hatImg === 'logo-cylindr' && <Img name={hatImg} x={-0.5} y={-17} size={35} rotate={-10} />}
        {hatImg === 'logo-klobouk' && <Img name={hatImg} x={-5} y={-15} size={44} rotate={-8} />}
        {hatImg === 'logo-srdicka' && <Img name={hatImg} x={-5} y={-15} size={31} rotate={-8} />}
      </g>
      {/* Za štítkem .CZ */}
      <Img name={AFTER_CZ[season]} x={311} y={4} size={50} />
    </g>
  );
}
