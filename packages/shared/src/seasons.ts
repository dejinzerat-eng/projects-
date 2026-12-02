/**
 * Sváteční vzhledy webu (Vánoce, Silvestr, Valentýn, Velikonoce, Léto, Halloween) – docs/SVATECNI-VZHLED.md.
 * Vzhled je decentní vrstva nad běžným designem: barevné akcenty, sváteční logo, ozdobný proužek pod hlavičkou,
 * volitelné přání na úvodní stránce a jemná animace (sníh, konfety, srdíčka, listí).
 * Nastavení (klíč `seasonTheme` v tabulce Setting) se mění v Administraci › Vzhled webu.
 */

export const SEASON_IDS = ['vanoce', 'silvestr', 'valentyn', 'velikonoce', 'leto', 'halloween'] as const;
export type SeasonId = (typeof SEASON_IDS)[number];

export const SEASON_EFFECTS = ['snih', 'konfety', 'srdicka', 'listi', 'zadna'] as const;
export type SeasonEffect = (typeof SEASON_EFFECTS)[number];

/** Kde se animace ukazuje: nikde / jen na úvodní stránce / na celém webu. */
export const SEASON_EFFECT_SCOPES = ['off', 'home', 'all'] as const;
export type SeasonEffectScope = (typeof SEASON_EFFECT_SCOPES)[number];

export interface SeasonDef {
  id: SeasonId;
  label: string;
  /** Výchozí období (MM-DD). U Velikonoc se počítá podle data Velikonoc, viz easterWindow(). */
  from: string;
  to: string;
  easter?: boolean;
  effect: SeasonEffect;
  greeting: string;
  /** Popis pro administraci */
  description: string;
}

export const SEASONS: readonly SeasonDef[] = [
  { id: 'vanoce', label: 'Vánoce', from: '12-01', to: '12-26', effect: 'snih', greeting: 'Krásné Vánoce a radost z každého nálezu', description: 'Zelená tlačítka, červeno-zlatá linka, Mikulášská čepice u loga, stromeček, dárek a sněhulák, jemný sníh.' },
  { id: 'silvestr', label: 'Silvestr a Nový rok', from: '12-27', to: '01-06', effect: 'konfety', greeting: 'Do nového roku s dobrými nabídkami', description: 'Půlnoční modrá tlačítka, zlatá linka, párty čepička u loga, šampaňské, přípitek a konfety.' },
  { id: 'valentyn', label: 'Valentýn', from: '02-07', to: '02-14', effect: 'srdicka', greeting: 'Dárky pro ty, které máte rádi', description: 'Růžová tlačítka a linka, srdíčka u loga, srdce s mašlí, růže a dopis, padající srdíčka.' },
  { id: 'velikonoce', label: 'Velikonoce', from: '', to: '', easter: true, effect: 'zadna', greeting: 'Veselé Velikonoce a jarní nabídky', description: 'Jarně zelená tlačítka, pastelová linka, zaječí uši u loga, zajíček, kuřátko a tulipán. Termín se každý rok spočítá sám.' },
  { id: 'leto', label: 'Léto', from: '07-01', to: '08-31', effect: 'zadna', greeting: 'Léto plné dobrých nabídek', description: 'Mořsky modrá tlačítka, linka moře a slunce, slaměný klobouk u loga, slunečník, sluníčko a zmrzlina.' },
  { id: 'halloween', label: 'Halloween', from: '10-25', to: '10-31', effect: 'listi', greeting: 'Strašidelně dobré nabídky', description: 'Oranžová tlačítka, fialovo-oranžová linka, čarodějnický klobouk u loga, dýně, strašidlo a netopýr, padající listí.' },
];

export const seasonDef = (id: string) => SEASONS.find((s) => s.id === id);

export interface SeasonThemeSettings {
  /** Automaticky podle kalendáře? (vypnuté téma se v automatickém režimu nikdy nezapne) */
  auto: boolean;
  /** Období MM-DD (u Velikonoc se nepoužije) */
  from: string;
  to: string;
  /** Přání na úvodní stránce (prázdné = bez přání) */
  greeting: string;
  effect: SeasonEffect;
  /** Ilustrované sváteční logo místo běžného – výchozí zapnuté */
  logo: boolean;
  /** Obrázek vpravo dole v patičce – výchozí zapnutý */
  scene: boolean;
}

