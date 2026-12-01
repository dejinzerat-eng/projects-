// Typy nabídky „Služby“ a „Za odvoz“ proti skutečné databázi (po `pnpm seed`): vložení přes API, cena u „Za odvoz“
// se neuloží, služba nemá stav, filtr ve vyhledávání (?typ=), chytré hledání „za odvoz“, změna typu při úpravě,
// neznámý typ se odmítne a staré typy fungují dál. Spuštění: `pnpm --filter @dej/api offer-types:e2e`. Na konci uklidí.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const RUN = `ot${Date.now().toString(36)}`;
const port = process.env.OFFER_TYPES_E2E_PORT ?? '4161';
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
  return { status: r.status, body: await r.json().catch(() => null) };
}
async function login(email, password) {
  const r = await fetch(`${base}/auth/login`, { method: 'POST', headers: { origin: webOrigin, 'content-type': 'application/json', 'x-forwarded-for': freshIp() }, body: JSON.stringify({ email, password }) });
  assert.equal(r.status, 201, `přihlášení ${email}: ${r.status}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}

const body = (over) => ({
  title: `Test ${RUN}`, description: 'Testovací inzerát pro nové typy nabídky, prosím ignorujte.', price: null, priceNegotiable: false, currency: 'CZK',
  categorySlug: 'dum-a-zahrada', subSlug: 'nabytek', condition: null, offerType: 'SELL', city: 'Brno', zip: '', attributes: {}, imageIds: [], videoUrl: '', publish: true,
  ...over,
});
const created = [];

try {
  const deadline = Date.now() + 30_000;
  for (;;) {
    try { if ((await fetch(`${base}/health`)).ok) break; } catch { /* */ }
    if (Date.now() > deadline) throw new Error('API nenastartovalo');
    await new Promise((r) => setTimeout(r, 300));
  }
  const cats = (await call('/categories')).body;
  const home = cats.find((c) => c.children?.some((x) => /nábytek/i.test(x.name))) ?? cats[0];
  const sub = home.children.find((x) => /nábytek/i.test(x.name)) ?? home.children[0];
  const seller = await login('demo4@dejinzerat.cz', 'Heslo1234');
  await call('/me/terms', 'POST', {}, seller); // demo účet ze seedu ještě nepotvrdil aktuální podmínky
  const make = async (over) => {
    const r = await call('/listings', 'POST', body({ categorySlug: home.slug, subSlug: sub.slug, ...over }), seller);
    assert.equal(r.status, 201, `vložení: ${r.status} ${JSON.stringify(r.body)}`);
    created.push(r.body.id);
    // čekající na schválení rovnou zveřejníme, ať je vidět ve vyhledávání
    await prisma.listing.update({ where: { id: r.body.id }, data: { status: 'ACTIVE', publishedAt: new Date() } });
    return r.body.id;
  };

  let pickupId; let serviceId;
  await check('Za odvoz: uloží se, zadaná cena se zahodí (je zdarma)', async () => {
    pickupId = await make({ title: `Skříň za odvoz ${RUN}`, offerType: 'PICKUP', price: 1500, priceNegotiable: true, condition: 'DAMAGED' });
    const l = await prisma.listing.findUnique({ where: { id: pickupId } });
    assert.equal(l.offerType, 'PICKUP');
    assert.equal(l.price, null);
    assert.equal(l.priceCzk, null);
    assert.equal(l.priceNegotiable, false);
    assert.equal(l.condition, 'DAMAGED', 'u „Za odvoz“ má stav smysl (např. na díly)');
  });
  await check('Služby: cena i „dohodou“ zůstanou, stav se neukládá', async () => {
    serviceId = await make({ title: `Montáž nábytku ${RUN}`, offerType: 'SERVICE', price: 350, priceNegotiable: true, condition: 'USED' });
    const l = await prisma.listing.findUnique({ where: { id: serviceId } });
    assert.equal(l.offerType, 'SERVICE');
    assert.equal(l.price, 350);
    assert.equal(l.priceNegotiable, true);
    assert.equal(l.condition, null);
  });
  await check('detail inzerátu vrací nový typ', async () => {
    assert.equal((await call(`/listings/${pickupId}`)).body.offerType, 'PICKUP');
    assert.equal((await call(`/listings/${serviceId}`)).body.offerType, 'SERVICE');
  });
  await check('filtr ve vyhledávání ?typ=PICKUP / ?typ=SERVICE', async () => {
    const p = (await call(`/search?q=${RUN}&typ=PICKUP`)).body;
    assert.deepEqual(p.hits.map((h) => h.id), [pickupId]);
    assert.equal(p.hits[0].offerType, 'PICKUP');
    const s = (await call(`/search?q=${RUN}&typ=SERVICE`)).body;
    assert.deepEqual(s.hits.map((h) => h.id), [serviceId]);
    const all = (await call(`/search?q=${RUN}`)).body;
    assert.equal(all.hits.length, 2);
  });
  await check('chytré hledání: „… za odvoz“ zapne filtr Za odvoz', async () => {
    const r = (await call(`/search?chytre=1&q=${encodeURIComponent(`${RUN} za odvoz`)}`)).body;
    assert.equal(r.params.offerType, 'PICKUP');
    assert.ok(r.recognized.includes('Za odvoz'));
    assert.deepEqual(r.hits.map((h) => h.id), [pickupId]);
  });
  await check('úprava: změna Služby → Za odvoz cenu smaže, zpět na Prodám jde zadat cenu', async () => {
    let r = await call(`/listings/${serviceId}`, 'PATCH', body({ categorySlug: home.slug, subSlug: sub.slug, title: `Montáž nábytku ${RUN}`, offerType: 'PICKUP', price: 350 }), seller);
    assert.ok(r.status < 300, `PATCH ${r.status} ${JSON.stringify(r.body)}`);
    let l = await prisma.listing.findUnique({ where: { id: serviceId } });
    assert.equal(l.offerType, 'PICKUP');
    assert.equal(l.price, null);
    r = await call(`/listings/${serviceId}`, 'PATCH', body({ categorySlug: home.slug, subSlug: sub.slug, title: `Montáž nábytku ${RUN}`, offerType: 'SELL', price: 990 }), seller);
    assert.ok(r.status < 300, `PATCH ${r.status}`);
    l = await prisma.listing.findUnique({ where: { id: serviceId } });
    assert.equal(l.offerType, 'SELL');
    assert.equal(l.price, 990);
  });
  await check('neznámý typ nabídky se odmítne', async () => {
    const r = await call('/listings', 'POST', body({ categorySlug: home.slug, subSlug: sub.slug, offerType: 'NECO' }), seller);
    assert.equal(r.status, 400);
  });
  await check('staré typy (Daruji) fungují jako dřív', async () => {
    const id = await make({ title: `Daruji židli ${RUN}`, offerType: 'GIVE', price: 100 });
    const l = await prisma.listing.findUnique({ where: { id } });
    assert.equal(l.offerType, 'GIVE');
    assert.equal(l.price, null);
  });
} catch (e) {
  checks.push(`FAIL běh testu: ${e.message}`);
} finally {
  if (created.length) await prisma.listing.deleteMany({ where: { id: { in: created } } }).catch((e) => checks.push(`FAIL úklid: ${e.message}`));
  api.kill();
  await prisma.$disconnect();
}

console.log(checks.join('\n'));
const failed = checks.filter((c) => c.startsWith('FAIL'));
if (failed.length) { console.log(`\n${failed.length} z ${checks.length} kontrol selhalo.\n--- log API ---\n${log.slice(-3000)}`); process.exit(1); }
console.log(`\nVšech ${checks.length} kontrol prošlo.`);
