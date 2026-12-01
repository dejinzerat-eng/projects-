import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { isTrustedWrite } from '../auth/csrf';
import { bulkEmailHtml, bulkEmailSampleHtml, recipientsWhere, safeButtonUrl, stillEligible, textToHtml, unsubscribeHeaders } from './bulk-email';
import { maskEmail } from './bulk-email.service';

const operator = { name: 'ESTI INTERNATIONAL s.r.o.', ico: '25020137', address: 'Hybernská 1007/20, Praha 1' };
const o = { origin: 'https://www.dejinzerat.cz', unsubscribeUrl: 'https://www.dejinzerat.cz/odhlaseni-novinek?t=abc', operator };

describe('hromadné e-maily – text', () => {
  it('prázdný řádek = odstavec, Enter = nový řádek, **tučně**', () => {
    const h = textToHtml('Dobrý den,\n\nmáme **novinku**.\nDruhý řádek\n\n\nS pozdravem');
    assert.equal((h.match(/<p /g) ?? []).length, 3);
    assert.ok(h.includes('<b>novinku</b>'));
    assert.ok(h.includes('novinku</b>.<br>Druhý řádek'));
  });
  it('adresy jsou klikací, HTML z textu se nevykoná', () => {
    const h = textToHtml('Viz "https://www.dejinzerat.cz/cenik?a=1&b=2". <script>alert(1)</script>');
    assert.ok(h.includes('<a href="https://www.dejinzerat.cz/cenik?a=1&amp;b=2"'));
    assert.ok(h.includes('&quot;<a href'), 'uvozovka před odkazem zůstane textem');
    assert.ok(h.includes('</a>&quot;.'), 'uvozovka a tečka za odkazem nejsou součástí odkazu');
    assert.ok(!h.includes('<script>'));
  });
  it('tlačítko jen s odkazem http(s)', () => {
    assert.equal(safeButtonUrl('javascript:alert(1)'), null);
    assert.equal(safeButtonUrl('https://www.dejinzerat.cz/pridat'), 'https://www.dejinzerat.cz/pridat');
    const h = bulkEmailHtml({ kind: 'SERVICE', subject: 'x', body: 'Text', buttonLabel: 'Přidat inzerát', buttonUrl: 'https://www.dejinzerat.cz/pridat' }, o);
    assert.match(h, /<a href="https:\/\/www\.dejinzerat\.cz\/pridat"[^>]*>Přidat inzerát<\/a>/);
    const bad = bulkEmailHtml({ kind: 'SERVICE', subject: 'x', body: 'Text', buttonLabel: 'Klik', buttonUrl: 'javascript:alert(1)' }, o);
    assert.ok(!bad.includes('javascript:'));
  });
});

describe('hromadné e-maily – zákonné náležitosti', () => {
  it('novinky: označení obchodní sdělení, odkaz na odhlášení a odesílatel', () => {
    const h = bulkEmailHtml({ kind: 'NEWS', subject: 'Akce', body: 'Text novinky' }, o);
    assert.ok(h.includes('Toto je obchodní sdělení'));
    assert.ok(h.includes('href="https://www.dejinzerat.cz/odhlaseni-novinek?t=abc"'));
    assert.ok(h.includes('ESTI INTERNATIONAL s.r.o., IČO 25020137'));
  });
  it('důležité oznámení: bez odkazu na odhlášení, vysvětlí proč přišlo', () => {
    const h = bulkEmailHtml({ kind: 'SERVICE', subject: 'Změna podmínek', body: 'Měníme podmínky' }, o);
    assert.ok(!h.includes('odhlaseni-novinek'));
    assert.ok(h.includes('důležité provozní oznámení'));
    assert.ok(!h.includes('obchodní sdělení'));
  });
  it('zkušební e-mail má žlutou poznámku a neplatný odkaz na odhlášení', () => {
    const h = bulkEmailSampleHtml({ kind: 'NEWS', subject: 'x', body: 'Text' }, { origin: o.origin, operator });
    assert.ok(h.startsWith('<p') && h.includes('Zkušební e-mail.'));
    assert.ok(h.includes('odhlaseni-novinek?t=ZKOUSKA'));
  });
  it('hlavičky pro odhlášení jedním kliknutím (RFC 8058)', () => {
    assert.deepEqual(unsubscribeHeaders('https://www.dejinzerat.cz/api/newsletter/unsubscribe?t=abc'), {
      'List-Unsubscribe': '<https://www.dejinzerat.cz/api/newsletter/unsubscribe?t=abc>',
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    });
  });
  it('odhlášení z poštovního programu projde ochranou CSRF (bez Origin), jiné zápisy ne', () => {
    const allowed = new Set(['https://www.dejinzerat.cz']);
    assert.equal(isTrustedWrite({ method: 'POST', path: '/newsletter/unsubscribe', hasCookie: false, hasBearer: false }, allowed), true);
    assert.equal(isTrustedWrite({ method: 'POST', path: '/newsletter/subscribe', hasCookie: false, hasBearer: false }, allowed), false);
  });
});

