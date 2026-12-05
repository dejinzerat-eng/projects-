/**
 * Vlastní měření návštěvnosti (docs/NAVSTEVNOST.md) – sdílené rozpoznávání zdrojů, zařízení a stránek.
 *
 * Nic z toho nepracuje s osobními údaji: z adresy, ze které návštěvník přišel, se použije jen doména
 * (google.com, facebook.com…), z prohlížeče jen druh zařízení a systém. Ukládají se pouze denní součty.
 */

/** Skupiny zdrojů („kanály“) – pořadí = pořadí v administraci. */
export const TRAFFIC_CHANNELS = {
  search: 'Vyhledávače',
  direct: 'Přímo (záložka, napsaná adresa)',
  social: 'Sociální sítě',
  referral: 'Odkazy z jiných webů',
  email: 'E-maily',
  ads: 'Placená reklama',
  ai: 'AI asistenti (ChatGPT…)',
  campaign: 'Ostatní kampaně (utm)',
} as const;
export type TrafficChannel = keyof typeof TRAFFIC_CHANNELS;

/** Známé domény → název zdroje a kanál. Kontroluje se doména i její „rodiče“ (l.facebook.com → facebook.com). */
const KNOWN: Record<string, [string, TrafficChannel]> = {
  'email.seznam.cz': ['Seznam E-mail', 'email'],
  'seznam.cz': ['Seznam', 'search'],
  'seznamzpravy.cz': ['Seznam Zprávy', 'referral'],
  'bing.com': ['Bing', 'search'],
  'duckduckgo.com': ['DuckDuckGo', 'search'],
  'yahoo.com': ['Yahoo', 'search'],
  'ecosia.org': ['Ecosia', 'search'],
  'yandex.ru': ['Yandex', 'search'],
  'yandex.com': ['Yandex', 'search'],
  'search.brave.com': ['Brave Search', 'search'],
  'centrum.cz': ['Centrum', 'search'],
  'mail.google.com': ['Gmail', 'email'],
  'outlook.live.com': ['Outlook', 'email'],
  'outlook.office.com': ['Outlook', 'email'],
  'mail.centrum.cz': ['Centrum E-mail', 'email'],
  'posta.centrum.cz': ['Centrum E-mail', 'email'],
  'facebook.com': ['Facebook', 'social'],
  'fb.com': ['Facebook', 'social'],
  'fb.me': ['Facebook', 'social'],
  'messenger.com': ['Messenger', 'social'],
  'instagram.com': ['Instagram', 'social'],
  'threads.net': ['Threads', 'social'],
  't.co': ['X (Twitter)', 'social'],
  'x.com': ['X (Twitter)', 'social'],
  'twitter.com': ['X (Twitter)', 'social'],
  'linkedin.com': ['LinkedIn', 'social'],
  'lnkd.in': ['LinkedIn', 'social'],
  'youtube.com': ['YouTube', 'social'],
  'tiktok.com': ['TikTok', 'social'],
  'pinterest.com': ['Pinterest', 'social'],
  'reddit.com': ['Reddit', 'social'],
  'whatsapp.com': ['WhatsApp', 'social'],
  'telegram.org': ['Telegram', 'social'],
  'chatgpt.com': ['ChatGPT', 'ai'],
  'chat.openai.com': ['ChatGPT', 'ai'],
  'perplexity.ai': ['Perplexity', 'ai'],
  'gemini.google.com': ['Gemini', 'ai'],
  'claude.ai': ['Claude', 'ai'],
  'copilot.microsoft.com': ['Copilot', 'ai'],
};

/** Aplikace v Androidu posílají místo adresy „android-app://balíček“. */
const ANDROID_APPS: Record<string, [string, TrafficChannel]> = {
  'com.google.android.gm': ['Gmail', 'email'],
  'com.google.android.googlequicksearchbox': ['Google', 'search'],
  'com.google.android.youtube': ['YouTube', 'social'],
  'com.facebook.katana': ['Facebook', 'social'],
  'com.facebook.orca': ['Messenger', 'social'],
  'com.instagram.android': ['Instagram', 'social'],
  'com.whatsapp': ['WhatsApp', 'social'],
  'cz.seznam.email': ['Seznam E-mail', 'email'],
  'cz.seznam.sbrowser': ['Seznam', 'search'],
};

