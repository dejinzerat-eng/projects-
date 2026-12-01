// Reklamní bannery s více variantami – celý průběh proti skutečné databázi (po `pnpm seed`):
// založení banneru, přidání variant, limit 10 variant, pořadí, výměna obrázku, smazání varianty,
// střídání (rotateSeconds), veřejný seznam, kliknutí na variantu, banner ze starší verze webu (bez variant)
// a smazání banneru i se soubory, nastavení bannerů mezi inzeráty (GET/PUT /admin/banners/feed, GET /banners/feed). Spuštění: `pnpm --filter @dej/api banners:e2e`. Na konci vše uklidí.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('sharp');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const port = process.env.BANNERS_E2E_PORT ?? '4130';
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
const freshIp = () => `${ipNet}.${ipSeq++}`;
let cookie = '';
async function call(path, method = 'GET', body) {
  const isForm = body instanceof FormData;
  const r = await fetch(base + path, {
    method, headers: { cookie, origin: webOrigin, 'x-forwarded-for': freshIp(), ...(body && !isForm ? { 'content-type': 'application/json' } : {}) },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json().catch(() => null), headers: r.headers };
}
const colors = [[16, 185, 129], [30, 41, 59], [234, 179, 8], [239, 68, 68], [59, 130, 246], [168, 85, 247], [20, 20, 20], [250, 250, 250], [100, 116, 139], [5, 150, 105], [220, 38, 38]];
const image = (i) => sharp({ create: { width: 1200, height: 600, channels: 3, background: { r: colors[i][0], g: colors[i][1], b: colors[i][2] } } }).png().toBuffer();
async function form(fields = {}, i) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, String(v));
  if (i !== undefined) f.set('file', new Blob([await image(i)], { type: 'image/png' }), `banner-${i}.png`);
  return f;
}
const local = (url) => join(process.cwd(), url.replace(/^\//, ''));
const created = [];

try {
  const deadline = Date.now() + 30_000;
  for (;;) {
    try { if ((await fetch(`${base}/health`)).ok) break; } catch { /* */ }
    if (Date.now() > deadline) throw new Error('API nenastartovalo');
    await new Promise((r) => setTimeout(r, 300));
  }
  const login = await call('/auth/login', 'POST', { email: 'admin@dejinzerat.cz', password: process.env.ADMIN_PASSWORD ?? 'Admin12345' });
  assert.equal(login.status, 201, `přihlášení admina: ${login.status}`);
  cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  // Ostatní bannery dočasně vypneme, ať veřejný seznam ukazuje jen testovací (na konci se vrátí)
  const othersActive = (await prisma.banner.findMany({ where: { active: true }, select: { id: true } })).map((b) => b.id);
  await prisma.banner.updateMany({ where: { id: { in: othersActive } }, data: { active: false } });

  let id;
  await check('nový banner s první variantou a střídáním 8 s', async () => {
    const r = await call('/admin/banners', 'POST', await form({ alt: 'E2E banner', linkUrl: '/stranka/kontakt', active: 'true', rotateSeconds: '8' }, 0));
    assert.equal(r.status, 201, JSON.stringify(r.body));
    id = r.body.id; created.push(id);
    assert.equal(r.body.rotateSeconds, 8);
    assert.equal(r.body.images.length, 1);
    assert.equal(r.body.images[0].imageUrl, r.body.imageUrl);
    assert.ok(existsSync(local(r.body.imageUrl)), 'soubor obrázku chybí');
  });

  await check('přidání dalších variant (do 10) a odmítnutí jedenácté', async () => {
    for (let i = 1; i < 10; i++) {
      const r = await call(`/admin/banners/${id}/images`, 'POST', await form({}, i));
      assert.equal(r.status, 201, `varianta ${i + 1}: ${JSON.stringify(r.body)}`);
      assert.equal(r.body.position, i);
    }
    const over = await call(`/admin/banners/${id}/images`, 'POST', await form({}, 10));
    assert.equal(over.status, 400);
    assert.match(over.body.message, /nejvýše 10/);
    const none = await call(`/admin/banners/${id}/images`, 'POST', await form({}));
    assert.equal(none.status, 400);
  });

  await check('nepovolená hodnota střídání se odmítne, povolená uloží', async () => {
    assert.equal((await call(`/admin/banners/${id}`, 'PUT', await form({ rotateSeconds: '7' }))).status, 400);
    const ok = await call(`/admin/banners/${id}`, 'PUT', await form({ rotateSeconds: '4' }));
    assert.equal(ok.status, 200);
    assert.equal(ok.body.rotateSeconds, 4);
  });

  let pub;
  await check('veřejný seznam: banner se všemi 10 variantami v pořadí a střídáním', async () => {
    const r = await call('/banners');
    pub = r.body.find((b) => b.id === id);
    assert.ok(pub, 'banner chybí ve veřejném seznamu');
    assert.equal(pub.images.length, 10);
    assert.equal(pub.rotateSeconds, 4);
    assert.equal(pub.imageUrl, pub.images[0].imageUrl);
    assert.deepEqual(Object.keys(pub).sort(), ['alt', 'id', 'imageUrl', 'images', 'linkUrl', 'rotateSeconds']);
  });

  await check('víc než 3 aktivní bannery: veřejný seznam vrátí všechny v pořadí (web je střídá ve 3 místech)', async () => {
    const extra = [];
    for (let i = 0; i < 4; i++) {
      const r = await call('/admin/banners', 'POST', await form({ alt: `E2E pool ${i}`, active: 'true' }, i + 1));
      assert.equal(r.status, 201);
      extra.push(r.body.id); created.push(r.body.id);
    }
    const off = await call(`/admin/banners/${extra[3]}`, 'PUT', await form({ active: 'false' }));
    assert.equal(off.status, 200);
    const pubIds = (await call('/banners')).body.map((b) => b.id);
    assert.deepEqual(pubIds, [id, ...extra.slice(0, 3)], 'čekají se 4 aktivní, vypnutý ne');
    for (const e of extra) { assert.equal((await call(`/admin/banners/${e}`, 'DELETE')).status, 200); created.splice(created.indexOf(e), 1); }
  });

  await check('posun varianty: druhá dopředu → stane se hlavní (Banner.imageUrl)', async () => {
    const second = pub.images[1];
    const r = await call(`/admin/banners/${id}/images/${second.id}/move`, 'POST', { direction: 'up' });
    assert.equal(r.status, 201);
    const b = await prisma.banner.findUnique({ where: { id }, include: { images: { orderBy: { position: 'asc' } } } });
    assert.equal(b.images[0].id, second.id);
    assert.equal(b.imageUrl, second.imageUrl);
    assert.deepEqual(b.images.map((i) => i.position), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  await check('kliknutí se započítá banneru i konkrétní variantě; cizí varianta jen banneru', async () => {
    const v = pub.images[3];
    assert.equal((await call(`/banners/${id}/click?v=${v.id}`, 'POST')).status, 201);
    assert.equal((await call(`/banners/${id}/click`, 'POST')).status, 201);
    assert.equal((await call(`/banners/${id}/click?v=neexistuje`, 'POST')).status, 201);
    const b = await prisma.banner.findUnique({ where: { id }, include: { images: true } });
    assert.equal(b.clicks, 3);
    assert.equal(b.images.find((i) => i.id === v.id).clicks, 1);
    assert.equal(b.images.reduce((s, i) => s + i.clicks, 0), 1);
  });

  await check('výměna obrázku varianty: nový soubor, starý smazán, kliknutí varianty vynulována', async () => {
    const v = pub.images[3];
    const r = await call(`/admin/banners/${id}/images/${v.id}`, 'PUT', await form({}, 10));
    assert.equal(r.status, 200);
    const after = await prisma.bannerImage.findUnique({ where: { id: v.id } });
    assert.notEqual(after.imageUrl, v.imageUrl);
    assert.equal(after.clicks, 0);
    assert.ok(existsSync(local(after.imageUrl)));
    assert.ok(!existsSync(local(v.imageUrl)), 'starý soubor zůstal');
  });

  await check('smazání varianty: soubor pryč, pořadí přečíslováno, poslední variantu smazat nejde', async () => {
    let b = await prisma.banner.findUnique({ where: { id }, include: { images: { orderBy: { position: 'asc' } } } });
    const first = b.images[0];
    assert.equal((await call(`/admin/banners/${id}/images/${first.id}`, 'DELETE')).status, 200);
    assert.ok(!existsSync(local(first.imageUrl)));
    b = await prisma.banner.findUnique({ where: { id }, include: { images: { orderBy: { position: 'asc' } } } });
    assert.equal(b.images.length, 9);
    assert.equal(b.imageUrl, b.images[0].imageUrl, 'hlavní obrázek se nepřesunul na novou první variantu');
    assert.deepEqual(b.images.map((i) => i.position), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
    for (const img of b.images.slice(1)) assert.equal((await call(`/admin/banners/${id}/images/${img.id}`, 'DELETE')).status, 200);
    const last = await call(`/admin/banners/${id}/images/${b.images[0].id}`, 'DELETE');
    assert.equal(last.status, 400);
    assert.match(last.body.message, /aspoň jeden/);
  });

  await check('úprava starým způsobem (PUT s obrázkem) vymění první variantu', async () => {
    const before = await prisma.banner.findUnique({ where: { id }, include: { images: true } });
    const r = await call(`/admin/banners/${id}`, 'PUT', await form({ alt: 'E2E banner upravený' }, 5));
    assert.equal(r.status, 200);
    const b = await prisma.banner.findUnique({ where: { id }, include: { images: true } });
    assert.equal(b.alt, 'E2E banner upravený');
    assert.equal(b.images.length, 1);
    assert.equal(b.images[0].id, before.images[0].id);
    assert.notEqual(b.imageUrl, before.imageUrl);
    assert.equal(b.imageUrl, b.images[0].imageUrl);
    assert.ok(!existsSync(local(before.imageUrl)));
  });

  await check('banner ze starší verze webu (bez variant): veřejně 1 varianta, administrace ji doplní', async () => {
    const old = await prisma.banner.create({ data: { imageUrl: '/uploads/banners/e2e-stary.webp', alt: 'Starý banner', clicks: 5, position: 99 } });
    created.push(old.id);
    const r = await call('/banners');
    const p = r.body.find((b) => b.id === old.id);
    assert.deepEqual(p.images, [{ id: null, imageUrl: '/uploads/banners/e2e-stary.webp' }]);
    const a = await call('/admin/banners');
    const row = a.body.find((b) => b.id === old.id);
    assert.equal(row.images.length, 1);
    assert.equal(row.images[0].imageUrl, old.imageUrl);
    assert.equal(row.images[0].clicks, 5);
    assert.equal(await prisma.bannerImage.count({ where: { bannerId: old.id } }), 1);
    // druhé načtení nesmí vytvořit další řádek
    await call('/admin/banners');
    assert.equal(await prisma.bannerImage.count({ where: { bannerId: old.id } }), 1);
  });

  // Bannery mezi inzeráty (docs/BANNERY-MEZI-INZERATY.md): nastavení „za každým N-tým inzerátem“
  const feedBefore = (await prisma.setting.findUnique({ where: { key: 'feedBannerEvery' } }))?.value;
  await check('bannery mezi inzeráty: výchozí 6, uložení 8, vypnutí 0, neplatná hodnota 400', async () => {
    const r0 = await call('/admin/banners/feed');
    assert.equal(r0.status, 200);
    assert.ok([0, 4, 6, 8, 10, 12, 16, 24].includes(r0.body.feedBannerEvery));
    assert.equal((await call('/admin/banners/feed', 'PUT', { feedBannerEvery: 5 })).status, 400);
    const r8 = await call('/admin/banners/feed', 'PUT', { feedBannerEvery: 8 });
    assert.equal(r8.status, 200, JSON.stringify(r8.body));
    assert.equal(r8.body.feedBannerEvery, 8);
    const pub8 = await call('/banners/feed');
    assert.equal(pub8.body.every, 8);
    assert.ok(pub8.body.banners.some((b) => b.id === id), 'aktivní banner chybí v /banners/feed');
    assert.deepEqual(Object.keys(pub8.body.banners[0]).sort(), ['alt', 'id', 'imageUrl', 'images', 'linkUrl', 'rotateSeconds']);
    assert.equal((await call('/admin/banners/feed', 'PUT', { feedBannerEvery: 0 })).body.feedBannerEvery, 0);
    assert.equal((await call('/banners/feed')).body.every, 0);
    const log = await prisma.auditLog.findFirst({ where: { action: 'banner.feed' }, orderBy: { createdAt: 'desc' } });
    assert.ok(log, 'změna nastavení chybí v auditním logu');
  });
  await check('bannery mezi inzeráty: bez oprávnění nastavení měnit nejde', async () => {
    const save = cookie; cookie = '';
    try {
      assert.equal((await call('/admin/banners/feed', 'PUT', { feedBannerEvery: 4 })).status, 401);
      assert.equal((await call('/admin/banners/feed')).status, 401);
    } finally { cookie = save; }
  });
  if (feedBefore === undefined) await prisma.setting.deleteMany({ where: { key: 'feedBannerEvery' } });
  else await call('/admin/banners/feed', 'PUT', { feedBannerEvery: feedBefore });

  await check('bez oprávnění: veřejnost do správy variant nesmí', async () => {
    const save = cookie; cookie = '';
    try {
      assert.equal((await call(`/admin/banners/${id}/images`, 'POST', await form({}, 1))).status, 401);
      assert.equal((await call(`/admin/banners/${id}/images/x`, 'DELETE')).status, 401);
    } finally { cookie = save; }
  });

  await check('smazání banneru smaže i varianty a jejich soubory', async () => {
    const add = await call(`/admin/banners/${id}/images`, 'POST', await form({}, 2));
    const files = (await prisma.bannerImage.findMany({ where: { bannerId: id } })).map((i) => i.imageUrl);
    assert.equal(files.length, 2);
    assert.equal((await call(`/admin/banners/${id}`, 'DELETE')).status, 200);
    assert.equal(await prisma.bannerImage.count({ where: { bannerId: id } }), 0);
    for (const f of files) assert.ok(!existsSync(local(f)), `soubor ${f} zůstal`);
    assert.ok(add.body.id);
    created.splice(created.indexOf(id), 1);
  });

  const audits = await prisma.auditLog.findMany({ where: { targetId: id }, select: { action: true } }).catch(() => []);
  await check('změny variant jsou v auditním logu', async () => {
    const actions = new Set(audits.map((a) => a.action));
    for (const a of ['banner.create', 'banner.image.add', 'banner.image.move', 'banner.image.replace', 'banner.image.delete', 'banner.delete']) assert.ok(actions.has(a), a);
  });

  await prisma.banner.updateMany({ where: { id: { in: othersActive } }, data: { active: true } });
} catch (e) {
  checks.push(`FAIL příprava: ${e.message}`);
} finally {
  await prisma.banner.deleteMany({ where: { id: { in: created } } }).catch(() => {});
  await prisma.$disconnect();
  api.kill();
}

console.log(checks.join('\n'));
if (checks.some((c) => c.startsWith('FAIL'))) {
  console.log('\n--- log API ---\n' + log.slice(-4000));
  process.exit(1);
}
console.log(`\nBannery s variantami: ${checks.length} kontrol v pořádku.`);
