// Administrace › Inzeráty › „Smazat natrvalo“ proti skutečné databázi (po `pnpm seed`):
// „Vše“ bez smazaných + záložka Smazané, trvalé smazání jen u smazaného / zamítnutého, námitka ho zablokuje,
// smaže fotky (i soubor), oblíbení; konverzace a zprávy zůstanou bez inzerátu; sdílený soubor zůstane; audit; oprávnění.
// Spuštění: `pnpm --filter @dej/api purge:e2e`. Testovací inzeráty si vytvoří sám a na konci uklidí.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const port = process.env.PURGE_E2E_PORT ?? '4142';
const base = `http://127.0.0.1:${port}`;
const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
const api = spawn(process.execPath, ['dist/main.js'], {
  // Bez BLOB/S3 → lokální úložiště v ./uploads, takže jde ověřit, že soubor fotky opravdu zmizí.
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

const tag = `purge-e2e-${Date.now()}`;
const uploads = join(process.cwd(), 'uploads', tag);
const created = [];
let appealId = null;
async function makeListing(owner, category, title, status, imageFiles) {
  const l = await prisma.listing.create({
    data: {
      slug: tag, title, description: 'Testovací inzerát pro trvalé smazání v administraci.', price: 100, status,
      categoryId: category.id, userId: owner.id, city: 'Praha', region: 'PHA', spamScore: 70,
      images: { create: imageFiles.map((f, i) => ({ ownerId: owner.id, url: `/uploads/${tag}/${f}`, thumbUrl: `/uploads/${tag}/t-${f}`, width: 10, height: 10, position: i })) },
    },
  });
  created.push(l.id);
  return l;
}

try {
  const deadline = Date.now() + 30_000;
  for (;;) {
    try { if ((await fetch(`${base}/health`)).ok) break; } catch { /* */ }
    if (Date.now() > deadline) throw new Error('API nenastartovalo');
    await new Promise((r) => setTimeout(r, 300));
  }
  const admin = await login('admin@dejinzerat.cz', process.env.ADMIN_PASSWORD ?? 'Admin12345');
  const buyerCookie = await login('demo1@dejinzerat.cz', 'Heslo1234');
  const owner = await prisma.user.findUnique({ where: { email: 'demo2@dejinzerat.cz' } });
  const buyer = await prisma.user.findUnique({ where: { email: 'demo1@dejinzerat.cz' } });
  assert.ok(owner && buyer, 'chybí demo účty (spusťte pnpm seed)');
  const category = await prisma.category.findFirst({ where: { parentId: { not: null } } });

  mkdirSync(uploads, { recursive: true });
  for (const f of ['a.webp', 't-a.webp', 'shared.webp', 't-shared.webp']) writeFileSync(join(uploads, f), 'x');
  const spam = await makeListing(owner, category, `SPAM PŮJČKA ${tag}`, 'PENDING', ['a.webp', 'shared.webp']);
  // Jiný inzerát se stejným souborem fotky – ten soubor se smazat nesmí
  const other = await makeListing(owner, category, `Jiný inzerát ${tag}`, 'ACTIVE', ['shared.webp']);
  const rejected = await makeListing(owner, category, `Zamítnutý ${tag}`, 'REJECTED', []);
  await prisma.favorite.create({ data: { userId: buyer.id, listingId: spam.id } });
  const conv = await prisma.conversation.create({ data: { listingId: spam.id, buyerId: buyer.id, sellerId: owner.id, messages: { create: { senderId: buyer.id, body: 'Dobrý den, platí to?' } } } });

  const list = (qs) => call(`/admin/listings?${qs}`, 'GET', undefined, admin);
  const purge = (id, cookie = admin, body) => call(`/admin/listings/${id}`, 'DELETE', body, cookie);

  await check('nesmazaný inzerát natrvalo smazat nejde (400 „Nejdřív ho smažte“)', async () => {
    const r = await purge(spam.id);
    assert.equal(r.status, 400);
    assert.match(r.body.message, /Nejdřív ho smažte/);
    assert.ok(await prisma.listing.findUnique({ where: { id: spam.id } }));
  });
  await check('Smazat (moderace) → stav Smazáno', async () => {
    const r = await call(`/admin/listings/${spam.id}/moderate`, 'POST', { action: 'delete' }, admin);
    assert.equal(r.status, 201);
    assert.equal((await prisma.listing.findUnique({ where: { id: spam.id } })).status, 'DELETED');
  });
  await check('„Vše“ smazaný inzerát neukazuje, záložka Smazané ano', async () => {
    const all = await list(`status=ALL&q=${tag}`);
    assert.ok(!all.body.rows.some((x) => x.id === spam.id), 'smazaný je ve Vše');
    assert.ok(all.body.rows.some((x) => x.id === other.id), 'aktivní chybí ve Vše');
    const del = await list(`status=DELETED&q=${tag}`);
    assert.deepEqual(del.body.rows.map((x) => x.id), [spam.id]);
  });
  await check('u jednoho uživatele „Vše“ smazaný ukazuje dál', async () => {
    const r = await list(`status=ALL&uzivatel=${owner.id}&q=${tag}`);
    assert.ok(r.body.rows.some((x) => x.id === spam.id));
  });
  await check('běžný uživatel ani nepřihlášený smazat nemůže (403 / 401)', async () => {
    assert.equal((await purge(spam.id, buyerCookie)).status, 403);
    assert.equal((await purge(spam.id, '')).status, 401);
  });
  await check('otevřená námitka autora trvalé smazání zablokuje', async () => {
    const a = await prisma.moderationAppeal.create({ data: { ref: `${tag}-N`, listingId: spam.id, userId: owner.id, text: 'Nesouhlasím.' } });
    appealId = a.id;
    const r = await purge(spam.id);
    assert.equal(r.status, 400);
    assert.match(r.body.message, /námitka/);
    await prisma.moderationAppeal.update({ where: { id: a.id }, data: { status: 'REJECTED', decidedAt: new Date() } });
  });
  await check('Smazat natrvalo: inzerát, fotky, soubor a oblíbení zmizí', async () => {
    const r = await purge(spam.id, admin, { reason: 'spam půjčky' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.images, 2);
    assert.equal(await prisma.listing.findUnique({ where: { id: spam.id } }), null);
    assert.equal(await prisma.listingImage.count({ where: { listingId: spam.id } }), 0);
    assert.equal(await prisma.favorite.count({ where: { listingId: spam.id } }), 0);
    assert.ok(!existsSync(join(uploads, 'a.webp')) && !existsSync(join(uploads, 't-a.webp')), 'soubor fotky zůstal');
  });
  await check('soubor, který používá jiný inzerát, zůstane', async () => {
    assert.ok(existsSync(join(uploads, 'shared.webp')) && existsSync(join(uploads, 't-shared.webp')));
    assert.equal(await prisma.listingImage.count({ where: { listingId: other.id } }), 1);
  });
  await check('konverzace a zprávy lidí zůstanou (bez odkazu na inzerát) a dají se otevřít', async () => {
    const c = await prisma.conversation.findUnique({ where: { id: conv.id }, include: { messages: true } });
    assert.ok(c, 'konverzace zmizela');
    assert.equal(c.listingId, null);
    assert.equal(c.messages.length, 1);
    const r = await call(`/conversations/${conv.id}`, 'GET', undefined, buyerCookie);
    assert.equal(r.status, 200);
    assert.equal(r.body.listing, null);
  });
  await check('auditní log: kdo, co a proč', async () => {
    const a = await prisma.auditLog.findFirst({ where: { action: 'listing.purge', targetId: spam.id } });
    assert.ok(a, 'chybí záznam v auditu');
    assert.equal(a.meta.title, spam.title);
    assert.equal(a.meta.reason, 'spam půjčky');
    assert.equal(a.meta.status, 'DELETED');
    assert.equal(a.meta.conversations, 1);
  });
  await check('podruhé už 404 (inzerát neexistuje)', async () => {
    assert.equal((await purge(spam.id)).status, 404);
  });
  await check('zamítnutý inzerát jde smazat natrvalo rovnou (bez poznámky)', async () => {
    const r = await purge(rejected.id);
    assert.equal(r.status, 200);
    assert.equal(await prisma.listing.findUnique({ where: { id: rejected.id } }), null);
  });
} catch (e) {
  checks.push(`FAIL příprava: ${e.message}`);
} finally {
  if (appealId) await prisma.moderationAppeal.delete({ where: { id: appealId } }).catch(() => {});
  await prisma.conversation.deleteMany({ where: { messages: { some: { body: 'Dobrý den, platí to?' } }, listingId: null } }).catch(() => {});
  await prisma.listing.deleteMany({ where: { id: { in: created } } }).catch(() => {});
  rmSync(uploads, { recursive: true, force: true });
  await prisma.$disconnect();
  api.kill();
}

console.log(checks.join('\n'));
if (checks.some((c) => c.startsWith('FAIL'))) {
  console.log('\n--- log API ---\n' + log.slice(-4000));
  process.exit(1);
}
console.log(`\nTrvalé smazání inzerátu: ${checks.length} kontrol v pořádku.`);