/** Názvy zdrojů z utm_source (malými písmeny) → hezký název a kanál. */
const UTM_SOURCES: Record<string, [string, TrafficChannel]> = {
  google: ['Google', 'search'], seznam: ['Seznam', 'search'], sklik: ['Seznam', 'ads'], bing: ['Bing', 'search'],
  facebook: ['Facebook', 'social'], fb: ['Facebook', 'social'], instagram: ['Instagram', 'social'], ig: ['Instagram', 'social'],
  tiktok: ['TikTok', 'social'], youtube: ['YouTube', 'social'], linkedin: ['LinkedIn', 'social'], x: ['X (Twitter)', 'social'], twitter: ['X (Twitter)', 'social'],
  whatsapp: ['WhatsApp', 'social'], messenger: ['Messenger', 'social'],
  newsletter: ['Newsletter', 'email'], email: ['E-mail', 'email'], chatgpt: ['ChatGPT', 'ai'], 'chatgpt.com': ['ChatGPT', 'ai'],
};

const PAID_MEDIUM = /^(cpc|ppc|paid|paidsocial|paid_social|paid-social|display|banner|cpm|ads?)$/;

/** Doména bez www a s malými písmeny; neplatná → ''. */
export function hostOf(value: string | null | undefined): string {
  if (!value) return '';
  const v = value.trim().toLowerCase();
  if (v.startsWith('android-app://')) return v.slice(0, 120);
  try {
    const u = new URL(v.includes('://') ? v : `https://${v}`);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.hostname.replace(/^www\./, '').replace(/\.$/, '').slice(0, 100);
  } catch { return ''; }
}

function known(host: string): [string, TrafficChannel] | null {
  if (host.startsWith('android-app://')) {
    const pkg = host.slice('android-app://'.length).split('/')[0];
    return ANDROID_APPS[pkg] ?? null;
  }
  // Google má desítky domén (google.cz, google.com, google.co.uk…) a vyhledávání i v adresách typu www.google.cz/url
  if (/(^|\.)google\.[a-z.]{2,8}$/.test(host) && !host.startsWith('mail.') && !host.startsWith('gemini.')) return ['Google', 'search'];
  for (let h = host; h.includes('.'); h = h.slice(h.indexOf('.') + 1)) {
    const hit = KNOWN[h];
    if (hit) return hit;
  }
  return null;
}

export interface TrafficSourceInput {
  /** Doména předchozí stránky (document.referrer) – jen u první stránky návštěvy, jinak prázdné */
  referrer?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  /** Adresa obsahuje gclid / fbclid (proklik z reklamy Google / Facebooku) */
  gclid?: boolean;
  fbclid?: boolean;
}
export interface TrafficSource { channel: TrafficChannel; source: string; referrer: string }

/** Odkud návštěvník přišel: kanál (Vyhledávače, Sociální sítě…), zdroj (Google, Facebook, cizí doména) a doména odkazu. */
export function classifySource(i: TrafficSourceInput): TrafficSource {
  const referrer = hostOf(i.referrer);
  const ref = referrer ? known(referrer) : null;
  const utm = (i.utmSource ?? '').trim().toLowerCase().slice(0, 60);
  const medium = (i.utmMedium ?? '').trim().toLowerCase().slice(0, 40);

  if (i.gclid) return { channel: 'ads', source: 'Google Ads', referrer };
  if (utm) {
    const u = UTM_SOURCES[utm] ?? (known(hostOf(utm))) ?? null;
    const source = u?.[0] ?? utm;
    let channel: TrafficChannel = u?.[1] ?? 'campaign';
    if (PAID_MEDIUM.test(medium)) channel = 'ads';
    else if (medium === 'email' || medium === 'newsletter' || medium === 'e-mail') channel = 'email';
    else if (medium === 'social' || medium === 'social-network' || medium === 'socialni-site') channel = u?.[1] === 'ads' ? 'ads' : 'social';
    else if (!u && ref) channel = ref[1];
    return { channel, source, referrer };
  }
  if (i.fbclid && (!ref || ref[1] === 'social')) return { channel: 'social', source: ref?.[0] ?? 'Facebook', referrer };
  if (!referrer) return { channel: 'direct', source: 'Přímo', referrer: '' };
  if (ref) return { channel: ref[1], source: ref[0], referrer };
  if (referrer.startsWith('android-app://')) return { channel: 'referral', source: 'Aplikace v telefonu', referrer };
  return { channel: 'referral', source: referrer, referrer };
}

