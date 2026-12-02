// Kontrola tlačítka „Zpět“ (docs/TLACITKO-ZPET.md) na telefonu (Pixel 7) i počítači.
// Spuštění (lokálně běžící web + API po `pnpm seed`):  node scripts/tlacitko-zpet.mjs [http://localhost:3000] [složka-na-snímky]
// Ověří: 1) přišel jsem z našeho webu → Zpět vrátí přesně na předchozí stránku (i s filtry),
//        2) otevřel jsem stránku přímo (Google, e-mail) → Zpět otevře nadřazenou stránku a z webu nevyhodí,
//        3) totéž v prohlížeči bez Navigation API (starší Safari/Firefox),
//        4) po stisku je hned vidět kolečko, dotyková plocha na mobilu má aspoň 44 px,
//        5) tlačítko je na všech stránkách, kam patří, a chybí tam, kde je navigace jasná.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(`${execSync('npm root -g').toString().trim()}/playwright`); }
const { chromium, devices } = pw;
const BASE = process.argv[2] ?? 'http://localhost:3000';
const SHOTS = process.argv[3] ?? null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch();
let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) failed++; };
const BACK = '[data-back-button]';

async function context(device, { login, noNavApi } = {}) {
  const ctx = await browser.newContext(device === 'mobil' ? { ...devices['Pixel 7'] } : { viewport: { width: 1366, height: 900 } });
  if (noNavApi) await ctx.addInitScript(() => { Object.defineProperty(window, 'navigation', { value: undefined, configurable: true }); });
  const p = await ctx.newPage();
  if (login) {
    const r = await p.request.post(`${BASE}/api/auth/login`, { data: { email: login[0], password: login[1] }, headers: { origin: BASE } });
    if (!r.ok()) throw new Error(`Přihlášení ${login[0]} selhalo: ${r.status()}`);
  }
  return { ctx, p };
}
const go = (p, url) => p.goto(BASE + url, { waitUntil: 'networkidle', timeout: 90_000 });
async function dismissCookies(p) { const b = await p.$('button:has-text("Odmítnout")'); if (b) { await b.click(); await p.waitForTimeout(150); } }
async function clickBack(p) {
  // zachytí, jestli se po stisku objevilo kolečko (odezva stisku)
  await p.evaluate(() => {
    window.__spin = false;
    new MutationObserver(() => { if (document.querySelector('[data-back-button] .back-link-spin')) window.__spin = true; }).observe(document.body, { subtree: true, childList: true });
  });
  const url = p.url();
  await p.click(BACK);
  await p.waitForURL((u) => u.toString() !== url, { timeout: 20_000 });
  await p.waitForLoadState('networkidle');
}
const path = (p) => { const u = new URL(p.url()); return u.pathname + u.search; };

// Najdeme první inzerát a prodejce
const { ctx: c0, p: p0 } = await context('pocitac');
await go(p0, '/hledat?q=kolo');
const listing = await p0.$eval('a[href^="/inzerat/"]', (a) => a.getAttribute('href'));
await go(p0, listing);
const seller = await p0.$eval('a[href^="/uzivatel/"]', (a) => a.getAttribute('href'));
const sub = await p0.$$eval('nav[aria-label="Drobečková navigace"] a', (as) => as.at(-1).getAttribute('href'));
await c0.close();

