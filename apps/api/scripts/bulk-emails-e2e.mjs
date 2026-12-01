// Hromadné e-maily (Administrace › Hromadné e-maily) proti skutečné databázi (po `pnpm seed`) a falešnému Resendu:
// kdo e-mail dostane (souhlas, ověření, blokace), náhled, zkušební e-mail, potvrzení počtu, dávkové rozeslání
// (vadná adresa, mezitím odhlášený), zastavení a pokračování, zámek proti dvěma oknům, odhlášení jedním kliknutím
// z poštovního programu, Nastavení účtu, souhlas při registraci, oprávnění.
// Spuštění: `pnpm --filter @dej/api bulk-emails:e2e`. Na konci po sobě uklidí.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const TAG = 'bulk-e2e';
const BAD = `spatna.${TAG}@example.cz`;

// ---------- falešné API Resend ----------
const mails = []; // { path, body }
let throttle = 0;
const resend = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const m = JSON.parse(body);
    res.setHeader('content-type', 'application/json');
    if (throttle > 0) { throttle--; res.statusCode = 429; res.setHeader('retry-after', '1'); return res.end('{"message":"Too many requests"}'); }
    const list = Array.isArray(m) ? m : [m];
    const to = (x) => (Array.isArray(x.to) ? x.to[0] : x.to);
    if (list.some((x) => to(x) === BAD)) { res.statusCode = 422; return res.end('{"message":"Invalid `to` field"}'); }
    for (const x of list) mails.push({ path: req.url, to: to(x), subject: x.subject, html: x.html, headers: x.headers ?? null, batch: Array.isArray(m) });
    res.end(Array.isArray(m) ? JSON.stringify({ data: list.map(() => ({ id: 'x' })) }) : '{"id":"x"}');
  });
});
await new Promise((ok) => resend.listen(0, '127.0.0.1', ok));

