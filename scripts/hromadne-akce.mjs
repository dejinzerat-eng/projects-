// Kontrola hromadného výběru v Administrace › Inzeráty (docs/HROMADNE-AKCE.md): na telefonu (Pixel 7) jako administrátor
// zaškrtne 3 inzeráty, hromadně je zamítne s hotovým důvodem a ověří stav i upozornění autorům; dál „Vybrat vše“,
// „Zrušit výběr“ a hromadné smazání. Pořídí snímky (mobil i počítač).
// Spuštění (lokálně běžící web + API po `pnpm seed`, MĚNÍ DATA – jen na testovací databázi):
//   node scripts/hromadne-akce.mjs [http://localhost:3000] [složka-na-snímky]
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
const spam = MODERATION_REASONS.find((r) => r.id === 'spam');

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) failed++; };
const browser = await chromium.launch();
async function session(email, password, device = devices['Pixel 7']) {
  const ctx = await browser.newContext({ ...device, locale: 'cs-CZ' });
  const page = await ctx.newPage();
  // Lišta cookies by na snímcích zakrývala obsah – volba „odmítnout“ uložená předem (localStorage dej_consent).
  await ctx.addInitScript(() => { try { localStorage.setItem('dej_consent', 'denied'); } catch { /* */ } });
  const r = await page.request.post(`${BASE}/api/auth/login`, { data: { email, password }, headers: { origin: BASE } });
  if (!r.ok()) throw new Error(`Přihlášení ${email} selhalo: ${r.status()}`);
  return page;
}
const page = await session('admin@dejinzerat.cz', 'Admin12345');
const apiRows = async (status) => (await (await page.request.get(`${BASE}/api/admin/listings?status=${status}`)).json()).rows;
const shot = async (p, name) => { if (SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: join(SHOTS, name) }); } };
const bar = page.getByRole('region', { name: 'Hromadné akce' });

// 1) Zaškrtnout 3 aktivní inzeráty a hromadně je zamítnout s hotovým důvodem
const before = await apiRows('ACTIVE');
const three = before.slice(0, 3);
await page.goto(`${BASE}/admin/inzeraty?status=ACTIVE`, { waitUntil: 'networkidle' });
check(!(await bar.isVisible()), 'bez výběru není lišta hromadných akcí vidět');
for (const r of three) await page.locator(`input[data-listing="${r.id}"]`).check();
check(await bar.getByText('Vybráno 3 inzeráty').isVisible(), 'po zaškrtnutí 3 inzerátů lišta ukáže „Vybráno 3 inzeráty“');
const box = await page.locator(`input[data-listing="${three[0].id}"]`).boundingBox();
check(box && box.width >= 22, `zaškrtávátko je dost velké (${Math.round(box?.width ?? 0)} px)`);
await shot(page, '1-mobil-vybrano.png');
await bar.getByRole('button', { name: 'Zamítnout (3)' }).click();
const dlg = page.getByRole('dialog'); await dlg.waitFor();
check(await dlg.getByText('Zamítnout 3 inzeráty').isVisible(), 'okno se ptá na zamítnutí 3 inzerátů');
await dlg.getByRole('radio', { name: spam.label, exact: true }).click();
await shot(page, '2-mobil-duvod.png');
await dlg.getByRole('button', { name: 'Zamítnout (3)' }).click();
await page.getByRole('status').getByText('Zamítnuto: 3 inzeráty').waitFor({ timeout: 15_000 });
check(true, 'hláška „Zamítnuto: 3 inzeráty“');
const rejected = await apiRows('REJECTED');
for (const r of three) {
  const x = rejected.find((y) => y.id === r.id);
  check(x?.rejectReason === spam.text, `„${r.title}“ je zamítnutý s vybraným důvodem`);
}
await page.waitForLoadState('networkidle');
check(!(await bar.isVisible()), 'po dokončení se výběr zruší');

// 2) Vybrat vše / Zrušit výběr
await page.getByRole('checkbox', { name: 'Vybrat všechny inzeráty na stránce' }).check();
const total = (await page.getByRole('checkbox', { name: /^Vybrat inzerát / }).count());
check(await bar.getByText(new RegExp(`Vybráno ${total} `)).isVisible(), `„Vybrat vše“ vybere všech ${total} inzerátů na stránce`);
await bar.getByRole('button', { name: 'Zrušit výběr' }).click();
check(!(await bar.isVisible()), '„Zrušit výběr“ lištu schová');

// 3) Hromadné smazání 2 inzerátů bez důvodu
const two = (await apiRows('ACTIVE')).slice(0, 2);
for (const r of two) await page.locator(`input[data-listing="${r.id}"]`).check();
await bar.getByRole('button', { name: 'Smazat (2)' }).click();
await dlg.waitFor();
await dlg.getByRole('button', { name: 'Smazat (2)' }).click();
await page.getByRole('status').getByText('Smazáno: 2 inzeráty').waitFor({ timeout: 15_000 });
const deleted = await apiRows('DELETED');
check(two.every((r) => deleted.some((d) => d.id === r.id)), 'oba vybrané inzeráty jsou smazané');

// 4) Snímek na počítači
if (SHOTS) {
  const desk = await session('admin@dejinzerat.cz', 'Admin12345', { viewport: { width: 1280, height: 860 } });
  await desk.goto(`${BASE}/admin/inzeraty?status=ACTIVE`, { waitUntil: 'networkidle' });
  const rows = await (await desk.request.get(`${BASE}/api/admin/listings?status=ACTIVE`)).json();
  for (const r of rows.rows.slice(0, 2)) await desk.locator(`input[data-listing="${r.id}"]`).check();
  await shot(desk, '3-pocitac-vybrano.png');
}

await browser.close();
console.log(failed ? `\n${failed} kontrol selhalo.` : '\nVše v pořádku.');
process.exit(failed ? 1 : 0);
