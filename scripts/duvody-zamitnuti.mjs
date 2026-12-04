// Kontrola „hotových důvodů“ při zamítnutí / smazání inzerátu v administraci (docs/DUVODY-ZAMITNUTI.md).
// Na telefonu (Pixel 7) jako administrátor skutečně zamítne a smaže inzeráty přes okno s výběrem důvodu
// a ověří, že autor dostal v upozornění přesně vybraný / vlastní / obecný text. Navíc ověří předvýběr
// důvodu podle nahlášení (Administrace › Nahlášení › Stáhnout inzerát) a pořídí snímky okna (mobil i počítač).
// Spuštění (lokálně běžící web + API po `pnpm seed`, MĚNÍ DATA – jen na testovací databázi):
//   node scripts/duvody-zamitnuti.mjs [http://localhost:3000] [složka-na-snímky]
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { MODERATION_REASONS } from '../packages/shared/dist/moderation-reasons.js';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(`${execSync('npm root -g').toString().trim()}/playwright`); }
const { chromium, devices } = pw;
const BASE = process.argv[2] ?? 'http://localhost:3000';
const SHOTS = process.argv[3] ?? null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const DEFAULT_REJECT = 'Inzerát nesplňuje pravidla portálu.';
const text = (id) => MODERATION_REASONS.find((r) => r.id === id).text;

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) failed++; };

const browser = await chromium.launch();
async function session(email, password, device = devices['Pixel 7']) {
  const ctx = await browser.newContext({ ...device, locale: 'cs-CZ' });
  const page = await ctx.newPage();
  const r = await page.request.post(`${BASE}/api/auth/login`, { data: { email, password }, headers: { origin: BASE } });
  if (!r.ok()) throw new Error(`Přihlášení ${email} selhalo: ${r.status()}`);
  return { ctx, page };
}
const admin = await session('admin@dejinzerat.cz', 'Admin12345');

// Aktivní inzeráty ukázkových prodejců (heslo z `pnpm seed`), každý test na jiném inzerátu.
const list = await (await admin.page.request.get(`${BASE}/api/admin/listings?status=ACTIVE`)).json();
const rows = (list.rows ?? list).filter((r) => /^demo\d+@dejinzerat\.cz$/.test(r.userEmail));
if (rows.length < 4) throw new Error(`Málo aktivních inzerátů ukázkových prodejců (${rows.length}).`);
const owners = new Map();
async function lastNotification(email) {
  if (!owners.has(email)) owners.set(email, await session(email, 'Heslo1234'));
  const n = await (await owners.get(email).page.request.get(`${BASE}/api/me/notifications`)).json();
  return n[0];
}

/** Otevře řádek inzerátu v Administrace › Inzeráty a klikne na akci; vrátí lokátor okna. */
async function openDialog(page, row, button) {
  await page.goto(`${BASE}/admin/inzeraty?status=ACTIVE&q=${row.id}`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: button, exact: true }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.waitFor();
  await page.waitForTimeout(400); // doběhne animace otevření (kvůli snímkům)
  return dlg;
}
async function confirm(page, dlg, button, toast) {
  await dlg.getByRole('button', { name: button, exact: true }).click();
  await page.getByRole('status').getByText(toast).waitFor({ timeout: 10_000 });
}

// 1) Zamítnutí s hotovým důvodem
{
  const { page } = admin; const row = rows[0];
  const dlg = await openDialog(page, row, 'Zamítnout');
  const select = dlg.getByLabel('Vyberte důvod');
  check(await select.isVisible(), 'okno zamítnutí nabízí výběr důvodu');
  const options = await select.locator('option').allTextContents();
  check(options.length >= 18 && options.some((o) => o.includes('Vlastní text')), `nabídka má ${options.length} položek včetně „Vlastní text“`);
  check(!options.includes('Na žádost autora'), 'u zamítnutí chybí důvody jen pro smazání');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, '1-mobil-okno.png') });
  const box = await select.boundingBox();
  check(box && box.height >= 44, `výběr je dost velký na prst (${Math.round(box?.height ?? 0)} px)`);
  await select.selectOption('duplicate');
  check(await dlg.locator('textarea').inputValue() === text('duplicate'), 'výběr hned vloží text důvodu do pole');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, '2-mobil-vybrany-duvod.png') });
  await confirm(page, dlg, 'Zamítnout', 'Zamítnuto');
  const n = await lastNotification(row.userEmail);
  check(n?.body === text('duplicate') && /zamítnut/.test(n.title), `autor dostal vybraný důvod: „${n?.body}“`);
}

