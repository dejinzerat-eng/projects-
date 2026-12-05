// Kontrola „Změnit kategorii“ v prohlížeči (docs/ZMENA-KATEGORIE.md): na telefonu v Administrace › Inzeráty
// přesune inzerát do jiné kategorie (s náhledem odebraných parametrů), ověří přesměrování staré adresy (308)
// a na počítači ho z lišty „Administrace“ na stránce inzerátu vrátí zpět. Pořídí snímky.
// Spuštění (lokálně běžící web + API po `pnpm seed`, MĚNÍ DATA – jen na testovací databázi):
//   node scripts/zmena-kategorie.mjs <id-inzerátu> [http://localhost:3000] [složka-na-snímky]
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(`${execSync('npm root -g').toString().trim()}/playwright`); }
const { chromium, devices } = pw;
const ID = process.argv[2];
const BASE = process.argv[3] ?? 'http://localhost:3000';
const SHOTS = process.argv[4] ?? null;
if (!ID) throw new Error('Zadejte id inzerátu (aktivní, v Auto-moto › Osobní automobily, se značkou).');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) failed++; };
const shot = async (page, name) => { if (!SHOTS) return; await page.waitForTimeout(600); await page.screenshot({ path: join(SHOTS, name) }); };

const browser = await chromium.launch();
async function session(device) {
  const ctx = await browser.newContext({ ...device, locale: 'cs-CZ' });
  // Lišta cookies by na snímcích zakrývala okno
  await ctx.addInitScript(() => localStorage.setItem('dej_consent', 'denied'));
  const page = await ctx.newPage();
  const r = await page.request.post(`${BASE}/api/auth/login`, { data: { email: 'admin@dejinzerat.cz', password: 'Admin12345' }, headers: { origin: BASE } });
  if (!r.ok()) throw new Error(`Přihlášení selhalo: ${r.status()}`);
  return { ctx, page };
}
const detail = async (page) => (await page.request.get(`${BASE}/api/listings/${ID}`)).json();
const pathOf = (l) => `/${l.category.parent.slug}/${l.category.slug}/${l.slug}-${l.number}`;

try {
  // 1) Telefon: Administrace › Inzeráty
  const { page } = await session(devices['Pixel 7']);
  const before = await detail(page);
  const oldPath = pathOf(before);
  await page.goto(`${BASE}/admin/inzeraty?status=ALL&q=${ID}`);
  const btn = page.getByRole('button', { name: 'Změnit kategorii' }).first();
  await btn.scrollIntoViewIfNeeded();
  await shot(page, '1-mobil-tlacitko.png');
  await btn.click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Podkategorie').waitFor();
  check(await dlg.getByLabel('Podkategorie').inputValue() === before.categoryId, 'okno předvybere současnou podkategorii');
  await dlg.getByLabel('Hlavní kategorie').selectOption({ label: 'Dům a zahrada' });
  await dlg.getByLabel('Podkategorie').selectOption({ index: 1 });
  await dlg.getByText('Tyto parametry do nové kategorie nepatří').waitFor();
  check(await dlg.getByText(/Značka \(/).isVisible(), 'náhled ukáže odebranou značku');
  await dlg.getByLabel('Poznámka pro prodejce').fill('Auto patří do Auto-moto, zkouška.');
  await shot(page, '2-mobil-okno.png');
  const submit = dlg.getByRole('button', { name: 'Přesunout' });
  await submit.click();
  await page.getByText(/Přesunuto do kategorie Dům a zahrada/).waitFor();
  await shot(page, '3-mobil-hotovo.png');
  const after = await detail(page);
  check(after.category.parent.slug === 'dum-a-zahrada', `inzerát je v ${after.category.parent.name} › ${after.category.name}`);
  check(after.attributes.brand === undefined, 'značka odebrána');
  const r = await page.request.get(`${BASE}${oldPath}`, { maxRedirects: 0 });
  check(r.status() === 308 && r.headers().location?.startsWith(pathOf(after)), `stará adresa ${oldPath} → ${r.status()} ${r.headers().location}`);

  // 2) Počítač: lišta Administrace na stránce inzerátu, přesun zpět do Osobních automobilů
  const desk = await session({ viewport: { width: 1280, height: 860 } });
  await desk.page.goto(`${BASE}${pathOf(after)}`);
  await desk.page.getByRole('button', { name: 'Změnit kategorii' }).click();
  const d2 = desk.page.getByRole('dialog');
  await d2.getByLabel('Hlavní kategorie').selectOption({ label: before.category.parent.name });
  await d2.getByLabel('Podkategorie').selectOption({ label: before.category.name });
  await d2.getByText('Nová adresa').waitFor();
  await shot(desk.page, '4-pocitac-stranka-inzeratu.png');
  await d2.getByRole('button', { name: 'Přesunout' }).click();
  await desk.page.waitForURL((u) => u.pathname.startsWith(`/${before.category.parent.slug}/${before.category.slug}/`), { timeout: 15000 });
  check(true, `po přesunu se otevře nová adresa ${new URL(desk.page.url()).pathname}`);
  await shot(desk.page, '5-pocitac-po-presunu.png');
} catch (e) {
  console.log(`✗ ${e.message}`); failed++;
} finally {
  await browser.close();
}
console.log(failed ? `\n${failed} kontrol selhalo.` : '\nVše v pořádku.');
process.exit(failed ? 1 : 0);
