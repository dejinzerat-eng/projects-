// XML export inzerátů – celý průběh proti skutečné databázi (po `pnpm seed`): náhled, založení, stažení veřejného feedu
// ve všech formátech, filtry, žádné kontakty, vypnutí, nová adresa, smazání a hlavně „kruh“: náš vlastní import
// partnerských feedů exportovaný feed přečte zpět se stejnými inzeráty a kategoriemi.
// Spuštění: `pnpm --filter @dej/api exports:e2e` (GitHub kontrola ho pouští po importu feedů). Na konci po sobě uklidí.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const { parseFeed } = require('../dist/feeds/feed-parse.js');
const prisma = new PrismaClient();
const PREFIX = 'E2E export';

const port = process.env.EXPORTS_E2E_PORT ?? '4121';
const base = `http://127.0.0.1:${port}`;
const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
const api = spawn(process.execPath, ['dist/main.js'], {
  // FEED_ALLOW_PRIVATE: import smí v testu číst feed z 127.0.0.1 (kontrola „kruhu“ export → import)
  env: { ...process.env, PORT: port, DISABLE_JOBS: '1', MEILI_URL: '', FEED_ALLOW_PRIVATE: '1', WEB_ORIGIN: webOrigin },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
api.stdout.on('data', (d) => (log += d));
api.stderr.on('data', (d) => (log += d));

let cookie = '';
const call = async (path, method = 'GET', body) => {
  const r = await fetch(base + path, { method, headers: { cookie, origin: webOrigin, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null), headers: r.headers };
};
/** Veřejný feed – jako partner nebo srovnávač (bez přihlášení) */
const download = async (token) => {
  const r = await fetch(`${base}/export/${token}.xml`);
  return { status: r.status, text: await r.text(), headers: r.headers };
};
const tokenOf = (url) => /\/xml\/([\w-]+)\.xml$/.exec(url)[1];
const checks = [];
const check = async (name, fn) => {
  try { await fn(); checks.push(`ok   ${name}`); } catch (e) { checks.push(`FAIL ${name}: ${e.message}`); }
};
const cleanup = () => prisma.exportFeed.deleteMany({ where: { name: { startsWith: PREFIX } } });

/** Stejný výběr jako služba exportu, napsaný znovu nezávisle (kontrola počtů). */
const expected = (extra = {}) => prisma.listing.count({
  where: {
    status: 'ACTIVE', feedId: null, images: { some: {} }, user: { status: 'ACTIVE' },
    OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }], category: { active: true, parent: { active: true } }, ...extra,
  },
});

let restoreExpiry;
try {
  await cleanup();
  const deadline = Date.now() + 30_000;
  for (;;) {
    if (api.exitCode !== null) throw new Error(`API skončilo s kódem ${api.exitCode}`);
    try { if ((await fetch(`${base}/health`)).ok) break; } catch {}
    if (Date.now() > deadline) throw new Error('API nenaběhlo do 30 s');
    await new Promise((r) => setTimeout(r, 500));
  }
  const login = await call('/auth/login', 'POST', { email: 'admin@dejinzerat.cz', password: process.env.ADMIN_PASSWORD ?? 'Admin12345' });
  assert.equal(login.status, 201, `přihlášení admina: ${login.status}`);
  cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');

  const auto = await prisma.category.findFirst({ where: { name: 'Auto-moto', parentId: null } });
  const autoCount = await expected({ category: { active: true, parent: { active: true, id: auto.id } } });
  assert.ok(autoCount > 0, 'seed nemá aktivní inzeráty v Auto-moto');

  await check('bez přihlášení správa exportů nejde', async () => {
    const r = await fetch(`${base}/admin/exports`, { headers: { origin: webOrigin } });
    assert.equal(r.status, 401);
  });

  await check('údaje pro formulář: kategorie s podkategoriemi a kraje', async () => {
    const r = await call('/admin/exports/meta');
    assert.equal(r.status, 200);
    assert.ok(r.body.categories.find((c) => c.name === 'Auto-moto').children.some((c) => c.name === 'Osobní automobily'));
    assert.ok(r.body.regions.some((x) => x.code === 'JHM'));
  });

  await check('náhled: počet podle kategorie odpovídá databázi, ukázka XML', async () => {
    const r = await call('/admin/exports/preview', 'POST', { format: 'dejinzerat', categoryIds: [auto.id] });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.total, autoCount);
    assert.ok(r.body.items.length > 0 && r.body.items.every((i) => i.category.startsWith('Auto-moto › ')));
    assert.match(r.body.xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<inzeraty /);
    assert.equal((await call('/admin/exports/preview', 'POST', { format: 'pdf' })).status, 400);
  });

  let feed;
  await check('založení exportu: adresa /xml/<klíč>.xml', async () => {
    const r = await call('/admin/exports', 'POST', { name: `${PREFIX} vše`, format: 'dejinzerat' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    feed = r.body;
    assert.match(feed.url, new RegExp(`^${webOrigin}/xml/[\\w-]{24}\\.xml$`));
    assert.equal(feed.maxItems, 5000);
    assert.ok(await prisma.auditLog.findFirst({ where: { action: 'export.create', targetId: feed.id } }));
  });

  const all = await expected();
  let xmlAll = '';
  await check('veřejný feed: XML, cache, všechny inzeráty, počítadlo stažení', async () => {
    const r = await download(tokenOf(feed.url));
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /application\/xml; charset=utf-8/);
    assert.match(r.headers.get('cache-control'), /s-maxage=900/);
    xmlAll = r.text;
    const parsed = parseFeed(r.text);
    assert.equal(parsed.total, all);
    await new Promise((ok) => setTimeout(ok, 300));
    const f = await prisma.exportFeed.findUnique({ where: { id: feed.id } });
    assert.equal(f.accessCount, 1);
    assert.equal(f.lastItemCount, all);
  });

  await check('ve feedu nejsou e-maily, telefony ani jména soukromých osob', async () => {
    const users = await prisma.user.findMany({ where: { listings: { some: { status: 'ACTIVE' } } }, select: { email: true, phone: true, name: true, isBusiness: true, companyName: true } });
    for (const u of users) {
      assert.ok(!xmlAll.includes(u.email), `e-mail ${u.email}`);
      if (u.phone) assert.ok(!xmlAll.includes(u.phone), `telefon ${u.phone}`);
      if (!u.isBusiness && u.name.length > 4) assert.ok(!xmlAll.includes(`>${u.name}<`), `jméno ${u.name}`);
    }
  });

  await check('kruh: náš import exportovaný feed přečte se stejnými inzeráty a kategoriemi', async () => {
    const r = await call('/admin/feeds/preview', 'POST', { url: `${base}/export/${tokenOf(feed.url)}.xml`, format: 'auto', maxItems: 10000 });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.format, 'generic');
    assert.equal(r.body.total, all);
    assert.equal(r.body.errorCount, 0);
    const sample = r.body.items.slice(0, 50);
    const originals = await prisma.listing.findMany({ where: { id: { in: sample.map((i) => i.id) } }, include: { category: { include: { parent: true } } } });
    assert.equal(originals.length, sample.length);
    for (const it of sample) {
      const o = originals.find((x) => x.id === it.id);
      assert.equal(it.title, o.title.trim());
      assert.equal(it.price, o.price && o.price > 0 ? o.price : null);
      assert.equal(it.newCategory, `${o.category.parent.name} › ${o.category.name}`, `kategorie ${it.title}`);
      assert.ok(it.images > 0);
    }
  });

  await check('Google a Heureka: platné feedy jen s inzeráty s cenou', async () => {
    const priced = await expected({ price: { gt: 0 } });
    for (const format of ['google', 'heureka']) {
      const c = await call('/admin/exports', 'POST', { name: `${PREFIX} ${format}`, format });
      assert.equal(c.status, 201, JSON.stringify(c.body));
      const r = await download(tokenOf(c.body.url));
      assert.equal(r.status, 200);
      const parsed = parseFeed(r.text);
      assert.equal(parsed.format, format);
      assert.equal(parsed.total, priced, format);
      const p = await call('/admin/exports/preview', 'POST', { format });
      assert.equal(p.body.withoutPrice, all - priced);
    }
  });

  await check('filtry: kategorie, kraj, jen firmy, nejvýše N nejnovějších', async () => {
    const top = await prisma.listing.groupBy({ by: ['region'], where: { status: 'ACTIVE' }, _count: true, orderBy: { _count: { region: 'desc' } }, take: 1 });
    const region = top[0].region;
    const c = await call('/admin/exports', 'POST', { name: `${PREFIX} filtry`, format: 'dejinzerat', categoryIds: [auto.id], regions: [region] });
    const r = parseFeed((await download(tokenOf(c.body.url))).text);
    assert.equal(r.total, await expected({ region, category: { active: true, parent: { active: true, id: auto.id } } }));
    await call(`/admin/exports/${c.body.id}`, 'PATCH', { categoryIds: [], regions: [], businessOnly: true });
    const firms = await expected({ user: { status: 'ACTIVE', isBusiness: true } });
    const xml = (await download(tokenOf(c.body.url))).text;
    assert.equal((xml.match(/<inzerat>/g) ?? []).length, firms);
    await call(`/admin/exports/${c.body.id}`, 'PATCH', { businessOnly: false, maxItems: 3 });
    const newest = await prisma.listing.findMany({
      where: { status: 'ACTIVE', feedId: null, images: { some: {} }, user: { status: 'ACTIVE' }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }], category: { active: true, parent: { active: true } } },
      orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }], take: 3, select: { id: true },
    });
    const ids = [...(await download(tokenOf(c.body.url))).text.matchAll(/<id>([^<]+)<\/id>/g)].map((m) => m[1]);
    assert.deepEqual(ids, newest.map((n) => n.id));
  });

  await check('vypršelý inzerát ve feedu není', async () => {
    const one = /<id>([^<]+)<\/id>/.exec(xmlAll)[1];
    const before = await prisma.listing.findUnique({ where: { id: one }, select: { expiresAt: true } });
    restoreExpiry = () => prisma.listing.update({ where: { id: one }, data: { expiresAt: before.expiresAt } });
    await prisma.listing.update({ where: { id: one }, data: { expiresAt: new Date(Date.now() - 60_000) } });
    const xml = (await download(tokenOf(feed.url))).text;
    assert.ok(!xml.includes(`<id>${one}</id>`));
    await restoreExpiry();
    restoreExpiry = undefined;
  });

  await check('neplatná adresa, vypnutý feed a nová adresa: stará přestane fungovat', async () => {
    assert.equal((await download('neexistujiciklic1234567890')).status, 404);
    assert.equal((await fetch(`${base}/export/..%2F..%2Fetc.xml`)).status, 404);
    // na Vercelu přijde do API původní cesta z přesměrování webu (/xml/…)
    const viaWeb = await fetch(`${base}/xml/${tokenOf(feed.url)}.xml`);
    assert.equal(viaWeb.status, 200);
    assert.match(await viaWeb.text(), /<inzeraty /);
    await call(`/admin/exports/${feed.id}`, 'PATCH', { active: false });
    const off = await download(tokenOf(feed.url));
    assert.equal(off.status, 404);
    assert.equal(off.headers.get('cache-control'), 'no-store');
    await call(`/admin/exports/${feed.id}`, 'PATCH', { active: true });
    const old = tokenOf(feed.url);
    const r = await call(`/admin/exports/${feed.id}/token`, 'POST');
    assert.equal(r.status, 201);
    assert.notEqual(tokenOf(r.body.url), old);
    assert.equal((await download(old)).status, 404);
    assert.equal((await download(tokenOf(r.body.url))).status, 200);
    feed = r.body;
  });

  await check('přehled a smazání exportu', async () => {
    const list = await call('/admin/exports');
    assert.ok(list.body.some((f) => f.id === feed.id && f.accessCount >= 2));
    assert.equal((await call(`/admin/exports/${feed.id}`, 'DELETE')).status, 200);
    assert.equal((await download(tokenOf(feed.url))).status, 404);
    assert.equal((await call(`/admin/exports/${feed.id}`)).status, 404);
  });
} catch (e) {
  checks.push(`FAIL příprava: ${e.message}`);
} finally {
  if (restoreExpiry) await restoreExpiry().catch(() => undefined);
  await cleanup().catch((e) => checks.push(`FAIL úklid: ${e.message}`));
  await prisma.$disconnect();
  api.kill();
}

console.log(checks.join('\n'));
if (checks.some((c) => c.startsWith('FAIL'))) {
  console.log('\n--- log API ---\n' + log.slice(-4000));
  process.exit(1);
}
console.log(`\nXML export inzerátů: ${checks.length} kontrol v pořádku.`);
