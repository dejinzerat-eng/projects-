// Přihlášky autobazarů a realitních kanceláří – celý průběh proti skutečné databázi (po `pnpm seed`) a falešnému webu firmy:
// veřejná přihláška (chyby, past na roboty, opakované odeslání bez duplicit), e-maily firmě a správci, seznam v administraci,
// zamítnutí a vrácení, schválení (nový firemní účet + partner s XML importem), synchronizace, veřejný seznam firem,
// profil firmy se všemi nabídkami po stránkách, schválení k existujícímu účtu a oprávnění.
// Spuštění: `pnpm --filter @dej/api partners:e2e` (GitHub kontrola ho pouští po importu feedů). Na konci po sobě vše uklidí.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const AUTO_EMAIL = 'autobazar.partners-e2e@example.cz';
const RK_EMAIL = 'reality.partners-e2e@example.cz';
const NOTIFY = 'obchod.partners-e2e@example.cz';
const AUTO11_EMAIL = 'autobazar11.partners-e2e@example.cz';
const EMAILS = [AUTO_EMAIL, RK_EMAIL, AUTO11_EMAIL];

// ---------- falešný web autobazaru (65 vozů → profil se načítá po stránkách po 60) ----------
const cars = Array.from({ length: 65 }, (_, i) => ({ id: `PE2E-${i + 1}`, title: `Škoda Fabia ${i + 1}`, price: 100000 + i * 1000 }));
const xml = () => `<?xml version="1.0" encoding="UTF-8"?><inzeraty>${cars.map((c) => `
  <inzerat><id>${c.id}</id><nazev>${c.title}</nazev><popis>Servisní knížka, nehavarováno, první majitel.</popis><cena>${c.price}</cena>
  <kategorie>Osobní automobily</kategorie><mesto>Brno</mesto><parametr nazev="Značka">Škoda</parametr><parametr nazev="Rok výroby">2018</parametr></inzerat>`).join('')}
</inzeraty>`;
const web = createServer((req, res) => {
  if (req.url === '/sklad.xml') { res.setHeader('content-type', 'application/xml; charset=utf-8'); return res.end(xml()); }
  res.statusCode = 404; res.end();
});
const mails = [];
const resend = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => { mails.push(JSON.parse(body)); res.setHeader('content-type', 'application/json'); res.end('{"id":"test"}'); });
});
await new Promise((ok) => web.listen(0, '127.0.0.1', ok));
await new Promise((ok) => resend.listen(0, '127.0.0.1', ok));
const feedUrl = `http://127.0.0.1:${web.address().port}/sklad.xml`;

