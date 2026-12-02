// Zákaznická podpora na webu (docs/PODPORA.md) – celý průběh proti skutečné databázi (po `pnpm seed`) a falešnému Resendu:
// rychlé odpovědi, dotaz bez přihlášení (chyby, past na roboty, e-maily, přístup jen s klíčem, limit), dotaz přihlášeného,
// dotazy napsané dřív bez přihlášení na ověřený e-mail, administrace (oprávnění, odpověď, upozornění, uzavření, znovuotevření),
// úprava rychlých odpovědí (jen bezpečné odkazy a akce), akce pomocníka jen na vlastní účet, CSRF a mazání po 12 měsících.
// Spuštění: `pnpm --filter @dej/api support:e2e`. Na konci po sobě vše uklidí.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const { runRetention } = require('../dist/users/gdpr.js');
const prisma = new PrismaClient();

const TAG = 'support-e2e';
const GUEST = `host${Date.now()}.${TAG}@example.cz`; // každý běh jiný e-mail – limit dotazů za hodinu je v Redisu
const USER = `jana.${TAG}@example.cz`;
const OTHER = `petr.${TAG}@example.cz`;
const AGENT = `agent.${TAG}@example.cz`;
const NOTIFY = `tym.${TAG}@example.cz`;
const PASSWORD = 'Heslo12345';

const mails = [];
const resend = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => { mails.push(JSON.parse(body)); res.setHeader('content-type', 'application/json'); res.end('{"id":"test"}'); });
});
await new Promise((ok) => resend.listen(0, '127.0.0.1', ok));

