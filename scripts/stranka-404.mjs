// Kontrola české stránky 404 (docs/STRANKA-404.md).
// Spuštění:  node scripts/stranka-404.mjs [https://www.dejinzerat.cz]   (nebo http://localhost:3000 s API po `pnpm seed`)
// Pro neexistující adresu, inzerát, kategorii, podkategorii, uživatele a stránku ověří, že:
//  - server vrátí HTTP 404 (ne 200 ani přesměrování) a Vercel nepoužil starou anglickou /404 (x-matched-path),
//  - v prohlížeči je česká stránka „Stránka nenalezena“ s hlavičkou (logo, menu), patičkou a tlačítkem „Zpět na úvod“,
//  - titulek panelu je „Stránka nenalezena | DEJINZERAT.cz“, stránka má noindex a nikde není anglické „could not be found“,
//  - tlačítko „Zpět na úvod“ vede na úvodní stránku a existující stránky dál vracejí 200.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(`${execSync('npm root -g').toString().trim()}/playwright`); }
const { chromium, devices } = pw;
const BASE = (process.argv[2] ?? 'https://www.dejinzerat.cz').replace(/\/$/, '');

let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✅' : '❌'} ${msg}`); if (!cond) failed++; };

const missing = ['/neexistuje-xyz', '/a/b/c', '/cenik/neexistuje', '/inzerat/99999999/neexistuje', '/kategorie/neexistuje',
  '/kategorie/auto-moto/neexistuje', '/uzivatel/neexistuje', '/stranka/neexistuje'];
const existing = ['/', '/hledat', '/cenik', '/kategorie/auto-moto', '/robots.txt', '/sitemap.xml'];

for (const path of missing) {
  const res = await fetch(BASE + path, { redirect: 'manual' });
  const html = await res.text();
  const matched = res.headers.get('x-matched-path');
  ok(res.status === 404, `${path}: HTTP ${res.status}${matched ? ` (x-matched-path ${matched})` : ''}`);
  ok(matched !== '/404' && !/could not be found/i.test(html), `${path}: není to anglická stránka Next.js`);
}
for (const path of existing) {
  const res = await fetch(BASE + path, { redirect: 'manual' });
  ok(res.status === 200, `${path}: HTTP ${res.status} (existující stránka)`);
}

const browser = await chromium.launch();
for (const [name, opts] of [['počítač', { viewport: { width: 1280, height: 800 } }], ['telefon', devices['Pixel 7']]]) {
  const page = await browser.newPage(opts);
  for (const path of ['/neexistuje-xyz', '/inzerat/99999999/neexistuje', '/kategorie/neexistuje']) {
    await page.goto(BASE + path, { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    const s = await page.evaluate(() => ({
      title: document.title, lang: document.documentElement.lang, h1: document.querySelector('h1')?.textContent?.trim(),
      logo: !!document.querySelector('header a[href="/"]'), footer: !!document.querySelector('footer'),
      home: !!document.querySelector('main a[href="/"]'), robots: document.querySelector('meta[name=robots]')?.content ?? '',
      english: /could not be found/i.test(document.body.innerText),
    }));
    ok(s.h1 === 'Stránka nenalezena' && s.lang === 'cs' && !s.english, `${name} ${path}: česká stránka „${s.h1}“`);
    ok(s.logo && s.footer, `${name} ${path}: hlavička s logem i patička`);
    ok(s.home, `${name} ${path}: tlačítko „Zpět na úvod“`);
    ok(s.title === 'Stránka nenalezena | DEJINZERAT.cz', `${name} ${path}: titulek „${s.title}“`);
    ok(s.robots.includes('noindex'), `${name} ${path}: noindex`);
  }
  await page.click('main a[href="/"]');
  await page.waitForURL(BASE + '/');
  ok(true, `${name}: „Zpět na úvod“ otevře úvodní stránku`);
  await page.close();
}
await browser.close();

console.log(failed ? `\n❌ Chyb: ${failed}` : '\n✅ Vše v pořádku');
process.exit(failed ? 1 : 0);
