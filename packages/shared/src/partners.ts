/**
 * Typy partnerských firem (autobazary, realitní kanceláře): přihláška s XML feedem, veřejný seznam firem
 * a tlačítka v kategoriích. Postup: docs/PRIHLASKA-PARTNERU.md
 */
export const PARTNER_KINDS = {
  AUTO: {
    label: 'Autobazar', plural: 'Autobazary', accusative: 'autobazar', category: 'auto-moto',
    applyPath: '/pridat-autobazar', listPath: '/autobazary', cta: 'Přidat autobazar',
    stock: 'vozy', stockOne: 'vůz', example: 'Autobazar Novák s.r.o.',
    promo: 'Prvních 10 autobazarů na 1 rok zdarma', promoShort: 'na 1 rok zdarma',
  },
  REALITY: {
    label: 'Realitní kancelář', plural: 'Realitní kanceláře', accusative: 'realitní kancelář', category: 'reality',
    applyPath: '/pridat-realitni-kancelar', listPath: '/realitni-kancelare', cta: 'Přidat realitní kancelář',
    stock: 'nemovitosti', stockOne: 'nemovitost', example: 'Reality Novák s.r.o.',
    promo: 'Prvních 10 realitních kanceláří – prémiový účet na 1 rok zdarma', promoShort: 'prémiový účet na 1 rok zdarma',
  },
} as const;

/**
 * Zaváděcí akce (Kos 30. 11. 2026, zkráceno na 1 rok 7. 12. 2026): prvních 10 schválených firem každého typu má účet na 1 rok zdarma
 * (realitní kanceláře prémiový účet). Při schválení se firmě zapíše User.partnerPromoUntil; po naplnění se akce na webu skryje.
 */
export const PARTNER_PROMO = { limit: 10, years: 1 } as const;

/** „1 rok / 2 roky / 5 let“ */
export function yearsCs(n: number): string {
  return n === 1 ? '1 rok' : n >= 2 && n <= 4 ? `${n} roky` : `${n} let`;
}

/** Do kdy platí akce firmě schválené v den `from` (o PARTNER_PROMO.years let později). */
export function partnerPromoUntil(from: Date): Date {
  const d = new Date(from);
  d.setFullYear(d.getFullYear() + PARTNER_PROMO.years);
  return d;
}

/** „zbývá 1 místo / 3 místa / 7 míst“ */
export function promoSpotsLeft(n: number): string {
  return n === 1 ? 'zbývá poslední místo' : n >= 2 && n <= 4 ? `zbývají ${n} místa` : `zbývá ${n} míst`;
}

export type PartnerKind = keyof typeof PARTNER_KINDS;
export const PARTNER_KIND_KEYS = Object.keys(PARTNER_KINDS) as PartnerKind[];
export const isPartnerKind = (v: unknown): v is PartnerKind => typeof v === 'string' && v in PARTNER_KINDS;

/** Typ partnera podle slugu hlavní kategorie (auto-moto → AUTO, reality → REALITY), jinak null. */
export function partnerKindForCategory(slug: string | null | undefined): PartnerKind | null {
  return PARTNER_KIND_KEYS.find((k) => PARTNER_KINDS[k].category === slug) ?? null;
}

/** Web firmy: doplní https:// a vrátí normalizovanou adresu, nebo null (neplatná / jiný protokol). */
export function normalizeWebsite(raw: string | null | undefined): string | null {
  const s = (raw ?? '').trim();
  if (!s) return null;
  const withProto = /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withProto);
    if (!['http:', 'https:'].includes(u.protocol) || !u.hostname.includes('.') || u.username || u.password) return null;
    return u.toString().replace(/\/$/, '');
  } catch { return null; }
}
