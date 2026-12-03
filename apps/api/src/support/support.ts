/**
 * Zákaznická podpora na webu (okno „Podpora“, docs/PODPORA.md): validace, čísla dotazů, klíče do odkazů a texty e-mailů.
 * Bez závislosti na databázi → testy v support.spec.ts.
 */
import { randomBytes, randomInt } from 'crypto';
import { isSupportAction, SUPPORT_ACTION_KEYS, SUPPORT_TOPIC_KEYS, supportTopicLabel, type SupportAction, type SupportTopic } from '@dej/shared';
import { z } from 'zod';
import { escapeHtml as esc } from '../auth/html';
import { cleanEmail } from '../legacy/legacy-map';

/** Nejdelší zpráva (uživatel i podpora). */
export const SUPPORT_MESSAGE_MAX = 4000;
/** Kolik dotazů smí napsat jeden e-mail / připojení za hodinu (proti zahlcení). */
export const SUPPORT_MAX_PER_HOUR = 5;
/** Kolik doplňujících zpráv smí uživatel poslat do jednoho dotazu za hodinu. */
export const SUPPORT_REPLIES_PER_HOUR = 10;

const message = z.string().trim()
  .min(5, 'Napište prosím, s čím potřebujete pomoct (aspoň pár slov).')
  .max(SUPPORT_MESSAGE_MAX, `Zpráva je příliš dlouhá (nejvýš ${SUPPORT_MESSAGE_MAX} znaků).`);

export const NewTicketDto = z.object({
  topic: z.enum(SUPPORT_TOPIC_KEYS as [SupportTopic, ...SupportTopic[]], { message: 'Vyberte, čeho se dotaz týká.' }),
  message,
  /** Jen bez přihlášení – přihlášenému se použije e-mail účtu */
  email: z.string().trim().max(254).optional(),
  name: z.string().trim().max(60).optional().transform((v) => v || null),
  /** Stránka, ze které uživatel psal (jen cesta na našem webu) */
  pageUrl: z.string().max(500).optional(),
  faqId: z.string().max(40).optional(),
  captcha: z.string().max(4096).optional(),
  /** Past na roboty: skryté pole, které člověk nevyplní */
  fax: z.string().max(200).optional(),
});
export type NewTicketInput = z.infer<typeof NewTicketDto>;

export const ReplyDto = z.object({ message, key: z.string().max(100).optional() });
export const StaffReplyDto = z.object({
  message: z.string().trim().min(1, 'Napište odpověď.').max(SUPPORT_MESSAGE_MAX, `Odpověď je příliš dlouhá (nejvýš ${SUPPORT_MESSAGE_MAX} znaků).`),
  /** Po odeslání odpovědi dotaz rovnou uzavřít */
  close: z.boolean().default(false),
});
export const StatusDto = z.object({ status: z.enum(['OPEN', 'CLOSED']) });

/**
 * Zpráva od týmu konkrétnímu uživateli (Administrace › Uživatelé / Inzeráty / Podpora – „Napsat zprávu“).
 * Komu: `userId`, nebo e-mail existujícího účtu. Nepovinně inzerát, kterého se zpráva týká. docs/ZPRAVY-OD-ADMINISTRACE.md
 */
export const TeamMessageDto = z.object({
  userId: z.string().trim().max(40).optional(),
  email: z.string().trim().max(254).optional(),
  listingId: z.string().trim().max(40).optional(),
  subject: z.string().trim().min(3, 'Napište předmět (aspoň pár slov).').max(120, 'Předmět je příliš dlouhý (nejvýš 120 znaků).'),
  message: z.string().trim().min(5, 'Napište text zprávy.').max(SUPPORT_MESSAGE_MAX, `Zpráva je příliš dlouhá (nejvýš ${SUPPORT_MESSAGE_MAX} znaků).`),
  /** Poslat zprávu i e-mailem (na webu ji uživatel uvidí vždy) */
  sendEmail: z.boolean().default(true),
}).refine((d) => !!d.userId || !!d.email, { path: ['email'], message: 'Vyberte uživatele nebo zadejte jeho e-mail.' });
export type TeamMessageInput = z.infer<typeof TeamMessageDto>;

/** Dá se na adresu e-mail vůbec poslat? Smazané účty a účty ze starého webu bez e-mailu mají adresu *.invalid. */
export const canEmail = (email: string) => /@[^@\s]+\.[^@\s]+$/.test(email) && !/\.invalid$/i.test(email);

