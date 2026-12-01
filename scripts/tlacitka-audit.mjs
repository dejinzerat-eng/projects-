// Kontrola „jde hned poznat, že jsem zmáčknul?“ pro KAŽDÉ tlačítko a odkaz na webu (docs/MOBIL-CITELNOST.md).
// Na telefonu (Pixel 7) projde stránky webu jako host, přihlášený prodejce i administrátor, u každého viditelného
// tlačítka/odkazu podrží prst (myš dole) a změří, jestli se vzhled změnil (zmáčknutí, ztmavnutí, zprůhlednění).
// Spuštění (lokálně běžící web + API po `pnpm seed`):  node scripts/tlacitka-audit.mjs [http://localhost:3000]
// Výsledek: docs/TLACITKA-KONTROLA.md (seznam všech tlačítek) a návratový kód 1, pokud nějaké nereaguje.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(`${execSync('npm root -g').toString().trim()}/playwright`); }
const { chromium, devices } = pw;
const BASE = process.argv[2] ?? 'http://localhost:3000';

const ROLES = [
  { role: 'Host', login: null, pages: ['/', '/hledat', '/hledat?q=kolo', '/kategorie/auto-moto', '@listing', '@seller', '/lokalita/praha', '/prihlaseni', '/registrace', '/zapomenute-heslo', '/pridat', '/cenik', '/autobazary', '/realitni-kancelare', '/pridat-autobazar', '/pridat-realitni-kancelar', '/nahlasit-obsah', '/porovnani'] },
  { role: 'Přihlášený prodejce', login: ['demo1@dejinzerat.cz', 'Heslo1234'], pages: ['/', '@listing', '/pridat', '/muj-ucet/inzeraty', '/muj-ucet/oblibene', '/muj-ucet/hledani', '/muj-ucet/sledovani', '/muj-ucet/upozorneni', '/muj-ucet/nastaveni', '/zpravy', '@thread', '@edit'] },
  { role: 'Administrátor', login: ['admin@dejinzerat.cz', 'Admin12345'], pages: ['/admin', '/admin/inzeraty', '/admin/uzivatele', '/admin/nahlaseni', '/admin/nezakonny-obsah', '/admin/zpravy', '/admin/kategorie', '/admin/seo', '/admin/stranky', '/admin/cenik', '/admin/bannery', '/admin/firmy', '/admin/partneri', '/admin/partneri/novy', '/admin/xml-export', '/admin/xml-export/novy', '/admin/import', '/admin/nastaveni', '/admin/audit'] },
];

const SEL = 'button, a[href], [role="button"], summary, input[type="submit"], label:has(input[type="checkbox"], input[type="radio"]), input[type="checkbox"]:not(.sr-only), input[type="radio"]:not(.sr-only)';

