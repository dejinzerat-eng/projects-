// Admin › Uživatelé › „Inzeráty (N)“ – všechny inzeráty jednoho uživatele proti skutečné databázi (po `pnpm seed`):
// jen jeho inzeráty, všechny stavy (i koncept, zamítnutý, smazaný), hlavička s počty, filtr stavu, hledání,
// neexistující účet, oprávnění. Spuštění: `pnpm --filter @dej/api user-listings:e2e`. Na konci vrátí stavy inzerátů.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const port = process.env.USER_LISTINGS_E2E_PORT ?? '4141';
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

// Testovací inzeráty uživatele dočasně přepneme do neveřejných stavů; na konci se vrátí.
let changed = [];
try {
  const deadline = Date.now() + 30_000;
  for (;;) {
    try { if ((await fetch(`${base}/health`)).ok) break; } catch { /* */ }
    if (Date.now() > deadline) throw new Error('API nenastartovalo');
    await new Promise((r) => setTimeout(r, 300));
  }
  const admin = await login('admin@dejinzerat.cz', process.env.ADMIN_PASSWORD ?? 'Admin12345');
  const owner = await prisma.user.findUnique({ where: { email: 'demo2@dejinzerat.cz' } });
  assert.ok(owner, 'chybí demo2@dejinzerat.cz (spusťte pnpm seed)');
  const mine = await prisma.listing.findMany({ where: { userId: owner.id, status: 'ACTIVE' }, orderBy: { createdAt: 'asc' }, take: 3 });
  assert.ok(mine.length >= 3, `demo2 má jen ${mine.length} aktivních inzerátů`);
  changed = mine.map((l) => ({ id: l.id, status: l.status }));
  await prisma.listing.update({ where: { id: mine[0].id }, data: { status: 'DRAFT' } });
  await prisma.listing.update({ where: { id: mine[1].id }, data: { status: 'REJECTED' } });
  await prisma.listing.update({ where: { id: mine[2].id }, data: { status: 'DELETED' } });
  const total = await prisma.listing.count({ where: { userId: owner.id } });
  const list = (qs) => call(`/admin/listings?${qs}`, 'GET', undefined, admin);

  await check('Vše: jen inzeráty tohoto uživatele, všechny stavy včetně konceptu, zamítnutého a smazaného', async () => {
    const r = await list(`status=ALL&uzivatel=${owner.id}`);
    assert.equal(r.status, 200);
    assert.equal(r.body.total, total);
    assert.ok(r.body.rows.every((x) => x.userId === owner.id), 'v seznamu je cizí inzerát');
    for (const s of ['DRAFT', 'REJECTED', 'DELETED', 'ACTIVE']) assert.ok(r.body.rows.some((x) => x.status === s), `chybí stav ${s}`);
  });
  await check('od nejnovějších', async () => {
    const rows = (await list(`status=ALL&uzivatel=${owner.id}`)).body.rows;
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].createdAt >= rows[i].createdAt, 'špatné pořadí');
  });
  await check('hlavička: kdo to je a počty podle stavů', async () => {
    const o = (await list(`status=ALL&uzivatel=${owner.id}`)).body.owner;
    assert.equal(o.id, owner.id);
    assert.equal(o.email, owner.email);
    assert.equal(o.total, total);
    assert.equal(o.counts.DRAFT, 1);
    assert.equal(o.counts.REJECTED, 1);
    assert.equal(o.counts.DELETED, 1);
    assert.equal(Object.values(o.counts).reduce((a, b) => a + b, 0), total);
  });
  await check('filtr stavu se kombinuje s uživatelem', async () => {
    const r = await list(`status=DRAFT&uzivatel=${owner.id}`);
    assert.deepEqual(r.body.rows.map((x) => x.id), [mine[0].id]);
  });
  await check('hledání jen v inzerátech uživatele', async () => {
    const r = await list(`status=ALL&uzivatel=${owner.id}&q=${encodeURIComponent(mine[1].title.slice(0, 6))}`);
    assert.ok(r.body.rows.length >= 1 && r.body.rows.every((x) => x.userId === owner.id));
  });
  await check('neexistující účet: prázdný seznam a owner null (ne cizí inzeráty)', async () => {
    const r = await list('status=ALL&uzivatel=neexistuje');
    assert.equal(r.body.total, 0);
    assert.equal(r.body.owner, null);
  });
  await check('bez filtru uživatele se seznam chová jako dřív (owner null)', async () => {
    const r = await list('status=PENDING');
    assert.equal(r.status, 200);
    assert.equal(r.body.owner, null);
  });
  await check('tým otevře i zamítnutý inzerát na webu, smazaný ne', async () => {
    assert.equal((await call(`/listings/${mine[1].id}`, 'GET', undefined, admin)).status, 200);
    assert.equal((await call(`/listings/${mine[2].id}`, 'GET', undefined, admin)).status, 404);
  });
  await check('běžný uživatel ani nepřihlášený cizí inzeráty takto neuvidí', async () => {
    const user = await login('demo1@dejinzerat.cz', 'Heslo1234');
    assert.equal((await call(`/admin/listings?status=ALL&uzivatel=${owner.id}`, 'GET', undefined, user)).status, 403);
    assert.equal((await call(`/admin/listings?status=ALL&uzivatel=${owner.id}`)).status, 401);
  });
} catch (e) {
  checks.push(`FAIL příprava: ${e.message}`);
} finally {
  for (const c of changed) await prisma.listing.update({ where: { id: c.id }, data: { status: c.status } }).catch(() => {});
  await prisma.$disconnect();
  api.kill();
}

console.log(checks.join('\n'));
if (checks.some((c) => c.startsWith('FAIL'))) {
  console.log('\n--- log API ---\n' + log.slice(-4000));
  process.exit(1);
}
console.log(`\nInzeráty uživatele v administraci: ${checks.length} kontrol v pořádku.`);
