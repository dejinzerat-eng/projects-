// Okamžitý výsledek kontroly rizika při vložení inzerátu (docs/KONTROLA-RIZIKA.md) proti skutečné databázi (po `pnpm seed`):
// riziko 0 → hned zveřejněný, 1–50 → ke schválení i s číslem rizika, nad 50 → odmítnutý s hláškou a nic se neuloží.
// Platí pro přihlášené, pro úpravy i pro vkládání bez registrace. Spuštění: `pnpm --filter @dej/api risk:e2e`. Na konci uklidí.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const Redis = require('ioredis');

const mails = [];
const resend = createServer((req, res) => {
  let b = '';
  req.on('data', (d) => (b += d));
  req.on('end', () => { mails.push(JSON.parse(b)); res.setHeader('content-type', 'application/json'); res.end('{"id":"test"}'); });
});
await new Promise((ok) => resend.listen(0, '127.0.0.1', ok));

const RUN = `rk${Date.now().toString(36)}`;
const port = process.env.RISK_E2E_PORT ?? '4171';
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
  try { await fn(); checks.push(`ok   ${name}`); } catch (e) { checks.push(`FAIL ${name}: ${e.message || e.stack}`); }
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
const mail = (n) => `risk-e2e-${RUN}-${n}@example.cz`;
const tokenFrom = (m) => /potvrzeni-inzeratu\?token=([A-Za-z0-9_-]+)/.exec(m.html)?.[1];
const RISKY = /Podle pravidel portálu jde o podezřelý obsah/;

let cat;
const body = (over) => ({
  title: 'Dřevěný stůl', description: `Pevný dřevěný stůl, rozměr 120 × 80 cm, osobní odběr. Kód ${RUN}.`, price: 1500, priceNegotiable: false, currency: 'CZK',
  categorySlug: cat.slug, subSlug: cat.sub, condition: 'USED', offerType: 'SELL', city: 'Brno', zip: '', attributes: {}, imageIds: [], videoUrl: '', publish: true,
  ...over,
});
const created = [];

