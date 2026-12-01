import type { Prisma } from '@prisma/client';
import { escapeHtml } from '../auth/html';

/**
 * Hromadné e-maily z administrace – čistá logika (bez databáze), aby šla otestovat. docs/HROMADNE-EMAILY.md
 *
 * Dva druhy e-mailů:
 * - NEWS (Novinky a nabídky) = obchodní sdělení podle zákona 480/2004 Sb. Smí odejít jen lidem, kteří s tím souhlasili
 *   (User.newsletter = true), musí být označené jako obchodní sdělení a mít odkaz na odhlášení.
 * - SERVICE (Důležité oznámení) = provozní informace k účtu (změna podmínek, bezpečnost, výpadek). Není to reklama,
 *   proto jde všem uživatelům bez ohledu na odběr novinek. Nesmí obsahovat reklamu.
 */
export const BULK_KINDS = ['NEWS', 'SERVICE'] as const;
export type BulkKind = (typeof BULK_KINDS)[number];

export const AUDIENCE_GROUPS = ['all', 'sellers', 'business', 'new'] as const;
export type AudienceGroup = (typeof AUDIENCE_GROUPS)[number];
export interface Audience { group: AudienceGroup; days?: number }

/**
 * Novinky jen se souhlasem (opt-in). Rozhodnutí provozovatele – docs/HROMADNE-EMAILY.md.
 * false = novinky dostanou i ti, kdo se zatím nerozhodli (null), jen ne odhlášení (zákaznická výjimka § 7 odst. 3).
 */
export const NEWS_REQUIRES_OPT_IN = true;

/** Kolik e-mailů jde do Resendu v jednom požadavku (batch API dovoluje max. 100). */
export const BATCH_SIZE = 50;

export const KIND_LABEL: Record<BulkKind, string> = { NEWS: 'Novinky a nabídky', SERVICE: 'Důležité oznámení' };

export function audienceLabel(a: Audience): string {
  switch (a.group) {
    case 'sellers': return 'Prodejci s aktivním inzerátem';
    case 'business': return 'Firmy';
    case 'new': return `Registrovaní za posledních ${a.days ?? 30} dní`;
    default: return 'Všichni uživatelé';
  }
}

/** Inzeráty, které se počítají jako „aktivní prodejce“. */
const SELLER_STATUSES = ['ACTIVE', 'RESERVED', 'PENDING'] as const;

/** Výběr skupiny (bez pravidel o souhlasu a ověření). */
export function groupWhere(a: Audience, now = new Date()): Prisma.UserWhereInput {
  switch (a.group) {
    case 'sellers': return { listings: { some: { status: { in: [...SELLER_STATUSES] } } } };
    case 'business': return { isBusiness: true };
    case 'new': return { createdAt: { gte: new Date(now.getTime() - Math.max(1, a.days ?? 30) * 86_400_000) } };
    default: return {};
  }
}

/** Kdo e-mail vůbec může dostat: ověřený skutečný e-mail a nezablokovaný účet (smazané účty mají adresu *.invalid). */
export const REACHABLE: Prisma.UserWhereInput = {
  status: { not: 'BLOCKED' },
  emailVerifiedAt: { not: null },
  NOT: { email: { endsWith: '.invalid' } },
};

/**
 * Souhlas s novinkami podle NEWS_REQUIRES_OPT_IN. Pozor: v SQL `NOT (newsletter = false)` vynechá i NULL,
 * proto se nerozhodnutí (null) vždy uvádějí výslovně.
 */
export function consentWhere(optIn = NEWS_REQUIRES_OPT_IN): Prisma.UserWhereInput {
  return optIn ? { newsletter: true } : { OR: [{ newsletter: true }, { newsletter: null }] };
}
/** Opak consentWhere: kdo novinky nedostane kvůli souhlasu (nerozhodnutí při opt-in a odhlášení). */
export function noConsentWhere(optIn = NEWS_REQUIRES_OPT_IN): Prisma.UserWhereInput {
  return optIn ? { OR: [{ newsletter: false }, { newsletter: null }] } : { newsletter: false };
}

/** Konečný výběr příjemců. */
export function recipientsWhere(kind: BulkKind, a: Audience, now = new Date(), optIn = NEWS_REQUIRES_OPT_IN): Prisma.UserWhereInput {
  return { AND: [groupWhere(a, now), REACHABLE, ...(kind === 'NEWS' ? [consentWhere(optIn)] : [])] };
}

/** Smí tento uživatel e-mail dostat i v okamžiku odeslání? (mezitím se mohl odhlásit nebo být zablokován) */
export function stillEligible(kind: BulkKind, u: { status: string; email: string; emailVerifiedAt: Date | null; newsletter: boolean | null }, optIn = NEWS_REQUIRES_OPT_IN): string | null {
  if (u.status === 'BLOCKED') return 'Účet je zablokovaný';
  if (!u.emailVerifiedAt || u.email.endsWith('.invalid')) return 'E-mail není ověřený';
  if (kind === 'NEWS' && (optIn ? u.newsletter !== true : u.newsletter === false)) return 'Odhlásil(a) se z novinek';
  return null;
}

