// Ověření e-mailu po opakovaném kliknutí na „Poslat ověřovací e-mail“ (docs/MOBIL-CITELNOST.md):
// registrace → víc ověřovacích e-mailů za sebou → STARŠÍ odkaz musí pořád fungovat (dřív hlásil „vypršel“),
// další odkazy hlásí „už ověřeno“ (ne chybu), limit 5 e-mailů za hodinu, ověřený účet už nic nedostane.
// Spuštění: `pnpm --filter @dej/api verify-email:e2e` (proti databázi po `pnpm seed`, falešný Resend). Na konci uklidí.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const mails = [];
const resend = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => { mails.push(JSON.parse(body)); res.setHeader('content-type', 'application/json'); res.end('{"id":"test"}'); });
});
await new Promise((ok) => resend.listen(0, '127.0.0.1', ok));

const port = process.env.VERIFY_E2E_PORT ?? '4130';
const base = `http://127.0.0.1:${port}`;
const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
const api = spawn(process.execPath, ['dist/main.js'], {
  env: { ...process.env, PORT: port, DISABLE_JOBS: '1', MEILI_URL: '', TURNSTILE_SECRET: '', TURNSTILE_SITE_KEY: '', RESEND_API_KEY: 'test-key', RESEND_API_URL: `http://127.0.0.1:${resend.address().port}` },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
api.stdout.on('data', (d) => (log += d));
api.stderr.on('data', (d) => (log += d));

const checks = [];
const check = async (name, fn) => {
  try { await fn(); checks.push(`ok   ${name}`); } catch (e) { checks.push(`FAIL ${name}: ${e.message}`); }
};
const RUN = Date.now().toString(36);
const email = `verify-e2e-${RUN}@example.cz`;
let ipSeq = 10;
const ipNet = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
const freshIp = () => `${ipNet}.${ipSeq++}`;
async function call(path, method = 'GET', body, cookie = '') {
  const r = await fetch(base + path, { method, headers: { cookie, origin: webOrigin, 'x-forwarded-for': freshIp(), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null), headers: r.headers };
}
const verifyLinks = () => mails.filter((m) => m.to === email && /Potvrďte svůj e-mail/.test(m.subject)).map((m) => /token=([\w-]+)/.exec(m.html)[1]);
const waitMails = async (n) => { for (let i = 0; i < 50 && verifyLinks().length < n; i++) await new Promise((ok) => setTimeout(ok, 100)); };

try {
  for (let i = 0; i < 100; i++) {
    if (await fetch(base + '/health').then((r) => r.ok).catch(() => false)) break;
    await new Promise((ok) => setTimeout(ok, 200));
  }
  let cookie = '';
  await check('registrace pošle ověřovací e-mail', async () => {
    const r = await call('/auth/register', 'POST', { email, password: 'Heslo12345', name: 'Test Ověření', terms: true });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    cookie = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    await waitMails(1);
    assert.equal(verifyLinks().length, 1);
  });
  await check('opakované „Poslat ověřovací e-mail“ pošle další odkazy', async () => {
    for (let i = 0; i < 2; i++) assert.equal((await call('/auth/resend-verification', 'POST', undefined, cookie)).status, 201);
    await waitMails(3);
    assert.equal(verifyLinks().length, 3);
  });
  await check('limit 5 ověřovacích e-mailů za hodinu se srozumitelnou hláškou', async () => {
    for (let i = 0; i < 2; i++) assert.equal((await call('/auth/resend-verification', 'POST', undefined, cookie)).status, 201);
    const r = await call('/auth/resend-verification', 'POST', undefined, cookie);
    assert.equal(r.status, 400);
    assert.match(r.body.message, /Zkontrolujte schránku/);
  });
  await check('nejstarší odkaz pořád platí a ověří e-mail', async () => {
    const r = await call(`/auth/verify-email?token=${verifyLinks()[0]}`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(r.body, { ok: true, already: false });
    const u = await prisma.user.findUniqueOrThrow({ where: { email } });
    assert.ok(u.emailVerifiedAt);
  });
  await check('další odkaz (i ten už použitý) hlásí „už ověřeno“, ne chybu', async () => {
    const links = verifyLinks();
    assert.deepEqual((await call(`/auth/verify-email?token=${links[links.length - 1]}`)).body, { ok: true, already: true });
    assert.deepEqual((await call(`/auth/verify-email?token=${links[0]}`)).body, { ok: true, already: true });
  });
  await check('neplatný odkaz je pořád chyba', async () => {
    assert.equal((await call('/auth/verify-email?token=nesmysl')).status, 400);
  });
  await check('ověřený účet už další e-mail nedostane', async () => {
    await prisma.verificationToken.deleteMany({ where: { user: { email } } }); // obejít hodinový limit
    const before = verifyLinks().length;
    const r = await call('/auth/resend-verification', 'POST', undefined, cookie);
    assert.equal(r.status, 201);
    assert.equal(r.body.already, true);
    await new Promise((ok) => setTimeout(ok, 300));
    assert.equal(verifyLinks().length, before);
  });
} catch (e) {
  checks.push(`FAIL příprava: ${e.message}`);
} finally {
  await (async () => {
    const ids = (await prisma.user.findMany({ where: { email }, select: { id: true } })).map((u) => u.id);
    for (const m of ['verificationToken', 'refreshToken', 'notification']) await prisma[m].deleteMany({ where: { userId: { in: ids } } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  })().catch((e) => checks.push(`FAIL úklid: ${e.message}`));
  await prisma.$disconnect();
  api.kill();
  resend.close();
}

console.log(checks.join('\n'));
if (checks.some((c) => c.startsWith('FAIL'))) {
  console.log('\n--- log API ---\n' + log.slice(-4000));
  process.exit(1);
}
console.log(`\nOvěření e-mailu: ${checks.length} kontrol v pořádku.`);