const port = process.env.SUPPORT_E2E_PORT ?? '4140';
const base = `http://127.0.0.1:${port}`;
const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
const api = spawn(process.execPath, ['dist/main.js'], {
  env: {
    ...process.env, PORT: port, DISABLE_JOBS: '1', MEILI_URL: '', TURNSTILE_SECRET: '', TURNSTILE_SITE_KEY: '',
    RESEND_API_KEY: 'test-key', RESEND_API_URL: `http://127.0.0.1:${resend.address().port}`, SUPPORT_NOTIFY_EMAIL: NOTIFY, OPERATOR_EMAIL: 'podpora@example.cz',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
api.stdout.on('data', (d) => (log += d));
api.stderr.on('data', (d) => (log += d));

let ip = 1;
const call = async (path, method = 'GET', body, opts = {}) => {
  const r = await fetch(base + path, {
    method,
    headers: {
      cookie: opts.cookie ?? '', ...(opts.noOrigin ? {} : { origin: webOrigin }), 'x-forwarded-for': opts.ip ?? `10.8.0.${ip++}`,
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json().catch(() => null), headers: r.headers };
};
async function login(email) {
  const r = await call('/auth/login', 'POST', { email, password: PASSWORD });
  assert.equal(r.status, 201, `přihlášení ${email}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}
const mailsTo = (to) => mails.filter((m) => [].concat(m.to).includes(to));
const checks = [];
const check = async (name, fn) => {
  try { await fn(); checks.push(`ok   ${name}`); } catch (e) { checks.push(`FAIL ${name}: ${e.message}`); }
};

async function cleanup() {
  await prisma.supportTicket.deleteMany({ where: { email: { contains: TAG } } });
  await prisma.supportFaq.deleteMany({ where: { question: { contains: TAG } } });
  const users = await prisma.user.findMany({ where: { email: { contains: TAG } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { action: { startsWith: 'support.' }, meta: { path: ['question'], string_contains: TAG } }] } });
  await prisma.listing.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

let jana, petr, agent, guestTicket, janaTicket, faqId, cookieJana, cookiePetr, cookieAgent;
try {
  await cleanup();
  const hash = await bcrypt.hash(PASSWORD, 10);
  const verified = new Date();
  jana = await prisma.user.create({ data: { email: USER, name: 'Jana E2E', passwordHash: hash, emailVerifiedAt: verified, termsAcceptedAt: verified } });
  petr = await prisma.user.create({ data: { email: OTHER, name: 'Petr E2E', passwordHash: hash, emailVerifiedAt: verified, termsAcceptedAt: verified } });
  agent = await prisma.user.create({ data: { email: AGENT, name: 'Agentka E2E', passwordHash: hash, emailVerifiedAt: verified, role: 'SUPPORT', termsAcceptedAt: verified } });
  const deadline = Date.now() + 30_000;
  for (;;) {
    if (api.exitCode !== null) throw new Error(`API skončilo s kódem ${api.exitCode}`);
    try { if ((await fetch(`${base}/health`)).ok) break; } catch {}
    if (Date.now() > deadline) throw new Error('API nenaběhlo do 30 s');
    await new Promise((r) => setTimeout(r, 500));
  }
  [cookieJana, cookiePetr, cookieAgent] = [await login(USER), await login(OTHER), await login(AGENT)];

  await check('rychlé odpovědi: výchozích 10 s akcemi, bez statistik', async () => {
    const r = await call('/support/faq');
    assert.equal(r.status, 200);
    assert.ok(r.body.length >= 10, `rychlých odpovědí: ${r.body.length}`);
    assert.deepEqual(r.body.filter((f) => f.action).map((f) => f.action).sort(), ['RENEW_LISTINGS', 'RESEND_VERIFICATION', 'RESET_PASSWORD']);
    const firm = r.body.find((f) => f.id === 'faq-default-10');
    if (firm) assert.deepEqual([firm.linkUrl, firm.link2Url], ['/pridat-autobazar', '/pridat-realitni-kancelar'], 'autobazar i realitní kancelář');
    assert.equal('views' in r.body[0], false);
    faqId = r.body[0].id;
    assert.equal((await call(`/support/faq/${faqId}/view`, 'POST')).status, 201);
    assert.equal((await call(`/support/faq/${faqId}/feedback`, 'POST', { helpful: true }, { ip: '10.7.7.7' })).status, 201);
    assert.equal((await call(`/support/faq/${faqId}/feedback`, 'POST', { helpful: true }, { ip: '10.7.7.7' })).status, 201);
    const f = await prisma.supportFaq.findUnique({ where: { id: faqId } });
    assert.ok(f.views >= 1);
    assert.equal(f.helpful >= 1, true);
  });

  await check('dotaz bez přihlášení: srozumitelné chyby a past na roboty', async () => {
    let r = await call('/support/tickets', 'POST', { topic: 'LISTING', message: 'Nejde mi přidat fotky k inzerátu.' });
    assert.equal(r.status, 400); assert.equal(r.body.field, 'email');
    r = await call('/support/tickets', 'POST', { topic: 'HACK', message: 'Nejde mi přidat fotky.', email: GUEST });
    assert.equal(r.status, 400); assert.match(r.body.message, /týká/);
    r = await call('/support/tickets', 'POST', { topic: 'OTHER', message: 'Ahoj', email: GUEST });
    assert.equal(r.status, 400);
    r = await call('/support/tickets', 'POST', { topic: 'OTHER', message: 'Kupte levné hodinky!!!', email: GUEST, fax: 'robot' });
    assert.equal(r.status, 201); assert.match(r.body.ref, /^PD-/);
    assert.equal(await prisma.supportTicket.count({ where: { email: GUEST } }), 0, 'robot nic neuložil');
  });

  await check('dotaz bez přihlášení: uloží se, potvrzení s odkazem, upozornění týmu (text escapovaný)', async () => {
    mails.length = 0;
    const r = await call('/support/tickets', 'POST', { topic: 'SCAM', message: 'Prodejce chce zálohu <script>alert(1)</script> přes kurýra.', email: ` ${GUEST.toUpperCase()} `, name: 'Host', pageUrl: '/inzerat/abc/kolo?k=x', faqId });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    guestTicket = await prisma.supportTicket.findUnique({ where: { ref: r.body.ref }, include: { messages: true } });
    assert.equal(guestTicket.email, GUEST);
    assert.equal(guestTicket.userId, null);
    assert.equal(guestTicket.pageUrl, '/inzerat/abc/kolo');
    assert.equal(guestTicket.faqId, faqId);
    assert.equal(guestTicket.status, 'OPEN');
    assert.equal(r.body.key, guestTicket.accessKey);
    const conf = mailsTo(GUEST)[0];
    assert.ok(conf, 'potvrzení uživateli');
    assert.ok(conf.html.includes(`/podpora/${guestTicket.ref}?k=`) && !conf.html.includes('<script>alert'));
    const staff = mailsTo(NOTIFY)[0];
    assert.ok(staff, 'upozornění týmu');
    assert.equal(staff.reply_to, GUEST);
    assert.ok(staff.html.includes(`/admin/podpora?dotaz=${guestTicket.id}`) && staff.subject.includes('Podvod'));
  });

  await check('dotaz bez přihlášení jde otevřít jen s klíčem z odkazu', async () => {
    assert.equal((await call(`/support/tickets/${guestTicket.ref}`)).status, 404);
    assert.equal((await call(`/support/tickets/${guestTicket.ref}?k=spatny-klic`)).status, 404);
    assert.equal((await call(`/support/tickets/${guestTicket.ref}`, 'GET', undefined, { cookie: cookiePetr })).status, 404, 'cizí přihlášený bez klíče ne');
    assert.equal((await call('/support/tickets/PD-NEEXIS')).status, 404);
    const r = await call(`/support/tickets/${guestTicket.ref}?k=${encodeURIComponent(guestTicket.accessKey)}`);
    assert.equal(r.status, 200);
    assert.equal(r.body.messages.length, 1);
    assert.equal(JSON.stringify(r.body).includes(guestTicket.accessKey), false, 'klíč se nevrací');
  });

  await check('limit: nejvýš 5 dotazů z jednoho e-mailu za hodinu', async () => {
    const statuses = [];
    for (let i = 0; i < 5; i++) statuses.push((await call('/support/tickets', 'POST', { topic: 'OTHER', message: `Další dotaz číslo ${i} k inzerátu.`, email: GUEST })).status);
    assert.deepEqual(statuses, [201, 201, 201, 201, 429]);
  });

  await check('přihlášený: e-mail z účtu, Moje dotazy, cizí dotaz nevidí', async () => {
    mails.length = 0;
    const r = await call('/support/tickets', 'POST', { topic: 'ACCOUNT', message: 'Chci změnit e-mail u účtu, jak na to?', email: 'cizi@example.cz' }, { cookie: cookieJana });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    janaTicket = await prisma.supportTicket.findUnique({ where: { ref: r.body.ref } });
    assert.equal(janaTicket.userId, jana.id);
    assert.equal(janaTicket.email, USER, 'e-mail účtu, ne z formuláře');
    assert.equal(janaTicket.name, 'Jana E2E');
    assert.equal(mailsTo('cizi@example.cz').length, 0);
    const mine = await call('/support/tickets', 'GET', undefined, { cookie: cookieJana });
    assert.deepEqual(mine.body.map((t) => t.ref), [janaTicket.ref]);
    assert.equal((await call(`/support/tickets/${janaTicket.ref}`, 'GET', undefined, { cookie: cookieJana })).status, 200);
    assert.equal((await call(`/support/tickets/${janaTicket.ref}`, 'GET', undefined, { cookie: cookiePetr })).status, 404);
    assert.equal((await call('/support/tickets')).status, 401);
  });

  await check('dotaz napsaný dřív bez přihlášení se ukáže účtu s ověřeným stejným e-mailem', async () => {
    const t = await prisma.supportTicket.create({ data: { ref: 'PD-E2EZZZ', accessKey: `k-${Date.now()}`, email: OTHER, topic: 'OTHER', messages: { create: { body: 'Psal jsem bez přihlášení.' } } } });
    const mine = await call('/support/tickets', 'GET', undefined, { cookie: cookiePetr });
    assert.deepEqual(mine.body.map((x) => x.ref), [t.ref]);
    assert.equal((await call(`/support/tickets/${t.ref}`, 'GET', undefined, { cookie: cookiePetr })).status, 200);
    assert.equal((await call(`/support/tickets/${t.ref}`, 'GET', undefined, { cookie: cookieJana })).status, 404);
    await prisma.supportTicket.delete({ where: { id: t.id } });
  });

  await check('administrace: jen s oprávněním support.handle (role Zákaznická podpora ano, běžný uživatel ne)', async () => {
    assert.equal((await call('/admin/support', 'GET', undefined, { cookie: cookieJana })).status, 403);
    assert.equal((await call('/admin/support-faq', 'GET', undefined, { cookie: cookieJana })).status, 403);
    assert.equal((await call('/admin/support')).status, 401);
    const r = await call(`/admin/support?q=${encodeURIComponent(TAG)}`, 'GET', undefined, { cookie: cookieAgent });
    assert.equal(r.status, 200);
    assert.equal(r.body.status, 'OPEN');
    assert.ok(r.body.rows.some((t) => t.id === janaTicket.id) && r.body.rows.some((t) => t.id === guestTicket.id));
    const byRef = await call(`/admin/support?stav=ALL&q=${janaTicket.ref.toLowerCase()}`, 'GET', undefined, { cookie: cookieAgent });
    assert.deepEqual(byRef.body.rows.map((t) => t.id), [janaTicket.id]);
    const d = await call(`/admin/support/${guestTicket.id}`, 'GET', undefined, { cookie: cookieAgent });
    assert.equal(d.status, 200);
    assert.equal('accessKey' in d.body, false);
    assert.equal(d.body.account, null);
    assert.ok(d.body.faqQuestion);
    const dj = await call(`/admin/support/${janaTicket.id}`, 'GET', undefined, { cookie: cookieAgent });
    assert.equal(dj.body.account.id, jana.id);
    assert.equal(dj.body.account.linked, true);
  });

  await check('odpověď podpory: e-mail, upozornění v účtu, stav, jméno člena týmu uživatel nevidí', async () => {
    mails.length = 0;
    const r = await call(`/admin/support/${janaTicket.id}/reply`, 'POST', { message: 'Dobrý den,\n\ne-mail změníte v Nastavení účtu.' }, { cookie: cookieAgent });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.status, 'ANSWERED');
    assert.equal(r.body.messages.at(-1).staffName, 'Agentka E2E');
    const m = mailsTo(USER)[0];
    assert.ok(m && m.subject.includes(janaTicket.ref) && m.html.includes('Nastavení účtu') && m.html.includes(`/podpora/${janaTicket.ref}?k=`));
    const n = await prisma.notification.findFirst({ where: { userId: jana.id, type: 'support' } });
    assert.ok(n && n.link === `/podpora/${janaTicket.ref}` && !n.readAt);
    const mine = await call('/support/tickets', 'GET', undefined, { cookie: cookieJana });
    assert.equal(mine.body[0].unread, true);
    const open = await call(`/support/tickets/${janaTicket.ref}`, 'GET', undefined, { cookie: cookieJana });
    assert.equal(open.body.messages.at(-1).fromStaff, true);
    assert.equal(JSON.stringify(open.body).includes('Agentka'), false);
    assert.equal((await prisma.supportTicket.findUnique({ where: { id: janaTicket.id } })).userUnread, false, 'otevřením přečteno');
    assert.ok((await prisma.notification.findUnique({ where: { id: n.id } })).readAt, 'upozornění přečteno');
    assert.equal(await prisma.auditLog.count({ where: { action: 'support.reply', targetId: janaTicket.id } }), 1);
  });

  await check('uživatel doplní dotaz → čeká na nás a tým dostane upozornění; uzavření a znovuotevření', async () => {
    mails.length = 0;
    let r = await call(`/support/tickets/${guestTicket.ref}/messages`, 'POST', { message: 'Ještě posílám odkaz na ten inzerát.', key: guestTicket.accessKey });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.messages.length, 2);
    assert.equal(mailsTo(NOTIFY)[0]?.subject.includes('Doplnění'), true);
    assert.equal((await call(`/support/tickets/${guestTicket.ref}/messages`, 'POST', { message: 'Bez klíče to nejde.' })).status, 404);
    r = await call(`/admin/support/${guestTicket.id}/reply`, 'POST', { message: 'Inzerát jsme zablokovali, děkujeme.', close: true }, { cookie: cookieAgent });
    assert.equal(r.body.status, 'CLOSED');
    assert.ok(mailsTo(GUEST).at(-1).html.includes('vyřízený'));
    r = await call(`/support/tickets/${guestTicket.ref}/messages`, 'POST', { message: 'Děkuji, ještě jedna otázka.', key: guestTicket.accessKey });
    assert.equal(r.body.status, 'OPEN', 'zpráva od uživatele dotaz znovu otevře');
    r = await call(`/admin/support/${guestTicket.id}/status`, 'POST', { status: 'CLOSED' }, { cookie: cookieAgent });
    assert.equal(r.body.status, 'CLOSED');
    r = await call(`/admin/support/${guestTicket.id}/status`, 'POST', { status: 'OPEN' }, { cookie: cookieAgent });
    assert.equal(r.body.status, 'OPEN');
  });

  await check('rychlé odpovědi v administraci: jen bezpečné odkazy a akce z pevného seznamu', async () => {
    const base = { question: `Otázka ${TAG}`, answer: 'Odpověď pro test.', keywords: 'test' };
    let r = await call('/admin/support-faq', 'POST', { ...base, linkUrl: 'javascript:alert(1)', linkLabel: 'Klik' }, { cookie: cookieAgent });
    assert.equal(r.status, 400);
    r = await call('/admin/support-faq', 'POST', { ...base, linkUrl: '//evil.example', linkLabel: 'Klik' }, { cookie: cookieAgent });
    assert.equal(r.status, 400);
    r = await call('/admin/support-faq', 'POST', { ...base, action: 'DELETE_ALL_USERS' }, { cookie: cookieAgent });
    assert.equal(r.status, 400);
    r = await call('/admin/support-faq', 'POST', { ...base, link2Url: '//evil.example', link2Label: 'Klik' }, { cookie: cookieAgent });
    assert.equal(r.status, 400, 'druhý odkaz jen bezpečný');
    r = await call('/admin/support-faq', 'POST', { ...base, linkUrl: '/cenik', linkLabel: 'Ceník', link2Url: '/napoveda', link2Label: 'Nápověda', action: 'RENEW_LISTINGS' }, { cookie: cookieAgent });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const id = r.body.id;
    let pub = await call('/support/faq');
    assert.equal(pub.body.at(-1).id, id, 'nová odpověď je poslední');
    assert.equal(pub.body.at(-1).link2Url, '/napoveda', 'druhý odkaz je i ve veřejném seznamu');
    const all = await call('/admin/support-faq', 'GET', undefined, { cookie: cookieAgent });
    const ids = all.body.map((f) => f.id);
    r = await call('/admin/support-faq/order', 'POST', { ids: [id, ...ids.filter((x) => x !== id)] }, { cookie: cookieAgent });
    assert.equal(r.body[0].id, id);
    pub = await call('/support/faq');
    assert.equal(pub.body[0].id, id, 'pořadí se projeví na webu');
    r = await call(`/admin/support-faq/${id}`, 'PUT', { ...base, active: false }, { cookie: cookieAgent });
    assert.equal(r.status, 200);
    pub = await call('/support/faq');
    assert.equal(pub.body.some((f) => f.id === id), false, 'skrytá se nezobrazí');
    assert.equal((await call(`/admin/support-faq/${id}`, 'DELETE', undefined, { cookie: cookieAgent })).status, 200);
    r = await call('/admin/support-faq/order', 'POST', { ids }, { cookie: cookieAgent });
    assert.equal(r.status, 409, 'smazaná odpověď v pořadí → seznam se změnil');
    r = await call('/admin/support-faq/order', 'POST', { ids: ids.filter((x) => x !== id) }, { cookie: cookieAgent });
    assert.equal(r.status, 201, 'původní pořadí zpět');
  });

  await check('akce pomocníka: jen vlastní účet (cizí inzerát prodloužit nejde)', async () => {
    const cat = await prisma.category.findFirst({ where: { parentId: { not: null } } });
    const l = await prisma.listing.create({ data: { userId: jana.id, categoryId: cat.id, title: 'Kolo E2E', slug: 'kolo-e2e', description: 'Testovací inzerát podpory.', price: 1000, city: 'Brno', region: 'Jihomoravský', status: 'ACTIVE', expiresAt: new Date(Date.now() + 2 * 864e5) } });
    assert.notEqual((await call(`/listings/${l.id}/renew`, 'POST', undefined, { cookie: cookiePetr })).status, 201, 'cizí inzerát');
    assert.equal((await call(`/listings/${l.id}/renew`, 'POST', undefined, { cookie: cookieJana })).status, 201);
    const after = await prisma.listing.findUnique({ where: { id: l.id } });
    assert.ok(after.expiresAt.getTime() > Date.now() + 20 * 864e5);
    assert.equal((await call('/auth/resend-verification', 'POST')).status, 401, 'bez přihlášení nic');
  });

  await check('CSRF: zápis z cizího webu neprojde', async () => {
    const r = await fetch(`${base}/support/tickets`, { method: 'POST', headers: { origin: 'https://evil.example', cookie: cookieJana, 'content-type': 'application/json' }, body: JSON.stringify({ topic: 'OTHER', message: 'Podvržená zpráva z cizího webu.' }) });
    assert.equal(r.status, 403);
    const r2 = await fetch(`${base}/admin/support/${janaTicket.id}/reply`, { method: 'POST', headers: { origin: 'https://evil.example', cookie: cookieAgent, 'content-type': 'application/json' }, body: JSON.stringify({ message: 'x' }) });
    assert.equal(r2.status, 403);
  });

  await check('GDPR: dotazy se smažou 12 měsíců po poslední zprávě, export je obsahuje', async () => {
    const old = new Date(); old.setMonth(old.getMonth() - 13);
    await prisma.supportTicket.update({ where: { id: guestTicket.id }, data: { lastMessageAt: old } });
    const res = await runRetention(prisma);
    assert.ok(res.support >= 1);
    assert.equal(await prisma.supportTicket.count({ where: { id: guestTicket.id } }), 0);
    assert.equal(await prisma.supportMessage.count({ where: { ticketId: guestTicket.id } }), 0, 'zprávy smazané s dotazem');
    assert.equal(await prisma.supportTicket.count({ where: { id: janaTicket.id } }), 1, 'nový zůstává');
    const exp = await call('/me/export', 'GET', undefined, { cookie: cookieJana });
    assert.equal(exp.status, 200);
    assert.equal(exp.body.supportTickets[0].ref, janaTicket.ref);
    assert.equal(JSON.stringify(exp.body.supportTickets).includes('Agentka'), false);
  });
} catch (e) {
  checks.push(`FAIL příprava: ${e.message}`);
} finally {
  await cleanup().catch((e) => checks.push(`FAIL úklid: ${e.message}`));
  await prisma.$disconnect();
  api.kill();
  resend.close();
}

console.log(checks.join('\n'));
if (checks.some((c) => c.startsWith('FAIL'))) {
  console.log('\n--- log API ---\n' + log.slice(-4000));
  process.exit(1);
}
console.log(`\nZákaznická podpora: ${checks.length} kontrol v pořádku.`);
