import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isSupportAction, matchFaq, supportTopicLabel, supportWords, SUPPORT_ACTION_KEYS, TEAM_MESSAGE_TOPIC } from '@dej/shared';
import { isTrustedWrite } from '../auth/csrf';
import {
  canAccessTicket, canEmail, FaqDto, isTicketRef, makeAccessKey, makeTicketRef, NewTicketDto, receivedMail, replyMail, safePagePath, staffMail, StaffReplyDto, supportEmail, TeamMessageDto, teamMessageMail, ticketUrl,
} from './support';

const FAQ = [
  { id: 'add', question: 'Jak přidám inzerát?', keywords: 'vložit přidat podat nový inzerát zveřejnit' },
  { id: 'pwd', question: 'Zapomněl(a) jsem heslo', keywords: 'heslo zapomněl přihlásit přihlášení nejde' },
  { id: 'renew', question: 'Jak prodloužím inzerát?', keywords: 'prodloužit skončil vypršel' },
  { id: 'top', question: 'Kolik stojí topování?', keywords: 'topování cena platba ceník' },
  { id: 'scam', question: 'Jak poznám podvodníka?', keywords: 'podvod podvodník záloha kurýr' },
];

describe('pomocník v okně Podpora – hledání rychlé odpovědi', () => {
  it('najde odpověď podle různých tvarů slov a bez diakritiky', () => {
    assert.equal(matchFaq('nemuzu se prihlasit, zapomnel jsem heslo', FAQ)[0].id, 'pwd');
    assert.equal(matchFaq('Jak vložím inzerát?', FAQ)[0].id, 'add');
    assert.equal(matchFaq('inzerátu mi skončila platnost, jak ho prodloužit', FAQ)[0].id, 'renew');
    assert.equal(matchFaq('kolik stoji topovani', FAQ)[0].id, 'top');
    assert.equal(matchFaq('chce po mně zálohu přes kurýra, není to podvod?', FAQ)[0].id, 'scam');
  });
  it('bez shody nic nenabídne (pomocník pak nabídne napsat člověku)', () => {
    assert.deepEqual(matchFaq('Dobrý den, děkuji', FAQ), []);
    assert.deepEqual(matchFaq('', FAQ), []);
    assert.deepEqual(matchFaq('traktor zetor', FAQ), []);
    assert.deepEqual(matchFaq('Chtěl bych u vás inzerovat reklamní banner pro svůj obchod', FAQ), [], 'samotné „inzerát“ nestačí');
  });
  it('vrátí nejvýš 3 odpovědi, nejlepší první', () => {
    assert.ok(matchFaq('inzerát přidat prodloužit topování podvod heslo', FAQ).length <= 3);
    assert.deepEqual(supportWords('Jak se mám přihlásit?'), ['prihlasit']);
  });
  it('akce pomocníka jen z pevného seznamu', () => {
    assert.deepEqual(SUPPORT_ACTION_KEYS, ['RESET_PASSWORD', 'RESEND_VERIFICATION', 'RENEW_LISTINGS']);
    assert.equal(isSupportAction('RENEW_LISTINGS'), true);
    for (const bad of ['DELETE_LISTINGS', 'constructor', 'toString', '', null, 1]) assert.equal(isSupportAction(bad), false, String(bad));
  });
});

