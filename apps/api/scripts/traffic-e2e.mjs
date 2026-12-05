// Návštěvnost v administraci (docs/NAVSTEVNOST.md) – celý průběh proti skutečné databázi a Redisu (po `pnpm seed`):
// příjem zobrazení stránek POST /stats/hit (příchod z Googlu, další stránka, kampaň, kraj), co se nepočítá
// (roboti, administrace, cizí doména, přihlášený tým) a přehled GET /admin/traffic (oprávnění, součty, seznamy, název inzerátu).
// Spuštění: `pnpm --filter @dej/api traffic:e2e`. Na konci vrátí dnešní součty do původního stavu a uklidí účty.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

const TAG = 'traffic-e2e';
const PASSWORD = 'Heslo12345';
const MOD = `moderator.${TAG}@example.cz`;
const USER = `uzivatel.${TAG}@example.cz`;
const port = process.env.TRAFFIC_E2E_PORT ?? '4143';
const base = `http://127.0.0.1:${port}`;
const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const api = spawn(process.execPath, ['dist/main.js'], {
  env: {
    ...process.env, PORT: port, DISABLE_JOBS: '1', MEILI_URL: '', TURNSTILE_SECRET: '', TURNSTILE_SITE_KEY: '', RESEND_API_KEY: '',
    TRAFFIC_HOSTS: new URL(webOrigin).hostname, EXTRA_ORIGINS: 'https://nahled-e2e.example.cz',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
api.stdout.on('data', (d) => (log += d));
api.stderr.on('data', (d) => (log += d));

const runId = Date.now() % 200;
const call = async (path, method = 'GET', body, opts = {}) => {
  const r = await fetch(base + path, {
    method,
    headers: {
      cookie: opts.cookie ?? '', origin: opts.origin ?? webOrigin, 'user-agent': opts.ua ?? PC, 'x-forwarded-for': opts.ip ?? `10.81.${runId}.1`,
      ...(opts.headers ?? {}), ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json().catch(() => null), headers: r.headers };
};
const hit = (body, opts) => call('/stats/hit', 'POST', body, opts);
async function login(email) {
  const r = await call('/auth/login', 'POST', { email, password: PASSWORD }, { ip: `10.82.${runId}.${Math.floor(Math.random() * 250)}` });
  assert.equal(r.status, 201, `přihlášení ${email}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}
const checks = [];
const check = async (name, fn) => {
  try { await fn(); checks.push(`ok   ${name}`); } catch (e) { checks.push(`FAIL ${name}: ${e.message}`); }
};
const pragueToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const todayDate = new Date(`${pragueToday()}T00:00:00Z`);

async function cleanupUsers() {
  const users = await prisma.user.findMany({ where: { email: { contains: TAG } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

let snapshot = [];
let modCookie, userCookie, listing;
const report = async (qs = '?dny=7') => {
  const r = await call(`/admin/traffic${qs}`, 'GET', undefined, { cookie: modCookie });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body;
};
const find = (items, key) => items.find((i) => i.key === key);

try {
  await cleanupUsers();
  snapshot = await prisma.trafficDay.findMany({ where: { day: todayDate } });
  await prisma.trafficDay.deleteMany({ where: { day: todayDate } });
  const hash = await bcrypt.hash(PASSWORD, 10);
  const now = new Date();
  const base_ = { passwordHash: hash, emailVerifiedAt: now, termsAcceptedAt: now, termsVersion: require('../dist/common/config.js').config.termsVersion };
  await prisma.user.create({ data: { email: MOD, name: 'Moderátor E2E', role: 'MODERATOR', ...base_ } });
  await prisma.user.create({ data: { email: USER, name: 'Uživatel E2E', ...base_ } });
  listing = await prisma.listing.findFirst({ where: { status: 'ACTIVE', category: { parentId: { not: null } } }, include: { category: { include: { parent: true } } } });

  const deadline = Date.now() + 30_000;
  for (;;) {
    if (api.exitCode !== null) throw new Error(`API skončilo s kódem ${api.exitCode}`);
    try { if ((await fetch(`${base}/health`)).ok) break; } catch {}
    if (Date.now() > deadline) throw new Error('API nenaběhlo do 30 s');
    await new Promise((r) => setTimeout(r, 500));
  }
  [modCookie, userCookie] = [await login(MOD), await login(USER)];

  await check('přehled: bez přihlášení 401, běžný uživatel 403, tým 200 s nulami', async () => {
    assert.equal((await call('/admin/traffic')).status, 401);
    assert.equal((await call('/admin/traffic', 'GET', undefined, { cookie: userCookie })).status, 403);
    const r = await report();
    assert.equal(r.days, 7);
    assert.equal(r.daily.length, 7);
    assert.equal(r.to, pragueToday());
    assert.deepEqual([r.totals.views, r.totals.visits], [0, 0]);
  });

  await check('příchod z Googlu na mobilu z Jihomoravského kraje + další 2 stránky = 1 návštěva, 3 zobrazení', async () => {
    const geo = { 'x-vercel-ip-country': 'CZ', 'x-vercel-ip-country-region': '64' };
    assert.equal((await hit({ p: '/', e: 1, r: 'www.google.cz' }, { ua: ANDROID, headers: geo })).status, 204);
    await hit({ p: '/hledat', e: 0 }, { ua: ANDROID, headers: geo });
    const path = listing ? `/${listing.category.parent.slug}/${listing.category.slug}/${listing.slug}-${listing.number}` : '/auto-moto';
    await hit({ p: path, e: 0 }, { ua: ANDROID, headers: geo });
    const r = await report();
    assert.deepEqual([r.totals.views, r.totals.visits], [3, 1]);
    assert.equal(r.totals.viewsPerVisit, 3);
    assert.deepEqual(r.channels.map((c) => [c.key, c.visits]), [['search', 1]]);
    assert.deepEqual(r.sources.map((c) => [c.label, c.visits]), [['Google', 1]]);
    assert.deepEqual(r.referrers.map((c) => c.key), ['google.cz']);
    assert.deepEqual(r.landings.map((c) => [c.label, c.visits]), [['Úvodní stránka', 1]]);
    assert.equal(find(r.devices, 'mobile').views, 3);
    assert.equal(find(r.regions, 'CZ-64').label, 'Jihomoravský kraj');
    if (listing) assert.equal(find(r.pages, path).label, listing.title, 'u inzerátu je název místo adresy');
    assert.equal(r.daily.at(-1).visits, 1);
  });

  await check('přímý příchod na počítači s kampaní z newsletteru', async () => {
    await hit({ p: '/auto-moto', e: 1, us: 'newsletter', um: 'email', uc: 'Prosinec' });
    await hit({ p: '/', e: 1 });
    const r = await report();
    assert.deepEqual([r.totals.views, r.totals.visits], [5, 3]);
    assert.equal(find(r.channels, 'email').visits, 1);
    assert.equal(find(r.channels, 'direct').visits, 1);
    assert.equal(find(r.sources, 'Přímo').visits, 1);
    assert.deepEqual(r.campaigns.map((c) => [c.key, c.visits]), [['prosinec', 1]]);
    assert.equal(find(r.devices, 'desktop').views, 2);
  });

  await check('nepočítá roboty, administraci, cizí doménu (náhled), nesmysly ani přihlášený tým', async () => {
    await hit({ p: '/', e: 1 }, { ua: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' });
    await hit({ p: '/admin/inzeraty', e: 1 });
    await hit({ p: '/obnova-hesla', e: 1 });
    assert.equal((await hit({ p: '/', e: 1 }, { origin: 'https://nahled-e2e.example.cz' })).status, 204);
    assert.equal((await hit({ p: 'https://evil.example', e: 1 })).status, 204);
    await hit({ p: '/', e: 1 }, { cookie: modCookie });
    const r = await report();
    assert.deepEqual([r.totals.views, r.totals.visits], [5, 3]);
  });

  await check('přihlášený běžný uživatel se počítá', async () => {
    await hit({ p: '/', e: 0 }, { cookie: userCookie });
    assert.equal((await report()).totals.views, 6);
  });

  await check('cizí web (Origin mimo povolené) odmítne ochrana CSRF', async () => {
    assert.equal((await hit({ p: '/', e: 1 }, { origin: 'https://cizi-web.example' })).status, 403);
  });

  await check('období: dnes a rok; předchozí období', async () => {
    const d = await report('?dny=1');
    assert.equal(d.daily.length, 1);
    assert.equal(d.totals.views, 6);
    const y = await report('?dny=365');
    assert.equal(y.daily.length, 365);
    assert.equal(y.previous.to, new Date(Date.parse(`${y.from}T00:00:00Z`) - 864e5).toISOString().slice(0, 10));
    assert.equal((await report('?dny=abc')).days, 30);
  });

  await check('Přehled administrace ukazuje návštěvy za 7 dní', async () => {
    const r = await call('/admin/stats', 'GET', undefined, { cookie: modCookie });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.traffic, { visits7: 3, views7: 6 });
  });
} catch (e) {
  checks.push(`FAIL příprava: ${e.message}`);
} finally {
  try {
    await prisma.trafficDay.deleteMany({ where: { day: todayDate } });
    if (snapshot.length) await prisma.trafficDay.createMany({ data: snapshot });
  } catch (e) { checks.push(`FAIL obnova součtů: ${e.message}`); }
  await cleanupUsers().catch((e) => checks.push(`FAIL úklid: ${e.message}`));
  await prisma.$disconnect();
  api.kill();
}

console.log(checks.join('\n'));
if (checks.some((c) => c.startsWith('FAIL'))) {
  console.log('\n--- log API ---\n' + log.slice(-4000));
  process.exit(1);
}
console.log(`\nNávštěvnost: ${checks.length} kontrol v pořádku.`);