// ---------- API ----------
const port = process.env.BULK_E2E_PORT ?? '4151';
const base = `http://127.0.0.1:${port}`;
const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
const api = spawn(process.execPath, ['dist/main.js'], {
  env: { ...process.env, PORT: port, DISABLE_JOBS: '1', MEILI_URL: '', TURNSTILE_SECRET: '', TURNSTILE_SITE_KEY: '', MAIL_INTERVAL_MS: '0', RESEND_API_KEY: 'test-key', RESEND_API_URL: `http://127.0.0.1:${resend.address().port}` },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
api.stdout.on('data', (d) => (log += d));
api.stderr.on('data', (d) => (log += d));

const checks = [];
const check = async (name, fn) => {
  try { await fn(); checks.push(`ok   ${name}`); } catch (e) { checks.push(`FAIL ${name}: ${e.message}`); }
};
let ipSeq = 10;
const ipNet = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
const freshIp = () => `${ipNet}.${ipSeq++}`;
async function call(path, method = 'GET', body, cookie = '', headers = {}) {
  const r = await fetch(base + path, {
    method, headers: { cookie, origin: webOrigin, 'x-forwarded-for': freshIp(), ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json().catch(() => null), headers: r.headers };
}
async function login(email, password) {
  const r = await call('/auth/login', 'POST', { email, password });
  assert.equal(r.status, 201, `přihlášení ${email}: ${r.status}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}
async function cleanup() {
  const users = await prisma.user.findMany({ where: { email: { contains: TAG } }, select: { id: true } });
  await prisma.bulkEmail.deleteMany({ where: { subject: { contains: TAG } } });
  await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: users.map((u) => u.id) } }, { action: { startsWith: 'bulk_email.' }, meta: { path: ['subject'], string_contains: TAG } }] } });
  await prisma.refreshToken.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
  await prisma.verificationToken.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
  await prisma.user.deleteMany({ where: { email: { contains: TAG } } });
}
const sendAll = async (id, admin) => {
  for (let i = 0; i < 20; i++) {
    const r = await call(`/admin/bulk-emails/${id}/send`, 'POST', {}, admin);
    assert.equal(r.status, 200, `rozesílání: ${r.status} ${JSON.stringify(r.body)}`);
    if (r.body.error || !r.body.remaining) return r.body;
  }
  throw new Error('rozesílání neskončilo');
};

let demoNewsletter;
try {
  const deadline = Date.now() + 30_000;
  for (;;) {
    try { if ((await fetch(`${base}/health`)).ok) break; } catch { /* */ }
    if (Date.now() > deadline) throw new Error('API nenastartovalo');
    await new Promise((r) => setTimeout(r, 300));
  }
  await cleanup();
  const admin = await login('admin@dejinzerat.cz', process.env.ADMIN_PASSWORD ?? 'Admin12345');
  const demo = await login('demo1@dejinzerat.cz', 'Heslo1234');
  demoNewsletter = (await prisma.user.findUnique({ where: { email: 'demo1@dejinzerat.cz' }, select: { newsletter: true } })).newsletter;

  const aud = async (kind, audience) => (await call(`/admin/bulk-emails/audience?kind=${kind}&group=${audience.group}${audience.days ? `&days=${audience.days}` : ''}`, 'GET', undefined, admin)).body;
  const before = { news: await aud('NEWS', { group: 'all' }), service: await aud('SERVICE', { group: 'all' }), biz: await aud('NEWS', { group: 'business' }) };

  const now = new Date();
  const mk = (name, data) => prisma.user.create({ data: { email: `${name}.${TAG}@example.cz`, name, emailVerifiedAt: now, ...data } });
  const u = {
    yes: await mk('souhlas', { newsletter: true }),
    undecided: await mk('nerozhodnuty', {}),
    no: await mk('odhlaseny', { newsletter: false }),
    unverified: await mk('neovereny', { newsletter: true, emailVerifiedAt: null }),
    blocked: await mk('zablokovany', { newsletter: true, status: 'BLOCKED' }),
    bad: await prisma.user.create({ data: { email: BAD, name: 'Špatná adresa', emailVerifiedAt: now, newsletter: true } }),
    firm: await mk('firma', { newsletter: true, isBusiness: true, companyName: 'Firma s.r.o.' }),
  };

  await check('oprávnění: nepřihlášený 401, běžný uživatel 403', async () => {
    assert.equal((await call('/admin/bulk-emails')).status, 401);
    assert.equal((await call('/admin/bulk-emails', 'GET', undefined, demo)).status, 403);
    assert.equal((await call('/admin/bulk-emails/audience?kind=NEWS&group=all', 'GET', undefined, demo)).status, 403);
  });

  await check('počty: novinky jen se souhlasem, oznámení všem; neověření a zablokovaní nikdy', async () => {
    const news = await aud('NEWS', { group: 'all' });
    const service = await aud('SERVICE', { group: 'all' });
    assert.equal(news.recipients - before.news.recipients, 3, 'novinky: souhlas + špatná adresa + firma');
    assert.equal(service.recipients - before.service.recipients, 5, 'oznámení: i nerozhodnutý a odhlášený');
    assert.equal(news.excluded.noConsent - before.news.excluded.noConsent, 2);
    assert.equal(news.excluded.unverified - before.news.excluded.unverified, 1);
    assert.equal(news.excluded.blocked - before.news.excluded.blocked, 1);
    assert.equal((await aud('NEWS', { group: 'business' })).recipients - before.biz.recipients, 1);
    assert.equal(news.optIn, true);
    assert.equal(news.mailReady, true);
  });

  const draft = { kind: 'NEWS', subject: `Novinky ${TAG}`, body: 'Dobrý den,\n\nmáme **novou** funkci: https://www.dejinzerat.cz/pridat\n\nS pozdravem\nTým DEJINZERAT.cz', buttonLabel: 'Vyzkoušet', buttonUrl: 'https://www.dejinzerat.cz/pridat' };

  await check('kontrola formuláře: odkaz tlačítka jen https, text i odkaz zároveň', async () => {
    const r1 = await call('/admin/bulk-emails/preview', 'POST', { ...draft, buttonUrl: 'javascript:alert(1)' }, admin);
    assert.equal(r1.status, 400);
    const r2 = await call('/admin/bulk-emails/preview', 'POST', { ...draft, buttonLabel: '' }, admin);
    assert.equal(r2.status, 400);
  });

  await check('náhled: celý e-mail s logem, označením a žlutou poznámkou, nic neodejde', async () => {
    const r = await call('/admin/bulk-emails/preview', 'POST', draft, admin);
    assert.equal(r.status, 200);
    assert.ok(r.body.html.includes('/email/logo.png'));
    assert.ok(r.body.html.includes('Zkušební e-mail.'));
    assert.ok(r.body.html.includes('Toto je obchodní sdělení'));
    assert.ok(r.body.html.includes('<b>novou</b>'));
    assert.equal(mails.length, 0);
  });

  await check('zkušební e-mail jde jen administrátorovi s [ZKOUŠKA]', async () => {
    const r = await call('/admin/bulk-emails/test', 'POST', draft, admin);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.to, 'admin@dejinzerat.cz');
    assert.equal(mails.length, 1);
    assert.equal(mails[0].to, 'admin@dejinzerat.cz');
    assert.equal(mails[0].subject, `[ZKOUŠKA] ${draft.subject}`);
    mails.length = 0;
  });

  let newsId;
  await check('potvrzení: nesouhlasí-li počet, nic se nevytvoří; pak e-mail se seznamem příjemců', async () => {
    const expected = (await aud('NEWS', { group: 'all' })).recipients;
    const wrong = await call('/admin/bulk-emails', 'POST', { draft, audience: { group: 'all' }, expected: expected + 1, confirm: true }, admin);
    assert.equal(wrong.status, 409);
    assert.match(wrong.body.message, /změnil na/);
    const noConfirm = await call('/admin/bulk-emails', 'POST', { draft, audience: { group: 'all' }, expected }, admin);
    assert.equal(noConfirm.status, 400);
    const r = await call('/admin/bulk-emails', 'POST', { draft, audience: { group: 'all' }, expected, confirm: true }, admin);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.total, expected);
    newsId = r.body.id;
    assert.equal(await prisma.bulkEmailRecipient.count({ where: { emailId: newsId } }), expected);
  });

  await check('stejný e-mail podruhé hned po sobě nejde', async () => {
    const expected = (await aud('NEWS', { group: 'all' })).recipients;
    const r = await call('/admin/bulk-emails', 'POST', { draft, audience: { group: 'all' }, expected, confirm: true }, admin);
    assert.equal(r.status, 409);
  });

  await check('zámek: když se e-mail rozesílá v jiném okně, druhé okno počká', async () => {
    await prisma.bulkEmail.update({ where: { id: newsId }, data: { lockedUntil: new Date(Date.now() + 60_000) } });
    const r = await call(`/admin/bulk-emails/${newsId}/send`, 'POST', {}, admin);
    assert.equal(r.status, 409);
    await prisma.bulkEmail.update({ where: { id: newsId }, data: { lockedUntil: null } });
  });

  await check('rozeslání novinek: dávkou, vadná adresa jen chyba u ní, mezitím odhlášený přeskočen', async () => {
    await prisma.user.update({ where: { id: u.firm.id }, data: { newsletter: false } });
    throttle = 1; // jednou 429 – musí to zkusit znovu
    const res = await sendAll(newsId, admin);
    assert.equal(res.status, 'DONE');
    assert.equal(res.remaining, 0);
    assert.equal(res.failed, 1);
    assert.equal(res.skipped, 1);
    assert.equal(res.sent, res.total - 2);
    const got = mails.map((m) => m.to);
    assert.ok(got.includes(u.yes.email));
    assert.ok(!got.includes(BAD) && !got.includes(u.firm.email) && !got.includes(u.undecided.email) && !got.includes(u.no.email));
    assert.equal(new Set(got).size, got.length, 'nikdo dvakrát');
    const m = mails.find((x) => x.to === u.yes.email);
    assert.equal(m.subject, draft.subject);
    const rec = await prisma.bulkEmailRecipient.findFirst({ where: { emailId: newsId, userId: u.yes.id } });
    assert.equal(rec.status, 'SENT');
    assert.ok(m.html.includes(`/odhlaseni-novinek?t=${rec.token}`), 'vlastní odkaz na odhlášení');
    assert.ok(!m.html.includes('Zkušební e-mail'));
    assert.equal(m.headers['List-Unsubscribe'], `<${webOrigin}/api/newsletter/unsubscribe?t=${rec.token}>`);
    assert.equal(m.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  });

  await check('historie a detail: počty, chyba u vadné adresy, přeskočený', async () => {
    const h = await call('/admin/bulk-emails', 'GET', undefined, admin);
    const row = h.body.find((x) => x.id === newsId);
    assert.equal(row.status, 'DONE');
    assert.equal(row.audience, 'Všichni uživatelé');
    assert.equal(row.author, 'Administrátor');
    const d = await call(`/admin/bulk-emails/${newsId}`, 'GET', undefined, admin);
    assert.equal(d.status, 200);
    assert.deepEqual(d.body.problems.map((p) => [p.email, p.status]).sort(), [[BAD, 'FAILED'], [u.firm.email, 'SKIPPED']].sort());
    assert.ok(d.body.html.includes('Toto je obchodní sdělení'));
  });

  await check('odhlášení jedním kliknutím z poštovního programu (POST bez Origin a cookie)', async () => {
    const rec = await prisma.bulkEmailRecipient.findFirst({ where: { emailId: newsId, userId: u.yes.id } });
    const r = await fetch(`${base}/newsletter/unsubscribe?t=${rec.token}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
    assert.equal(r.status, 200);
    assert.equal((await prisma.user.findUnique({ where: { id: u.yes.id } })).newsletter, false);
    const bad = await fetch(`${base}/newsletter/unsubscribe?t=neplatny-klic-12345`, { method: 'POST' });
    assert.equal(bad.status, 400);
  });

  await check('stránka odhlášení: tlačítko odhlásí, „omylem“ vrátí odběr, adresa je skrytá', async () => {
    const rec = await prisma.bulkEmailRecipient.findFirst({ where: { emailId: newsId, userId: u.yes.id } });
    const back = await call('/newsletter/subscribe', 'POST', { t: rec.token });
    assert.equal(back.status, 200);
    assert.equal(back.body.email, 'so•••@example.cz');
    assert.equal((await prisma.user.findUnique({ where: { id: u.yes.id } })).newsletter, true);
    const off = await call('/newsletter/unsubscribe', 'POST', { t: rec.token });
    assert.equal(off.status, 200);
    assert.equal(off.body.newsletter, false);
    const viaCsrf = await fetch(`${base}/newsletter/subscribe`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://zly-web.example' }, body: JSON.stringify({ t: rec.token }) });
    assert.equal(viaCsrf.status, 403, 'zpětné přihlášení z cizího webu ne');
  });

  await check('důležité oznámení: jde i bez souhlasu, bez odkazu na odhlášení; zastavit a pokračovat', async () => {
    mails.length = 0;
    const sdraft = { kind: 'SERVICE', subject: `Změna podmínek ${TAG}`, body: 'Dobrý den,\n\nod 1. 1. měníme podmínky.' };
    const expected = (await aud('SERVICE', { group: 'all' })).recipients;
    const c = await call('/admin/bulk-emails', 'POST', { draft: sdraft, audience: { group: 'all' }, expected, confirm: true }, admin);
    assert.equal(c.status, 201, JSON.stringify(c.body));
    const stop = await call(`/admin/bulk-emails/${c.body.id}/stop`, 'POST', {}, admin);
    assert.equal(stop.body.status, 'STOPPED');
    assert.equal(mails.length, 0);
    const res = await sendAll(c.body.id, admin);
    assert.equal(res.status, 'DONE');
    const got = mails.map((m) => m.to);
    assert.ok(got.includes(u.no.email) && got.includes(u.undecided.email), 'i odhlášení z novinek');
    assert.ok(!got.includes(u.blocked.email) && !got.includes(u.unverified.email));
    const m = mails.find((x) => x.to === u.no.email);
    assert.equal(m.headers, null);
    assert.ok(!m.html.includes('odhlaseni-novinek') && m.html.includes('důležité provozní oznámení'));
  });

  await check('Nastavení účtu: zapnout a vypnout novinky', async () => {
    assert.equal((await call('/me/email-settings')).status, 401);
    const on = await call('/me/email-settings', 'PUT', { newsletter: true }, demo);
    assert.equal(on.status, 200);
    assert.equal((await call('/me/email-settings', 'GET', undefined, demo)).body.newsletter, true);
    await call('/me/email-settings', 'PUT', { newsletter: false }, demo);
    const g = await call('/me/email-settings', 'GET', undefined, demo);
    assert.equal(g.body.newsletter, false);
    assert.ok(g.body.newsletterAt);
  });

  await check('registrace: souhlas s novinkami jen když ho zaškrtne', async () => {
    const r1 = await call('/auth/register', 'POST', { email: `reg1.${TAG}@example.cz`, password: 'Heslo1234', name: 'Reg Jedna', terms: true, newsletter: true });
    assert.equal(r1.status, 201, JSON.stringify(r1.body));
    const r2 = await call('/auth/register', 'POST', { email: `reg2.${TAG}@example.cz`, password: 'Heslo1234', name: 'Reg Dva', terms: true });
    assert.equal(r2.status, 201);
    assert.equal((await prisma.user.findUnique({ where: { email: `reg1.${TAG}@example.cz` } })).newsletter, true);
    assert.equal((await prisma.user.findUnique({ where: { email: `reg2.${TAG}@example.cz` } })).newsletter, null);
  });
} catch (e) {
  checks.push(`FAIL příprava: ${e.message}`);
} finally {
  await cleanup().catch((e) => checks.push(`FAIL úklid: ${e.message}`));
  if (demoNewsletter !== undefined) await prisma.user.update({ where: { email: 'demo1@dejinzerat.cz' }, data: { newsletter: demoNewsletter } }).catch(() => {});
  await prisma.$disconnect();
  api.kill();
  resend.close();
}

console.log(checks.join('\n'));
if (checks.some((c) => c.startsWith('FAIL'))) {
  console.log('\n--- log API ---\n' + log.slice(-4000));
  process.exit(1);
}
console.log(`\nHromadné e-maily: ${checks.length} kontrol v pořádku.`);
