import { escapeHtml } from '../auth/html';

/** Platnost odkazu v pozvánce (minuty) – 14 dní, odkaz jde použít jen jednou. */
export const INVITE_TTL_MIN = 60 * 24 * 14;

/** Odkaz v ukázkovém e-mailu pro administrátora – nic nenastaví, stránka ho odmítne jako neplatný. */
export const SAMPLE_TOKEN = 'ZKUSEBNI-ODKAZ';

export interface InviteData {
  /** Jméno/přezdívka ze starého webu – v textu se nepoužívá, slouží pro náhled v administraci. */
  name: string;
  email: string;
  /** Počet přenesených inzerátů, které jsou na novém webu vidět (nebo čekají na schválení). */
  listingCount: number;
  /** Odkaz na nastavení hesla. */
  link: string;
  /** Adresa webu, např. https://www.dejinzerat.cz */
  origin: string;
}

export const INVITE_SUBJECT = 'Vaše inzeráty jsou na novém webu DEJINZERAT.cz';

const inzeratu = (n: number) => (n === 1 ? '1 inzerát' : n >= 2 && n <= 4 ? `${n} inzeráty` : `${n} inzerátů`);

/**
 * Pozvánka pro prodejce převzatého ze starého webu: vysvětlí přechod na nový web a dá odkaz na nastavení hesla.
 * Vrací jen obsah (bez společného rámečku s logem – ten přidá MailerService).
 */
export function legacyInviteHtml(d: InviteData) {
  const site = d.origin.replace(/^https?:\/\//, '');
  const btn = 'display:inline-block;background:#0e9f6e;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:8px';
  const listings = d.listingCount
    ? `Vaše inzeráty ze starého webu (${inzeratu(d.listingCount)}) jsme na nový web přenesli i s fotkami, takže o ně nepřijdete.`
    : 'Váš účet ze starého webu jsme přenesli na nový web.';
  return (
    // Bez jména: na starém webu bývá jen přezdívka a české oslovení by potřebovalo 5. pád
    '<p>Dobrý den,</p>' +
    `<p>web DEJINZERAT.cz má novou podobu. Je přehlednější, rychlejší a dobře funguje i v mobilu. ${listings}</p>` +
    `<p>Přihlásíte se svým e-mailem <b>${escapeHtml(d.email)}</b>. Heslo ze starého webu jsme z bezpečnostních důvodů nepřenášeli, nové si nastavíte jedním kliknutím:</p>` +
    `<p style="margin:22px 0"><a href="${d.link}" style="${btn}">Nastavit heslo</a></p>` +
    `<p style="font-size:13px;color:#667085">Odkaz platí 14 dní a jde použít jen jednou. Když tlačítko nefunguje, zkopírujte do prohlížeče tuto adresu:<br><a href="${d.link}" style="word-break:break-all">${d.link}</a></p>` +
    `<p>Po přihlášení můžete své inzeráty upravit, prodloužit nebo smazat, přidávat nové a odpovídat zájemcům přes zprávy.</p>` +
    `<p>Když odkaz vyprší, otevřete <a href="${d.origin}/zapomenute-heslo">${escapeHtml(site)}/zapomenute-heslo</a> a pošlete si nový.</p>` +
    `<p style="font-size:13px;color:#667085">Tento e-mail dostáváte, protože adresa ${escapeHtml(d.email)} patřila k účtu na starém webu DEJINZERAT.cz. ` +
    `Pokud účet na novém webu nechcete, můžete ho po přihlášení smazat v Nastavení účtu, nebo nám napište přes <a href="${d.origin}/stranka/kontakt">stránku Kontakt</a> a smažeme ho za vás i s inzeráty.</p>` +
    `<p>S pozdravem<br>Tým DEJINZERAT.cz</p>`
  );
}

/** Ukázka pro administrátora: stejný text, nahoře upozornění, odkaz je jen ukázkový. */
export function legacyInviteSampleHtml(d: Omit<InviteData, 'link'>) {
  const note = '<p style="margin:0 0 18px;padding:10px 12px;background:#fff7e0;border:1px solid #f0d58a;border-radius:8px;font-size:13px;color:#5c4400">' +
    '<b>Zkušební e-mail.</b> Takhle pozvánku uvidí prodejci ze starého webu (jméno, e-mail a počet inzerátů se doplní každému jeho vlastní). ' +
    'Tlačítko v ukázce nic nenastaví, skutečný odkaz dostane každý prodejce jen pro svůj účet.</p>';
  return note + legacyInviteHtml({ ...d, link: `${d.origin}/obnova-hesla?token=${SAMPLE_TOKEN}` });
}