async function cleanup() {
  const users = await prisma.user.findMany({ where: { email: { startsWith: `risk-e2e-${RUN}-` } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  const ls = await prisma.listing.findMany({ where: { OR: [{ userId: { in: ids } }, { description: { contains: RUN } }, { id: { in: created } }] }, select: { id: true } });
  await prisma.listingImage.deleteMany({ where: { listingId: { in: ls.map((l) => l.id) } } });
  await prisma.listing.deleteMany({ where: { id: { in: ls.map((l) => l.id) } } });
  for (const m of ['verificationToken', 'refreshToken', 'notification']) await prisma[m].deleteMany({ where: { userId: { in: ids } } });
  await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

try {
  const deadline = Date.now() + 30_000;
  for (;;) {
    if (api.exitCode !== null) throw new Error(`API skončilo s kódem ${api.exitCode}`);
    try { if ((await fetch(`${base}/health`)).ok) break; } catch { /* */ }
    if (Date.now() > deadline) throw new Error('API nenastartovalo');
    await new Promise((r) => setTimeout(r, 300));
  }
  const cats = (await call('/categories')).body;
  const home = cats.find((c) => c.children?.some((x) => /nábytek/i.test(x.name))) ?? cats[0];
  cat = { slug: home.slug, sub: (home.children.find((x) => /nábytek/i.test(x.name)) ?? home.children[0]).slug };
  const seller = await login('demo4@dejinzerat.cz', 'Heslo1234');
  await call('/me/terms', 'POST', {}, seller);
  const post = async (over) => {
    const r = await call('/listings', 'POST', body(over), seller);
    if (r.body?.id) created.push(r.body.id);
    return r;
  };

  let cleanId;
  await check('riziko 0 → inzerát se zveřejní hned', async () => {
    const r = await post({});
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.status, 'ACTIVE');
    assert.equal(r.body.risk, 0);
    cleanId = r.body.id;
  });

  await check('riziko 1–50 (nadpis velkými písmeny = 10) → ke schválení, odpověď nese číslo rizika', async () => {
    const r = await post({ title: 'PRODÁM HORSKÉ KOLO TREK MARLIN', description: `Kolo v dobrém stavu, nové pneumatiky a brzdy. Kód ${RUN}.` });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.status, 'PENDING');
    assert.equal(r.body.risk, 10);
    assert.equal((await prisma.listing.findUnique({ where: { id: r.body.id } })).spamScore, 10);
  });

  await check('riziko přesně 50 (platba přes Western Union) → ke schválení, ne zamítnutí', async () => {
    const r = await post({ title: 'Herní konzole', description: `Prodám konzoli, platba přes Western Union. Kód ${RUN}.` });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.status, 'PENDING');
    assert.equal(r.body.risk, 50);
  });

  await check('riziko nad 50 (padělky = 60) → odmítnuto s hláškou, nic se neuloží', async () => {
    const before = await prisma.listing.count({ where: { description: { contains: RUN } } });
    const r = await post({ title: 'Hodinky', description: `Prodám repliku rolex, 1:1 kopie. Kód ${RUN}.` });
    assert.equal(r.status, 400, JSON.stringify(r.body));
    assert.equal(r.body.code, 'RISKY_CONTENT');
    assert.match(r.body.message, RISKY);
    assert.equal(await prisma.listing.count({ where: { description: { contains: RUN } } }), before);
  });

  await check('koncept s podezřelým textem se uložit dá (není veřejný), zveřejnit ne', async () => {
    const r = await post({ title: 'Hodinky koncept', description: `Replika rolex 1:1 kopie. Kód ${RUN}.`, publish: false });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.status, 'DRAFT');
    const p = await call(`/listings/${r.body.id}`, 'PATCH', body({ title: 'Hodinky koncept', description: `Replika rolex 1:1 kopie. Kód ${RUN}.` }), seller);
    assert.equal(p.status, 400);
    assert.equal(p.body.code, 'RISKY_CONTENT');
    assert.equal((await prisma.listing.findUnique({ where: { id: r.body.id } })).status, 'DRAFT');
  });

  await check('úprava zveřejněného inzerátu na podezřelý obsah se odmítne, původní verze zůstane', async () => {
    const r = await call(`/listings/${cleanId}`, 'PATCH', body({ description: `Prodám repliku rolex, 1:1 kopie. Kód ${RUN}.` }), seller);
    assert.equal(r.status, 400, JSON.stringify(r.body));
    assert.match(r.body.message, RISKY);
    const l = await prisma.listing.findUnique({ where: { id: cleanId } });
    assert.equal(l.status, 'ACTIVE');
    assert.doesNotMatch(l.description, /rolex/);
  });

  await check('úprava, která riziko zvýší (0 → 10), jde ke schválení s číslem', async () => {
    const r = await call(`/listings/${cleanId}`, 'PATCH', body({ title: 'DŘEVĚNÝ JÍDELNÍ STŮL MASIV' }), seller);
    assert.ok(r.status < 300, JSON.stringify(r.body));
    assert.equal(r.body.status, 'PENDING');
    assert.equal(r.body.risk, 10);
  });

  await check('schválené riziko se při další úpravě znovu neschvaluje (10 → 10 zůstane aktivní)', async () => {
    await prisma.listing.update({ where: { id: cleanId }, data: { status: 'ACTIVE' } }); // moderátor schválil
    const r = await call(`/listings/${cleanId}`, 'PATCH', body({ title: 'DŘEVĚNÝ JÍDELNÍ STŮL MASIV', price: 1200 }), seller);
    assert.ok(r.status < 300, JSON.stringify(r.body));
    assert.equal(r.body.status, 'ACTIVE');
  });

  await check('cena se srovnává jen s podkategorií: levná věc vedle drahých z jiné podkategorie riziko nemá', async () => {
    // Hlavní kategorie s podkategoriemi A (drahé zboží) a B (prázdná). Myčka za 5 000 Kč v B dřív dostala +30,
    // protože se při málo inzerátech v B brala cena celé hlavní kategorie (auta, bazény…).
    const parent = await prisma.category.findFirst({ where: { slug: cat.slug, parentId: null }, include: { children: { orderBy: { position: 'asc' } } } });
    const [subA, subB] = parent.children.filter((c) => c.slug !== cat.sub);
    const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
    const clearCache = async () => { const keys = await redis.keys('pricemed:*'); if (keys.length) await redis.del(...keys); };
    await clearCache();
    const owner = await prisma.user.findUnique({ where: { email: 'demo3@dejinzerat.cz' } }); // jiný prodejce, ať se nepočítá do hodinového limitu
    for (let i = 0; i < 10; i++) {
      const l = await prisma.listing.create({ data: { slug: 'drahe', title: `Drahé zboží ${i}`, description: `Drahé zboží pro test ceny. Kód ${RUN}.`, price: 200000, priceCzk: 200000, currency: 'CZK', categoryId: subA.id, userId: owner.id, city: 'Brno', region: 'JM', offerType: 'SELL', status: 'ACTIVE', publishedAt: new Date(), createdAt: new Date(Date.now() - 3 * 864e5) } });
      created.push(l.id);
    }
    const cheapInB = await post({ subSlug: subB.slug, title: 'Vysokotlaká myčka', description: `Vysokotlaká myčka, plně funkční, hadice a pistole. Kód ${RUN}.`, price: 5000 });
    assert.equal(cheapInB.status, 201, JSON.stringify(cheapInB.body));
    assert.equal(cheapInB.body.risk, 0, `myčka v jiné podkategorii: riziko ${cheapInB.body.risk} (${JSON.stringify(cheapInB.body.moderation)})`);
    assert.equal(cheapInB.body.status, 'ACTIVE');
    // Ve stejné podkategorii s dost inzeráty kontrola ceny dál funguje
    await clearCache();
    const cheapInA = await post({ subSlug: subA.slug, title: 'Levné zboží', description: `Podezřele levné zboží ve stejné podkategorii. Kód ${RUN}.`, price: 5000 });
    assert.equal(cheapInA.body.risk, 30, JSON.stringify(cheapInA.body));
    assert.ok(cheapInA.body.moderation.includes('Podezřele nízká cena'));
    await clearCache();
    redis.disconnect();
  });

  await check('bez registrace: podezřelý obsah se odmítne hned – bez účtu a bez e-mailu', async () => {
    const sent = mails.length;
    const r = await call('/listings/guest', 'POST', { ...body({ title: 'Zboží', description: `Prodám marihuanu, dovezu. Kód ${RUN}.` }), email: mail(1), terms: true });
    assert.equal(r.status, 400, JSON.stringify(r.body));
    assert.equal(r.body.code, 'RISKY_CONTENT');
    assert.match(r.body.message, RISKY);
    assert.equal(await prisma.user.count({ where: { email: mail(1) } }), 0);
    assert.equal(mails.length, sent);
  });

  await check('bez registrace: riziko 10 → odpověď s číslem, po potvrzení e-mailu jde ke schválení', async () => {
    const sent = mails.length;
    const r = await call('/listings/guest', 'POST', { ...body({ title: 'PRODÁM DĚTSKOU POSTÝLKU IKEA', description: `Postýlka i s matrací, zachovalá. Kód ${RUN}.` }), email: mail(2), terms: true });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.risk, 10);
    const m = mails.slice(sent).find((x) => x.to === mail(2));
    assert.ok(m, 'e-mail s odkazem nepřišel');
    const c = await call('/listings/guest/confirm', 'POST', { token: tokenFrom(m) });
    assert.equal(c.status, 201, JSON.stringify(c.body));
    assert.equal(c.body.publishError, undefined);
    assert.equal(c.body.listing.status, 'PENDING');
    assert.equal(c.body.listing.risk, 10);
  });

  await check('bez registrace: riziko 0 → po potvrzení hned zveřejněný', async () => {
    const sent = mails.length;
    const r = await call('/listings/guest', 'POST', { ...body({ title: 'Knihovna z masivu', description: `Knihovna z borovice, výška 180 cm. Kód ${RUN}.` }), email: mail(3), terms: true });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.risk, 0);
    const c = await call('/listings/guest/confirm', 'POST', { token: tokenFrom(mails.slice(sent).find((x) => x.to === mail(3))) });
    assert.equal(c.body.listing.status, 'ACTIVE');
  });
} catch (e) {
  checks.push(`FAIL běh testu: ${e.message}`);
} finally {
  await cleanup().catch((e) => checks.push(`FAIL úklid: ${e.message}`));
  api.kill();
  resend.close();
  await prisma.$disconnect();
}

console.log(checks.join('\n'));
const failed = checks.filter((c) => c.startsWith('FAIL'));
if (failed.length) { console.log(`\n${failed.length} z ${checks.length} kontrol selhalo.\n--- log API ---\n${log.slice(-3000)}`); process.exit(1); }
console.log(`\nVšech ${checks.length} kontrol prošlo.`);