// 2) Smazání s vlastním textem
{
  const { page } = admin; const row = rows[1];
  const dlg = await openDialog(page, row, 'Smazat');
  const options = await dlg.getByLabel('Vyberte důvod').locator('option').allTextContents();
  check(options.includes('Na žádost autora'), 'u smazání je i „Na žádost autora“');
  await dlg.getByLabel('Vyberte důvod').selectOption('custom');
  const ta = dlg.locator('textarea');
  check(await ta.inputValue() === '' && await ta.evaluate((el) => el === document.activeElement), '„Vlastní text“ vyprázdní pole a dá do něj kurzor');
  const own = 'Vlastní důvod z testu: fotky z jiného inzerátu.';
  await ta.fill(own);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, '3-mobil-vlastni-text.png') });
  await confirm(page, dlg, 'Smazat', 'Smazáno');
  const n = await lastNotification(row.userEmail);
  check(n?.body === own && /odstraněn/.test(n.title), `autor dostal vlastní text: „${n?.body}“`);
}

// 3) Zamítnutí bez výběru → obecný text (beze změny proti dřívějšku)
{
  const { page } = admin; const row = rows[2];
  const dlg = await openDialog(page, row, 'Zamítnout');
  await dlg.getByLabel('Vyberte důvod').selectOption('');
  await dlg.locator('textarea').fill('');
  await confirm(page, dlg, 'Zamítnout', 'Zamítnuto');
  const n = await lastNotification(row.userEmail);
  check(n?.body === DEFAULT_REJECT, `bez důvodu dostal autor obecný text: „${n?.body}“`);
}

// 4) Nahlášení „Duplicitní inzerát“ → v Administrace › Nahlášení se důvod předvybere
{
  const row = rows[3];
  const reporter = await session('demo1@dejinzerat.cz' === row.userEmail ? 'demo2@dejinzerat.cz' : 'demo1@dejinzerat.cz', 'Heslo1234');
  const rep = await reporter.page.request.post(`${BASE}/api/reports`, { data: { targetType: 'LISTING', targetId: row.id, reason: 'Duplicitní inzerát' }, headers: { origin: BASE } });
  check(rep.ok() || rep.status() === 409, `nahlášení inzerátu (${rep.status()})`);
  const { page } = admin;
  await page.goto(`${BASE}/admin/nahlaseni`, { waitUntil: 'networkidle' });
  const item = page.locator('li', { hasText: row.title }).filter({ has: page.getByRole('button', { name: 'Stáhnout inzerát' }) }).first();
  await item.getByRole('button', { name: 'Stáhnout inzerát' }).click();
  const dlg = page.getByRole('dialog'); await dlg.waitFor();
  check(await dlg.getByLabel('Vyberte důvod').inputValue() === 'duplicate', 'důvod nahlášení „Duplicitní inzerát“ je předvybraný');
  check(await dlg.locator('textarea').inputValue() === text('duplicate'), 'a jeho text je v poli');
  await confirm(page, dlg, 'Stáhnout', 'Inzerát stažen');
  const n = await lastNotification(row.userEmail);
  check(n?.body === text('duplicate'), `autor staženého inzerátu dostal důvod: „${n?.body}“`);
}

// 5) Snímek okna na počítači
if (SHOTS) {
  const desk = await session('admin@dejinzerat.cz', 'Admin12345', { viewport: { width: 1280, height: 860 } });
  const dlg = await openDialog(desk.page, rows[4] ?? rows[0], 'Zamítnout');
  await dlg.getByLabel('Vyberte důvod').selectOption('photos');
  await desk.page.screenshot({ path: join(SHOTS, '4-pocitac-okno.png') });
}

await browser.close();
console.log(failed ? `\n${failed} kontrol selhalo.` : '\nVše v pořádku.');
process.exit(failed ? 1 : 0);