export const TRAFFIC_DEVICES = { mobile: 'Mobil', tablet: 'Tablet', desktop: 'Počítač' } as const;
export type TrafficDevice = keyof typeof TRAFFIC_DEVICES;

/** Roboti (vyhledávače, kontrolní služby, automatické prohlížeče) se nepočítají. */
const BOT_UA = /bot|crawl|spider|slurp|preview|fetch|monitor|lighthouse|pagespeed|headless|phantom|puppeteer|playwright|selenium|curl|wget|python|httpclient|java\/|go-http|axios|node-fetch|ahrefs|semrush|seznambot|facebookexternalhit|embedly|quora link|bitlybot|whatsapp\/|telegrambot|discordbot|skypeuripreview|vercel/i;
export const isBotUserAgent = (ua: string | null | undefined) => !ua || ua.length < 20 || BOT_UA.test(ua);

export function deviceOf(ua: string, touch = false): TrafficDevice {
  if (/ipad|tablet|kindle|silk|playbook|(android(?!.*mobile))/i.test(ua)) return 'tablet';
  if (/mobi|iphone|ipod|android|windows phone|blackberry|opera mini/i.test(ua)) return 'mobile';
  // iPad s iPadOS se hlásí jako Mac – pozná se podle dotykové obrazovky (Mac ji nemá)
  if (touch && /macintosh/i.test(ua)) return 'tablet';
  return 'desktop';
}

export function osOf(ua: string, touch = false): string {
  if (/iphone|ipad|ipod/i.test(ua) || (touch && /macintosh/i.test(ua))) return 'iOS / iPadOS';
  if (/android/i.test(ua)) return 'Android';
  if (/windows/i.test(ua)) return 'Windows';
  if (/cros/i.test(ua)) return 'ChromeOS';
  if (/mac os x|macintosh/i.test(ua)) return 'macOS';
  if (/linux/i.test(ua)) return 'Linux';
  return 'Jiný';
}