for (const device of ['mobil', 'pocitac']) {
  console.log(`\n== ${device === 'mobil' ? 'Telefon (Pixel 7)' : 'Počítač'} ==`);
  // 1) Z výsledků hledání na inzerát a Zpět → zpět na stejné výsledky
  {
    const { ctx, p } = await context(device);
    await go(p, '/hledat?q=kolo'); await dismissCookies(p);
    await p.click(`a[href="${listing}"]`); await p.waitForURL(`**${listing}`); await p.waitForLoadState('networkidle');
    const box = await p.locator(BACK).boundingBox();
    ok(box && box.height >= 44, `inzerát: Zpět je vidět, výška ${box?.height ?? 0} px`);
    if (device === 'mobil' && SHOTS) await p.screenshot({ path: `${SHOTS}/1-mobil-inzerat.jpg`, quality: 80, clip: { x: 0, y: 0, width: 412, height: 560 } });
    await clickBack(p);
    ok(path(p) === '/hledat?q=kolo', `inzerát → Zpět vrátí na výsledky hledání (${path(p)})`);
    ok(await p.evaluate(() => window.__spin), 'po stisku Zpět se hned ukáže kolečko');
    await ctx.close();
  }
  // 2) Inzerát otevřený přímo (např. z Googlu) → Zpět do podkategorie
  {
    const { ctx, p } = await context(device);
    await go(p, listing);
    await clickBack(p);
    ok(path(p) === sub, `inzerát otevřený přímo → Zpět do podkategorie (${path(p)})`);
    await ctx.close();
  }
  // 3) Totéž bez Navigation API (starší Safari / Firefox)
  {
    const { ctx, p } = await context(device, { noNavApi: true });
    await go(p, listing);
    await clickBack(p);
    ok(path(p) === sub, `bez Navigation API: přímo otevřený inzerát → podkategorie (${path(p)})`);
    await go(p, '/hledat?q=kolo');
    await p.click(`a[href="${listing}"]`); await p.waitForURL(`**${listing}`); await p.waitForLoadState('networkidle');
    await p.click(`a[href="${seller}"]`); await p.waitForURL(`**${seller}`); await p.waitForLoadState('networkidle');
    await clickBack(p);
    ok(path(p) === listing, `bez Navigation API: prodejce → Zpět na inzerát (${path(p)})`);
    await ctx.close();
  }
  // 4) Přímo otevřené stránky → nadřazená stránka
  {
    const { ctx } = await context(device);
    for (const [from, to] of [['/zapomenute-heslo', '/prihlaseni'], ['/prihlaseni', '/'], ['/registrace', '/'], ['/cenik', '/'], ['/stranka/podminky', '/'], ['/porovnani', '/hledat'], [seller, '/'], ['/nahlasit-obsah', '/'], ['/podpora', '/'], ['/pridat', '/']]) {
      const p = await ctx.newPage(); // nová karta = stránka otevřená přímo, bez předchozí stránky v historii
      await go(p, from); await dismissCookies(p);
      if (device === 'mobil' && SHOTS && ['/prihlaseni', '/stranka/podminky', '/pridat', seller].includes(from)) {
        const name = { '/prihlaseni': '2-mobil-prihlaseni', '/stranka/podminky': '3-mobil-stranka', '/pridat': '4-mobil-pridat-inzerat' }[from] ?? '5-mobil-prodejce';
        await p.screenshot({ path: `${SHOTS}/${name}.jpg`, quality: 80, clip: { x: 0, y: 0, width: 412, height: 560 } });
      }
      await clickBack(p);
      ok(path(p) === to, `${from} otevřená přímo → Zpět na ${to} (${path(p)})`);
      await p.close();
    }
    await ctx.close();
  }
  // 5) Formulář přidání inzerátu: v dalším kroku Zpět nahoře = o krok zpět
  {
    const { ctx, p } = await context(device, { login: ['demo1@dejinzerat.cz', 'Heslo1234'] });
    await go(p, '/muj-ucet/inzeraty'); await dismissCookies(p);
    const edit = await p.$eval('a[href$="/upravit"]', (a) => a.getAttribute('href'));
    await p.click(`a[href="${edit}"]`); await p.waitForURL(`**${edit}`); await p.waitForLoadState('networkidle');
    await p.click('button:has-text("Pokračovat")');
    await p.waitForSelector('h1:has-text("Fotky")', { timeout: 10_000 }).catch(() => null);
    const h1 = await p.textContent('h1');
    await p.click('.back-link');
    await p.waitForTimeout(400);
    ok(p.url().endsWith(edit) && (await p.textContent('h1')) !== h1, `úprava inzerátu: Zpět nahoře v 2. kroku vrátí o krok (${h1} → ${await p.textContent('h1')})`);
    await clickBack(p);
    ok(path(p) === '/muj-ucet/inzeraty', `úprava inzerátu: v 1. kroku Zpět vrátí do Moje inzeráty (${path(p)})`);
    await ctx.close();
  }
  // 6) Administrace: detailní stránky
  {
    const { ctx, p } = await context(device, { login: ['admin@dejinzerat.cz', 'Admin12345'] });
    for (const [from, to] of [['/admin/partneri/novy', '/admin/partneri'], ['/admin/xml-export/novy', '/admin/xml-export']]) {
      const q = await ctx.newPage();
      await go(q, from); await dismissCookies(q);
      if (device === 'mobil' && SHOTS && from === '/admin/partneri/novy') await q.screenshot({ path: `${SHOTS}/6-mobil-administrace.jpg`, quality: 80, clip: { x: 0, y: 0, width: 412, height: 560 } });
      await clickBack(q);
      ok(path(q) === to, `${from} otevřená přímo → Zpět na ${to} (${path(q)})`);
      await q.close();
    }
    await go(p, '/admin/xml-export');
    await p.click('a[href="/admin/xml-export/novy"]'); await p.waitForURL('**/admin/xml-export/novy'); await p.waitForLoadState('networkidle');
    await clickBack(p);
    ok(path(p) === '/admin/xml-export', `administrace: z přehledu na Nový export a Zpět (${path(p)})`);
    await ctx.close();
  }
  // 7) Kde je navigace jasná, tlačítko není
  {
    const { ctx, p } = await context(device);
    for (const u of ['/', '/hledat', '/kategorie/auto-moto']) {
      await go(p, u);
      ok((await p.$$(BACK)).length === 0, `${u}: bez tlačítka Zpět (navigace je jasná)`);
    }
    await ctx.close();
  }
}

await browser.close();
console.log(failed ? `\n${failed} kontrol selhalo` : '\nVše v pořádku');
process.exit(failed ? 1 : 0);