describe('dotaz na podporu', () => {
  it('validace formuláře', () => {
    assert.equal(NewTicketDto.safeParse({ topic: 'LISTING', message: 'Nejde mi nahrát fotky k inzerátu.' }).success, true);
    assert.equal(NewTicketDto.safeParse({ topic: 'HACK', message: 'Nejde mi nahrát fotky.' }).success, false);
    assert.equal(NewTicketDto.safeParse({ topic: 'OTHER', message: 'ok' }).success, false);
    assert.equal(NewTicketDto.safeParse({ topic: 'OTHER', message: 'x'.repeat(4001) }).success, false);
    assert.equal(supportEmail(' Jana@Example.CZ '), 'jana@example.cz');
    assert.equal(supportEmail('neni-email'), null);
    assert.equal(StaffReplyDto.parse({ message: ' Dobrý den ' }).close, false);
  });
  it('ukládá se jen cesta stránky na našem webu', () => {
    assert.equal(safePagePath('/inzerat/abc/kolo?k=tajne'), '/inzerat/abc/kolo');
    assert.equal(safePagePath('/hledat'), '/hledat');
    assert.equal(safePagePath('https://evil.example/x'), null);
    assert.equal(safePagePath('//evil.example/x'), null);
    assert.equal(safePagePath('javascript:alert(1)'), null);
    assert.equal(safePagePath(''), null);
  });
  it('číslo dotazu a klíč do odkazu', () => {
    const ref = makeTicketRef();
    assert.match(ref, /^PD-[2-9A-HJKMNP-Z]{6}$/);
    assert.equal(isTicketRef(ref), true);
    assert.equal(isTicketRef('PD-1234'), false);
    assert.equal(isTicketRef("PD-' OR 1"), false);
    const k = makeAccessKey();
    assert.ok(k.length >= 32 && k !== makeAccessKey());
    assert.equal(ticketUrl('https://www.dejinzerat.cz', { ref: 'PD-ABCDEF', accessKey: 'a b' }), 'https://www.dejinzerat.cz/podpora/PD-ABCDEF?k=a%20b');
  });
  it('kdo smí dotaz otevřít', () => {
    const t = { userId: 'u1', email: 'jana@example.cz', accessKey: 'K'.repeat(32) };
    const guest = { userId: null, email: 'jana@example.cz', accessKey: 'G'.repeat(32) };
    assert.equal(canAccessTicket(t, { id: 'u1', email: 'x@y.cz', emailVerified: false }, undefined), true);
    assert.equal(canAccessTicket(t, { id: 'u2', email: 'jana@example.cz', emailVerified: true }, undefined), false, 'cizí účet se stejným e-mailem nesmí k dotazu jiného účtu');
    assert.equal(canAccessTicket(guest, { id: 'u2', email: 'Jana@Example.cz', emailVerified: true }, undefined), true, 'ověřený e-mail vidí své dotazy psané bez přihlášení');
    assert.equal(canAccessTicket(guest, { id: 'u2', email: 'jana@example.cz', emailVerified: false }, undefined), false, 'neověřený e-mail ne');
    assert.equal(canAccessTicket(t, undefined, 'K'.repeat(32)), true);
    assert.equal(canAccessTicket(t, undefined, 'K'.repeat(31)), false);
    assert.equal(canAccessTicket(t, undefined, undefined), false);
  });
  it('e-maily: obsah uživatele je escapovaný, odkaz s klíčem, tým jde do administrace', () => {
    const t = { ref: 'PD-ABCDEF', accessKey: 'klic', topic: 'SCAM', name: '<b>Jana</b>', email: 'jana@example.cz', pageUrl: '/inzerat/1/kolo' };
    const r = receivedMail(t, 'Ahoj <script>alert(1)</script>\n\nDruhý odstavec', 'https://www.dejinzerat.cz');
    assert.ok(!r.html.includes('<script>') && r.html.includes('&lt;script&gt;') && !r.html.includes('<b>Jana</b>'));
    assert.ok(r.html.includes('/podpora/PD-ABCDEF?k=klic') && r.subject.includes('PD-ABCDEF'));
    const a = replyMail(t, 'Dobrý den,\nposíláme postup.', 'https://www.dejinzerat.cz', true);
    assert.ok(a.html.includes('posíláme postup') && a.html.includes('vyřízený'));
    const s = staffMail(t, 'Text', 'https://www.dejinzerat.cz/admin/podpora?dotaz=x', true);
    assert.ok(s.subject.includes('Podvod') && s.html.includes('/admin/podpora?dotaz=x') && s.html.includes('/inzerat/1/kolo'));
  });
  it('rychlá odpověď: odkaz jen na náš web nebo https, akce jen povolená', () => {
    const base = { question: 'Jak na to?', answer: 'Takhle se to dělá.' };
    assert.equal(FaqDto.parse({ ...base, linkUrl: '/cenik', linkLabel: 'Ceník' }).linkUrl, '/cenik');
    assert.equal(FaqDto.safeParse({ ...base, linkUrl: 'javascript:alert(1)', linkLabel: 'x' }).success, false);
    assert.equal(FaqDto.safeParse({ ...base, linkUrl: '//evil.example', linkLabel: 'x' }).success, false);
    assert.equal(FaqDto.safeParse({ ...base, linkUrl: '/\\evil.example', linkLabel: 'x' }).success, false);
    assert.equal(FaqDto.safeParse({ ...base, linkUrl: '/cenik' }).success, false, 'odkaz bez textu');
    const two = FaqDto.parse({ ...base, linkUrl: '/pridat-autobazar', linkLabel: 'Autobazar', link2Url: '/pridat-realitni-kancelar', link2Label: 'Realitní kancelář' });
    assert.equal(two.link2Url, '/pridat-realitni-kancelar');
    assert.equal(FaqDto.safeParse({ ...base, link2Url: 'javascript:alert(1)', link2Label: 'x' }).success, false, 'druhý odkaz stejně bezpečný');
    assert.equal(FaqDto.safeParse({ ...base, link2Url: '/cenik' }).success, false, 'druhý odkaz bez textu');
    assert.equal(FaqDto.parse({ ...base, action: 'RESET_PASSWORD' }).action, 'RESET_PASSWORD');
    assert.equal(FaqDto.safeParse({ ...base, action: 'DELETE_ACCOUNT' }).success, false);
  });
  it('zápis do podpory podléhá ochraně CSRF (žádná výjimka)', () => {
    const allowed = new Set(['https://www.dejinzerat.cz']);
    assert.equal(isTrustedWrite({ method: 'POST', path: '/support/tickets', origin: 'https://evil.example', hasCookie: true, hasBearer: false }, allowed), false);
    assert.equal(isTrustedWrite({ method: 'POST', path: '/support/tickets', origin: 'https://www.dejinzerat.cz', hasCookie: true, hasBearer: false }, allowed), true);
  });
});