/** Odkaz u rychlé odpovědi: cesta na našem webu („/cenik“) nebo https:// adresa. */
const faqLink = z.string().trim().max(500).optional().transform((v, ctx) => {
  if (!v) return null;
  if (/^\/(?![/\\])/.test(v) || /^https:\/\/[^\s/]+\.[^\s]+/i.test(v)) return v;
  ctx.addIssue({ code: 'custom', message: 'Odkaz musí začínat lomítkem (např. /cenik) nebo https://.' });
  return null;
});
export const FaqDto = z.object({
  question: z.string().trim().min(3, 'Napište otázku.').max(120, 'Otázka je příliš dlouhá (nejvýš 120 znaků).'),
  answer: z.string().trim().min(5, 'Napište odpověď.').max(1500, 'Odpověď je příliš dlouhá (nejvýš 1500 znaků).'),
  keywords: z.string().trim().max(500).default(''),
  linkLabel: z.string().trim().max(60).optional().transform((v) => v || null),
  linkUrl: faqLink,
  link2Label: z.string().trim().max(60).optional().transform((v) => v || null),
  link2Url: faqLink,
  /** Akce jen z pevného seznamu – nic jiného pomocník neumí */
  action: z.string().nullable().optional().transform((v, ctx) => {
    if (!v) return null;
    if (isSupportAction(v)) return v as SupportAction;
    ctx.addIssue({ code: 'custom', message: `Neznámá akce. Povolené: ${SUPPORT_ACTION_KEYS.join(', ')}.` });
    return null;
  }),
  active: z.boolean().default(true),
}).superRefine((d, ctx) => {
  if (d.linkUrl && !d.linkLabel) ctx.addIssue({ code: 'custom', path: ['linkLabel'], message: 'Doplňte text odkazu (např. „Ceník“).' });
  if (d.link2Url && !d.link2Label) ctx.addIssue({ code: 'custom', path: ['link2Label'], message: 'Doplňte text druhého odkazu.' });
});
export type FaqInput = z.infer<typeof FaqDto>;
export const FaqOrderDto = z.object({ ids: z.array(z.string().max(40)).max(200) });
export const FaqFeedbackDto = z.object({ helpful: z.boolean() });

/** E-mail z formuláře (bez přihlášení), nebo null. */
export const supportEmail = (v: string | undefined) => cleanEmail(v ?? '');

/** Cesta stránky na našem webu (bez domény a bez parametrů s klíči); cokoli jiného se neuloží. */
export function safePagePath(v: string | undefined | null): string | null {
  // Jen cesta začínající jedním lomítkem („//cizi.web“ by byla adresa jiného webu)
  if (!v || !/^\/(?![/\\])/.test(v)) return null;
  try {
    const path = new URL(v, 'https://x.invalid').pathname.replace(/[^\p{L}\p{N}/._~%-]/gu, '').slice(0, 200);
    return path.startsWith('/') ? path : null;
  } catch { return null; }
}

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
/** Číslo dotazu, např. „PD-7K3M9Q“ (bez snadno zaměnitelných znaků 0/O, 1/I/L). */
export function makeTicketRef(rnd: (max: number) => number = randomInt) {
  let code = '';
  for (let i = 0; i < 6; i++) code += ALPHABET[rnd(ALPHABET.length)];
  return `PD-${code}`;
}
export const isTicketRef = (v: unknown): v is string => typeof v === 'string' && /^PD-[2-9A-HJKMNP-Z]{6}$/.test(v);

/** Náhodný klíč do odkazu v e-mailu (dotaz jde otevřít i bez přihlášení). */
export const makeAccessKey = () => randomBytes(24).toString('base64url');

/** Odkaz na dotaz (s klíčem → otevře se i bez přihlášení). */
export const ticketUrl = (origin: string, t: { ref: string; accessKey: string }) => `${origin}/podpora/${t.ref}?k=${encodeURIComponent(t.accessKey)}`;

const paragraphs = (s: string) => esc(s).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
const quote = (s: string) => `<div style="border-left:3px solid #e4e7eb;padding:4px 0 4px 12px;color:#344054">${paragraphs(s)}</div>`;
const button = (href: string, label: string) => `<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;background:#0e9f6e;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:10px">${esc(label)}</a></p>`;
const sign = '<p style="color:#667085;font-size:13px">Zákaznická podpora DEJINZERAT.cz</p>';
const topicLabel = supportTopicLabel;

interface MailTicket { ref: string; accessKey: string; topic: string; name?: string | null; email: string }

