import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeWebsite, partnerKindForCategory, PARTNER_KINDS } from '@dej/shared';
import { partnerPhoneUpdate } from './partner-account';
import { adminMail, applicantMail, applicationData, ApplyDto, makeApplicationRef, rejectedMail } from './partner-apply';

const valid = {
  kind: 'AUTO', companyName: 'Autobazar Novák s.r.o.', companyId: '270 82 440', contactName: 'Jan Novák', email: ' Jan@Autobazar-Novak.CZ ',
  phone: '777 123 456', website: 'www.autobazar-novak.cz', feedUrl: 'https://www.autobazar-novak.cz/export/sklad.xml', noFeed: false, consent: true,
};
const issue = (input: unknown) => { const r = ApplyDto.safeParse(input); assert.equal(r.success, false); return r.error!.issues[0]; };

describe('přihláška autobazaru / realitní kanceláře', () => {
  it('platná přihláška se znormalizuje (IČO, e-mail, telefon, web)', () => {
    const d = ApplyDto.parse(valid);
    assert.equal(d.companyId, '27082440');
    assert.equal(d.email, 'jan@autobazar-novak.cz');
    assert.equal(d.phone, '+420777123456');
    assert.equal(d.website, 'https://www.autobazar-novak.cz');
    assert.equal(d.city, null);
    assert.equal(d.note, null);
    const data = applicationData(d, new Date('2026-11-30T10:00:00Z'));
    assert.equal(data.feedUrl, valid.feedUrl);
    assert.equal(data.consentAt.toISOString(), '2026-11-30T10:00:00.000Z');
    assert.equal('captcha' in data, false);
  });

  it('chyby mají srozumitelný text a pole', () => {
    assert.match(issue({ ...valid, companyId: '12345678' }).message, /Neplatné IČO/);
    assert.match(issue({ ...valid, companyId: '' }).message, /Zadejte IČO/);
    assert.match(issue({ ...valid, email: 'jan@' }).message, /e-mail/);
    assert.match(issue({ ...valid, phone: '123' }).message, /telefon/i);
    assert.match(issue({ ...valid, website: 'neco' }).message, /webu/);
    assert.match(issue({ ...valid, consent: false }).message, /souhlas/);
    assert.match(issue({ ...valid, kind: 'ESHOP' }).message, /typ firmy/);
    const f = issue({ ...valid, feedUrl: '' });
    assert.deepEqual(f.path, ['feedUrl']);
    assert.match(f.message, /XML feed zatím nemám/);
    assert.match(issue({ ...valid, feedUrl: 'ftp://x.cz/feed.xml' }).message, /https:\/\//);
  });

  it('bez feedu stačí zaškrtnout „nemám feed“ – odkaz se pak neukládá', () => {
    const d = ApplyDto.parse({ ...valid, kind: 'REALITY', feedUrl: 'něco', noFeed: true, website: '' });
    const data = applicationData(d);
    assert.equal(data.feedUrl, null);
    assert.equal(data.noFeed, true);
    assert.equal(data.website, null);
  });

  it('číslo žádosti', () => {
    let i = 0;
    assert.equal(makeApplicationRef(new Date('2026-11-30'), () => i++), 'SP-2026-234567');
    assert.match(makeApplicationRef(), /^SP-\d{4}-[2-9A-HJKMNP-Z]{6}$/);
  });

  it('e-maily: escapování a obsah', () => {
    const a = { ...applicationData(ApplyDto.parse({ ...valid, companyName: 'Auto <b>X</b> & syn', note: 'řádek 1\nřádek 2' })), ref: 'SP-2026-ABCDEF' };
    const m = applicantMail(a, false);
    assert.match(m.subject, /SP-2026-ABCDEF/);
    assert.ok(m.html.includes('Auto &lt;b&gt;X&lt;/b&gt; &amp; syn'));
    assert.ok(!m.html.includes('<b>X</b>'));
    assert.match(applicantMail({ ...a, noFeed: true, feedUrl: null }, true).html, /aktualizovali[\s\S]*zatím nemáte/);
    const admin = adminMail(a, 'https://www.dejinzerat.cz/admin/partneri?zadost=1', false);
    assert.match(admin.subject, /^Nová přihláška: Auto <b>X<\/b> & syn \(Autobazar\)/);
    assert.ok(admin.html.includes('řádek 1<br>řádek 2'));
    assert.ok(admin.html.includes('/admin/partneri?zadost=1'));
    assert.match(rejectedMail(a, 'Feed <nejde>').html, /Feed &lt;nejde&gt;/);
    assert.ok(!rejectedMail(a, null).html.includes('Důvod'));
  });
});

describe('telefon firmy', () => {
  it('přihláška: telefon se ukazuje, pokud firma nezaškrtne „Neukazovat telefon“', () => {
    assert.equal(applicationData(ApplyDto.parse(valid)).showPhone, true);
    assert.equal(applicationData(ApplyDto.parse({ ...valid, hidePhone: true })).showPhone, false);
    const a = { ...applicationData(ApplyDto.parse({ ...valid, hidePhone: true })), ref: 'SP-2026-ABCDEF' };
    assert.match(adminMail(a, 'https://x.cz', false).html, /Telefon na webu<\/td><td>neukazovat/);
    assert.match(adminMail({ ...a, showPhone: true }, 'https://x.cz', false).html, /Telefon na webu<\/td><td>ukazovat zákazníkům/);
  });

  it('co se při schválení zapíše do účtu', () => {
    // nový účet / účet bez telefonu: číslo z přihlášky a volba firmy
    assert.deepEqual(partnerPhoneUpdate(null, '777 123 456', true), { phone: '+420777123456', showPhone: true });
    assert.deepEqual(partnerPhoneUpdate({ phone: null, showPhone: false }, '777123456', false), { phone: '+420777123456', showPhone: false });
    // stejné číslo (i v jiném zápisu): platí volba z přihlášky
    assert.deepEqual(partnerPhoneUpdate({ phone: '+420777123456', showPhone: false }, '777 123 456', true), { showPhone: true });
    assert.equal(partnerPhoneUpdate({ phone: '+420777123456', showPhone: true }, '777 123 456', true), null);
    // jiné číslo v účtu: nesahat, firma si ho nastavila sama
    assert.equal(partnerPhoneUpdate({ phone: '+420603111222', showPhone: false }, '777 123 456', true), null);
    // bez čísla nebo s neplatným číslem nic
    assert.equal(partnerPhoneUpdate(null, '', true), null);
    assert.equal(partnerPhoneUpdate(null, '123', true), null);
  });
});

describe('typy partnerů a web firmy', () => {
  it('kategorie → typ partnera', () => {
    assert.equal(partnerKindForCategory('auto-moto'), 'AUTO');
    assert.equal(partnerKindForCategory('reality'), 'REALITY');
    assert.equal(partnerKindForCategory('elektronika'), null);
    assert.equal(partnerKindForCategory(undefined), null);
    assert.equal(PARTNER_KINDS.REALITY.applyPath, '/pridat-realitni-kancelar');
  });

  it('normalizace webu', () => {
    assert.equal(normalizeWebsite('autobazar.cz'), 'https://autobazar.cz');
    assert.equal(normalizeWebsite('http://www.x.cz/'), 'http://www.x.cz');
    assert.equal(normalizeWebsite('https://x.cz/stranka?a=1'), 'https://x.cz/stranka?a=1');
    assert.equal(normalizeWebsite('javascript:alert(1)'), null);
    assert.equal(normalizeWebsite('ftp://x.cz'), null);
    assert.equal(normalizeWebsite('localhost'), null);
    assert.equal(normalizeWebsite('https://user:pw@x.cz'), null);
    assert.equal(normalizeWebsite('  '), null);
  });
});

describe('zaváděcí akce prvních 10 firem', () => {
  it('platnost 2 roky a text volných míst', async () => {
    const { partnerPromoUntil, promoSpotsLeft, PARTNER_PROMO } = await import('@dej/shared');
    assert.deepEqual(PARTNER_PROMO, { limit: 10, years: 2 });
    assert.equal(partnerPromoUntil(new Date('2026-11-30T10:00:00Z')).toISOString(), '2028-11-30T10:00:00.000Z');
    assert.equal(promoSpotsLeft(1), 'zbývá poslední místo');
    assert.equal(promoSpotsLeft(3), 'zbývají 3 místa');
    assert.equal(promoSpotsLeft(10), 'zbývá 10 míst');
    assert.equal(PARTNER_KINDS.AUTO.promo, 'Prvních 10 autobazarů na 2 roky zdarma');
    assert.equal(PARTNER_KINDS.REALITY.promo, 'Prvních 10 realitních kanceláří – prémiový účet na 2 roky zdarma');
  });
});