describe('zprávy od administrace (docs/ZPRAVY-OD-ADMINISTRACE.md)', () => {
  it('příjemce: ID nebo e-mail je povinný, předmět a text s rozumnou délkou, e-mail se posílá ve výchozím stavu', () => {
    assert.equal(TeamMessageDto.safeParse({ subject: 'Ahoj světe', message: 'Text zprávy.' }).success, false);
    assert.equal(TeamMessageDto.safeParse({ userId: 'u1', subject: 'A', message: 'Text zprávy.' }).success, false);
    assert.equal(TeamMessageDto.safeParse({ userId: 'u1', subject: 'Ahoj světe', message: 'x' }).success, false);
    assert.equal(TeamMessageDto.safeParse({ userId: 'u1', subject: 'x'.repeat(121), message: 'Text zprávy.' }).success, false);
    const ok = TeamMessageDto.parse({ email: 'jan@example.cz', subject: '  Ahoj světe ', message: 'Text zprávy.' });
    assert.equal(ok.sendEmail, true);
    assert.equal(ok.subject, 'Ahoj světe');
  });
  it('e-mail neodchází na smazané účty a účty bez e-mailu (*.invalid)', () => {
    assert.equal(canEmail('jan@example.cz'), true);
    assert.equal(canEmail('deleted-abc@dejinzerat.invalid'), false);
    assert.equal(canEmail('LEGACY-1@stary-web.INVALID'), false);
    assert.equal(canEmail('bez-zavinace'), false);
  });
  it('e-mail se zprávou: escapovaný text i jméno, odkaz s klíčem, předmět', () => {
    const m = teamMessageMail({ ref: 'PD-ABCDEF', accessKey: 'k&y', topic: TEAM_MESSAGE_TOPIC, name: '<b>Jan</b>', email: 'jan@example.cz', subject: 'Fotky' }, 'Ahoj <script>x</script>\n\nDíky', 'https://www.dejinzerat.cz');
    assert.equal(m.subject, 'Fotky – zpráva od DEJINZERAT.cz');
    assert.ok(!m.html.includes('<script>') && !m.html.includes('<b>Jan'));
    assert.ok(m.html.includes('https://www.dejinzerat.cz/podpora/PD-ABCDEF?k=k%26y'));
  });
  it('téma MESSAGE má popisek, ale uživatel si ho ve formuláři vybrat nemůže', () => {
    assert.equal(supportTopicLabel(TEAM_MESSAGE_TOPIC), 'Zpráva od DEJINZERAT.cz');
    assert.equal(supportTopicLabel('ACCOUNT'), 'Účet a přihlášení');
    assert.equal(NewTicketDto.safeParse({ topic: TEAM_MESSAGE_TOPIC, message: 'Předstírám zprávu od týmu.' }).success, false);
  });
});