describe('hromadné e-maily – komu', () => {
  const now = new Date('2026-12-01T12:00:00Z');
  it('novinky jen se souhlasem, oznámení všem dosažitelným', () => {
    const news = JSON.stringify(recipientsWhere('NEWS', { group: 'all' }, now, true));
    const service = JSON.stringify(recipientsWhere('SERVICE', { group: 'all' }, now, true));
    assert.ok(news.includes('"newsletter":true'));
    assert.ok(!service.includes('newsletter'));
    for (const w of [news, service]) {
      assert.ok(w.includes('"BLOCKED"'), 'bez zablokovaných');
      assert.ok(w.includes('"emailVerifiedAt":{"not":null}'), 'jen ověřený e-mail');
      assert.ok(w.includes('.invalid'), 'bez smazaných účtů');
    }
  });
  it('varianta bez opt-in vynechá jen odhlášené', () => {
    const news = JSON.stringify(recipientsWhere('NEWS', { group: 'all' }, now, false));
    assert.ok(news.includes('{"OR":[{"newsletter":true},{"newsletter":null}]}'), 'nerozhodnutí (null) se musí uvést výslovně');
  });
  it('skupiny: prodejci, firmy, nově registrovaní', () => {
    assert.ok(JSON.stringify(recipientsWhere('SERVICE', { group: 'sellers' }, now)).includes('"listings":{"some"'));
    assert.ok(JSON.stringify(recipientsWhere('SERVICE', { group: 'business' }, now)).includes('"isBusiness":true'));
    assert.ok(JSON.stringify(recipientsWhere('SERVICE', { group: 'new', days: 7 }, now)).includes('2026-11-24T12:00:00.000Z'));
  });
  it('při odeslání znovu zkontroluje, kdo se mezitím odhlásil nebo byl zablokován', () => {
    const ok = { status: 'ACTIVE', email: 'a@b.cz', emailVerifiedAt: now, newsletter: true };
    assert.equal(stillEligible('NEWS', ok, true), null);
    assert.equal(stillEligible('NEWS', { ...ok, newsletter: false }, true), 'Odhlásil(a) se z novinek');
    assert.equal(stillEligible('NEWS', { ...ok, newsletter: null }, true), 'Odhlásil(a) se z novinek');
    assert.equal(stillEligible('NEWS', { ...ok, newsletter: null }, false), null);
    assert.equal(stillEligible('SERVICE', { ...ok, newsletter: false }, true), null);
    assert.equal(stillEligible('SERVICE', { ...ok, status: 'BLOCKED' }, true), 'Účet je zablokovaný');
  });
  it('stránka odhlášení neukáže celou adresu', () => {
    assert.equal(maskEmail('jan.novak@seznam.cz'), 'ja•••@seznam.cz');
  });
});
