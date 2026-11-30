/**
 * Přihlášky autobazarů a realitních kanceláří (veřejný formulář /pridat-autobazar, /pridat-realitni-kancelar):
 * validace, číslo žádosti a texty e-mailů. Bez závislosti na databázi → testy v partner-apply.spec.ts.
 * Postup a pravidla: docs/PRIHLASKA-PARTNERU.md
 */
import { randomInt } from 'crypto';
import { isValidIco, normalizeIco, normalizeWebsite, PARTNER_KIND_KEYS, PARTNER_KINDS, type PartnerKind } from '@dej/shared';
import { z } from 'zod';
import { escapeHtml as esc } from '../auth/html';
import { cleanEmail, normalizePhone } from '../legacy/legacy-map';

const KIND = z.enum(PARTNER_KIND_KEYS as [PartnerKind, ...PartnerKind[]], { message: 'Vyberte typ firmy.' });
const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

export const ApplyDto = z.object({
  kind: KIND,
  companyName: z.string().trim().min(2, 'Zadejte název firmy.').max(120, 'Název firmy je příliš dlouhý.'),
  companyId: z.string().trim().max(20).transform((v, ctx) => {
    const ico = normalizeIco(v);
    if (!ico) ctx.addIssue({ code: 'custom', message: 'Zadejte IČO firmy.' });
    else if (!isValidIco(ico)) ctx.addIssue({ code: 'custom', message: 'Neplatné IČO – zkontrolujte prosím číslice.' });
    return ico ?? '';
  }),
  contactName: z.string().trim().min(2, 'Zadejte jméno kontaktní osoby.').max(80),
  email: z.string().trim().max(254).transform((v, ctx) => {
    const e = cleanEmail(v);
    if (!e) ctx.addIssue({ code: 'custom', message: 'Zadejte platný e-mail.' });
    return e ?? '';
  }),
  phone: z.string().trim().max(30).transform((v, ctx) => {
    const p = normalizePhone(v);
    if (!p) ctx.addIssue({ code: 'custom', message: 'Zadejte telefon (9 číslic, případně s +420).' });
    return p ?? '';
  }),
  /** „Neukazovat telefon“ – telefon pak slouží jen pro domluvu se správcem, zákazníci ho neuvidí */
  hidePhone: z.boolean().default(false),
  website: z.string().trim().max(300).optional().transform((v, ctx) => {
    if (!v) return null;
    const w = normalizeWebsite(v);
    if (!w) ctx.addIssue({ code: 'custom', message: 'Adresa webu není platná (např. www.vasefirma.cz).' });
    return w;
  }),
  feedUrl: z.string().trim().max(2000).optional().transform((v) => v || null),
  noFeed: z.boolean().default(false),
  city: opt(80),
  listingCount: z.number().int().min(0).max(100_000).nullable().optional().transform((v) => v ?? null),
  note: opt(2000),
  consent: z.literal(true, { message: 'Pro odeslání je potřeba souhlas s podmínkami.' }),
  captcha: z.string().max(4000).optional(),
  /** Past na roboty: skryté pole, které člověk nevyplní */
  fax: z.string().max(200).optional(),
}).superRefine((d, ctx) => {
  if (d.noFeed) return;
  if (!d.feedUrl) ctx.addIssue({ code: 'custom', path: ['feedUrl'], message: 'Vložte odkaz na XML feed, nebo zaškrtněte „XML feed zatím nemám“.' });
  else if (!/^https?:\/\/[^\s/]+\.[^\s]+/i.test(d.feedUrl)) ctx.addIssue({ code: 'custom', path: ['feedUrl'], message: 'Odkaz na feed musí začínat https:// nebo http://.' });
});
export type ApplyInput = z.infer<typeof ApplyDto>;

/** Data přihlášky k uložení (bez CAPTCHA a pasti); bez feedu se odkaz neukládá. */
export function applicationData(d: ApplyInput, now = new Date()) {
  return {
    kind: d.kind, companyName: d.companyName, companyId: d.companyId, contactName: d.contactName, email: d.email, phone: d.phone, showPhone: !d.hidePhone,
    website: d.website, feedUrl: d.noFeed ? null : d.feedUrl, noFeed: d.noFeed, city: d.city, listingCount: d.listingCount, note: d.note, consentAt: now,
  };
}

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
/** Číslo žádosti, např. „SP-2026-7K3M9Q“ (bez snadno zaměnitelných znaků 0/O, 1/I/L). */
export function makeApplicationRef(now = new Date(), rnd: (max: number) => number = randomInt) {
  let code = '';
  for (let i = 0; i < 6; i++) code += ALPHABET[rnd(ALPHABET.length)];
  return `SP-${now.getFullYear()}-${code}`;
}

