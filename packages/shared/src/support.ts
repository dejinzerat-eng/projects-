/**
 * Zákaznická podpora na webu (docs/PODPORA.md): témata dotazů a jednoduchý pomocník, který k napsané otázce
 * najde nejbližší rychlé odpovědi. Žádná placená AI – jen porovnání slov (bez diakritiky, s hrubým „kořenem“ slova).
 * Sdílí web (okno Podpora) i API (testy).
 */
import { normalize } from './locations';

export const SUPPORT_TOPICS = {
  ACCOUNT: 'Účet a přihlášení',
  LISTING: 'Můj inzerát',
  PAYMENT: 'Topování a platby',
  SCAM: 'Podvod nebo nevhodný inzerát',
  OTHER: 'Něco jiného',
} as const;
export type SupportTopic = keyof typeof SUPPORT_TOPICS;
export const SUPPORT_TOPIC_KEYS = Object.keys(SUPPORT_TOPICS) as SupportTopic[];

/**
 * Zprávu může začít i tým z administrace (docs/ZPRAVY-OD-ADMINISTRACE.md) – takové „vlákno“ má téma MESSAGE.
 * Uživatel si ho ve formuláři vybrat nemůže (není v SUPPORT_TOPIC_KEYS).
 */
export const TEAM_MESSAGE_TOPIC = 'MESSAGE';
/** Název tématu pro zobrazení (včetně zpráv od týmu). */
export const supportTopicLabel = (t: string) => (t === TEAM_MESSAGE_TOPIC ? 'Zpráva od DEJINZERAT.cz' : (SUPPORT_TOPICS as Record<string, string>)[t] ?? t);
/** Jak se uživateli podepisuje tým u zpráv, které začala administrace. */
export const TEAM_SENDER = 'Tým DEJINZERAT.cz';

/** Stav dotazu: čeká na nás / odpověděli jsme (čeká na uživatele) / uzavřeno. */
export const SUPPORT_STATUS = { OPEN: 'Čeká na odpověď', ANSWERED: 'Odpověděli jsme', CLOSED: 'Uzavřeno' } as const;
export type SupportStatus = keyof typeof SUPPORT_STATUS;
export const SUPPORT_STATUS_KEYS = Object.keys(SUPPORT_STATUS) as SupportStatus[];

/** Pozdrav pomocníka v okně Podpora. */
export const SUPPORT_GREETING = 'Dobrý den, čím Vám můžeme pomoci?';

export interface FaqLike { id: string; question: string; keywords?: string | null }

/** Slova, která o obsahu otázky nic neříkají. */
const STOP = new Set([
  'a', 'i', 'k', 'o', 's', 'v', 'z', 'na', 'do', 'se', 'si', 'je', 'to', 'ze', 'za', 'po', 'pro', 'jak', 'kde', 'kdy', 'co', 'proc', 'jsem', 'jste', 'mam', 'mate',
  'muzu', 'mohu', 'lze', 'jde', 'chci', 'bych', 'by', 'mi', 'me', 'muj', 'moje', 'mne', 'ten', 'ta', 'ty', 'tak', 'uz', 'jeste', 'ale', 'nebo', 'kdyz', 'dobry',
  'den', 'dekuji', 'dik', 'prosim', 'zdravim', 'ahoj', 'vas', 'vam', 'vase', 'nejak', 'nejde', 'neni', 'nemuzu', 'nevim', 'potrebuji', 'potrebuju', 'chtel', 'chtela',
  'svuj', 'sve', 'svoje', 'svou', 'svym', 'svych', 'nas', 'nase', 'tam', 'tady', 'neco', 'nic', 'vse', 'vsechno', 'jen', 'take', 'taky', 'jako', 'tento', 'tato', 'toto',
  'tyto', 'muze', 'muzete', 'byt', 'bude', 'jsou', 'mel', 'mela', 'dobre', 'ktery', 'ktera', 'ktere', 'nejaky', 'nejake', 'jeho', 'jej', 'mit', 'dat', 'udelat',
]);

/** Slova otázky bez diakritiky a výplňových slov. */
export function supportWords(s: string): string[] {
  return normalize(s).replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w.length >= 3 && !STOP.has(w));
}

/** Slova, která jsou skoro v každé otázce (inzerát, DEJINZERAT) – sama o sobě žádnou odpověď nevyberou. */
const GENERIC = new Set(['inzer', 'dejin']);

/** Hrubý kořen českého slova (inzerát / inzeráty / inzerátu → „inzer“), aby se shodovaly různé tvary. */
const stem = (w: string) => w.slice(0, w.length > 6 ? 5 : 4);

/**
 * Nejbližší rychlé odpovědi k napsané otázce (nejvýš `limit`, nejlepší první). Shoda s klíčovými slovy
 * odpovědi váží víc než shoda s textem otázky. Bez shody vrátí prázdný seznam → pomocník nabídne napsat člověku.
 */
export function matchFaq<T extends FaqLike>(query: string, faqs: readonly T[], limit = 3): T[] {
  return scoreFaq(query, faqs, limit).map((s) => s.faq);
}

/** Jako matchFaq, ale i se skóre (2 = shoda s klíčovým slovem) – okno podle něj pozná jistou odpověď. */
export function scoreFaq<T extends FaqLike>(query: string, faqs: readonly T[], limit = 3): { faq: T; score: number }[] {
  const q = [...new Set(supportWords(query).map(stem))];
  if (!q.length) return [];
  const scored = faqs.map((f, i) => {
    const question = new Set(supportWords(f.question).map(stem));
    const keywords = new Set(supportWords(f.keywords ?? '').map(stem));
    let score = 0;
    for (const w of q) score += (keywords.has(w) ? 2 : question.has(w) ? 1 : 0) * (GENERIC.has(w) ? 0.25 : 1);
    return { faq: f, i, score };
  });
  return scored.filter((s) => s.score >= 1).sort((a, b) => b.score - a.score || a.i - b.i).slice(0, limit).map(({ faq, score }) => ({ faq, score }));
}

/**
 * Akce, které pomocník umí rovnou udělat (docs/PODPORA.md, „Bezpečnost pomocníka“). Pevný seznam – správce ho
 * u rychlé odpovědi jen vybírá, nic nového nevymyslí. Každá akce jen zavolá stejné API, jako tlačítko na webu
 * (přihlášení, oprávnění, CSRF a limity platí beze změny), týká se jen účtu toho, kdo píše, a uživatel ji potvrzuje.
 */
export const SUPPORT_ACTIONS = {
  RESET_PASSWORD: { label: 'Poslat odkaz na nové heslo', needsLogin: false },
  RESEND_VERIFICATION: { label: 'Znovu poslat ověřovací e-mail', needsLogin: true },
  RENEW_LISTINGS: { label: 'Prodloužit moje inzeráty', needsLogin: true },
} as const;
export type SupportAction = keyof typeof SUPPORT_ACTIONS;
export const SUPPORT_ACTION_KEYS = Object.keys(SUPPORT_ACTIONS) as SupportAction[];
export const isSupportAction = (v: unknown): v is SupportAction => typeof v === 'string' && Object.prototype.hasOwnProperty.call(SUPPORT_ACTIONS, v);
