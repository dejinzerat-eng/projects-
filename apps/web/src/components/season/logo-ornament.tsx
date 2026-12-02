import type { SeasonId } from '@dej/shared';

/**
 * Sváteční ozdoba loga (docs/SVATECNI-VZHLED.md). Kreslí se do stejného SVG jako logo (souřadnice loga,
 * viewBox 4 10 311 44) a smí přesahovat přes okraj (overflow: visible). Tvary písmen loga se nemění.
 *
 * Kos 2. 12. 2026: „logo ozdoby úplně předělat na hezčí a aby to z dálky šlo vidět“ → dvě velké, výrazné ozdoby:
 * plastická čepice / klobouk na prvním „D“ a 3D ilustrace za štítkem .CZ (Microsoft Fluent Emoji, MIT, stejný styl
 * jako ikony kategorií). Drobné detaily (vločky, světýlka) z dálky nejsou vidět, proto tu nejsou.
 */

/** 3D ilustrace za štítkem .CZ: vystupuje nad i pod logo, aby byla vidět i na telefonu. */
const AFTER_CZ: Record<SeasonId, string> = {
  vanoce: 'vanoce-1', silvestr: 'silvestr-1', valentyn: 'valentyn-1', velikonoce: 'velikonoce-2', leto: 'leto-2', halloween: 'halloween-1',
};
/** Klobouky z Fluent Emoji (cylindr, letní klobouk se stuhou, dvě srdíčka) – ostatní čepice jsou kreslené níže. */
const HAT_IMG: Partial<Record<SeasonId, string>> = { silvestr: 'logo-cylindr', leto: 'logo-klobouk', valentyn: 'logo-srdicka' };

function Img({ name, x, y, size, rotate = 0 }: { name: string; x: number; y: number; size: number; rotate?: number }) {
  return (
    <image href={`/img/sezona/${name}.webp`} x={x} y={y} width={size} height={size} preserveAspectRatio="xMidYMid meet"
      transform={rotate ? `rotate(${rotate} ${x + size / 2} ${y + size / 2})` : undefined} />
  );
}