export interface SeasonConfig {
  /** off = běžný vzhled, auto = podle kalendáře, manual = trvale zvolené téma */
  mode: 'off' | 'auto' | 'manual';
  manual: SeasonId;
  effects: SeasonEffectScope;
  themes: Record<SeasonId, SeasonThemeSettings>;
}

export function defaultSeasonConfig(): SeasonConfig {
  return {
    mode: 'auto', // Kos 2. 12. 2026: „Automaticky“ – po nasazení se témata zapínají podle kalendáře
    manual: 'vanoce',
    effects: 'home',
    themes: Object.fromEntries(SEASONS.map((s) => [s.id, { auto: true, from: s.from, to: s.to, greeting: s.greeting, effect: s.effect, logo: true, scene: true }])) as Record<SeasonId, SeasonThemeSettings>,
  };
}

const MD = /^(\d{2})-(\d{2})$/;
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Platné datum ve tvaru MM-DD (29. 2. je povolený). */
export function isMonthDay(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  const m = MD.exec(v);
  if (!m) return false;
  const mo = Number(m[1]), d = Number(m[2]);
  return mo >= 1 && mo <= 12 && d >= 1 && d <= DAYS_IN_MONTH[mo - 1];
}

/** Doplní chybějící nebo neplatné hodnoty výchozími (starší uložené nastavení, ruční zásah do DB). */
export function normalizeSeasonConfig(raw: unknown): SeasonConfig {
  const d = defaultSeasonConfig();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<Record<keyof SeasonConfig, unknown>>;
  const themes = (r.themes && typeof r.themes === 'object' ? r.themes : {}) as Record<string, Partial<SeasonThemeSettings> | undefined>;
  return {
    mode: r.mode === 'auto' || r.mode === 'manual' || r.mode === 'off' ? r.mode : d.mode,
    manual: (SEASON_IDS as readonly string[]).includes(r.manual as string) ? (r.manual as SeasonId) : d.manual,
    effects: (SEASON_EFFECT_SCOPES as readonly string[]).includes(r.effects as string) ? (r.effects as SeasonEffectScope) : d.effects,
    themes: Object.fromEntries(SEASON_IDS.map((id) => {
      const t = themes[id] ?? {}, def = d.themes[id];
      return [id, {
        auto: typeof t.auto === 'boolean' ? t.auto : def.auto,
        from: isMonthDay(t.from) ? t.from : def.from,
        to: isMonthDay(t.to) ? t.to : def.to,
        greeting: typeof t.greeting === 'string' ? t.greeting.trim().slice(0, 140) : def.greeting,
        effect: (SEASON_EFFECTS as readonly string[]).includes(t.effect as string) ? (t.effect as SeasonEffect) : def.effect,
        logo: typeof t.logo === 'boolean' ? t.logo : def.logo,
        scene: typeof t.scene === 'boolean' ? t.scene : def.scene,
      }];
    })) as Record<SeasonId, SeasonThemeSettings>,
  };
}

/** Velikonoční neděle (gregoriánský kalendář, anonymní algoritmus Meeus/Jones/Butcher). Vrací [měsíc 1–12, den]. */
export function easterSunday(year: number): [number, number] {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day];
}

const pad = (n: number) => String(n).padStart(2, '0');
const isoDay = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y, m - 1, d)); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; };

/** Velikonoční výzdoba: od Květné neděle (týden před Velikonocemi) do Velikonočního pondělí včetně. Vrací YYYY-MM-DD. */
export function easterWindow(year: number): { from: string; to: string } {
  const [m, d] = easterSunday(year);
  return { from: isoDay(year, m, d - 7), to: isoDay(year, m, d + 1) };
}

/** Dnešní datum v Praze (YYYY-MM-DD) – přepnutí tématu proběhne o půlnoci českého času, ne UTC. */
export function pragueDate(now: Date = new Date()): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/**
 * Konkrétní období tématu, do kterého spadá den `date` (YYYY-MM-DD), nebo null.
 * Období přes Nový rok (např. 27. 12. – 6. 1.) se počítá správně v prosinci i v lednu.
 */
