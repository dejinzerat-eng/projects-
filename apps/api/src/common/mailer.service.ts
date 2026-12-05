import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { config } from './config';

/**
 * Společný vzhled všech e-mailů: nahoře logo DEJINZERAT.CZ (PNG z apps/web/public/email/logo.png,
 * protože SVG většina poštovních programů nezobrazí), pod ním obsah a krátká patička.
 * Tabulky a inline styly kvůli Outlooku a Gmailu.
 */
export function emailLayout(content: string, origin = config.webOrigin) {
  const site = origin.replace(/^https?:\/\//, '');
  return `<!doctype html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><style>a{color:#087050}</style></head>`
    + `<body style="margin:0;padding:0;background:#f3f5f7">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f5f7"><tr><td align="center" style="padding:24px 12px">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border-radius:12px;border:1px solid #e4e7eb">`
    + `<tr><td style="padding:24px 28px 16px;border-bottom:3px solid #0e9f6e"><a href="${origin}" style="text-decoration:none"><img src="${origin}/email/logo.png" width="200" height="28" alt="DEJINZERAT.CZ" style="display:block;border:0;width:200px;height:auto"></a></td></tr>`
    + `<tr><td style="padding:24px 28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#1b1f24">${content}</td></tr>`
    + `</table>`
    + `<p style="margin:16px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#667085">DEJINZERAT.cz · <a href="${origin}" style="color:#667085">${site}</a> · inzertní portál</p>`
    + `</td></tr></table></body></html>`;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

/**
 * Textová verze e-mailu (část text/plain) z obsahu bez rámečku. Bez ní si ji Resend vyrobí sám a začne
 * adresou z loga, což spamové filtry hodnotí hůř. Odkaz s popiskem → „popisek: adresa“, holý odkaz → adresa.
 * docs/EMAILY-DORUCITELNOST.md
 */
export function emailText(content: string, origin = config.webOrigin) {
  const site = origin.replace(/^https?:\/\//, '');
  const text = content
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, label: string) => {
      const l = label.replace(/<[^>]+>/g, '').trim();
      return !l || l === href ? href : `${l}: ${href}`;
    })
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<\/(p|div|ul|ol|h[1-6]|tr|table)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#39|[a-z]+);/gi, (m, e: string) => ENTITIES[e.toLowerCase()] ?? m)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return `${text}\n\n--\nDEJINZERAT.cz · ${site} · inzertní portál\n`;
}

/** Jeden e-mail hromadného rozesílání (obsah bez rámečku – rámeček s logem se přidá při odeslání). */
export interface BatchItem { to: string; subject: string; html: string; headers?: Record<string, string> }
/** Výsledek pro jeden e-mail z dávky: odešel, nebo ho Resend odmítl (např. neplatná adresa). */
export type BatchResult = { ok: true } | { ok: false; error: string };

/** Odesílání e-mailů přes Resend API. Bez klíče se e-maily jen vypisují do logu (vývoj). */
@Injectable()
export class MailerService {
  private log = new Logger('Mailer');

  /** POST na Resend; při překročení limitu (429) to po chvíli zkusí znovu (nejvýš 4×). */
  private async post(path: string, body: unknown): Promise<{ ok: boolean; status: number; text: string }> {
    for (let attempt = 1; ; attempt++) {
      const r = await fetch(`${config.resendUrl}${path}`, {
        method: 'POST', headers: { Authorization: `Bearer ${config.resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const text = r.ok ? '' : await r.text();
      if (r.status === 429 && attempt < 4) {
        const wait = Math.min(5, Number(r.headers.get('retry-after')) || attempt);
        await new Promise((ok) => setTimeout(ok, wait * 1000));
        continue;
      }
      return { ok: r.ok, status: r.status, text };
    }
  }

  /**
   * Odešle e-mail. Při překročení limitu Resendu (429) to po chvíli zkusí znovu.
   * Běžně chybu jen zapíše do logu; se `strict: true` ji vyhodí (hromadné rozesílání ji musí poznat).
   * `replyTo` = kam půjde odpověď (jinak MAIL_REPLY_TO / OPERATOR_EMAIL, a když není ani to, na noreply@).
   * Vždy posílá HTML i textovou verzi (docs/EMAILY-DORUCITELNOST.md).
   */
  async send(to: string, subject: string, html: string, opts: { strict?: boolean; replyTo?: string; headers?: Record<string, string> } = {}) {
    if (!config.resendKey) { this.log.log(`[DEV e-mail] ${to} | ${subject}\n${html.replace(/<[^>]+>/g, ' ')}`); return; }
    const replyTo = opts.replyTo ?? config.mailReplyTo;
    const r = await this.post('/emails', { from: config.mailFrom, to, subject, html: emailLayout(html), text: emailText(html), ...(replyTo ? { reply_to: replyTo } : {}), ...(opts.headers ? { headers: opts.headers } : {}) });
    if (r.ok) return;
    this.log.error(`E-mail se nepodařilo odeslat: ${r.status} ${r.text}`);
    if (opts.strict) throw new Error(`Resend odmítl e-mail pro ${to} (${r.status}): ${r.text.slice(0, 300)}`);
  }

  /**
   * Hromadné odeslání přes Resend batch API (až 100 e-mailů jedním požadavkem). Vrátí výsledek pro každý e-mail.
   * Když Resend dávku odmítne kvůli některé adrese (400/422), pošle e-maily po jednom a označí jen ty vadné.
   * Chyba celé služby (neplatný klíč, neověřená doména, výpadek) vyhodí výjimku – rozesílání se má zastavit.
   */
  async sendBatch(items: BatchItem[], intervalMs = config.mailIntervalMs): Promise<BatchResult[]> {
    if (!items.length) return [];
    if (!config.resendKey) {
      for (const i of items) this.log.log(`[DEV hromadný e-mail] ${i.to} | ${i.subject}`);
      return items.map(() => ({ ok: true }));
    }
    const payload = (i: BatchItem) => ({ from: config.mailFrom, to: [i.to], subject: i.subject, html: emailLayout(i.html), text: emailText(i.html), ...(config.mailReplyTo ? { reply_to: config.mailReplyTo } : {}), ...(i.headers ? { headers: i.headers } : {}) });
    const r = await this.post('/emails/batch', items.map(payload));
    if (r.ok) return items.map(() => ({ ok: true }));
    if (r.status !== 400 && r.status !== 422) throw new Error(`Resend odmítl rozesílání (${r.status}): ${r.text.slice(0, 300)}`);
    this.log.warn(`Dávku Resend odmítl (${r.status}), posílám po jednom: ${r.text.slice(0, 200)}`);
    const out: BatchResult[] = [];
    for (const [n, i] of items.entries()) {
      if (n && intervalMs > 0) await new Promise((ok) => setTimeout(ok, intervalMs));
      const one = await this.post('/emails', payload(i));
      if (one.ok) out.push({ ok: true });
      else if (one.status === 400 || one.status === 422) out.push({ ok: false, error: `Resend odmítl adresu (${one.status}): ${one.text.slice(0, 200)}` });
      else throw new Error(`Resend odmítl rozesílání (${one.status}): ${one.text.slice(0, 300)}`);
    }
    return out;
  }
}

/**
 * SMS pro ověření telefonu přes GoSMS.cz (OAuth client credentials, REST API v1).
 * Bez klíčů se kód ve vývoji jen vypíše do logu; v produkci se ověření telefonu nabídne až po nastavení brány.
 */
@Injectable()
export class SmsService {
  private log = new Logger('SMS');
  private token?: { value: string; expires: number };
  private channel?: number;

  get enabled() { return !!(config.gosms.clientId && config.gosms.clientSecret); }

  private async accessToken() {
    if (this.token && this.token.expires > Date.now() + 60_000) return this.token.value;
    const body = new URLSearchParams({ client_id: config.gosms.clientId!, client_secret: config.gosms.clientSecret!, grant_type: 'client_credentials' });
    const r = await fetch(`${config.gosms.apiBase}/oauth/v2/token`, { method: 'POST', body });
    if (!r.ok) throw new Error(`GoSMS token ${r.status}: ${await r.text()}`);
    const j = (await r.json()) as { access_token: string; expires_in?: number };
    this.token = { value: j.access_token, expires: Date.now() + (j.expires_in ?? 3600) * 1000 };
    return j.access_token;
  }

  /** ID kanálu: z proměnné GOSMS_CHANNEL, jinak první kanál organizace. */
  private async channelId(token: string) {
    if (config.gosms.channel) return config.gosms.channel;
    if (this.channel) return this.channel;
    const r = await fetch(`${config.gosms.apiBase}/api/v1`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error(`GoSMS organizace ${r.status}: ${await r.text()}`);
    const j = (await r.json()) as { channels?: { id: number }[] };
    const id = j.channels?.[0]?.id;
    if (!id) throw new Error('GoSMS: účet nemá žádný kanál pro odesílání.');
    this.channel = id;
    return id;
  }

  async send(phone: string, text: string) {
    if (!this.enabled) {
      if (process.env.NODE_ENV === 'production') throw new ServiceUnavailableException('Ověření telefonu bude dostupné po spuštění SMS brány.');
      this.log.log(`[DEV SMS] ${phone}: ${text}`);
      return;
    }
    try {
      const token = await this.accessToken();
      const channel = await this.channelId(token);
      const r = await fetch(`${config.gosms.apiBase}/api/v1/messages`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, recipients: phone, channel }),
      });
      if (r.status === 401) this.token = undefined;
      if (!r.ok) throw new Error(`GoSMS odeslání ${r.status}: ${await r.text()}`);
    } catch (e) {
      this.log.error((e as Error).message);
      throw new ServiceUnavailableException('SMS se nepodařilo odeslat. Zkuste to prosím za chvíli.');
    }
  }
}