const URL_RE = /\bhttps?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/g;

/**
 * Text z administrace → HTML: prázdný řádek = nový odstavec, Enter = nový řádek, **tučně**,
 * adresy https://… jako klikací odkazy. Vše ostatní se escapuje (žádné vlastní HTML).
 */
export function textToHtml(text: string): string {
  return text.replace(/\r\n?/g, '\n').trim().split(/\n{2,}/).filter((p) => p.trim()).map((p) => {
    // adresy se hledají v původním textu (před escapováním), zbytek se escapuje po kouscích
    const raw = p.trim();
    let h = '';
    let last = 0;
    for (const m of raw.matchAll(URL_RE)) {
      h += escapeHtml(raw.slice(last, m.index));
      const u = escapeHtml(m[0]);
      h += `<a href="${u}" style="color:#087050">${u}</a>`;
      last = m.index + m[0].length;
    }
    h += escapeHtml(raw.slice(last));
    h = h.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
    return `<p style="margin:0 0 14px">${h.replace(/\n/g, '<br>')}</p>`;
  }).join('');
}

/** Odkaz na tlačítku musí být https:// (nebo http na vývoji) – žádné javascript: apod. */
export function safeButtonUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try { const u = new URL(url.trim()); return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null; } catch { return null; }
}

export interface BulkDraft { kind: BulkKind; subject: string; body: string; buttonLabel?: string | null; buttonUrl?: string | null }
export interface Operator { name: string; ico: string; address: string }

/**
 * Obsah e-mailu (bez rámečku s logem – ten přidá MailerService). `unsubscribeUrl` jen u novinek.
 * Patička vysvětlí, proč e-mail chodí, a u novinek ho označí jako obchodní sdělení s odkazem na odhlášení.
 */
export function bulkEmailHtml(d: BulkDraft, o: { origin: string; unsubscribeUrl: string; operator: Operator }): string {
  const btnStyle = 'display:inline-block;background:#0e9f6e;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:8px';
  const url = safeButtonUrl(d.buttonUrl);
  const button = url && d.buttonLabel?.trim() ? `<p style="margin:22px 0"><a href="${escapeHtml(url)}" style="${btnStyle}">${escapeHtml(d.buttonLabel.trim())}</a></p>` : '';
  const small = 'margin:22px 0 0;padding-top:14px;border-top:1px solid #e4e7eb;font-size:12px;line-height:1.5;color:#667085';
  const who = `${escapeHtml(o.operator.name)}, IČO ${escapeHtml(o.operator.ico)}, ${escapeHtml(o.operator.address)}`;
  const footer = d.kind === 'NEWS'
    ? `<p style="${small}">Toto je obchodní sdělení. Dostáváte ho, protože jste si na DEJINZERAT.cz zapnuli zasílání novinek a nabídek. ` +
      `Odhlásit se můžete jedním kliknutím: <a href="${o.unsubscribeUrl}" style="color:#667085">Odhlásit z novinek</a>, nebo kdykoli v <a href="${o.origin}/muj-ucet/nastaveni#emaily" style="color:#667085">Nastavení účtu</a>.<br>Odesílatel: ${who}.</p>`
    : `<p style="${small}">Toto je důležité provozní oznámení k vašemu účtu na DEJINZERAT.cz. Posíláme ho všem uživatelům, i těm, kdo nemají zapnuté novinky. ` +
      `Neobsahuje reklamu.<br>Odesílatel: ${who}.</p>`;
  return textToHtml(d.body) + button + footer;
}

/** Ukázka pro administrátora (náhled a zkušební e-mail): nahoře žlutá poznámka, odkaz na odhlášení nic nedělá. */
export function bulkEmailSampleHtml(d: BulkDraft, o: { origin: string; operator: Operator }): string {
  const note = '<p style="margin:0 0 18px;padding:10px 12px;background:#fff7e0;border:1px solid #f0d58a;border-radius:8px;font-size:13px;color:#5c4400">' +
    '<b>Zkušební e-mail.</b> Takhle e-mail uvidí příjemci. Tato žlutá poznámka v nich nebude a odkaz na odhlášení dostane každý svůj.</p>';
  return note + bulkEmailHtml(d, { ...o, unsubscribeUrl: `${o.origin}/odhlaseni-novinek?t=ZKOUSKA` });
}

/** Hlavičky pro odhlášení jedním kliknutím (Gmail, Seznam, Apple Mail) – jen u novinek. RFC 8058. */
export function unsubscribeHeaders(apiUnsubscribeUrl: string): Record<string, string> {
  return { 'List-Unsubscribe': `<${apiUnsubscribeUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
}
