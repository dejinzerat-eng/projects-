import type { SeasonId } from '@dej/shared';

/**
 * Sváteční ozdoba loga (docs/SVATECNI-VZHLED.md). Kreslí se do stejného SVG jako logo (souřadnice loga,
 * viewBox 4 10 311 44) a smí přesahovat přes okraj (overflow: visible). Tvary písmen loga se nemění.
 * Čepice/klobouk/uši sedí na prvním písmenu „D“ (střed 16.45, 31.65) – stejně jako vánoční logo pro Gmail.
 */
const ON_D = 'translate(16.45 31.65) scale(1.1111) translate(-31.5 -38)';

function Sparkle({ x, y, r, fill }: { x: number; y: number; r: number; fill: string }) {
  const k = r * 0.28;
  return <path fill={fill} d={`M${x} ${y - r}L${x + k} ${y - k}L${x + r} ${y}L${x + k} ${y + k}L${x} ${y + r}L${x - k} ${y + k}L${x - r} ${y}L${x - k} ${y - k}Z`} />;
}

function Heart({ x, y, s, fill, rotate = 0 }: { x: number; y: number; s: number; fill: string; rotate?: number }) {
  return (
    <path fill={fill} transform={`translate(${x} ${y}) rotate(${rotate}) scale(${s})`}
      d="M0 3.2C-1.6 1.4-5 -.6-5 -3.3C-5 -5.3-3.5 -6.6-1.9 -6.6C-1 -6.6-.3 -6.1 0 -5.4C.3 -6.1 1 -6.6 1.9 -6.6C3.5 -6.6 5 -5.3 5 -3.3C5 -.6 1.6 1.4 0 3.2Z" />
  );
}


/** Sněhová čepička na horní hraně písmene (x0–x1, horní hrana y) s jedním stékajícím rampouškem. */
function snowCap(x0: number, x1: number, y: number, drip = 0.5): string {
  const w = x1 - x0, n = Math.max(2, Math.round(w / 5));
  let d = `M${x0 - .5} ${y + .9}C${x0 - .9} ${y - 1} ${x0 + .4} ${y - 2.2} ${x0 + 1.8} ${y - 2}`;
  for (let i = 1; i <= n; i++) {
    const xa = x0 + 1.8 + ((w - 3.6) * i) / n, xm = x0 + 1.8 + ((w - 3.6) * (i - .5)) / n;
    d += `Q${xm.toFixed(2)} ${(y - 3.4 + (i % 2) * .7).toFixed(2)} ${xa.toFixed(2)} ${y - 2}`;
  }
  const xd = x0 + w * drip;
  d += `C${x1 + .4} ${y - 2.2} ${x1 + .9} ${y - 1} ${x1 + .5} ${y + .9}`;
  d += `Q${((x1 + xd) / 2).toFixed(2)} ${y + 1.6} ${(xd + 1.2).toFixed(2)} ${y + 1.1}C${(xd + 1.2).toFixed(2)} ${y + 3.9} ${(xd - 1.2).toFixed(2)} ${y + 3.9} ${(xd - 1.2).toFixed(2)} ${y + 1.1}`;
  d += `Q${((x0 + xd) / 2).toFixed(2)} ${y + 1.7} ${x0 - .5} ${y + .9}Z`;
  return d;
}
/** Horní hrany písmen E J I N N Z E R A T a štítku .CZ (souřadnice loga) – na nich leží sníh. */
const SNOW: [number, number, number, number?][] = [
  [32.2, 52.6, 14.4, .3], [65.4, 74.3, 12.6, .6], [80.4, 87.8, 12.6], [92.8, 101.2, 14], [108.6, 116.7, 13.1, .4],
  [120.5, 141.8, 11.9, .7], [147.6, 167.9, 14.1, .35], [173.1, 195.6, 14, .55], [207.9, 219.1, 12.7], [227.4, 254.6, 13.9, .3], [259.8, 313.6, 13.9, .62],
];
const SNOW_PATH = SNOW.map(([a, b, y, k]) => snowCap(a, b, y, k)).join('');
const LIGHTS = ['#e03131', '#f2c230', '#1c7ed6', '#2f9e44', '#e8590c'];

