/**
 * Hotové důvody pro zamítnutí / smazání inzerátu v administraci (přání objednatele 2026-12-04).
 * Administrátor vybere důvod ze seznamu (text se vloží do pole „Důvod pro autora“ a jde upravit),
 * nebo napíše vlastní text. Když nevybere nic, platí obecný text z DEFAULT_REASON (apps/api admin-dto.ts).
 *
 * `text` dostane autor inzerátu v upozornění a uloží se k inzerátu (max. 500 znaků – hlídá test).
 * Texty vycházejí z Pravidel inzerování (/stranka/pravidla-inzerovani).
 */
export interface ModerationReason {
  /** Stabilní klíč (nemění se, i když se upraví text). */
  id: string;
  /** Krátký název v nabídce. */
  label: string;
  /** Text pro autora inzerátu. */
  text: string;
  /** Jen pro smazání (např. „Na žádost autora“); jinak pro zamítnutí i smazání. */
  only?: 'delete';
}

export const MODERATION_REASONS: readonly ModerationReason[] = [
  { id: 'spam', label: 'Spam nebo reklama', text: 'Inzerát je spam nebo slouží jen jako reklama (např. na jiný web, e-shop nebo službu).' },
  { id: 'duplicate', label: 'Duplicitní inzerát', text: 'Stejný inzerát už na portálu máte. Jeden inzerát = jedna nabídka – stejný inzerát nevkládejte opakovaně ani do více kategorií.' },
  { id: 'category', label: 'Špatná kategorie', text: 'Inzerát je ve špatné kategorii. Vložte ho prosím znovu do kategorie, která odpovídá nabízené věci nebo službě.' },
  { id: 'prohibited', label: 'Zakázané zboží nebo služba', text: 'Nabízené zboží nebo služba patří mezi zakázané podle Pravidel inzerování (např. zbraně a střelivo, drogy, léky na předpis, padělky, doklady).' },
  { id: 'price', label: 'Zavádějící nebo nereálná cena', text: 'Cena je zavádějící nebo nereálná. Uveďte prosím skutečnou cenu, nebo „dohodou“ – cena 1 Kč jako lákadlo není povolena.' },
  { id: 'photos', label: 'Chybějící nebo nevhodné fotky', text: 'Fotky chybí, nezobrazují nabízenou věc nebo jsou nevhodné. Přidejte prosím vlastní fotky skutečné věci.' },
  { id: 'contact', label: 'Kontakt nebo odkazy v textu či na fotkách', text: 'V textu nebo na fotkách jsou kontaktní údaje, odkazy nebo reklama na jiné servery. Kontakt patří jen do určených polí inzerátu.' },
  { id: 'description', label: 'Nepravdivý nebo nedostatečný popis', text: 'Název nebo popis neodpovídá nabízené věci, je nesrozumitelný nebo příliš stručný. Popište prosím pravdivě, co nabízíte.' },
  { id: 'multiple', label: 'Více nabídek v jednom inzerátu', text: 'Jeden inzerát smí nabízet jen jednu věc nebo službu. Další věci prosím vložte jako samostatné inzeráty.' },
  { id: 'offensive', label: 'Urážlivý, vulgární nebo diskriminační obsah', text: 'Inzerát obsahuje urážlivý, vulgární, diskriminační nebo jinak nevhodný obsah.' },
  { id: 'scam', label: 'Podezření na podvod', text: 'Inzerát vykazuje znaky podvodu (např. požadavek platby předem nebo nereálně výhodná nabídka).' },
  { id: 'copyright', label: 'Cizí fotky nebo texty (autorská práva)', text: 'Inzerát používá cizí fotky nebo texty bez svolení autora, což porušuje autorská práva.' },
  { id: 'adult', label: 'Erotika nebo obsah pro dospělé', text: 'Erotické služby, eskort a obsah pro dospělé nejsou na portálu povoleny.' },
  { id: 'animals', label: 'Zvířata v rozporu s pravidly', text: 'Inzerát zvířat porušuje pravidla (např. zvířata z množíren, mladší 8 týdnů nebo chráněné druhy bez dokladů).' },
  { id: 'job', label: 'Nevhodná nabídka práce nebo výdělku', text: 'Nabídka práce neuvádí skutečného zaměstnavatele, vyžaduje poplatek od uchazeče nebo slibuje rychlé zbohatnutí (pyramidové hry).' },
  { id: 'illegal', label: 'Porušení zákona (kradené věci apod.)', text: 'Inzerát porušuje právní předpisy (např. kradené věci nebo věci, k nimž nemáte vlastnické právo).' },
  { id: 'company', label: 'Firma bez názvu a IČO v profilu', text: 'Nabízíte zboží nebo služby v rámci podnikání, ale v profilu chybí název firmy a IČO. Doplňte je prosím v nastavení účtu a inzerát vložte znovu.' },
  { id: 'test', label: 'Testovací nebo prázdný inzerát', text: 'Inzerát vypadá jako testovací nebo nemá skutečný obsah.' },
  { id: 'outdated', label: 'Neaktuální inzerát (prodáno, skončilo)', text: 'Inzerát už není aktuální – věc je prodaná nebo nabídka skončila.', only: 'delete' },
  { id: 'owner-request', label: 'Na žádost autora', text: 'Inzerát byl odstraněn na vaši žádost.', only: 'delete' },
];

/** Důvody, které se nabídnou u dané akce (u zamítnutí bez těch „jen pro smazání“). */
export function moderationReasonsFor(action: 'reject' | 'delete'): ModerationReason[] {
  return MODERATION_REASONS.filter((r) => !r.only || r.only === action);
}

/**
 * Značky, podle kterých se v okně hotový důvod rovnou předvybere:
 * - interní značky automatické kontroly rizika (Listing.riskReasons) – texty v apps/api
 *   (listings/moderation.ts, listings/listings.service.ts, listings/price-anomaly.ts),
 * - důvody nahlášení od návštěvníků (apps/web components/report-button.tsx).
 * Klíče musí přesně odpovídat těm textům (hlídá test admin.spec.ts).
 */
export const REASON_HINTS: Readonly<Record<string, string>> = {
  'Možný zakázaný obsah': 'prohibited',
  'Znaky podvodného inzerátu': 'scam',
  'Mnoho odkazů': 'contact',
  'Podezřele nízká cena': 'price',
  'Shodný text s inzerátem jiného uživatele': 'copyright',
  'Fotka z inzerátu jiného uživatele': 'copyright',
  'Nadpis velkými písmeny': 'description',
  'Opakované znaky': 'description',
  'Podvod nebo podezřelý prodejce': 'scam',
  'Zakázané zboží': 'prohibited',
  'Nevhodný obsah': 'offensive',
  'Špatná kategorie': 'category',
  'Duplicitní inzerát': 'duplicate',
};

/** První hotový důvod odpovídající značkám (riziko / nahlášení), nebo undefined. */
export function reasonFromHints(hints: readonly (string | null | undefined)[], action: 'reject' | 'delete' = 'reject'): ModerationReason | undefined {
  const list = moderationReasonsFor(action);
  for (const h of hints) {
    const id = h ? REASON_HINTS[h.trim()] : undefined;
    const hit = id && list.find((x) => x.id === id);
    if (hit) return hit;
  }
  return undefined;
}
