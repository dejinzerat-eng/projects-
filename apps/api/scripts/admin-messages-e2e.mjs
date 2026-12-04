// Zprávy od administrace konkrétnímu uživateli (docs/ZPRAVY-OD-ADMINISTRACE.md) – celý průběh proti skutečné databázi
// (po `pnpm seed`) a falešnému Resendu: oprávnění, chyby, zpráva podle ID i e-mailu, k inzerátu, e-mail (escapovaný, s odkazem),
// zvoneček, odznak Zpráv, seznam a detail u uživatele, odpověď uživatele → zpět do Podpory a e-mail týmu, další zpráva týmu,
// účet bez e-mailu, smazaný účet, CSRF a export dat.
// Spuštění: `pnpm --filter @dej/api admin-messages:e2e`. Na konci po sobě vše uklidí.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const { listingPath } = require('@dej/shared');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

const TAG = 'admin-msg-e2e';
const USER = `jana.${TAG}@example.cz`;
const OTHER = `petr.${TAG}@example.cz`;
const AGENT = `agent.${TAG}@example.cz`;
const MOD = `moderator.${TAG}@example.cz`;
const NOTIFY = `tym.${TAG}@example.cz`;
const NOMAIL = `legacy-${TAG}@stary-web.invalid`;
const PASSWORD = 'Heslo12345';

const mails = [];
const resend = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => { mails.push(JSON.parse(body)); res.setHeader('content-type', 'application/json'); res.end('{"id":"test"}'); });
});
await new Promise((ok) => resend.listen(0, '127.0.0.1', ok));

