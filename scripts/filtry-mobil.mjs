// Kontrola kompaktních filtrů na telefonu (docs/FILTRY-MOBIL.md).
// Spuštění (lokálně běžící web + API po `pnpm seed`):  node scripts/filtry-mobil.mjs [http://localhost:3000]
// Na iPhonu 13 (390 × 664) otevře „Filtry“ a ověří, že:
//  - sbalený panel se vejde na obrazovku bez posouvání, řádky jsou ≥ 48 px a písmo ≥ 15 px,
//  - po klepnutí se řádek rozbalí (vždy jen jeden), výběr se propíše do adresy, řádku i počtu na tlačítku,
//  - u jednoduchého výběru (Typ nabídky…) se řádek sám zavře, u více možností (Stav) zůstane otevřený,
//  - „Vymazat“ zruší filtry (hledaný text zůstane), Esc a ✕ panel zavřou,
//  - v kategorii se objeví i její vlastní filtry (např. Rok, Najeto) a počítač má dál rozbalený sloupec.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(`${execSync('npm root -g').toString().trim()}/playwright`); }
const { chromium, devices } = pw;
const BASE = process.argv[2] ?? 'http://localhost:3000';

let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✅' : '❌'} ${msg}`); if (!cond) failed++; };

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const p = await ctx.newPage();
const dialog = p.locator('[role=dialog]');
const row = (label) => dialog.locator('button[aria-expanded]', { hasText: label }).first();
const chip = (label) => dialog.getByRole('button', { name: label, exact: true }).first();
const resultsBtn = () => dialog.getByRole('button', { name: /^(Zobrazit|Nic nenalezeno|Hledám)/ });
const settle = async () => { await p.waitForLoadState('networkidle'); await p.waitForTimeout(400); };
const open = async () => { await p.getByRole('button', { name: /^Filtry/ }).first().click(); await dialog.waitFor(); await p.waitForTimeout(400); };

await p.goto(`${BASE}/hledat?q=a`, { waitUntil: 'networkidle' });
const consent = p.getByRole('button', { name: 'Odmítnout' }); // lišta s cookies by zakrývala tlačítko Filtry
if (await consent.count()) { await consent.first().click(); await p.waitForTimeout(200); }
await open();

// 1) Kompaktní: vše se vejde, nic se neposouvá, velikosti pro slabozraké
const m = await p.evaluate(() => {
  const list = document.querySelector('[role=dialog] .overflow-y-auto');
  const sheet = list.parentElement;
  const rows = [...list.querySelectorAll('button[aria-expanded], label')].map((el) => {
    const r = el.getBoundingClientRect();
    const fs = Math.min(...[...el.querySelectorAll('span')].map((s) => parseFloat(getComputedStyle(s).fontSize)));
    return { h: r.height, fs };
  });
  return { scroll: list.scrollHeight - list.clientHeight, sheetH: sheet.getBoundingClientRect().height, vh: innerHeight, rows, body: getComputedStyle(document.body).overflow };
});
ok(m.scroll <= 1, `sbalený panel se vejde bez posouvání (výška ${Math.round(m.sheetH)} z ${m.vh} px)`);
ok(m.rows.length >= 8, `řádků filtrů: ${m.rows.length}`);
ok(m.rows.every((r) => r.h >= 48), `každý řádek je aspoň 48 px vysoký (nejmenší ${Math.round(Math.min(...m.rows.map((r) => r.h)))} px)`);
ok(m.rows.every((r) => r.fs >= 15), `písmo v řádcích aspoň 15 px (nejmenší ${Math.min(...m.rows.map((r) => r.fs))} px)`);
ok(m.body === 'hidden', 'stránka pod panelem se neposouvá');
const total0 = await resultsBtn().innerText();
ok(/^Zobrazit \d/.test(total0), `tlačítko ukazuje počet: „${total0}“`);