// ---------- API ----------
const port = process.env.PARTNERS_E2E_PORT ?? '4130';
const base = `http://127.0.0.1:${port}`;
const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
const api = spawn(process.execPath, ['dist/main.js'], {
  env: {
    ...process.env, PORT: port, DISABLE_JOBS: '1', MEILI_URL: '', FEED_ALLOW_PRIVATE: '1', TURNSTILE_SECRET: '', TURNSTILE_SITE_KEY: '',
    RESEND_API_KEY: 'test-key', RESEND_API_URL: `http://127.0.0.1:${resend.address().port}`, PARTNER_NOTIFY_EMAIL: NOTIFY, OPERATOR_EMAIL: 'podpora@example.cz',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
api.stdout.on('data', (d) => (log += d));
api.stderr.on('data', (d) => (log += d));

let cookie = '';
let ip = 1;
const call = async (path, method = 'GET', body, opts = {}) => {
  const r = await fetch(base + path, {
    method,
    // každé odeslání přihlášky „z jiné adresy“, ať test nenarazí na limit 3 přihlášky / minutu (ten ověřujeme zvlášť)
    headers: { cookie: opts.anonymous ? '' : cookie, origin: webOrigin, 'x-forwarded-for': opts.ip ?? `10.9.0.${ip++}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json().catch(() => null), headers: r.headers };
};
const checks = [];
const check = async (name, fn) => {
  try { await fn(); checks.push(`ok   ${name}`); } catch (e) { checks.push(`FAIL ${name}: ${e.message}`); }
};
const syncAll = async (feedId) => {
  for (let i = 0; i < 50; i++) {
    const r = await call(`/admin/feeds/${feedId}/sync`, 'POST', {});
    assert.equal(r.status, 201, JSON.stringify(r.body));
    if (r.body.done) return r.body.run;
  }
  throw new Error('synchronizace neskončila');
};

const DUMMY = (i) => `promo${i}.partners-e2e@example.cz`;
async function cleanup() {
  await prisma.user.deleteMany({ where: { email: { in: Array.from({ length: 12 }, (_, i) => DUMMY(i)) } } });
  await prisma.partnerApplication.deleteMany({ where: { email: { in: EMAILS } } });
  for (const email of EMAILS) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) continue;
    const ls = await prisma.listing.findMany({ where: { userId: user.id }, select: { id: true } });
    await prisma.listingImage.deleteMany({ where: { listingId: { in: ls.map((l) => l.id) } } });
    await prisma.listing.deleteMany({ where: { userId: user.id } });
    await prisma.partnerFeed.deleteMany({ where: { userId: user.id } });
    await prisma.verificationToken.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
}

const application = (over = {}) => ({
  kind: 'AUTO', companyName: 'Autobazar E2E s.r.o.', companyId: '27082440', contactName: 'Jan Tester', email: AUTO_EMAIL, phone: '777 123 456',
  website: 'www.autobazar-e2e.cz', feedUrl, noFeed: false, city: 'Brno', listingCount: 65, note: 'Používáme program AutoSoft.', consent: true, ...over,
});

let autoApp, rkApp, feedId, userId, promoBefore;
try {
  await cleanup();
  const deadline = Date.now() + 30_000;
  for (;;) {
    if (api.exitCode !== null) throw new Error(`API skončilo s kódem ${api.exitCode}`);
    try { if ((await fetch(`${base}/health`)).ok) break; } catch {}
    if (Date.now() > deadline) throw new Error('API nenaběhlo do 30 s');
    await new Promise((r) => setTimeout(r, 500));
  }

  await check('přihláška: srozumitelné chyby (IČO, telefon, souhlas, chybějící feed)', async () => {
    let r = await call('/partner-applications', 'POST', application({ companyId: '12345678' }));
    assert.equal(r.status, 400); assert.match(r.body.message, /IČO/);
    r = await call('/partner-applications', 'POST', application({ phone: '12' }));
    assert.equal(r.status, 400); assert.match(r.body.message, /telefon/i);
    r = await call('/partner-applications', 'POST', application({ consent: false }));
    assert.equal(r.status, 400); assert.match(r.body.message, /souhlas/);
    r = await call('/partner-applications', 'POST', application({ feedUrl: '' }));
    assert.equal(r.status, 400); assert.equal(r.body.field, 'feedUrl');
    assert.equal(await prisma.partnerApplication.count({ where: { email: AUTO_EMAIL } }), 0);
  });

  await check('past na roboty: tváří se jako úspěch, nic neuloží ani nepošle', async () => {
    const before = mails.length;
    const r = await call('/partner-applications', 'POST', application({ fax: 'spam' }));
    assert.equal(r.status, 201);
    assert.match(r.body.ref, /^SP-/);
    assert.equal(await prisma.partnerApplication.count({ where: { email: AUTO_EMAIL } }), 0);
    assert.equal(mails.length, before);
  });

  await check('přihláška autobazaru se uloží, firma i správce dostanou e-mail', async () => {
    const before = mails.length;
    const r = await call('/partner-applications', 'POST', application({ email: '  Autobazar.Partners-E2E@Example.cz ' }), { anonymous: true });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.match(r.body.ref, /^SP-\d{4}-[2-9A-HJKMNP-Z]{6}$/);
    assert.equal(r.body.updated, false);
    autoApp = await prisma.partnerApplication.findUnique({ where: { ref: r.body.ref } });
    assert.equal(autoApp.email, AUTO_EMAIL);
    assert.equal(autoApp.phone, '+420777123456');
    assert.equal(autoApp.showPhone, true, 'telefon se ve výchozím stavu ukazuje');
    assert.equal(autoApp.website, 'https://www.autobazar-e2e.cz');
    assert.equal(autoApp.status, 'NEW');
    assert.ok(autoApp.consentAt);
    const sent = mails.slice(before);
    const toFirm = sent.find((m) => m.to === AUTO_EMAIL);
    const toAdmin = sent.find((m) => m.to === NOTIFY);
    assert.ok(toFirm, 'e-mail firmě');
    assert.ok(toFirm.subject.includes(r.body.ref));
    assert.equal(toFirm.reply_to, 'podpora@example.cz');
    assert.ok(toAdmin, 'e-mail správci');
    assert.match(toAdmin.subject, /^Nová přihláška: Autobazar E2E s\.r\.o\. \(Autobazar\)/);
    assert.ok(toAdmin.html.includes(`/admin/partneri?zadost=${autoApp.id}`));
  });

  await check('opakované odeslání stejné firmy aktualizuje přihlášku (žádná duplicita)', async () => {
    const r = await call('/partner-applications', 'POST', application({ note: 'Oprava: máme 70 vozů.', listingCount: 70 }));
    assert.equal(r.status, 201);
    assert.equal(r.body.ref, autoApp.ref);
    assert.equal(r.body.updated, true);
    assert.equal(await prisma.partnerApplication.count({ where: { email: AUTO_EMAIL } }), 1);
    assert.equal((await prisma.partnerApplication.findUnique({ where: { id: autoApp.id } })).listingCount, 70);
  });

  await check('realitka bez XML feedu („ozvěte se mi“)', async () => {
    const before = mails.length;
    const r = await call('/partner-applications', 'POST', application({ kind: 'REALITY', email: RK_EMAIL, companyName: 'Reality E2E s.r.o.', feedUrl: '', noFeed: true, website: '', phone: '603 111 222', hidePhone: true }));
    assert.equal(r.status, 201, JSON.stringify(r.body));
    rkApp = await prisma.partnerApplication.findUnique({ where: { ref: r.body.ref } });
    assert.equal(rkApp.showPhone, false, '„Neukazovat telefon“');
    assert.match(mails.slice(before).find((m) => m.to === NOTIFY).html, /Telefon na webu<\/td><td>neukazovat/);
    assert.equal(rkApp.kind, 'REALITY');
    assert.equal(rkApp.feedUrl, null);
    assert.equal(rkApp.noFeed, true);
  });

  await check('limit: nejvýše 3 přihlášky za minutu z jedné adresy', async () => {
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await call('/partner-applications', 'POST', { kind: 'AUTO' }, { ip: '10.9.9.9' })).status);
    assert.deepEqual(codes, [400, 400, 400, 429]);
  });

  await check('administrace: bez přihlášení ani bez oprávnění nic', async () => {
    assert.equal((await call('/admin/partner-applications')).status, 401);
    assert.equal((await call(`/admin/partner-applications/${autoApp.id}/approve`, 'POST', { name: 'X', url: feedUrl })).status, 401);
    const login = await call('/auth/login', 'POST', { email: 'admin@dejinzerat.cz', password: process.env.ADMIN_PASSWORD ?? 'Admin12345' });
    assert.equal(login.status, 201, `přihlášení admina: ${login.status}`);
    cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  });

  await check('seznam nových přihlášek s počty podle stavu', async () => {
    const r = await call('/admin/partner-applications');
    assert.equal(r.status, 200);
    assert.equal(r.body.status, 'NEW');
    const mine = r.body.rows.filter((a) => EMAILS.includes(a.email));
    assert.equal(mine.length, 2);
    assert.ok(r.body.counts.NEW >= 2);
    assert.equal(mine.find((a) => a.email === AUTO_EMAIL).account, null);
  });

  await check('zamítnutí (s e-mailem) a vrácení mezi nové', async () => {
    const before = mails.length;
    let r = await call(`/admin/partner-applications/${rkApp.id}/reject`, 'POST', { reason: 'Nejdřív prosím pošlete XML feed.', notify: true });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const m = mails.slice(before).find((x) => x.to === RK_EMAIL);
    assert.ok(m && m.html.includes('Nejdřív prosím pošlete XML feed.'));
    assert.equal((await call(`/admin/partner-applications/${rkApp.id}/reject`, 'POST', {})).status, 400);
    r = await call('/admin/partner-applications?stav=REJECTED');
    assert.ok(r.body.rows.some((a) => a.id === rkApp.id));
    r = await call(`/admin/partner-applications/${rkApp.id}/reopen`, 'POST');
    assert.equal(r.status, 201);
    assert.equal((await prisma.partnerApplication.findUnique({ where: { id: rkApp.id } })).status, 'NEW');
  });

  await check('akce „prvních 10 firem“: veřejný stav volných míst', async () => {
    const r = await call('/partners/promo', 'GET', undefined, { anonymous: true });
    assert.equal(r.status, 200);
    assert.equal(r.body.AUTO.limit, 10);
    assert.equal(r.body.AUTO.years, 1);
    assert.equal(r.body.REALITY.years, 1);
    assert.equal(r.body.AUTO.left, 10 - r.body.AUTO.used);
    promoBefore = r.body;
  });

  await check('schválení: nový firemní účet + partner s XML importem + e-mail s odkazem na heslo', async () => {
    assert.equal((await call(`/admin/partner-applications/${autoApp.id}/approve`, 'POST', { name: 'X', url: 'ftp://x.cz/a.xml' })).status, 400);
    const before = mails.length;
    const r = await call(`/admin/partner-applications/${autoApp.id}/approve`, 'POST', { name: 'Autobazar E2E', url: feedUrl, format: 'auto', defaultCity: 'Brno', requireApproval: true, notify: true });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.newAccount, true);
    assert.equal(r.body.mailed, true);
    feedId = r.body.feedId; userId = r.body.userId;
    const u = await prisma.user.findUnique({ where: { email: AUTO_EMAIL } });
    assert.equal(u.id, userId);
    assert.equal(u.isBusiness, true);
    assert.equal(u.companyName, 'Autobazar E2E s.r.o.');
    assert.equal(u.companyId, '27082440');
    assert.equal(u.partnerKind, 'AUTO');
    assert.equal(u.website, 'https://www.autobazar-e2e.cz');
    assert.equal(u.passwordHash, null);
    assert.equal(u.phone, '+420777123456');
    assert.equal(u.showPhone, true, 'telefon z přihlášky se zákazníkům ukazuje');
    assert.ok(u.partnerInvitedAt);
    // akce: firma je mezi prvními 10 → zdarma na 1 rok
    assert.ok(u.partnerPromoUntil, 'akce zapsaná k účtu');
    const years = (u.partnerPromoUntil.getTime() - Date.now()) / (365.25 * 24 * 3600_000);
    assert.ok(years > 0.99 && years < 1.01, `akce na ${years} let`);
    assert.ok(r.body.promoUntil);
    assert.equal(r.body.promoPlace, promoBefore.AUTO.used + 1);
    assert.equal((await call('/partners/promo', 'GET', undefined, { anonymous: true })).body.AUTO.used, promoBefore.AUTO.used + 1);
    const feed = await prisma.partnerFeed.findUnique({ where: { id: feedId } });
    assert.equal(feed.url, feedUrl);
    assert.equal(feed.userId, userId);
    assert.equal(feed.requireApproval, true);
    const app = await prisma.partnerApplication.findUnique({ where: { id: autoApp.id } });
    assert.equal(app.status, 'APPROVED');
    assert.equal(app.feedId, feedId);
    const m = mails.slice(before).find((x) => x.to === AUTO_EMAIL);
    assert.ok(m, 'e-mail o schválení');
    assert.match(m.html, /obnova-hesla\?token=/);
    assert.match(m.html, /mezi prvními 10 firmami/);
    assert.equal((await call(`/admin/partner-applications/${autoApp.id}/approve`, 'POST', { name: 'X', url: feedUrl })).status, 400);
    assert.ok(await prisma.auditLog.findFirst({ where: { action: 'partner_application.approve', targetId: feedId } }));
  });

  await check('veřejný seznam firem: bez zveřejněných nabídek firma ještě není vidět', async () => {
    const r = await call('/partners?typ=AUTO', 'GET', undefined, { anonymous: true });
    assert.equal(r.status, 200);
    assert.ok(!r.body.some((p) => p.id === userId));
    assert.equal((await call('/partners?typ=XYZ', 'GET', undefined, { anonymous: true })).status, 400);
  });

  await check('po synchronizaci a schválení: firma v seznamu autobazarů s počtem nabídek', async () => {
    const run = await syncAll(feedId);
    assert.equal(run.created, 65, JSON.stringify(run));
    const ok = await call(`/admin/feeds/${feedId}/approve-pending`, 'POST');
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    const r = await call('/partners?typ=AUTO', 'GET', undefined, { anonymous: true });
    const me = r.body.find((p) => p.id === userId);
    assert.ok(me, 'firma v seznamu');
    assert.equal(me.count, 65);
    assert.equal(me.name, 'Autobazar E2E s.r.o.');
    assert.equal(me.website, 'https://www.autobazar-e2e.cz');
    assert.equal(me.city, 'Brno');
    assert.equal(Object.keys(me).includes('email'), false, 'žádné kontakty v seznamu');
    assert.ok(!(await call('/partners?typ=REALITY', 'GET', undefined, { anonymous: true })).body.some((p) => p.id === userId));
  });

  await check('profil firmy: typ, web a celá nabídka po stránkách', async () => {
    const p = await call(`/users/${userId}`, 'GET', undefined, { anonymous: true });
    assert.equal(p.status, 200);
    assert.equal(p.body.partnerKind, 'AUTO');
    assert.equal(p.body.website, 'https://www.autobazar-e2e.cz');
    assert.equal(p.body.listingsTotal, 65);
    assert.equal(p.body.listingsPages, 2);
    assert.equal(p.body.listings.length, 60);
    const p2 = await call(`/users/${userId}/listings?page=2`, 'GET', undefined, { anonymous: true });
    assert.equal(p2.status, 200);
    assert.equal(p2.body.items.length, 5);
    const ids = new Set([...p.body.listings, ...p2.body.items].map((l) => l.id));
    assert.equal(ids.size, 65);
    assert.equal((await call(`/users/${userId}/listings?page=0`, 'GET', undefined, { anonymous: true })).status, 400);
  });

  await check('telefon firmy: tlačítko u inzerátu i v profilu, skrytí v administraci', async () => {
    const listing = await prisma.listing.findFirst({ where: { userId, status: 'ACTIVE' }, select: { id: true } });
    let d = await call(`/listings/${listing.id}`, 'GET', undefined, { anonymous: true });
    assert.equal(d.body.seller.hasPhone, true, 'u inzerátu je „Zobrazit telefon“');
    assert.equal((await call(`/listings/${listing.id}/phone`)).body.phone, '+420777123456');
    let p = await call(`/users/${userId}`, 'GET', undefined, { anonymous: true });
    assert.equal(p.body.hasPhone, true, 'v profilu firmy je „Zobrazit telefon“');
    assert.equal(JSON.stringify(p.body).includes('777123456'), false, 'číslo samo v profilu není (jen po kliknutí)');
    assert.equal((await call(`/users/${userId}/phone`, 'GET', undefined, { anonymous: true })).status, 401, 'jen pro přihlášené');
    assert.equal((await call(`/users/${userId}/phone`)).body.phone, '+420777123456');
    // detail partnera ukazuje telefon a volbu
    assert.equal((await call(`/admin/feeds/${feedId}`)).body.user.showPhone, true);
    // „Neukazovat telefon“ v detailu partnera
    let r = await call(`/admin/feeds/${feedId}/company`, 'PATCH', { phone: '777 123 456', showPhone: false });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    p = await call(`/users/${userId}`, 'GET', undefined, { anonymous: true });
    assert.equal(p.body.hasPhone, false);
    assert.equal((await call(`/users/${userId}/phone`)).status, 404);
    d = await call(`/listings/${listing.id}`, 'GET', undefined, { anonymous: true });
    assert.equal(d.body.seller.hasPhone, false);
    assert.equal((await call(`/listings/${listing.id}/phone`)).status, 404);
    // změna čísla a zase zobrazit; neplatné číslo nebo zobrazení bez čísla = chyba
    assert.equal((await call(`/admin/feeds/${feedId}/company`, 'PATCH', { phone: '123' })).status, 400);
    r = await call(`/admin/feeds/${feedId}/company`, 'PATCH', { phone: '+420 608 000 111', showPhone: true });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((await call(`/users/${userId}/phone`)).body.phone, '+420608000111');
    let u = await prisma.user.findUnique({ where: { id: userId } });
    assert.equal(u.showPhone, true);
    // jen web (bez telefonu) → telefon zůstane
    await call(`/admin/feeds/${feedId}/company`, 'PATCH', { website: 'www.autobazar-e2e.cz' });
    u = await prisma.user.findUnique({ where: { id: userId } });
    assert.equal(u.phone, '+420608000111');
    assert.equal(u.showPhone, true);
    // smazat telefon → tlačítko zmizí; zobrazit bez čísla nejde
    await call(`/admin/feeds/${feedId}/company`, 'PATCH', { phone: null });
    assert.equal((await call(`/users/${userId}`, 'GET', undefined, { anonymous: true })).body.hasPhone, false);
    assert.equal((await call(`/admin/feeds/${feedId}/company`, 'PATCH', { showPhone: true })).status, 400);
    await call(`/admin/feeds/${feedId}/company`, 'PATCH', { phone: '777 123 456', showPhone: true });
    assert.equal((await call(`/users/${userId}`, 'GET', undefined, { anonymous: true })).body.hasPhone, true);
    // soukromá osoba tlačítko v profilu nemá
    const priv = await prisma.user.findFirst({ where: { isBusiness: false, phone: { not: null }, showPhone: true, status: 'ACTIVE' }, select: { id: true } });
    if (priv) assert.equal((await call(`/users/${priv.id}/phone`)).status, 404);
  });

  await check('administrace partnera: změna seznamu firem a webu', async () => {
    let r = await call(`/admin/feeds/${feedId}/company`, 'PATCH', { website: 'nesmysl' });
    assert.equal(r.status, 400);
    r = await call(`/admin/feeds/${feedId}/company`, 'PATCH', { partnerKind: null });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    let u = await prisma.user.findUnique({ where: { id: userId } });
    assert.equal(u.partnerKind, null);
    assert.equal(u.website, 'https://www.autobazar-e2e.cz', 'web se nesmí smazat, když se neposílá');
    assert.ok(!(await call('/partners?typ=AUTO', 'GET', undefined, { anonymous: true })).body.some((p) => p.id === userId));
    r = await call(`/admin/feeds/${feedId}`, 'GET');
    assert.equal(r.body.user.partnerKind, null);
    await call(`/admin/feeds/${feedId}/company`, 'PATCH', { partnerKind: 'AUTO', website: 'autobazar-e2e.cz/nabidka' });
    u = await prisma.user.findUnique({ where: { id: userId } });
    assert.equal(u.partnerKind, 'AUTO');
    assert.equal(u.website, 'https://autobazar-e2e.cz/nabidka');
  });

  await check('akce: po obsazení 10 míst ukazuje 0 volných (web akci skryje), realitky mají svých 10', async () => {
    const st = (await call('/partners/promo', 'GET', undefined, { anonymous: true })).body;
    const until = new Date(Date.now() + 365 * 24 * 3600_000);
    for (let i = 0; i < st.AUTO.left; i++) await prisma.user.create({ data: { email: DUMMY(i), name: `Promo ${i}`, isBusiness: true, partnerKind: 'AUTO', partnerPromoUntil: until } });
    const after = (await call('/partners/promo', 'GET', undefined, { anonymous: true })).body;
    assert.equal(after.AUTO.left, 0);
    assert.equal(after.AUTO.used, 10);
    assert.equal(after.REALITY.used, promoBefore.REALITY.used, 'realitky mají vlastních 10 míst');
    const list = await call('/admin/partner-applications');
    assert.equal(list.body.promo.AUTO.left, 0);
  });

  await check('akce: 11. autobazar už místo nedostane, ani když správce akci zaškrtne', async () => {
    const sent = await call('/partner-applications', 'POST', application({ email: AUTO11_EMAIL, companyName: 'Autobazar Jedenáctý s.r.o.' }), { anonymous: true });
    assert.equal(sent.status, 201, JSON.stringify(sent.body));
    const app11 = await prisma.partnerApplication.findUnique({ where: { ref: sent.body.ref } });
    const r = await call(`/admin/partner-applications/${app11.id}/approve`, 'POST', { name: 'Autobazar 11', url: feedUrl, notify: false, promo: true });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.promoUntil, null, '11. firma akci nedostane');
    const u = await prisma.user.findUnique({ where: { email: AUTO11_EMAIL } });
    assert.equal(u.partnerKind, 'AUTO');
    assert.equal(u.partnerPromoUntil, null);
    const st = (await call('/partners/promo', 'GET', undefined, { anonymous: true })).body;
    assert.equal(st.AUTO.used, 10);
    assert.equal(st.AUTO.left, 0);
    assert.ok(st.REALITY.left > 0, 'realitky mají pořád volná místa');
  });

  await check('schválení k existujícímu účtu (firma už u nás je)', async () => {
    const existing = await prisma.user.create({ data: { email: RK_EMAIL, name: 'Reality E2E', isBusiness: true, companyName: 'Reality E2E s.r.o.' } });
    const list = await call('/admin/partner-applications');
    assert.equal(list.body.rows.find((a) => a.id === rkApp.id).account.id, existing.id);
    const r = await call(`/admin/partner-applications/${rkApp.id}/approve`, 'POST', { name: 'Reality E2E', url: feedUrl, notify: false, promo: false });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.newAccount, false);
    assert.equal(r.body.userId, existing.id);
    assert.equal(r.body.mailed, false);
    const u = await prisma.user.findUnique({ where: { id: existing.id } });
    assert.equal(u.partnerKind, 'REALITY');
    assert.equal(u.website, null);
    assert.equal(u.phone, '+420603111222', 'účet bez telefonu dostane číslo z přihlášky');
    assert.equal(u.showPhone, false, 'firma zaškrtla „Neukazovat telefon“');
    assert.equal(u.partnerPromoUntil, null, 'správce akci nezaškrtl');
    assert.equal(r.body.promoUntil, null);
  });
} catch (e) {
  checks.push(`FAIL příprava: ${e.message}`);
} finally {
  await cleanup().catch((e) => checks.push(`FAIL úklid: ${e.message}`));
  await prisma.$disconnect();
  api.kill();
  web.close();
  resend.close();
}

console.log(checks.join('\n'));
if (checks.some((c) => c.startsWith('FAIL'))) {
  console.log('\n--- log API ---\n' + log.slice(-4000));
  process.exit(1);
}
console.log(`\nPřihlášky autobazarů a realitních kanceláří: ${checks.length} kontrol v pořádku.`);
