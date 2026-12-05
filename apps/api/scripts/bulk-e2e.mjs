// Administrace › Inzeráty › hromadné akce nad zaškrtnutými inzeráty (POST /admin/listings/bulk) proti skutečné databázi
// (po `pnpm seed`): zamítnutí s jedním důvodem pro všechny, smazání, obnovení, trvalé smazání (námitka jeden zablokuje,
// ostatní projdou), upozornění autorům, audit, oprávnění a limity. Spuštění: `pnpm --filter @dej/api bulk:e2e`.
// Testovací inzeráty si vytvoří sám a na konci uklidí.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const port = process.env.BULK_E2E_PORT ?? '4143';
const base = `http://127.0.0.1:${port}`;
const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
const api = spawn(process.execPath, ['dist/main.js'], {
  env: { ...process.env, PORT: port, DISABLE_JOBS: '1', MEILI_URL: '', TURNSTILE_SECRET: '', TURNSTILE_SITE_KEY: '', BLOB_READ_WRITE_TOKEN: '', S3_BUCKET: '' },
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
async function call(path, method = 'GET', body, cookie = '') {
  const r = await fetch(base + path, {
    method, headers: { cookie, origin: webOrigin, 'x-forwarded-for': `${ipNet}.${ipSeq++}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json().catch(() => null), headers: r.headers };
}
async function login(email, password) {
  const r = await call('/auth/login', 'POST', { email, password });
  assert.equal(r.status, 201, `přihlášení ${email}: ${r.status}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}

const tag = `bulk-e2e-${Date.now()}`;
const created = [];
let appealId = null;

try {
  const deadline = Date.now() + 30_000;
  for (;;) {
    try { if ((await fetch(`${base}/health`)).ok) break; } catch { /* */ }
    if (Date.now() > deadline) throw new Error('API nenastartovalo');
    await new Promise((r) => setTimeout(r, 300));
  }
  const admin = await login('admin@dejinzerat.cz', process.env.ADMIN_PASSWORD ?? 'Admin12345');
  const userCookie = await login('demo1@dejinzerat.cz', 'Heslo1234');
  const ownerA = await prisma.user.findUnique({ where: { email: 'demo2@dejinzerat.cz' } });
  const ownerB = await prisma.user.findUnique({ where: { email: 'demo3@dejinzerat.cz' } });
  assert.ok(ownerA && ownerB, 'chybí demo účty (spusťte pnpm seed)');
  const category = await prisma.category.findFirst({ where: { parentId: { not: null } } });
  const make = async (owner, n, status) => {
    const l = await prisma.listing.create({ data: { slug: tag, title: `Hromadný test ${n} ${tag}`, description: 'Testovací inzerát pro hromadné akce v administraci.', price: 100, status, categoryId: category.id, userId: owner.id, city: 'Praha', region: 'PHA' } });
    created.push(l.id);
    return l;
  };
  const rows = [await make(ownerA, 1, 'PENDING'), await make(ownerA, 2, 'ACTIVE'), await make(ownerB, 3, 'PENDING')];
  const ids = rows.map((r) => r.id);
  const bulk = (body, cookie = admin) => call('/admin/listings/bulk', 'POST', body, cookie);
  const status = async (id) => (await prisma.listing.findUnique({ where: { id } }))?.status ?? null;
  const reason = 'Stejný inzerát už na portálu máte.';

  await check('běžný uživatel ani nepřihlášený hromadně nic neudělá (403 / 401)', async () => {
    assert.equal((await bulk({ ids, action: 'reject' }, userCookie)).status, 403);
    assert.equal((await bulk({ ids, action: 'reject' }, '')).status, 401);
    for (const id of ids) assert.notEqual(await status(id), 'REJECTED');
  });
  await check('prázdný výběr a víc než 100 inzerátů se odmítne (400)', async () => {
    assert.equal((await bulk({ ids: [], action: 'reject' })).status, 400);
    assert.equal((await bulk({ ids: Array.from({ length: 101 }, (_, i) => `x${i}`), action: 'reject' })).status, 400);
    assert.equal((await bulk({ ids, action: 'smazat' })).status, 400);
  });
  await check('zamítnutí 3 inzerátů najednou s jedním důvodem', async () => {
    const r = await bulk({ ids: [...ids, ids[0]], action: 'reject', reason });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.deepEqual(r.body, { ok: true, done: 3, failed: [] });
    for (const id of ids) {
      const l = await prisma.listing.findUnique({ where: { id } });
      assert.equal(l.status, 'REJECTED'); assert.equal(l.rejectReason, reason);
    }
  });
  await check('každý autor dostal upozornění s důvodem (A dvě, B jedno)', async () => {
    const n = await prisma.notification.findMany({ where: { type: 'moderation', title: { contains: tag }, body: reason } });
    assert.equal(n.filter((x) => x.userId === ownerA.id).length, 2);
    assert.equal(n.filter((x) => x.userId === ownerB.id).length, 1);
  });
  await check('každý inzerát má vlastní záznam v auditu', async () => {
    assert.equal(await prisma.auditLog.count({ where: { action: 'listing.reject', targetId: { in: ids } } }), 3);
  });
  await check('hromadné smazání bez důvodu → obecný text', async () => {
    const r = await bulk({ ids: ids.slice(0, 2), action: 'delete' });
    assert.equal(r.body.done, 2);
    assert.equal(await status(ids[0]), 'DELETED');
    assert.equal((await prisma.listing.findUnique({ where: { id: ids[0] } })).rejectReason, 'Inzerát byl odstraněn, protože nesplňuje pravidla portálu.');
  });
  await check('hromadné obnovení smazaných (schválit) → aktivní', async () => {
    const r = await bulk({ ids: ids.slice(0, 2), action: 'approve' });
    assert.equal(r.body.done, 2);
    assert.equal(await status(ids[0]), 'ACTIVE'); assert.equal(await status(ids[1]), 'ACTIVE');
    await bulk({ ids: ids.slice(0, 2), action: 'reject' });
  });
  await check('trvalé smazání: inzerát s otevřenou námitkou se přeskočí, ostatní se smažou', async () => {
    const a = await prisma.moderationAppeal.create({ data: { ref: `${tag}-N`, listingId: ids[2], userId: ownerB.id, text: 'Nesouhlasím.' } });
    appealId = a.id;
    const missing = 'neexistujici-id';
    const r = await bulk({ ids: [...ids, missing], action: 'purge', reason: 'úklid' });
    assert.equal(r.status, 201);
    assert.equal(r.body.ok, false); assert.equal(r.body.done, 2);
    assert.deepEqual(r.body.failed.map((f) => f.id).sort(), [ids[2], missing].sort());
    assert.match(r.body.failed.find((f) => f.id === ids[2]).error, /námitka/);
    assert.equal(await status(ids[0]), null); assert.equal(await status(ids[1]), null);
    assert.equal(await status(ids[2]), 'REJECTED');
    assert.equal(await prisma.auditLog.count({ where: { action: 'listing.purge', targetId: { in: ids } } }), 2);
  });
} catch (e) {
  checks.push(`FAIL příprava: ${e.message}`);
} finally {
  if (appealId) await prisma.moderationAppeal.delete({ where: { id: appealId } }).catch(() => {});
  await prisma.notification.deleteMany({ where: { title: { contains: tag } } }).catch(() => {});
  await prisma.listing.deleteMany({ where: { id: { in: created } } }).catch(() => {});
  await prisma.$disconnect();
  api.kill();
}

console.log(checks.join('\n'));
if (checks.some((c) => c.startsWith('FAIL'))) {
  console.log('\n--- log API ---\n' + log.slice(-4000));
  process.exit(1);
}
console.log(`\nHromadné akce: ${checks.length} kontrol v pořádku.`);