const browser = await chromium.launch();
const rows = [];
let failed = 0;
for (const { role, login, pages } of ROLES) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const p = await ctx.newPage();
  if (login) {
    const r = await p.request.post(`${BASE}/api/auth/login`, { data: { email: login[0], password: login[1] }, headers: { origin: BASE } });
    if (!r.ok()) throw new Error(`Přihlášení ${login[0]} selhalo: ${r.status()}`);
  }
  // dynamické adresy (první inzerát, jeho prodejce, první konverzace, úprava vlastního inzerátu)
  const dyn = {};
  await p.goto(`${BASE}/hledat`, { waitUntil: 'networkidle' });
  dyn['@listing'] = await p.$eval('a[href^="/inzerat/"]', (a) => a.getAttribute('href')).catch(() => null);
  if (dyn['@listing']) {
    await p.goto(BASE + dyn['@listing'], { waitUntil: 'networkidle' });
    dyn['@seller'] = await p.$eval('a[href^="/uzivatel/"]', (a) => a.getAttribute('href')).catch(() => null);
  }
  if (login) {
    await p.goto(`${BASE}/zpravy`, { waitUntil: 'networkidle' });
    dyn['@thread'] = await p.$eval('a[href^="/zpravy/"]', (a) => a.getAttribute('href')).catch(() => null);
    await p.goto(`${BASE}/muj-ucet/inzeraty`, { waitUntil: 'networkidle' });
    dyn['@edit'] = await p.$eval('a[href$="/upravit"]', (a) => a.getAttribute('href')).catch(() => null);
  }
  let consentDone = false;
  for (const pg of pages) {
    const url = pg.startsWith('@') ? dyn[pg] : pg;
    if (!url) continue;
    await p.goto(BASE + url, { waitUntil: 'networkidle', timeout: 90_000 });
    if (!consentDone) { // lišta s cookies by zakrývala spodek obrazovky
      const btn = await p.$('button:has-text("Odmítnout")');
      if (btn) { await btn.click(); await p.waitForTimeout(200); }
      consentDone = true;
    }
    await p.waitForTimeout(300);
    const handles = await p.$$(SEL);
    const seen = new Set();
    for (const h of handles) {
      const info = await h.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const visible = r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'
          && !el.closest('[hidden], [aria-hidden="true"]') && !((el instanceof HTMLButtonElement || el instanceof HTMLInputElement) && el.disabled);
        const name = (el.getAttribute('aria-label') || (el.tagName === 'INPUT' && el.labels?.[0]?.textContent) || el.textContent || el.getAttribute('title') || el.querySelector('img')?.alt || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        const kind = el.tagName === 'A' ? (el.classList.contains('btn') ? 'tlačítko-odkaz' : 'odkaz') : el.tagName === 'LABEL' ? 'zaškrtávátko (popisek)' : el.tagName === 'INPUT' && el.type !== 'submit' ? 'zaškrtávátko (políčko)' : 'tlačítko';
        return { visible, name: name || '(ikona bez popisku)', kind, h: Math.round(r.height) };
      }).catch(() => ({ visible: false }));
      if (!info.visible) continue;
      const key = `${info.kind}|${info.name}`;
      if (seen.has(key)) continue; // stejné tlačítko v seznamu (např. srdíčko u každého inzerátu) stačí zkusit jednou
      seen.add(key);
      try { await h.scrollIntoViewIfNeeded({ timeout: 2000 }); } catch { continue; }
      const box = await h.boundingBox();
      if (!box) continue;
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      const hit = await p.evaluate(([x, y, el]) => { const t = document.elementFromPoint(x, y); return !!t && (el === t || el.contains(t)); }, [x, y, h]);
      if (!hit) { seen.delete(key); continue; } // zakryté jiným prvkem (lepící lišta) – zkusí se u dalšího výskytu
      const style = () => h.evaluate((el) => { const s = getComputedStyle(el); return [s.transform, s.filter, s.opacity, s.backgroundColor, s.color].join('|'); });
      const before = await style();
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.waitForTimeout(160);
      const during = await style().catch(() => before);
      await p.mouse.move(1, 1); // pustit mimo tlačítko = nic se nespustí
      await p.mouse.up();
      await p.waitForTimeout(60);
      const ok = before !== during;
      if (!ok) failed++;
      rows.push({ role, page: url, ...info, ok });
    }
  }
  await ctx.close();
}
await browser.close();

const pagesN = new Set(rows.map((r) => `${r.role}|${r.page}`)).size;
let md = '# Kontrola tlačítek: jde hned poznat, že jsem zmáčknul?\n\n';
md += `Automaticky vygenerováno skriptem \`scripts/tlacitka-audit.mjs\` (${new Date().toISOString().slice(0, 10)}, telefon Pixel 7, ${pagesN} stránek). `;
md += 'U každého viditelného tlačítka, odkazu a zaškrtávátka skript podržel prst a změřil, jestli se vzhled hned změnil. ';
md += 'Opakující se prvky (srdíčko u každého inzerátu apod.) jsou zkoušené jednou na stránce.\n\n';
md += `**Výsledek: ${rows.length - failed} z ${rows.length} reaguje na stisknutí${failed ? `, ${failed} NEREAGUJE` : ' ✅'}.**\n\n`;
md += 'Co se při stisknutí děje, popisuje [MOBIL-CITELNOST.md](MOBIL-CITELNOST.md).\n';
let cur = '';
for (const r of rows) {
  const g = `${r.role} – ${r.page}`;
  if (g !== cur) { md += `\n## ${g}\n\n| | Prvek | Druh | Výška |\n|---|---|---|---|\n`; cur = g; }
  md += `| ${r.ok ? '✅' : '❌'} | ${r.name.replace(/\|/g, '/')} | ${r.kind} | ${r.h} px |\n`;
}
writeFileSync(new URL('../docs/TLACITKA-KONTROLA.md', import.meta.url), md);
console.log(`Stránek: ${pagesN}, prvků: ${rows.length}, bez odezvy: ${failed}`);
for (const r of rows.filter((r) => !r.ok)) console.log(`  ❌ ${r.role} ${r.page}: ${r.kind} „${r.name}“`);
process.exit(failed ? 1 : 0);
