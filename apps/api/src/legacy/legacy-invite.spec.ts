import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { INVITE_SUBJECT, INVITE_TTL_MIN, legacyInviteHtml, legacyInviteSampleHtml, SAMPLE_TOKEN } from './legacy-invite';

const base = { name: 'Pepa Prodejce', email: 'pepa@example.cz', listingCount: 3, link: 'https://www.dejinzerat.cz/obnova-hesla?token=abc123', origin: 'https://www.dejinzerat.cz' };

describe('pozvánka pro prodejce ze starého webu', () => {
  it('předmět a značka DEJINZERAT.cz', () => {
    assert.match(INVITE_SUBJECT, /DEJINZERAT\.cz/);
    assert.match(legacyInviteHtml(base), /Tým DEJINZERAT\.cz/);
  });
  it('odkaz na nastavení hesla jako tlačítko i jako text, platnost 14 dní', () => {
    const html = legacyInviteHtml(base);
    assert.equal(html.split(base.link).length - 1, 3); // href tlačítka, href textu a text
    assert.match(html, /Nastavit heslo/);
    assert.match(html, /14 dní/);
    assert.equal(INVITE_TTL_MIN, 14 * 24 * 60);
  });
  it('oslovení, e-mail pro přihlášení a počet inzerátů česky', () => {
    const html = legacyInviteHtml(base);
    assert.match(html, /Dobrý den,<\/p>/);
    assert.match(html, /<b>pepa@example\.cz<\/b>/);
    assert.match(html, /\(3 inzeráty\)/);
    assert.match(legacyInviteHtml({ ...base, listingCount: 1 }), /\(1 inzerát\)/);
    assert.match(legacyInviteHtml({ ...base, listingCount: 7 }), /\(7 inzerátů\)/);
    assert.match(legacyInviteHtml({ ...base, listingCount: 0 }), /Váš účet ze starého webu jsme přenesli/);
  });
  it('vysvětlí, proč e-mail přišel, jak účet smazat, a neposílá heslo', () => {
    const html = legacyInviteHtml(base);
    assert.match(html, /starém webu/);
    assert.match(html, /Nastavení účtu/);
    assert.match(html, /\/stranka\/kontakt/);
    assert.match(html, /\/zapomenute-heslo/);
    assert.doesNotMatch(html, /heslo je:/i);
  });
  it('e-mail ze starého webu se escapuje', () => {
    const html = legacyInviteHtml({ ...base, email: '<script>alert(1)</script>@x.cz' });
    assert.doesNotMatch(html, /<script>/);
    assert.match(html, /&lt;script&gt;/);
  });
  it('zkušební verze má upozornění a jen ukázkový odkaz', () => {
    const html = legacyInviteSampleHtml({ name: base.name, email: base.email, listingCount: 2, origin: base.origin });
    assert.match(html, /Zkušební e-mail/);
    assert.match(html, new RegExp(`obnova-hesla\\?token=${SAMPLE_TOKEN}`));
    assert.doesNotMatch(html, /abc123/);
    assert.match(html, /\(2 inzeráty\)/);
  });
});