const port = process.env.ADMIN_MESSAGES_E2E_PORT ?? '4141';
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
      cookie: opts.cookie ?? '', ...(opts.noOrigin ? {} : { origin: webOrigin }), 'x-forwarded-for': opts.ip ?? `10.9.0.${ip++}`,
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
  const users = await prisma.user.findMany({ where: { email: { contains: TAG } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.supportTicket.deleteMany({ where: { OR: [{ email: { contains: TAG } }, { userId: { in: ids } }] } });
  await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
  await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
  await prisma.listing.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

let jana, petr, agent, legacy, listing, listingUrl, ticket, cookieJana, cookiePetr, cookieAgent, cookieMod;
try {
  await cleanup();
  const hash = await bcrypt.hash(PASSWORD, 10);
  const now = new Date();
  const base_ = { passwordHash: hash, emailVerifiedAt: now, termsAcceptedAt: now };
  jana = await prisma.user.create({ data: { email: USER, name: 'Jana <b>E2E</b>', ...base_ } });
  petr = await prisma.user.create({ data: { email: OTHER, name: 'Petr E2E', ...base_ } });
  agent = await prisma.user.create({ data: { email: AGENT, name: 'Agentka E2E', role: 'SUPPORT', ...base_ } });
  await prisma.user.create({ data: { email: MOD, name: 'Moderátor E2E', role: 'MODERATOR', ...base_ } });
  legacy = await prisma.user.create({ data: { email: NOMAIL, name: 'Starý prodejce E2E', ...base_ } });
  const cat = await prisma.category.findFirst({ where: { parentId: { not: null } } });
  listing = await prisma.listing.create({ data: { userId: jana.id, categoryId: cat.id, title: 'Kolo E2E', slug: 'kolo-e2e', description: 'Testovací inzerát.', price: 1000, city: 'Brno', region: 'Jihomoravský', status: 'ACTIVE', expiresAt: new Date(Date.now() + 20 * 864e5) }, include: { category: { include: { parent: true } } } });
  // Odkaz na inzerát v nové podobě /kategorie/podkategorie/nazev-CISLO (docs/ADRESY-INZERATU.md)
  listingUrl = listingPath(listing);
  const deadline = Date.now() + 30_000;
  for (;;) {
    if (api.exitCode !== null) throw new Error(`API skončilo s kódem ${api.exitCode}`);
    try { if ((await fetch(`${base}/health`)).ok) break; } catch {}
    if (Date.now() > deadline) throw new Error('API nenaběhlo do 30 s');
    await new Promise((r) => setTimeout(r, 500));
  }
  [cookieJana, cookiePetr, cookieAgent, cookieMod] = [await login(USER), await login(OTHER), await login(AGENT), await login(MOD)];
  const msg = { userId: jana.id, subject: 'Doplňte prosím fotky', message: 'Dobrý den,\n\nk inzerátu prosím přidejte fotky <script>alert(1)</script>.' };

  await check('oprávnění: bez přihlášení 401, běžný uživatel a moderátor 403, bez Origin 403', async () => {
    assert.equal((await call('/admin/support/message', 'POST', msg)).status, 401);
    assert.equal((await call('/admin/support/message', 'POST', msg, { cookie: cookiePetr })).status, 403);
    assert.equal((await call('/admin/support/message', 'POST', msg, { cookie: cookieMod })).status, 403, 'moderátor nemá support.handle');
    assert.equal((await call('/admin/support/message', 'POST', msg, { cookie: cookieAgent, noOrigin: true })).status, 403, 'CSRF');
    assert.equal(await prisma.supportTicket.count({ where: { userId: jana.id } }), 0);
  });

  await check('srozumitelné chyby: bez příjemce, krátký předmět, neznámý e-mail, cizí inzerát', async () => {
    let r = await call('/admin/support/message', 'POST', { subject: 'Ahoj světe', message: 'Text zprávy.' }, { cookie: cookieAgent });
    assert.equal(r.status, 400); assert.match(r.body.message, /uživatele/);
    r = await call('/admin/support/message', 'POST', { ...msg, subject: 'A' }, { cookie: cookieAgent });
    assert.equal(r.status, 400); assert.match(r.body.message, /předmět/i);
    r = await call('/admin/support/message', 'POST', { email: `nikdo.${TAG}@example.cz`, subject: 'Ahoj světe', message: 'Text zprávy.' }, { cookie: cookieAgent });
    assert.equal(r.status, 404); assert.match(r.body.message, /nemá účet/);
    r = await call('/admin/support/message', 'POST', { ...msg, userId: petr.id, listingId: listing.id }, { cookie: cookieAgent });
    assert.equal(r.status, 400); assert.match(r.body.message, /nepatří/);
  });

  await check('zpráva k inzerátu: uloží se jako vlákno „od nás“, e-mail s odkazem (escapovaný), zvoneček, audit', async () => {
    mails.length = 0;
    const r = await call('/admin/support/message', 'POST', { ...msg, listingId: listing.id }, { cookie: cookieAgent });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.emailed, true);
    assert.equal(r.body.to.email, USER);
    ticket = await prisma.supportTicket.findUnique({ where: { id: r.body.id }, include: { messages: true } });
    assert.equal(ticket.fromTeam, true);
    assert.equal(ticket.topic, 'MESSAGE');
    assert.equal(ticket.subject, 'Doplňte prosím fotky');
    assert.equal(ticket.status, 'ANSWERED');
    assert.equal(ticket.userUnread, true);
    assert.equal(ticket.pageUrl, listingUrl);
    assert.match(listingUrl, new RegExp(`^/[a-z0-9-]+/[a-z0-9-]+/kolo-e2e-${listing.number}$`));
    assert.equal(ticket.messages.length, 1);
    assert.equal(ticket.messages[0].fromStaff, true);
    assert.equal(ticket.messages[0].staffId, agent.id);
    const m = mailsTo(USER);
    assert.equal(m.length, 1, 'jeden e-mail uživateli');
    assert.match(m[0].subject, /Doplňte prosím fotky – zpráva od DEJINZERAT\.cz/);
    assert.ok(m[0].html.includes(`/podpora/${ticket.ref}?k=`), 'odkaz s klíčem');
    assert.ok(!m[0].html.includes('<script>') && !m[0].html.includes('<b>E2E'), 'text i jméno escapované');
    assert.equal(m[0].reply_to ?? m[0].replyTo, NOTIFY, 'odpověď e-mailem jde týmu');
    assert.equal(mailsTo(NOTIFY).length, 0, 'tým nedostává upozornění na vlastní zprávu');
    const n = await prisma.notification.findFirst({ where: { userId: jana.id, link: `/podpora/${ticket.ref}` } });
    assert.ok(n && n.title === 'Nová zpráva od DEJINZERAT.cz' && n.body === 'Doplňte prosím fotky');
    const a = await prisma.auditLog.findFirst({ where: { actorId: agent.id, action: 'support.message' } });
    assert.ok(a, 'auditní záznam');
  });

  await check('uživatel: odznak Zpráv, seznam, detail bez jména agenta; přečtením odznak zmizí; cizí nevidí', async () => {
    let u = await call('/me/unread', 'GET', undefined, { cookie: cookieJana });
    assert.equal(u.body.messages, 1, 'odznak Zpráv počítá zprávu od týmu');
    const list = await call('/support/tickets', 'GET', undefined, { cookie: cookieJana });
    const row = list.body.find((t) => t.ref === ticket.ref);
    assert.ok(row && row.fromTeam === true && row.unread === true && row.subject === 'Doplňte prosím fotky');
    const one = await call(`/support/tickets/${ticket.ref}`, 'GET', undefined, { cookie: cookieJana });
    assert.equal(one.status, 200);
    assert.equal(one.body.fromTeam, true);
    assert.equal(one.body.about, listingUrl);
    assert.equal(JSON.stringify(one.body).includes('Agentka'), false, 'jméno agenta uživatel nevidí');
    assert.equal('accessKey' in one.body, false);
    u = await call('/me/unread', 'GET', undefined, { cookie: cookieJana });
    assert.equal(u.body.messages, 0);
    assert.equal(u.body.notifications, 0, 'upozornění ve zvonečku přečteno');
    assert.equal((await call(`/support/tickets/${ticket.ref}`, 'GET', undefined, { cookie: cookiePetr })).status, 404);
  });

  await check('odpověď uživatele: vlákno se vrátí do „Čeká na nás“ a tým dostane e-mail', async () => {
    mails.length = 0;
    const r = await call(`/support/tickets/${ticket.ref}/messages`, 'POST', { message: 'Dobře, fotky doplním večer.' }, { cookie: cookieJana });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const t = await prisma.supportTicket.findUnique({ where: { id: ticket.id } });
    assert.equal(t.status, 'OPEN');
    assert.equal(mailsTo(NOTIFY).length, 1);
    const list = await call('/admin/support?stav=OPEN', 'GET', undefined, { cookie: cookieAgent });
    const row = list.body.rows.find((x) => x.id === ticket.id);
    assert.ok(row && row.fromTeam === true && row.subject === 'Doplňte prosím fotky');
    const found = await call(`/admin/support?stav=ALL&q=${encodeURIComponent('fotky')}`, 'GET', undefined, { cookie: cookieAgent });
    assert.ok(found.body.rows.some((x) => x.id === ticket.id), 'hledání podle předmětu');
  });

  await check('další zpráva týmu do vlákna: e-mail „Re: předmět“, zvoneček „Nová zpráva“', async () => {
    mails.length = 0;
    const r = await call(`/admin/support/${ticket.id}/reply`, 'POST', { message: 'Děkujeme!', close: true }, { cookie: cookieAgent });
    assert.equal(r.status, 201);
    const m = mailsTo(USER)[0];
    assert.ok(m, 'e-mail uživateli');
    assert.match(m.subject, /^Re: Doplňte prosím fotky – zpráva od DEJINZERAT\.cz/);
    const n = await prisma.notification.findMany({ where: { userId: jana.id, readAt: null } });
    assert.equal(n.length, 1); assert.equal(n[0].title, 'Nová zpráva od DEJINZERAT.cz');
  });

  await check('zpráva podle e-mailu (velká písmena, mezery) bez e-mailové kopie', async () => {
    mails.length = 0;
    const r = await call('/admin/support/message', 'POST', { email: `  ${OTHER.toUpperCase()} `, subject: 'Vítejte na webu', message: 'Dobrý den, díky za registraci.', sendEmail: false }, { cookie: cookieAgent });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.to.id, petr.id);
    assert.equal(r.body.emailed, false);
    assert.equal(mails.length, 0, 'e-mail neodešel');
    assert.equal((await call('/me/unread', 'GET', undefined, { cookie: cookiePetr })).body.messages, 1);
  });

  await check('účet bez skutečného e-mailu (*.invalid): zpráva jen na web, e-mail se nezkouší', async () => {
    mails.length = 0;
    const r = await call('/admin/support/message', 'POST', { userId: legacy.id, subject: 'Nastavte si heslo', message: 'Dobrý den, nastavte si prosím heslo.' }, { cookie: cookieAgent });
    assert.equal(r.status, 201);
    assert.equal(r.body.emailed, false);
    assert.equal(mails.length, 0);
  });

  await check('smazaný účet: zprávu nejde poslat', async () => {
    const del = await prisma.user.create({ data: { email: `deleted-${TAG}x@dejinzerat.invalid`, name: 'Smazaný uživatel', status: 'BLOCKED' } });
    const r = await call('/admin/support/message', 'POST', { userId: del.id, subject: 'Ahoj světe', message: 'Text zprávy.' }, { cookie: cookieAgent });
    await prisma.user.delete({ where: { id: del.id } });
    assert.equal(r.status, 400); assert.match(r.body.message, /smazán/);
  });

  await check('uživatel nemůže sám založit vlákno „od týmu“ (téma MESSAGE)', async () => {
    const r = await call('/support/tickets', 'POST', { topic: 'MESSAGE', message: 'Předstírám zprávu od týmu.' }, { cookie: cookiePetr });
    assert.equal(r.status, 400);
  });

  await check('export dat obsahuje zprávu od týmu bez jména agenta', async () => {
    const exp = await call('/me/export', 'GET', undefined, { cookie: cookieJana });
    assert.equal(exp.status, 200);
    assert.ok(exp.body.supportTickets.some((t) => t.ref === ticket.ref));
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
console.log(`\nZprávy od administrace: ${checks.length} kontrol v pořádku.`);
