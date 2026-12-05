// Administrace › „Změnit kategorii“ proti skutečné databázi (po `pnpm seed`), docs/ZMENA-KATEGORIE.md:
// náhled (dryRun) nic neuloží, přesun změní kategorii i adresu, odebere parametry, které nová kategorie nezná,
// a ponechá ty, které zná; upozornění prodejci (i bez něj), audit, sitemapa, chybné vstupy a oprávnění.
// Spuštění: `pnpm --filter @dej/api category:e2e`. Testovací inzerát si vytvoří sám a na konci uklidí.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const { listingPath } = require('@dej/shared');
const prisma = new PrismaClient();

const port = process.env.CATEGORY_E2E_PORT ?? '4147';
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

const tag = `category-e2e-${Date.now()}`;
const created = [];

try {
  const deadline = Date.now() + 30_000;
  for (;;) {
    try { if ((await fetch(`${base}/health`)).ok) break; } catch { /* */ }
    if (Date.now() > deadline) throw new Error('API nenastartovalo');
    await new Promise((r) => setTimeout(r, 300));
  }
  const admin = await login('admin@dejinzerat.cz', process.env.ADMIN_PASSWORD ?? 'Admin12345');
  const userCookie = await login('demo1@dejinzerat.cz', 'Heslo1234');
  const owner = await prisma.user.findUnique({ where: { email: 'demo2@dejinzerat.cz' } });
  assert.ok(owner, 'chybí demo účty (spusťte pnpm seed)');

  // Kategorie podle stromu z API: A a B (stejná hlavní kategorie, obě znají „Značka: Škoda“) a C (jiná hlavní, bez Škody)
  const tree = (await call('/categories')).body;
  const hasSkoda = (s) => s.fields.some((f) => f.key === 'brand' && f.options?.includes('Škoda'));
  const mainA = tree.find((c) => c.children.filter(hasSkoda).length >= 2);
  assert.ok(mainA, 've stromu chybí dvě podkategorie se značkou Škoda');
  const [subA, subB] = mainA.children.filter(hasSkoda);
  const mainC = tree.find((c) => c.id !== mainA.id && c.children.some((s) => !hasSkoda(s)));
  const subC = mainC.children.find((s) => !hasSkoda(s));
  const yearDef = subA.fields.find((f) => f.key === 'year');

  const l = await prisma.listing.create({
    data: {
      slug: 'skoda-octavia-kombi', title: `Škoda Octavia kombi ${tag}`, description: 'Testovací inzerát pro změnu kategorie v administraci.', price: 150000, priceCzk: 150000,
      status: 'ACTIVE', categoryId: subA.id, userId: owner.id, city: 'Praha', region: 'PHA', publishedAt: new Date(),
      attributes: { brand: 'Škoda', ...(yearDef ? { year: 2015 } : {}) }, searchText: 'skoda octavia',
    },
    include: { category: { include: { parent: true } } },
  });
  created.push(l.id);
  const oldPath = listingPath(l);
  const move = (body, cookie = admin) => call(`/admin/listings/${l.id}/category`, 'POST', body, cookie);
  const notifications = () => prisma.notification.count({ where: { userId: owner.id, title: { contains: tag } } });

  await check('běžný uživatel kategorii cizího inzerátu nezmění (403)', async () => {
    assert.equal((await move({ categoryId: subC.id }, userCookie)).status, 403);
  });
  await check('chybné vstupy: stejná kategorie, hlavní kategorie, neexistující → 400; neexistující inzerát → 404', async () => {
    assert.equal((await move({ categoryId: subA.id })).status, 400);
    assert.equal((await move({ categoryId: mainC.id })).status, 400);
    assert.equal((await move({ categoryId: 'nic' })).status, 400);
    assert.equal((await call('/admin/listings/neexistuje/category', 'POST', { categoryId: subC.id }, admin)).status, 404);
  });
  await check('náhled (dryRun) ukáže novou adresu a odebrané parametry, ale nic neuloží', async () => {
    const r = await move({ categoryId: subC.id, dryRun: true });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.dryRun, true);
    assert.equal(r.body.oldPath, oldPath);
    assert.ok(r.body.path.startsWith(`/${mainC.slug}/${subC.slug}/`), r.body.path);
    assert.ok(r.body.dropped.some((d) => d.label === 'Značka' && d.value === 'Škoda'), JSON.stringify(r.body.dropped));
    const db = await prisma.listing.findUnique({ where: { id: l.id } });
    assert.equal(db.categoryId, subA.id);
    assert.equal(await notifications(), 0);
  });
  await check('přesun v rámci hlavní kategorie ponechá společné parametry (Značka) – bez upozornění', async () => {
    const r = await move({ categoryId: subB.id, notify: false });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.path, `/${mainA.slug}/${subB.slug}/skoda-octavia-kombi-${l.number}`);
    const db = await prisma.listing.findUnique({ where: { id: l.id } });
    assert.equal(db.categoryId, subB.id);
    assert.equal(db.attributes.brand, 'Škoda');
    assert.equal(await notifications(), 0);
  });
  let moved;
  await check('přesun do jiné hlavní kategorie: nová adresa, odebrané parametry, hledací text, upozornění', async () => {
    const r = await move({ categoryId: subC.id, reason: 'Patří jinam' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    moved = r.body;
    const db = await prisma.listing.findUnique({ where: { id: l.id }, include: { category: { include: { parent: true } } } });
    assert.equal(db.categoryId, subC.id);
    assert.equal(db.attributes.brand, undefined);
    assert.equal(listingPath(db), r.body.path);
    assert.ok(db.searchText.includes('octavia'));
    const n = await prisma.notification.findFirst({ where: { userId: owner.id, title: { contains: tag } } });
    assert.ok(n, 'prodejce nedostal upozornění');
    assert.ok(n.title.includes(subC.name), n.title);
    assert.equal(n.link, r.body.path);
    assert.ok(n.body.startsWith('Patří jinam'), n.body);
    assert.ok(n.body.includes('Značka'), n.body);
  });
  await check('detail inzerátu podle čísla vrací novou kategorii (stará adresa tím přesměruje na novou)', async () => {
    const r = await call(`/listings/${l.number}`);
    assert.equal(r.status, 200);
    assert.equal(r.body.category.slug, subC.slug);
    assert.equal(listingPath(r.body), moved.path);
    assert.notEqual(moved.path, oldPath);
  });
  await check('auditní log: odkud, kam, odebrané parametry, poznámka', async () => {
    const a = await prisma.auditLog.findMany({ where: { action: 'listing.category_change', targetId: l.id }, orderBy: { createdAt: 'asc' } });
    assert.equal(a.length, 2);
    const last = a[1].meta;
    assert.equal(last.to.id, subC.id);
    assert.equal(last.from.id, subB.id);
    assert.equal(last.reason, 'Patří jinam');
    assert.equal(last.notified, true);
    assert.ok(last.dropped.some((d) => d.key === 'brand'));
    assert.equal(a[0].meta.notified, false);
  });
  await check('sitemapa obsahuje inzerát v nové kategorii', async () => {
    let found = null;
    for (let chunk = 0; chunk < 20 && !found; chunk++) {
      const rows = (await call(`/seo/sitemap/listings?chunk=${chunk}`)).body;
      if (!rows?.length) break;
      found = rows.find((x) => x.id === l.id);
    }
    assert.ok(found, 'inzerát v sitemapě chybí');
    assert.equal(listingPath(found), moved.path);
  });
} catch (e) {
  checks.push(`FAIL příprava: ${e.message}`);
} finally {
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
console.log(`\nZměna kategorie inzerátu: ${checks.length} kontrol v pořádku.`);