/** Mikulášská čepice: červená s přechodem, nadýchaný bílý lem z kuliček a bambule (střed lemu 0 0, šířka ~32). */
function SantaHat() {
  const fur = Array.from({ length: 9 }, (_, i) => -14 + i * 3.5);
  return (
    <g>
      <path d="M-13.5 0C-13-12-5-22.5 6-23.5C14-24 20.5-20 23.5-12.5C20-14.5 16.2-15.2 13-14C15-9 14.6-4.5 14 0Z" fill="url(#sz-red)" />
      <path d="M-6-10C-3-17 2-20.5 7-21" stroke="#ff8787" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity=".55" />
      <rect x="-16" y="-4.2" width="32" height="8.4" rx="4.2" fill="url(#sz-fur)" />
      {fur.map((x, i) => <circle key={x} cx={x} cy={i % 2 ? -.4 : .4} r="3.1" fill="url(#sz-fur)" />)}
      <circle cx="23.5" cy="-11.5" r="4.6" fill="url(#sz-fur)" />
    </g>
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


/* ===== Vánoce podle předlohy od Kose (2. 12. 2026): velká čepice, silný sníh na písmenech, jedlové větvičky,
   baňka, dárek a vločky. Písmena loga zůstávají původní. ===== */

/** Silná sněhová čepice na horní hraně písmene (x0–x1, horní hrana y) se stékajícím rampouškem. */
function snowCap(x0: number, x1: number, y: number, drip = .5): string {
  const w = x1 - x0, n = Math.max(2, Math.round(w / 6)), f = (v: number) => v.toFixed(2);
  let d = `M${f(x0 - 1)} ${f(y + 1.6)}C${f(x0 - 1.8)} ${f(y - 1.6)} ${f(x0)} ${f(y - 4)} ${f(x0 + 2.4)} ${f(y - 3.6)}`;
  for (let i = 1; i <= n; i++) {
    const xa = x0 + 2.4 + ((w - 4.8) * i) / n, xm = x0 + 2.4 + ((w - 4.8) * (i - .5)) / n;
    d += `Q${f(xm)} ${f(y - 6 + (i % 2) * 1.1)} ${f(xa)} ${f(y - 3.6)}`;
  }
  const xd = x0 + w * drip;
  d += `C${f(x1)} ${f(y - 4)} ${f(x1 + 1.8)} ${f(y - 1.6)} ${f(x1 + 1)} ${f(y + 1.6)}`;
  d += `Q${f((x1 + xd) / 2)} ${f(y + 3)} ${f(xd + 1.6)} ${f(y + 2.2)}C${f(xd + 1.6)} ${f(y + 6.4)} ${f(xd - 1.6)} ${f(y + 6.4)} ${f(xd - 1.6)} ${f(y + 2.2)}`;
  d += `Q${f((x0 + xd) / 2)} ${f(y + 3.2)} ${f(x0 - 1)} ${f(y + 1.6)}Z`;
  return d;
}
/** Horní hrany písmen E J I N N Z E R A T a štítku .CZ (souřadnice loga). */
const SNOW: [number, number, number, number?][] = [
  [32.2, 52.6, 14.4, .3], [65.4, 74.3, 12.6, .6], [80.4, 87.8, 12.6], [92.8, 101.2, 14], [108.6, 116.7, 13.1, .4],
  [120.5, 141.8, 11.9, .7], [147.6, 167.9, 14.1, .35], [173.1, 195.6, 14, .55], [207.9, 219.1, 12.7], [227.4, 254.6, 13.9, .3], [259.8, 313.6, 13.9, .7],
];
const SNOW_PATH = SNOW.map(([a, b, y, k]) => snowCap(a, b, y, k)).join('');

/** Jedlová větvička: stonek a jehličí po obou stranách (délka len, kreslí se doprava od 0 0). */
function Fir({ x, y, angle, len }: { x: number; y: number; angle: number; len: number }) {
  const needles = Array.from({ length: Math.floor(len / 1.05) }, (_, i) => .8 + i * 1.05);
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`} strokeLinecap="round" fill="none">
      <path d={`M0 0L${len} 0`} stroke="#7a4b24" strokeWidth=".9" />
      {needles.map((t, i) => {
        const k = Math.min(1, (len - t) / 6 + .3) * (i % 2 ? .9 : 1);
        return (
          <g key={t} stroke={['#2b8a3e', '#237032', '#37b24d'][i % 3]} strokeWidth=".85">
            <path d={`M${t} 0q${(2.4 * k).toFixed(2)} ${(-2.2 * k).toFixed(2)} ${(4.6 * k).toFixed(2)} ${(-3.4 * k).toFixed(2)}`} />
            <path d={`M${t} 0q${(2.4 * k).toFixed(2)} ${(2.2 * k).toFixed(2)} ${(4.6 * k).toFixed(2)} ${(3.4 * k).toFixed(2)}`} />
          </g>
        );
      })}
    </g>
  );
}

/** Vločka se šesti rameny a odbočkami. */
function Flake({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="#74b4e6" strokeWidth={r / 5} strokeLinecap="round" fill="none">
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <g key={a} transform={`rotate(${a})`}><path d={`M0 0V${-r}M0 ${-r * .55}l${r * .28} ${-r * .28}M0 ${-r * .55}l${-r * .28} ${-r * .28}`} /></g>
      ))}
    </g>
  );
}

/** Červená baňka se zlatým uzávěrem a bílou vločkou. */
function Bauble({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill="url(#sz-bauble)" />
      <rect x={-r * .3} y={-r - 1.6} width={r * .6} height="2.2" rx=".5" fill="#e0a100" />
      <circle cy={-r - 2.2} r=".9" fill="none" stroke="#b08000" strokeWidth=".5" />
      <g stroke="#fff" strokeWidth=".55" strokeLinecap="round" opacity=".95">
        {[0, 60, 120].map((a) => <path key={a} d={`M0 ${-r * .55}V${r * .55}`} transform={`rotate(${a})`} />)}
      </g>
      <ellipse cx={-r * .38} cy={-r * .4} rx={r * .22} ry={r * .14} fill="#fff" opacity=".55" transform={`rotate(-35 ${-r * .38} ${-r * .4})`} />
    </g>
  );
}

/** Dárek: červená krabice se zlatou stuhou a mašlí, na víku sníh (spodní střed 0 0). */
function Gift() {
  return (
    <g>
      <rect x="-10" y="-11" width="20" height="11" rx="1" fill="url(#sz-gift)" />
      <rect x="-11" y="-14" width="22" height="4" rx="1" fill="#d6202a" />
      <rect x="-1.6" y="-14" width="3.2" height="14" fill="#f2c230" />
      <path d="M-11-13.2Q-6-15.6 0-14.2Q5-15.8 11-13.4L11-12.4Q6-13.4 0-12.6Q-6-13.4-11-12.4Z" fill="#fff" />
      <path d="M0-14C-3-19-9-19.5-8.6-16.6C-8.2-14.6-3.5-14 0-14ZM0-14C3-19 9-19.5 8.6-16.6C8.2-14.6 3.5-14 0-14Z" fill="#f2c230" stroke="#c99700" strokeWidth=".5" />
      <circle cy="-14.2" r="1.6" fill="#e0a100" />
    </g>
  );
}

/** Vánoce – vrstva ZA písmeny (větvičky). */
export function ChristmasBack() {
  return (
    <g className="season-ornament">
      <Fir x={7} y={40} angle={196} len={20} /><Fir x={6} y={33} angle={158} len={16} /><Fir x={8} y={46} angle={226} len={14} />
      <Fir x={311} y={36} angle={-24} len={20} /><Fir x={312} y={43} angle={10} len={18} /><Fir x={309} y={48} angle={44} len={13} />
      <Fir x={250} y={13} angle={-62} len={12} />
    </g>
  );
}

function ChristmasFront() {
  return (
    <g>
      <path d={SNOW_PATH} fill="#fff" stroke="#9cc6e6" strokeWidth=".7" strokeLinejoin="round" />
      <g transform="translate(270 13.2)"><Gift /></g>
      {[[64, 4, 3.4], [104, 7, 2.4], [150, 3.6, 3.8], [196, 6.4, 2.6], [236, 3.5, 3.2], [40, 59, 2.6], [160, 60, 2.2], [290, 60, 2.4]].map(([x, y, r]) => <Flake key={`${x}-${y}`} x={x} y={y} r={r} />)}
      <Bauble x={0} y={51} r={7.2} />
      <g transform="translate(17.5 12.2) rotate(8) scale(-1.12 1.12)"><SantaHat /></g>
    </g>
  );
}

function Defs() {
  return (
    <defs>
      <linearGradient id="sz-red" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff5c5c" /><stop offset=".55" stopColor="#d6202a" /><stop offset="1" stopColor="#9b1018" /></linearGradient>
      <radialGradient id="sz-fur" cx=".38" cy=".32" r=".75"><stop offset="0" stopColor="#ffffff" /><stop offset=".7" stopColor="#f1f4f7" /><stop offset="1" stopColor="#cfd8e1" /></radialGradient>
      <linearGradient id="sz-witch" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6e56cf" /><stop offset="1" stopColor="#2b1f4d" /></linearGradient>
      <radialGradient id="sz-witch-brim" cx=".4" cy=".3" r=".8"><stop offset="0" stopColor="#5b46b0" /><stop offset="1" stopColor="#231a40" /></radialGradient>
      <linearGradient id="sz-ear" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#e6e1d8" /></linearGradient>
      <linearGradient id="sz-ear-in" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffc9d9" /><stop offset="1" stopColor="#f48fb1" /></linearGradient>
      <radialGradient id="sz-bauble" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#ff6b6b" /><stop offset=".6" stopColor="#d6202a" /><stop offset="1" stopColor="#8f1218" /></radialGradient>
      <linearGradient id="sz-gift" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f03e3e" /><stop offset="1" stopColor="#a61e1e" /></linearGradient>
      <filter id="sz-shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1.2" stdDeviation="1.1" floodColor="#000" floodOpacity=".25" /></filter>
    </defs>
  );
}

export function LogoOrnament({ season }: { season: SeasonId }) {
  const hatImg = HAT_IMG[season];
  return (
    <g className="season-ornament">
      <Defs />
      <g filter="url(#sz-shadow)">
        {/* Na prvním „D“ (střed 16.5, horní hrana ~13) */}
        {season === 'vanoce' && <ChristmasFront />}
        {season === 'halloween' && <g transform="translate(16 13.5) rotate(-9) scale(1.15)"><WitchHat /></g>}
        {season === 'velikonoce' && <g transform="translate(16.5 15) scale(1.15)"><BunnyEars /></g>}
        {hatImg === 'logo-cylindr' && <Img name={hatImg} x={-0.5} y={-17} size={35} rotate={-10} />}
        {hatImg === 'logo-klobouk' && <Img name={hatImg} x={-5} y={-15} size={44} rotate={-8} />}
        {hatImg === 'logo-srdicka' && <Img name={hatImg} x={-5} y={-15} size={31} rotate={-8} />}
      </g>
      {/* Za štítkem .CZ */}
      {season !== 'vanoce' && <Img name={AFTER_CZ[season]} x={311} y={4} size={50} />}
    </g>
  );
}
