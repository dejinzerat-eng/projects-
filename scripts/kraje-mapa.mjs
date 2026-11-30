#!/usr/bin/env node
/**
 * Vygeneruje packages/shared/src/region-map.ts – zjednodušené SVG obrysy 14 krajů ČR pro klikací mapu.
 *
 * Zdroj: Natural Earth 1:10m „Admin 1 – States, Provinces“ (public domain, https://www.naturalearthdata.com).
 *   Stáhnout: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson
 * Spuštění: node scripts/kraje-mapa.mjs <cesta k ne_10m_admin_1_states_provinces.geojson>
 *
 * Zjednodušení zachovává společné hranice: hranice mezi dvěma kraji se zjednoduší jednou a stejně
 * pro oba kraje, takže mezi nimi nevzniknou mezery ani překryvy.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SRC = process.argv[2];
if (!SRC) { console.error('Použití: node scripts/kraje-mapa.mjs <ne_10m_admin_1_states_provinces.geojson>'); process.exit(1); }
const OUT = fileURLToPath(new URL('../packages/shared/src/region-map.ts', import.meta.url));

/** Kód Natural Earth (ISO 3166-2) → kód kraje v aplikaci (REGIONS v locations.ts). */
const CODES = { 'CZ-PR': 'PHA', 'CZ-ST': 'STC', 'CZ-JC': 'JHC', 'CZ-PL': 'PLK', 'CZ-KA': 'KVK', 'CZ-US': 'ULK', 'CZ-LI': 'LBK', 'CZ-KR': 'HKK', 'CZ-PA': 'PAK', 'CZ-VY': 'VYS', 'CZ-JM': 'JHM', 'CZ-OL': 'OLK', 'CZ-ZL': 'ZLK', 'CZ-MO': 'MSK' };
const WIDTH = 600;      // šířka viewBoxu
const TOLERANCE = 0.9;  // tolerance zjednodušení v jednotkách viewBoxu (≈ px při plné šířce)

const features = JSON.parse(readFileSync(SRC, 'utf8')).features.filter((f) => f.properties.adm0_a3 === 'CZE');
if (features.length !== 14) throw new Error(`Čekáno 14 krajů, nalezeno ${features.length}`);

// Projekce: ekvidistantní válcová se střední šířkou ČR (pro tak malé území stačí a nedeformuje tvar)
const all = features.flatMap((f) => f.geometry.coordinates.flat());
const lon0 = Math.min(...all.map((p) => p[0])), lon1 = Math.max(...all.map((p) => p[0]));
const lat0 = Math.min(...all.map((p) => p[1])), lat1 = Math.max(...all.map((p) => p[1]));
const k = Math.cos(((lat0 + lat1) / 2) * Math.PI / 180);
const scale = WIDTH / ((lon1 - lon0) * k);
const HEIGHT = Math.ceil((lat1 - lat0) * scale);
const proj = ([lon, lat]) => [(lon - lon0) * k * scale, (lat1 - lat) * scale];

// Kterým krajům patří který bod (hranice mezi kraji mají v datech totožné vrcholy)
const key = (p) => `${p[0]},${p[1]}`;
const owners = new Map();
for (const f of features) for (const ring of f.geometry.coordinates) for (const p of ring) {
  const s = owners.get(key(p)) ?? new Set(); s.add(f.properties.iso_3166_2); owners.set(key(p), s);
}
const sig = (p) => [...owners.get(key(p))].sort().join('|');

function dp(pts) { // Douglas–Peucker
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let max = -1, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    const d = len === 0 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / len;
    if (d > max) { max = d; idx = i; }
  }
  return max <= TOLERANCE ? [a, b] : [...dp(pts.slice(0, idx + 1)).slice(0, -1), ...dp(pts.slice(idx))];
}
/** Zjednoduší úsek vždy ve stejném směru → sousední kraje dostanou totožný výsledek. */
function simplifyChain(chain) {
  const rev = key(chain[0]) > key(chain[chain.length - 1]);
  const src = rev ? [...chain].reverse() : chain;
  const out = dp(src.map(proj));
  return rev ? out.reverse() : out;
}