export const STATUS_KEYS = ['NEW', 'APPROVED', 'REJECTED'] as const;
export type ApplicationStatus = (typeof STATUS_KEYS)[number];

interface MailApp { ref: string; kind: string; companyName: string; companyId: string; contactName: string; email: string; phone: string; showPhone?: boolean; website: string | null; feedUrl: string | null; noFeed: boolean; city: string | null; listingCount: number | null; note: string | null }
const kindLabel = (k: string) => (PARTNER_KINDS as Record<string, { label: string }>)[k]?.label ?? k;
const link = (u: string) => `<a href="${esc(u)}">${esc(u)}</a>`;

/** Potvrzení firmě, že přihlášku máme. */
export function applicantMail(a: MailApp, updated: boolean) {
  const subject = `Přihláška ${a.ref} přijata – DEJINZERAT.cz`;
  const html = `<p>Dobrý den, ${esc(a.contactName)},</p>`
    + `<p>${updated ? 'vaši přihlášku jsme aktualizovali' : 'děkujeme, přihlášku jsme přijali'} pod číslem <b>${esc(a.ref)}</b> (${esc(kindLabel(a.kind))} ${esc(a.companyName)}, IČO ${esc(a.companyId)}).</p>`
    + (a.noFeed
      ? '<p>Uvedli jste, že XML feed zatím nemáte. Ozveme se vám a domluvíme, jak nabídky přenést – většina autobazarových a realitních programů export umí.</p>'
      : `<p>Feed ${link(a.feedUrl!)} zkontrolujeme, a jakmile přihlášku schválíme, pošleme vám e-mail s přístupem k firemnímu účtu. Nabídky se potom načítají automaticky každý den.</p>`)
    + '<p>Zveřejnění je zdarma a spolupráci můžete kdykoli ukončit odpovědí na tento e-mail.</p><p style="color:#667085;font-size:13px">Tým DEJINZERAT.cz</p>';
  return { subject, html };
}

/** Upozornění pro správce, že čeká nová přihláška. */
export function adminMail(a: MailApp, adminUrl: string, updated: boolean) {
  const rows: [string, string][] = [
    ['Typ', kindLabel(a.kind)], ['Firma', `${esc(a.companyName)} (IČO ${esc(a.companyId)})`], ['Kontakt', `${esc(a.contactName)}, ${esc(a.email)}, ${esc(a.phone)}`],
    ['Telefon na webu', a.showPhone === false ? 'neukazovat (jen pro domluvu)' : 'ukazovat zákazníkům'],
    ['Web', a.website ? link(a.website) : '–'], ['XML feed', a.noFeed ? 'zatím nemá – ozvat se' : link(a.feedUrl!)], ['Místo', a.city ? esc(a.city) : '–'],
    ['Počet nabídek', a.listingCount != null ? String(a.listingCount) : '–'], ['Poznámka', a.note ? esc(a.note).replace(/\n/g, '<br>') : '–'],
  ];
  return {
    subject: `${updated ? 'Aktualizovaná' : 'Nová'} přihláška: ${a.companyName} (${kindLabel(a.kind)}) – DEJINZERAT.cz`,
    html: `<p>${updated ? 'Firma znovu odeslala přihlášku' : 'Přišla nová přihláška'} <b>${esc(a.ref)}</b>:</p>`
      + `<table cellpadding="4" style="font-size:14px">${rows.map(([k, v]) => `<tr><td style="color:#667085;vertical-align:top">${k}</td><td>${v}</td></tr>`).join('')}</table>`
      + `<p><a href="${esc(adminUrl)}">Otevřít v administraci › Partneři</a></p>`,
  };
}

/** Zamítnutí (jen když ho správce chce firmě poslat). */
export function rejectedMail(a: Pick<MailApp, 'ref' | 'contactName' | 'companyName'>, reason: string | null) {
  return {
    subject: `Přihláška ${a.ref} – DEJINZERAT.cz`,
    html: `<p>Dobrý den, ${esc(a.contactName)},</p><p>děkujeme za zájem o zveřejnění nabídek firmy ${esc(a.companyName)}. Přihlášku <b>${esc(a.ref)}</b> teď bohužel nemůžeme přijmout.</p>`
      + (reason ? `<p><b>Důvod:</b> ${esc(reason)}</p>` : '')
      + '<p>Pokud máte dotaz nebo jste mezitím věci upravili, stačí odpovědět na tento e-mail.</p><p style="color:#667085;font-size:13px">Tým DEJINZERAT.cz</p>',
  };
}
