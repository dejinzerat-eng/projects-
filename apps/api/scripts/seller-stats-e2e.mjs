// Statistiky pro prodejce (docs/STATISTIKY-PRODEJCE.md) – celý průběh proti skutečné databázi a Redisu (po `pnpm seed`):
// co se počítá (návštěva, telefon, e-mail, uložení, nový zájemce), co ne (vlastník, tým, opakovaná návštěva),
// přehled GET /me/stats (souhrn, den, inzeráty, období), oddělení prodejců a úklid při smazání inzerátu natrvalo.
// Spuštění: `pnpm --filter @dej/api seller-stats:e2e`. Na konci po sobě vše uklidí.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

const TAG = 'seller-stats-e2e';
const PASSWORD = 'Heslo12345';
const SELLER = `prodejce.${TAG}@example.cz`;
const BUYER = `kupec.${TAG}@example.cz`;
const OTHER = `jiny.${TAG}@example.cz`;
const MOD = `moderator.${TAG}@example.cz`;

const port = process.env.SELLER_STATS_E2E_PORT ?? '4142';
const base = `http://127.0.0.1:${port}`;
const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
const api = spawn(process.execPath, ['dist/main.js'], {
  env: { ...process.env, PORT: port, DISABLE_JOBS: '1', MEILI_URL: '', TURNSTILE_SECRET: '', TURNSTILE_SITE_KEY: '', RESEND_API_KEY: '' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
api.stdout.on('data', (d) => (log += d));
api.stderr.on('data', (d) => (log += d));

// Každý běh jiné adresy, aby se nepotkal se zámky „jedna návštěva za hodinu“ z minulého běhu.
const runId = Date.now() % 200;
const call = async (path, method = 'GET', body, opts = {}) => {
  const r = await fetch(base + path, {
    method,
    headers: { cookie: opts.cookie ?? '', origin: webOrigin, 'x-forwarded-for': opts.ip ?? `10.77.${runId}.1`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json().catch(() => null), headers: r.headers };
};
async function login(email) {
  const r = await call('/auth/login', 'POST', { email, password: PASSWORD }, { ip: `10.78.${runId}.${Math.floor(Math.random() * 250)}` });
  assert.equal(r.status, 201, `přihlášení ${email}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}
const checks = [];
const check = async (name, fn) => {
  try { await fn(); checks.push(`ok   ${name}`); } catch (e) { checks.push(`FAIL ${name}: ${e.message}`); }
};
const pragueToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

async function cleanup() {
  const users = await prisma.user.findMany({ where: { email: { contains: TAG } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  const convs = await prisma.conversation.findMany({ where: { OR: [{ buyerId: { in: ids } }, { sellerId: { in: ids } }] }, select: { id: true } });
  await prisma.message.deleteMany({ where: { conversationId: { in: convs.map((c) => c.id) } } });
  await prisma.conversation.deleteMany({ where: { id: { in: convs.map((c) => c.id) } } });
  await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
  await prisma.favorite.deleteMany({ where: { userId: { in: ids } } });
  await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
  await prisma.listing.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

let seller, listing, second, sellerCookie, buyerCookie, otherCookie, modCookie;
const stats = async (qs = '', cookie = sellerCookie) => call(`/me/stats${qs}`, 'GET', undefined, { cookie });
const mine = (s, id = listing.id) => s.listings.find((l) => l.id === id);
const today = (s) => s.daily.at(-1);

try {
  await cleanup();
  const hash = await bcrypt.hash(PASSWORD, 10);
  const now = new Date();
  const base_ = { passwordHash: hash, emailVerifiedAt: now, termsAcceptedAt: now, termsVersion: require('../dist/common/config.js').config.termsVersion };
  seller = await prisma.user.create({ data: { email: SELLER, name: 'Prodejce E2E', phone: '+420777000111', showPhone: true, showEmail: true, ...base_ } });
  await prisma.user.create({ data: { email: BUYER, name: 'Kupec E2E', ...base_ } });
  await prisma.user.create({ data: { email: OTHER, name: 'Jiný prodejce E2E', ...base_ } });
  await prisma.user.create({ data: { email: MOD, name: 'Moderátor E2E', role: 'MODERATOR', ...base_ } });
  const cat = await prisma.category.findFirst({ where: { parentId: { not: null } } });
  const l = (title) => ({ userId: seller.id, categoryId: cat.id, title, slug: 'kolo-e2e', description: 'Testovací inzerát pro statistiky.', price: 1500, city: 'Brno', region: 'Jihomoravský', status: 'ACTIVE', views: 40, expiresAt: new Date(Date.now() + 20 * 864e5) });
  listing = await prisma.listing.create({ data: l('Kolo statistiky E2E') });
  second = await prisma.listing.create({ data: { ...l('Helma statistiky E2E'), status: 'SOLD', views: 3 } });

  const deadline = Date.now() + 30_000;
  for (;;) {
    if (api.exitCode !== null) throw new Error(`API skončilo s kódem ${api.exitCode}`);
    try { if ((await fetch(`${base}/health`)).ok) break; } catch {}
    if (Date.now() > deadline) throw new Error('API nenaběhlo do 30 s');
    await new Promise((r) => setTimeout(r, 500));
  }
  [sellerCookie, buyerCookie, otherCookie, modCookie] = [await login(SELLER), await login(BUYER), await login(OTHER), await login(MOD)];

  await check('bez přihlášení 401', async () => {
    assert.equal((await call('/me/stats')).status, 401);
  });

  await check('nový inzerát: nuly, správné období a celkové součty', async () => {
    const r = await stats();
    assert.equal(r.status, 200);
    const s = r.body;
    assert.equal(s.days, 30);
    assert.equal(s.daily.length, 30);
    assert.equal(s.to, pragueToday(), 'dnešek podle pražského času');
    assert.deepEqual(s.period, { views: 0, phoneReveals: 0, emailReveals: 0, favorites: 0, conversations: 0 });
    assert.deepEqual(s.totals, { listings: 2, active: 1, views: 43, favorites: 0, conversations: 0 });
    assert.equal(s.trackingSince, null);
  });

  await check('návštěva kupce se započítá jednou za hodinu, host z jiné adresy zvlášť', async () => {
    assert.equal((await call(`/listings/${listing.id}`, 'GET', undefined, { cookie: buyerCookie })).status, 200);
    await call(`/listings/${listing.id}`, 'GET', undefined, { cookie: buyerCookie }); // opakovaně – nepočítá se
    await call(`/listings/${listing.id}`, 'GET', undefined, { ip: `10.79.${runId}.9` }); // nepřihlášený host
    const s = (await stats()).body;
    assert.equal(today(s).views, 2);
    assert.equal(mine(s).periodViews, 2);
    assert.equal(mine(s).views, 42, 'celkový počet zobrazení inzerátu');
    assert.equal(s.trackingSince, pragueToday());
  });

  await check('vlastník a tým (moderátor) se do zobrazení nepočítají', async () => {
    await call(`/listings/${listing.id}`, 'GET', undefined, { cookie: sellerCookie, ip: `10.80.${runId}.1` });
    await call(`/listings/${listing.id}`, 'GET', undefined, { cookie: modCookie, ip: `10.80.${runId}.2` });
    assert.equal(today((await stats()).body).views, 2);
  });

  await check('zobrazení telefonu a e-mailu: kupec jednou za den, vlastník vůbec', async () => {
    let r = await call(`/listings/${listing.id}/phone`, 'GET', undefined, { cookie: buyerCookie });
    assert.equal(r.status, 200); assert.equal(r.body.phone, '+420777000111');
    await call(`/listings/${listing.id}/phone`, 'GET', undefined, { cookie: buyerCookie });
    r = await call(`/listings/${listing.id}/email`, 'GET', undefined, { cookie: buyerCookie });
    assert.equal(r.status, 200);
    await call(`/listings/${listing.id}/phone`, 'GET', undefined, { cookie: sellerCookie });
    await call(`/listings/${listing.id}/email`, 'GET', undefined, { cookie: sellerCookie });
    await call(`/listings/${listing.id}/phone`, 'GET', undefined, { cookie: modCookie });
    const s = (await stats()).body;
    assert.equal(s.period.phoneReveals, 1, `telefon: ${JSON.stringify(s.period)} ${JSON.stringify(await prisma.listingStatDay.findMany({ where: { listingId: listing.id } }))}`);
    assert.equal(s.period.emailReveals, 1);
    assert.equal(mine(s).periodPhoneReveals, 1);
    assert.equal(mine(s).periodEmailReveals, 1);
  });

  await check('uložení do oblíbených a nový zájemce ve zprávách', async () => {
    assert.ok([200, 201].includes((await call(`/listings/${listing.id}/favorite`, 'POST', undefined, { cookie: buyerCookie })).status));
    const m = await call(`/listings/${listing.id}/message`, 'POST', { body: 'Dobrý den, je kolo ještě k mání?' }, { cookie: buyerCookie });
    assert.ok([200, 201].includes(m.status), `zpráva: ${m.status} ${JSON.stringify(m.body)}`);
    const s = (await stats()).body;
    assert.equal(today(s).favorites, 1);
    assert.equal(today(s).conversations, 1);
    assert.deepEqual(s.period, { views: 2, phoneReveals: 1, emailReveals: 1, favorites: 1, conversations: 1 });
    assert.deepEqual(s.totals, { listings: 2, active: 1, views: 45, favorites: 1, conversations: 1 });
    assert.deepEqual(s.listings.map((x) => x.id), [listing.id, second.id], 'nejsledovanější inzerát první');
  });

  await check('období 7 a 90 dní, neplatná hodnota = 30 dní', async () => {
    assert.equal((await stats('?dny=7')).body.daily.length, 7);
    assert.equal((await stats('?dny=90')).body.daily.length, 90);
    assert.equal((await stats('?dny=365')).body.days, 30);
    assert.equal((await stats('?dny=abc')).body.days, 30);
  });

  await check('starší den mimo období se do 7 dní nepočítá, do 30 ano', async () => {
    const d = new Date(`${pragueToday()}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 10);
    await prisma.listingStatDay.create({ data: { listingId: listing.id, day: d, views: 7, phoneReveals: 2, emailReveals: 0 } });
    assert.equal((await stats('?dny=7')).body.period.views, 2);
    assert.equal((await stats('?dny=30')).body.period.views, 9);
    assert.equal((await stats('?dny=30')).body.trackingSince, d.toISOString().slice(0, 10));
  });

  await check('jiný prodejce vidí jen své (prázdné) statistiky', async () => {
    const s = (await stats('', otherCookie)).body;
    assert.equal(s.totals.listings, 0);
    assert.equal(s.listings.length, 0);
    assert.equal(s.period.views, 0);
  });

  await check('smazaný inzerát (koš) se v přehledu neukazuje', async () => {
    await prisma.listing.update({ where: { id: second.id }, data: { status: 'DELETED' } });
    const s = (await stats()).body;
    assert.deepEqual(s.listings.map((x) => x.id), [listing.id]);
    assert.equal(s.totals.listings, 1);
  });

  await check('smazání inzerátu natrvalo smaže i jeho denní statistiky', async () => {
    assert.ok((await prisma.listingStatDay.count({ where: { listingId: listing.id } })) >= 2);
    await prisma.favorite.deleteMany({ where: { listingId: listing.id } });
    await prisma.conversation.updateMany({ where: { listingId: listing.id }, data: { listingId: null } });
    await prisma.listing.delete({ where: { id: listing.id } });
    assert.equal(await prisma.listingStatDay.count({ where: { listingId: listing.id } }), 0);
  });
} catch (e) {
  checks.push(`FAIL příprava: ${e.message}`);
} finally {
  await cleanup().catch((e) => checks.push(`FAIL úklid: ${e.message}`));
  await prisma.$disconnect();
  api.kill();
}

console.log(checks.join('\n'));
if (checks.some((c) => c.startsWith('FAIL'))) {
  console.log('\n--- log API ---\n' + log.slice(-4000));
  process.exit(1);
}
console.log(`\nStatistiky pro prodejce: ${checks.length} kontrol v pořádku.`);
