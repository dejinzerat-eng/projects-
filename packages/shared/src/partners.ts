/**
 * Typy partnerských firem (autobazary, realitní kanceláře): přihláška s XML feedem, veřejný seznam firem
 * a tlačítka v kategoriích. Postup: docs/PRIHLASKA-PARTNERU.md
 */
export const PARTNER_KINDS = {
  AUTO: {
    label: 'Autobazar', plural: 'Autobazary', accusative: 'autobazar', category: 'auto-moto',
    applyPath: '/pridat-autobazar', listPath: '/autobazary', cta: 'Přidat autobazar',
    stock: 'vozy', stockOne: 'vůz', example: 'Autobazar Novák s.r.o.',
  },
  REALITY: {
    label: 'Realitní kancelář', plural: 'Realitní kanceláře', accusative: 'realitní kancelář', category: 'reality',
    applyPath: '/pridat-realitni-kancelar', listPath: '/realitni-kancelare', cta: 'Přidat realitní kancelář',
    stock: 'nemovitosti', stockOne: 'nemovitost', example: 'Reality Novák s.r.o.',
  },
} as const;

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
