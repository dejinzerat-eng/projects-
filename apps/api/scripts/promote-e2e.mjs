// Topování a zvýraznění z administrace – zapnutí i vypnutí proti skutečné databázi (po `pnpm seed`):
// zapnout / vypnout topování a zvýraznění, stav pro panel na stránce inzerátu (GET …/promote),
// filtr „Propagace“ v seznamu Inzeráty, veřejná sekce „Prémiové a zvýrazněné nabídky“, posunutí,
// audit a oprávnění (běžný uživatel nesmí). Spuštění: `pnpm --filter @dej/api promote:e2e`.
// Na konci vrátí propagaci testovaného inzerátu do původního stavu.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const port = process.env.PROMOTE_E2E_PORT ?? '4140';
const base = `http://127.0.0.1:${port}`;
const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
const api = spawn(process.execPath, ['dist/main.js'], {
  env: { ...process.env, PORT: port, DISABLE_JOBS: '1', MEILI_URL: '', TURNSTILE_SECRET: '', TURNSTILE_SITE_KEY: '' },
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
async function call(path, method = 'GET', body, cookie = '') {
  const r = await fetch(base + path, {
    method, headers: { cookie, origin: webOrigin, 'x-forwarded-for': freshIp(), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json().catch(() => null), headers: r.headers };
}
async function login(email, password) {
  const r = await call('/auth/login', 'POST', { email, password });
  assert.equal(r.status, 201, `přihlášení ${email}: ${r.status}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}
const live = (d) => !!d && new Date(d) > new Date();

let original = null;
try {
  const deadline = Date.now() + 30_000;
  for (;;) {
    try { if ((await fetch(`${base}/health`)).ok) break; } catch { /* */ }
    if (Date.now() > deadline) throw new Error('API nenastartovalo');
    await new Promise((r) => setTimeout(r, 300));
  }
  const admin = await login('admin@dejinzerat.cz', process.env.ADMIN_PASSWORD ?? 'Admin12345');
  const l = await prisma.listing.findFirst({ where: { status: 'ACTIVE' }, orderBy: { createdAt: 'desc' } });
  assert.ok(l, 'v databázi není aktivní inzerát');
  original = { id: l.id, topUntil: l.topUntil, highlightedUntil: l.highlightedUntil, bumpedAt: l.bumpedAt };
  const promote = (body) => call(`/admin/listings/${l.id}/promote`, 'POST', body, admin);
  const state = async () => (await call(`/admin/listings/${l.id}/promote`, 'GET', undefined, admin)).body;
  const inList = async (propagace) => (await call(`/admin/listings?status=ALL&propagace=${propagace}&q=${l.id}`, 'GET', undefined, admin)).body.rows.some((r) => r.id === l.id);
  const inPremium = async () => (await call('/search/premium?limit=24')).body.some((r) => r.id === l.id);

  // Výchozí stav: bez propagace
  await promote({ topDays: 0, highlightDays: 0 });

  await check('zapnout topování na 7 dní', async () => {
    const r = await promote({ topDays: 7 });
    assert.equal(r.status, 201);
    assert.ok(live(r.body.topUntil), 'odpověď vrací konec topování');
    assert.equal(r.body.highlightedUntil, null);
    const s = await state();
    const days = (new Date(s.topUntil) - Date.now()) / 864e5;
    assert.ok(days > 6.9 && days <= 7, `topováno na ${days} dní`);
  });
  await check('topovaný je ve filtru Topované a v sekci Prémiové nabídky', async () => {
    assert.ok(await inList('top'));
    assert.ok(await inList('ano'));
    assert.ok(!(await inList('zvyrazneni')));
    assert.ok(await inPremium());
  });
  await check('zapnout zvýraznění (topování zůstane)', async () => {
    const r = await promote({ highlightDays: 7 });
    assert.ok(live(r.body.highlightedUntil) && live(r.body.topUntil));
    assert.ok(await inList('zvyrazneni'));
  });
  await check('vypnout topování (zvýraznění zůstane)', async () => {
    const r = await promote({ topDays: 0 });
    assert.equal(r.body.topUntil, null);
    assert.ok(live(r.body.highlightedUntil));
    const s = await state();
    assert.equal(s.topUntil, null);
    assert.ok(!(await inList('top')));
    assert.ok(await inList('ano'));
  });
  await check('vypnout zvýraznění – inzerát zmizí z propagovaných', async () => {
    const r = await promote({ highlightDays: 0 });
    assert.equal(r.body.highlightedUntil, null);
    assert.ok(!(await inList('ano')));
    assert.ok(!(await inPremium()));
  });
  await check('posunout na začátek', async () => {
    const before = Date.now();
    assert.equal((await promote({ bump: true })).status, 201);
    const after = await prisma.listing.findUnique({ where: { id: l.id } });
    assert.ok(after.bumpedAt && after.bumpedAt.getTime() >= before - 1000);
  });
  await check('prázdný požadavek se odmítne', async () => assert.equal((await promote({})).status, 400));
  await check('neexistující inzerát → 404', async () => assert.equal((await call('/admin/listings/neexistuje/promote', 'GET', undefined, admin)).status, 404));
  await check('zapnutí i vypnutí je v auditním logu', async () => {
    const a = await prisma.auditLog.findMany({ where: { targetId: l.id, action: 'listing.promote' }, orderBy: { createdAt: 'desc' }, take: 10 });
    assert.ok(a.length >= 5, `záznamů ${a.length}`);
  });
  await check('běžný uživatel propagaci měnit ani číst nesmí', async () => {
    const user = await login('demo1@dejinzerat.cz', 'Heslo1234');
    assert.equal((await call(`/admin/listings/${l.id}/promote`, 'POST', { topDays: 7 }, user)).status, 403);
    assert.equal((await call(`/admin/listings/${l.id}/promote`, 'GET', undefined, user)).status, 403);
    assert.equal((await call(`/admin/listings/${l.id}/promote`, 'POST', { topDays: 7 })).status, 401);
  });
} catch (e) {
  checks.push(`FAIL příprava: ${e.message}`);
} finally {
  if (original) await prisma.listing.update({ where: { id: original.id }, data: { topUntil: original.topUntil, highlightedUntil: original.highlightedUntil, bumpedAt: original.bumpedAt } }).catch(() => {});
  await prisma.$disconnect();
  api.kill();
}

console.log(checks.join('\n'));
if (checks.some((c) => c.startsWith('FAIL'))) {
  console.log('\n--- log API ---\n' + log.slice(-4000));
  process.exit(1);
}
console.log(`\nTopování a zvýraznění z administrace: ${checks.length} kontrol v pořádku.`);