// 2) Jednoduchý výběr: Typ nabídky → Prodám → řádek se zavře a ukáže hodnotu
await row('Typ nabídky').click();
ok(await row('Typ nabídky').getAttribute('aria-expanded') === 'true', 'řádek „Typ nabídky“ se rozbalí');
const chipH = await chip('Prodám').evaluate((el) => [el.getBoundingClientRect().height, parseFloat(getComputedStyle(el).fontSize)]);
ok(chipH[0] >= 40 && chipH[1] >= 15, `volby jsou velké (${chipH[0]} px, písmo ${chipH[1]} px)`);
await chip('Prodám').click();
await settle();
ok(p.url().includes('typ=SELL') && p.url().includes('q=a'), 'výběr se propsal do adresy');
ok(await row('Typ nabídky').getAttribute('aria-expanded') === 'false', 'po výběru se řádek sám zavřel');
ok((await row('Typ nabídky').innerText()).includes('Prodám'), 'řádek ukazuje „Prodám“');
const total1 = await resultsBtn().innerText();
console.log(`ℹ️  počet po výběru: „${total1}“`);

// 3) Více možností: Stav zůstane otevřený, otevřením jiného řádku se předchozí zavře
await row('Stav').click();
await chip('Použité').click(); await settle();
await chip('Nové').click(); await settle();
ok(p.url().includes('stav=USED%2CNEW') || p.url().includes('stav=USED,NEW'), 'Stav: lze vybrat víc možností');
ok(await row('Stav').getAttribute('aria-expanded') === 'true', 'Stav zůstal rozbalený');
ok((await row('Stav').innerText()).includes('Nové, Použité'), 'řádek Stav ukazuje „Nové, Použité“');
await row('Cena').click();
ok(await row('Stav').getAttribute('aria-expanded') === 'false', 'otevřením Ceny se Stav zavřel (vždy jen jeden)');
await dialog.getByRole('textbox', { name: 'do' }).fill('5000');
await dialog.getByRole('textbox', { name: 'do' }).press('Enter'); await settle();
ok((await row('Cena').innerText()).replace(/\s/g, ' ').includes('do 5 000 Kč'), 'řádek Cena ukazuje „do 5 000 Kč“');
ok((await dialog.locator('h2').innerText()).includes('3'), 'v záhlaví je počet aktivních filtrů (3)');

// 4) Vymazat
await dialog.getByRole('button', { name: 'Vymazat', exact: true }).click(); await settle();
const u = new URL(p.url());
ok(u.searchParams.get('q') === 'a' && [...u.searchParams.keys()].length === 1, `Vymazat zrušil filtry a nechal hledaný text (${u.search})`);
ok(await dialog.getByRole('button', { name: 'Vymazat', exact: true }).count() === 0, 'bez filtrů se „Vymazat“ schová');

// 5) Zavření: Esc i ✕
await p.keyboard.press('Escape');
ok(await dialog.count() === 0, 'Esc panel zavře');
await open();
await dialog.getByRole('button', { name: 'Zavřít' }).click();
ok(await dialog.count() === 0, '✕ panel zavře');
ok(await p.evaluate(() => getComputedStyle(document.body).overflow) !== 'hidden', 'po zavření jde stránka zase posouvat');

// 6) Kategorie s vlastními filtry
await p.goto(`${BASE}/kategorie/auto-moto`, { waitUntil: 'networkidle' });
await open();
const labels = await dialog.locator('button[aria-expanded]').allInnerTexts();
ok(!labels.some((l) => l.startsWith('Kategorie')), 'v kategorii se řádek „Kategorie“ neukazuje');
ok(labels.length > 7, `kategorie má i vlastní filtry (${labels.map((l) => l.split('\n')[0]).join(', ')})`);
await p.keyboard.press('Escape');

// 7) Počítač: rozbalený sloupec beze změny
const desk = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await desk.goto(`${BASE}/hledat`, { waitUntil: 'networkidle' });
ok(await desk.locator('aside').getByRole('button', { name: 'Za odvoz', exact: true }).isVisible(), 'počítač: volby jsou dál vidět rovnou ve sloupci');

await browser.close();
console.log(failed ? `\n${failed} kontrol selhalo` : '\nVše v pořádku');
process.exit(failed ? 1 : 0);