function simplifyRing(ring) {
  const pts = ring.slice(0, -1); // bez opakovaného posledního bodu
  const n = pts.length;
  // Kotvy = místa, kde se mění, komu hranice patří (+ body na styku tří krajů)
  let anchors = pts.map((p, i) => i).filter((i) => {
    const s = sig(pts[i]);
    return s !== sig(pts[(i - 1 + n) % n]) || s !== sig(pts[(i + 1) % n]) || owners.get(key(pts[i])).size > 2;
  });
  if (anchors.length < 2) { // celý obrys sdílený s jediným sousedem (Praha) → dvě deterministické kotvy
    const first = pts.reduce((m, p, i) => (key(p) < key(pts[m]) ? i : m), 0);
    const far = pts.reduce((m, p, i) => (Math.hypot(p[0] - pts[first][0], p[1] - pts[first][1]) > Math.hypot(pts[m][0] - pts[first][0], pts[m][1] - pts[first][1]) ? i : m), 0);
    anchors = [first, far].sort((a, b) => a - b);
  }
  const out = [];
  for (let j = 0; j < anchors.length; j++) {
    const s = anchors[j], e = anchors[(j + 1) % anchors.length];
    const chain = [];
    for (let i = s; ; i = (i + 1) % n) { chain.push(pts[i]); if (i === e && chain.length > 1) break; }
    out.push(...simplifyChain(chain).slice(0, -1));
  }
  return out;
}

const r1 = (v) => Math.round(v * 10) / 10;
const toPath = (ring) => `M${ring.map((p) => `${r1(p[0])} ${r1(p[1])}`).join('L')}Z`;

const shapes = features.map((f) => {
  const code = CODES[f.properties.iso_3166_2];
  if (!code) throw new Error(`Neznámý kraj ${f.properties.iso_3166_2}`);
  const rings = f.geometry.coordinates.map(simplifyRing);
  // Popisek: těžiště vnějšího obrysu (u Středočeského kraje mimo Prahu – posunuto ručně níže)
  const outer = rings[0];
  let ax = 0, ay = 0, area = 0;
  for (let i = 0; i < outer.length; i++) {
    const [x1, y1] = outer[i], [x2, y2] = outer[(i + 1) % outer.length], c = x1 * y2 - x2 * y1;
    area += c; ax += (x1 + x2) * c; ay += (y1 + y2) * c;
  }
  return { code, d: rings.map(toPath).join(''), cx: r1(ax / (3 * area)), cy: r1(ay / (3 * area)) };
}).sort((a, b) => a.code.localeCompare(b.code));
const stc = shapes.find((s) => s.code === 'STC');
stc.cx = r1(stc.cx + 34); stc.cy = r1(stc.cy + 14); // těžiště padá do Prahy → posun na volné místo (Kolínsko)

const body = `/* Vygenerováno skriptem scripts/kraje-mapa.mjs – needitovat ručně. Zdroj obrysů: Natural Earth (public domain). */

/** Obrys kraje pro klikací mapu: SVG cesta (Středočeský kraj má otvor pro Prahu – vykreslovat s fill-rule="evenodd"). */
export interface RegionShape { code: string; d: string; cx: number; cy: number }

export const REGION_MAP_VIEWBOX = '0 0 ${WIDTH} ${HEIGHT}';

export const REGION_SHAPES: RegionShape[] = [
${shapes.map((s) => `  { code: '${s.code}', cx: ${s.cx}, cy: ${s.cy}, d: '${s.d}' },`).join('\n')}
];
`;
writeFileSync(OUT, body);
console.log(`Zapsáno ${OUT}: ${shapes.length} krajů, viewBox ${WIDTH}×${HEIGHT}, ${body.length} B`);