export function browserOf(ua: string): string {
  if (/seznambrowser|sznprohlizec/i.test(ua)) return 'Seznam prohlížeč';
  if (/edg(e|a|ios)?\//i.test(ua)) return 'Edge';
  if (/opr\/|opera/i.test(ua)) return 'Opera';
  if (/samsungbrowser/i.test(ua)) return 'Samsung Internet';
  if (/firefox|fxios/i.test(ua)) return 'Firefox';
  if (/chrome|crios/i.test(ua)) return 'Chrome';
  if (/safari/i.test(ua)) return 'Safari';
  return 'Jiný';
}

/** Kraje ČR podle kódu ISO 3166-2 (Vercel posílá v hlavičce x-vercel-ip-country-region jen číslo za „CZ-“). */
export const CZ_REGIONS: Record<string, string> = {
  '10': 'Praha', '20': 'Středočeský', '31': 'Jihočeský', '32': 'Plzeňský', '41': 'Karlovarský', '42': 'Ústecký',
  '51': 'Liberecký', '52': 'Královéhradecký', '53': 'Pardubický', '63': 'Vysočina', '64': 'Jihomoravský',
  '71': 'Olomoucký', '72': 'Zlínský', '80': 'Moravskoslezský',
};
const COUNTRIES: Record<string, string> = {
  SK: 'Slovensko', DE: 'Německo', AT: 'Rakousko', PL: 'Polsko', HU: 'Maďarsko', UA: 'Ukrajina', GB: 'Velká Británie', US: 'USA',
  NL: 'Nizozemsko', FR: 'Francie', IT: 'Itálie', ES: 'Španělsko', IE: 'Irsko', BE: 'Belgie', CH: 'Švýcarsko', RU: 'Rusko', VN: 'Vietnam',
};

/** Klíč oblasti pro uložení: „CZ-64“ (kraj), „CZ“ (Česko bez kraje), „SK“ (jiná země), '' (neznámo). */
export function regionKey(country?: string | null, region?: string | null): string {
  const c = (country ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return '';
  const r = (region ?? '').trim().toUpperCase().replace(/^CZ-/, '');
  return c === 'CZ' && CZ_REGIONS[r] ? `CZ-${r}` : c;
}
/** Čitelný název oblasti pro administraci. */
export function regionLabel(key: string): string {
  if (!key) return 'Nezjištěno';
  if (key.startsWith('CZ-')) return `${CZ_REGIONS[key.slice(3)] ?? key} kraj`.replace('Praha kraj', 'Praha').replace('Vysočina kraj', 'Kraj Vysočina');
  if (key === 'CZ') return 'Česko (kraj nezjištěn)';
  return COUNTRIES[key] ? `${COUNTRIES[key]} (zahraničí)` : `${key} (zahraničí)`;
}

/** Části webu pro přehled „Co si prohlížejí“. */
export const TRAFFIC_SECTIONS = {
  home: 'Úvodní stránka',
  listing: 'Detail inzerátu',
  category: 'Kategorie',
  search: 'Hledání',
  add: 'Vložení inzerátu',
  seller: 'Profily prodejců a firem',
  account: 'Přihlášení a registrace',
  info: 'Informační stránky',
  other: 'Ostatní',
} as const;
export type TrafficSection = keyof typeof TRAFFIC_SECTIONS;

const SECTION_ROOTS: Record<string, TrafficSection> = {
  hledat: 'search', lokalita: 'search', pridat: 'add', uzivatel: 'seller', autobazary: 'seller', 'realitni-kancelare': 'seller',
  'pridat-autobazar': 'seller', 'pridat-realitni-kancelar': 'seller', prihlaseni: 'account', registrace: 'account', 'zapomenute-heslo': 'account',
  stranka: 'info', cenik: 'info', podpora: 'info', 'nahlasit-obsah': 'info', namitka: 'info', inzerat: 'listing', kategorie: 'category', porovnani: 'other',
};

/**
 * Cesta stránky pro uložení: bez parametrů a #, bez koncového lomítka, jen bezpečné znaky, nejvýš 150 znaků.
 * Podivné adresy (roboti zkoušející /wp-admin.php?…) spadnou do jedné položky, aby nenafukovaly tabulku.
 */
export function normalizePath(path: string | null | undefined): string {
  let p = (path ?? '').split(/[?#]/)[0].trim();
  try { p = decodeURI(p); } catch { /* necháme */ }
  p = p.toLowerCase().replace(/\/{2,}/g, '/');
  if (!p.startsWith('/')) p = `/${p}`;
  if (p.length > 1) p = p.replace(/\/+$/, '');
  if (p.length > 150 || !/^\/[a-z0-9\-/._~]*$/.test(p) || /\.(php|asp|aspx|env|git|sql|bak|xml|txt|json|js|css|ico|png|jpe?g|gif|webp|svg)$/.test(p) || p.split('/').length > 5) return '(jiná adresa)';
  return p;
}

/** Do které části webu stránka patří. Adresa inzerátu = /kategorie[/podkategorie]/nazev-CISLO (docs/ADRESY-INZERATU.md). */
export function sectionOf(path: string): TrafficSection {
  if (path === '/') return 'home';
  if (path === '(jiná adresa)') return 'other';
  const parts = path.split('/').filter(Boolean);
  const root = SECTION_ROOTS[parts[0]];
  if (root) return root;
  if ((parts.length === 2 || parts.length === 3) && /(^|-)\d{1,10}$/.test(parts.at(-1)!)) return 'listing';
  if (parts.length <= 2) return 'category';
  return 'other';
}

/** Stránky, které se neměří (stejné jako u Ahrefsu): administrace, účet, zprávy a stránky s tajným odkazem z e-mailu. */
const PRIVATE_PREFIXES = ['/admin', '/muj-ucet', '/zpravy', '/obnova-hesla', '/overeni-emailu', '/potvrzeni-inzeratu', '/odhlaseni-novinek', '/podpora/'];
export function isTrackedTrafficPath(pathname: string): boolean {
  const p = pathname.toLowerCase();
  return !PRIVATE_PREFIXES.some((x) => (x.endsWith('/') ? p.startsWith(x) : p === x || p.startsWith(`${x}/`)));
}

/** Dimenze uložené v tabulce TrafficDay. */
export const TRAFFIC_DIMS = ['all', 'channel', 'source', 'referrer', 'campaign', 'landing', 'page', 'section', 'device', 'os', 'browser', 'region'] as const;
export type TrafficDim = (typeof TRAFFIC_DIMS)[number];