/** Potvrzení uživateli, že dotaz máme. */
export function receivedMail(t: MailTicket, text: string, origin: string) {
  return {
    subject: `Váš dotaz ${t.ref} jsme přijali – DEJINZERAT.cz`,
    html: `<p>Dobrý den${t.name ? `, ${esc(t.name)}` : ''},</p><p>děkujeme za zprávu. Dotaz má číslo <b>${esc(t.ref)}</b> a odpovíme vám co nejdříve – e-mailem i na webu.</p>`
      + quote(text) + button(ticketUrl(origin, t), 'Zobrazit dotaz') + sign,
  };
}

/** Odpověď podpory uživateli. */
export function replyMail(t: MailTicket, text: string, origin: string, closed: boolean) {
  return {
    subject: `Odpověď na váš dotaz ${t.ref} – DEJINZERAT.cz`,
    html: `<p>Dobrý den${t.name ? `, ${esc(t.name)}` : ''},</p>` + paragraphs(text)
      + button(ticketUrl(origin, t), closed ? 'Zobrazit dotaz' : 'Zobrazit a odpovědět')
      + (closed ? '<p style="color:#667085;font-size:13px">Dotaz jsme označili jako vyřízený. Kdybyste ještě něco potřebovali, stačí na webu připsat zprávu.</p>' : '')
      + sign,
  };
}

/** Upozornění pro tým: nový dotaz nebo doplnění od uživatele. */
export function staffMail(t: MailTicket & { pageUrl?: string | null }, text: string, adminUrl: string, isNew: boolean) {
  return {
    subject: `${isNew ? 'Nový dotaz' : 'Doplnění dotazu'} ${t.ref}: ${topicLabel(t.topic)} – podpora DEJINZERAT.cz`,
    html: `<p>${isNew ? 'Na podporu přišel nový dotaz' : 'Uživatel doplnil dotaz'} <b>${esc(t.ref)}</b> (${esc(topicLabel(t.topic))}) od ${esc(t.name ? `${t.name}, ${t.email}` : t.email)}`
      + (t.pageUrl ? `, psal ze stránky ${esc(t.pageUrl)}` : '') + ':</p>'
      + quote(text) + button(adminUrl, 'Odpovědět v administraci')
      + '<p style="color:#667085;font-size:13px">Odpovídejte prosím v administraci – odpověď se uloží k dotazu a uživateli přijde na web i e-mailem.</p>',
  };
}

/** Nová zpráva od týmu uživateli (e-mail s textem a tlačítkem na web, kde může odpovědět). */
export function teamMessageMail(t: MailTicket & { subject: string }, text: string, origin: string) {
  return {
    subject: `${t.subject} – zpráva od DEJINZERAT.cz`,
    html: `<p>Dobrý den${t.name ? `, ${esc(t.name)}` : ''},</p>` + paragraphs(text)
      + button(ticketUrl(origin, t), 'Přečíst a odpovědět')
      + '<p style="color:#667085;font-size:13px">Zprávu vám poslal tým DEJINZERAT.cz. Odpovědět můžete na webu tlačítkem výše, nebo rovnou odpovědí na tento e-mail.</p>'
      + '<p style="color:#667085;font-size:13px">Tým DEJINZERAT.cz</p>',
  };
}
/** Upozornění ve zvonečku: nová zpráva od týmu. */
export const teamMessageNotification = (ref: string, subject: string) => ({ type: 'support', title: 'Nová zpráva od DEJINZERAT.cz', body: subject, link: `/podpora/${ref}` });

/** Upozornění v účtu přihlášeného uživatele (zvoneček), když podpora odpoví. */
export const replyNotification = (ref: string) => ({ type: 'support', title: `Podpora odpověděla na váš dotaz ${ref}`, body: 'Klepněte a přečtěte si odpověď.', link: `/podpora/${ref}` });

/**
 * Smí si dotaz zobrazit / doplnit? Vlastník (přihlášený autor), nebo přihlášený s ověřeným stejným e-mailem
 * (napsal dřív bez přihlášení), nebo kdokoli se správným klíčem z odkazu v e-mailu.
 */
export function canAccessTicket(t: { userId: string | null; email: string; accessKey: string }, viewer: { id: string; email: string; emailVerified: boolean } | undefined, key: string | undefined) {
  if (viewer && t.userId === viewer.id) return true;
  if (viewer && viewer.emailVerified && !t.userId && viewer.email.toLowerCase() === t.email.toLowerCase()) return true;
  return !!key && key.length === t.accessKey.length && timingSafeEq(key, t.accessKey);
}
function timingSafeEq(a: string, b: string) {
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