export function LogoOrnament({ season }: { season: SeasonId }) {
  switch (season) {
    case 'vanoce': {
      // Vánoční logo (Kos 2. 12. 2026: „logo více ozdobit vánoční“): Mikulášská čepice na „D“, sníh na písmenech,
      // cesmína na štítku .CZ, řetěz barevných světýlek pod logem a dvě vločky. Tvary písmen se nemění.
      // Řetěz světýlek: drát se mezi úchyty prověšuje, žárovka visí v nejnižším bodě každého oblouku
      const hooks = Array.from({ length: 17 }, (_, i) => 30 + i * 14);
      const wire = 'M' + hooks.map((x, i) => (i ? `Q${x - 7} 55.6 ${x} 52` : `${x} 52`)).join('');
      const bulbs = hooks.slice(1).map((x) => x - 7);
      return (
        <g className="season-ornament">
          <path d={SNOW_PATH} fill="#fff" stroke="#c5d3df" strokeWidth=".45" strokeLinejoin="round" />
          <path d={wire} fill="none" stroke="#3b4a3f" strokeWidth=".55" opacity=".7" />
          {bulbs.map((x, i) => (
            <g key={x} transform={`translate(${x} 53.6) rotate(${i % 2 ? 10 : -10})`}>
              <rect x="-.9" y="0" width="1.8" height="1.3" rx=".3" fill="#5c6b61" />
              <ellipse cx="0" cy="3" rx="1.5" ry="2.2" fill={LIGHTS[i % LIGHTS.length]} />
              <ellipse cx="-.45" cy="2.4" rx=".4" ry=".7" fill="#fff" opacity=".55" />
            </g>
          ))}
          {/* Cesmína na rohu štítku .CZ */}
          <g transform="translate(305 12.6) rotate(-12) scale(1.4)">
            <path d="M0 0C-2.2-1.4-4.6-1.2-6.6.2C-5.9.7-5.7 1.5-6.1 2.2C-4.6 1.8-3.3 2.3-2.7 3.4C-2 2.6-.9 2.5 0 0Z" fill="#2b8a3e" />
            <path d="M0 0C1.3-2.3 3.4-3.4 5.8-3.3C5.5-2.6 5.8-1.8 6.4-1.4C4.9-.6 4.3.7 4.5 2C3.5 1.5 2.2 1.6 0 0Z" fill="#37b24d" />
            <circle cx="-.6" cy=".9" r="1.5" fill="#e03131" /><circle cx="1.4" cy="1.3" r="1.3" fill="#c92a2a" /><circle cx=".3" cy="-.9" r="1.2" fill="#f03e3e" />
            <circle cx="-1" cy=".4" r=".4" fill="#fff" opacity=".6" />
          </g>
          <g stroke="#8fb8d8" strokeWidth=".55" strokeLinecap="round">
            {[[126, 5.2, 2.2], [214, 6, 1.8], [96, 6.6, 1.5]].map(([x, y, r]) => (
              <g key={x} transform={`translate(${x} ${y})`}>{[0, 60, 120].map((a) => <path key={a} d={`M0 ${-r}V${r}`} transform={`rotate(${a})`} />)}</g>
            ))}
          </g>
          {/* Mikulášská čepice na „D“ (stejná jako ve vánočním logu z 2. 12. 2026) */}
          <g transform={`${ON_D} translate(63 0) scale(-1 1)`}>
            <g transform="translate(0 3.2) rotate(-3 31 20)">
              <path d="M19.5 20 C20 12 24 6.5 31 5.2 C37 4.2 42.5 6 46.5 10.5 C48.6 12.9 49.6 15.6 50.4 18 C47.6 15 44.6 13.6 42 13.8 C43.4 16 44 18 44 20 Z" fill="#C8102E" />
              <rect x="17.5" y="18.2" width="29" height="6.2" rx="3.1" fill="#fff" stroke="#d6d6d6" strokeWidth=".5" />
              <circle cx="50.6" cy="18.8" r="3.6" fill="#fff" stroke="#d6d6d6" strokeWidth=".5" />
            </g>
          </g>
        </g>
      );
    }
    case 'halloween':
      // Čarodějnický klobouk s oranžovou páskou + netopýr nad „.CZ“
      return (
        <g className="season-ornament">
          <g transform={`${ON_D} translate(0 2.5) rotate(-6 32 20)`}>
            <ellipse cx="32" cy="21.5" rx="17.5" ry="3.4" fill="#2b2340" />
            <path d="M22.5 21 C24.5 15 26.5 10 29 6.2 C31 3.2 34.5 1 39.5 1.6 C37.2 2.8 35.8 4.6 35.2 7.2 C36.8 11.6 39.4 16.6 41.5 21 Z" fill="#3b2f5c" />
            <path d="M24.2 17.2 H39.6 L40.8 20 H23 Z" fill="#f08c00" />
          </g>
          <path fill="#3b2f5c" transform="translate(300 4) scale(.85)"
            d="M0 0C-2-2.6-5.2-3.2-8.4-2C-7-1-6.6.4-7 1.6C-5.4.8-3.8 1-2.6 2.2C-1.8 1.4-.9 1.2 0 1.6C.9 1.2 1.8 1.4 2.6 2.2C3.8 1 5.4.8 7 1.6C6.6.4 7-1 8.4-2C5.2-3.2 2-2.6 0 0Z" />
        </g>
      );
    case 'velikonoce':
      // Zaječí uši na „D“ + malované vajíčko u „.CZ“
      return (
        <g className="season-ornament">
          <g transform={ON_D}>
            <g transform="rotate(-14 27 19)"><ellipse cx="27" cy="9" rx="4.6" ry="11" fill="#fff" stroke="#c9c2b3" strokeWidth=".7" /><ellipse cx="27" cy="10" rx="2.3" ry="7.6" fill="#f7b5c8" /></g>
            <g transform="rotate(12 37 19)"><ellipse cx="37" cy="9" rx="4.6" ry="11" fill="#fff" stroke="#c9c2b3" strokeWidth=".7" /><ellipse cx="37" cy="10" rx="2.3" ry="7.6" fill="#f7b5c8" /></g>
          </g>
          <g transform="translate(318 12) rotate(14)">
            <ellipse rx="5.2" ry="6.8" fill="#f2c230" />
            <path d="M-5 -1.2 Q0 1.2 5 -1.2" stroke="#e8590c" strokeWidth="1.3" fill="none" />
            <path d="M-4.6 2.4 Q0 4.6 4.6 2.4" stroke="#5c940d" strokeWidth="1.1" fill="none" />
          </g>
        </g>
      );
    case 'silvestr':
      // Párty čepička na „D“ + zlaté jiskřičky
      return (
        <g className="season-ornament">
          <g transform={`${ON_D} translate(0 2) rotate(-8 32 20)`}>
            <path d="M23.5 21.5 L32.5 1.8 L41.5 21.5 Z" fill="#1e3a5f" />
            <path d="M26.3 15.4 L38.7 15.4 L39.9 18 L25.1 18 Z M29.2 9 L35.8 9 L36.9 11.4 L28.1 11.4 Z" fill="#e0a100" />
            <circle cx="32.5" cy="2" r="2.8" fill="#e0a100" />
          </g>
          <Sparkle x={300} y={5} r={4.2} fill="#e0a100" />
          <Sparkle x={318} y={14} r={2.8} fill="#e0a100" />
          <Sparkle x={36} y={6} r={2.4} fill="#c9a227" />
        </g>
      );
    case 'valentyn':
      return (
        <g className="season-ornament">
          <Heart x={31} y={10} s={1.05} fill="#e03131" rotate={14} />
          <Heart x={317} y={10} s={.75} fill="#f06595" rotate={-12} />
        </g>
      );
    case 'leto': {
      // Slaměný klobouk s modrou stuhou na „D“ + sluníčko nad „.CZ“
      const rays = Array.from({ length: 8 }, (_, i) => i * 45);
      return (
        <g className="season-ornament">
          <g transform={`${ON_D} translate(0 3) rotate(-7 32 20)`}>
            <ellipse cx="32" cy="20.5" rx="19" ry="4" fill="#e9c46a" stroke="#c9a24a" strokeWidth=".6" />
            <path d="M22.5 20 C22.5 12 26 8.2 32 8.2 C38 8.2 41.5 12 41.5 20 Z" fill="#f2d388" stroke="#c9a24a" strokeWidth=".6" />
            <path d="M22.7 16.4 C28 17.6 36 17.6 41.3 16.4 L41.5 19.4 C36 20.6 28 20.6 22.5 19.4 Z" fill="#1c7ed6" />
            <path d="M40 18 l5 2.6 -1 2.4 z" fill="#1c7ed6" />
          </g>
          <g transform="translate(316 9)">
            {rays.map((a) => <rect key={a} x="-.9" y="-9.4" width="1.8" height="3.4" rx=".9" fill="#f5a800" transform={`rotate(${a})`} />)}
            <circle r="4.8" fill="#fcc419" />
          </g>
        </g>
      );
    }
  }
}