export function seasonWindowFor(id: SeasonId, t: Pick<SeasonThemeSettings, 'from' | 'to'>, date: string): { from: string; to: string } | null {
  const year = Number(date.slice(0, 4));
  if (seasonDef(id)?.easter) {
    const w = easterWindow(year);
    return date >= w.from && date <= w.to ? w : null;
  }
  if (!isMonthDay(t.from) || !isMonthDay(t.to)) return null;
  const md = date.slice(5);
  if (t.from <= t.to) return md >= t.from && md <= t.to ? { from: `${year}-${t.from}`, to: `${year}-${t.to}` } : null;
  // přes Nový rok
  if (md >= t.from) return { from: `${year}-${t.from}`, to: `${year + 1}-${t.to}` };
  if (md <= t.to) return { from: `${year - 1}-${t.from}`, to: `${year}-${t.to}` };
  return null;
}

const dayCount = (w: { from: string; to: string }) => (Date.parse(w.to) - Date.parse(w.from)) / 86_400_000;

export interface ActiveSeason {
  id: SeasonId;
  /** auto = podle kalendáře, manual = ručně zapnuté, preview = náhled jen pro tento prohlížeč */
  source: 'auto' | 'manual' | 'preview';
  greeting: string;
  effect: SeasonEffect;
  effects: SeasonEffectScope;
  /** Ukázat sváteční logo */
  logo: boolean;
  /** Ukázat obrázek vpravo dole v patičce */
  scene: boolean;
  /** Do kdy téma běží (jen v automatickém režimu), YYYY-MM-DD */
  until?: string;
}

/**
 * Které sváteční téma se má právě ukázat. Náhled (`preview`, cookie z administrace) má přednost před vším.
 * V automatickém režimu vyhraje při překryvu kratší (konkrétnější) období – např. Velikonoce před delším jarem.
 */
export function activeSeason(rawConfig: unknown, now: Date = new Date(), preview?: string | null): ActiveSeason | null {
  const cfg = normalizeSeasonConfig(rawConfig);
  const pick = (id: SeasonId, source: ActiveSeason['source'], until?: string): ActiveSeason => {
    const t = cfg.themes[id];
    return { id, source, greeting: t.greeting, effect: t.effect, effects: cfg.effects, logo: t.logo, scene: t.scene, ...(until ? { until } : {}) };
  };
  if (preview && (SEASON_IDS as readonly string[]).includes(preview)) return pick(preview as SeasonId, 'preview');
  if (cfg.mode === 'manual') return pick(cfg.manual, 'manual');
  if (cfg.mode !== 'auto') return null;
  const date = pragueDate(now);
  const hits = SEASON_IDS.flatMap((id) => {
    const t = cfg.themes[id];
    if (!t.auto) return [];
    const w = seasonWindowFor(id, t, date);
    return w ? [{ id, w }] : [];
  }).sort((a, b) => dayCount(a.w) - dayCount(b.w));
  return hits[0] ? pick(hits[0].id, 'auto', hits[0].w.to) : null;
}

/** Nejbližší budoucí začátky témat v automatickém režimu (pro přehled v administraci). */
export function upcomingSeasons(rawConfig: unknown, now: Date = new Date()): { id: SeasonId; from: string; to: string }[] {
  const cfg = normalizeSeasonConfig(rawConfig);
  const today = pragueDate(now), year = Number(today.slice(0, 4));
  return SEASON_IDS.flatMap((id) => {
    const t = cfg.themes[id];
    if (!t.auto) return [];
    for (const y of [year - 1, year, year + 1]) {
      const w = seasonDef(id)?.easter ? easterWindow(y) : isMonthDay(t.from) && isMonthDay(t.to)
        ? { from: `${y}-${t.from}`, to: t.from <= t.to ? `${y}-${t.to}` : `${y + 1}-${t.to}` } : null;
      if (w && w.to >= today) return [{ id, ...w }];
    }
    return [];
  }).sort((a, b) => a.from.localeCompare(b.from));
}

/** „2026-12-24“ → „24. 12. 2026“ */
export function czDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d}. ${m}. ${y}`;
}
