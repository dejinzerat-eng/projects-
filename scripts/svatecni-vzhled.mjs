// Kontrola svátečního vzhledu webu (docs/SVATECNI-VZHLED.md) na telefonu (Pixel 7) i počítači.
// Spuštění (lokálně běžící web + API po `pnpm seed`):  node scripts/svatecni-vzhled.mjs [http://localhost:3000] [složka-na-snímky]
// Ověří: 1) bez nastavení web vypadá jako vždy (žádné ozdoby, žádná animace),
//        2) každé téma (jen jemné detaily): barvy tlačítek, linka pod hlavičkou, ilustrované sváteční logo (výchozí zapnuté), přání s ikonkou
//           a jemné světlo na úvodní stránce (ilustrace po stranách jen na počítači), motiv vpravo dole v patičce nezakrytý tlačítkem Podpora,
//           hlavička stejně vysoká, nic nepřetéká do strany, bílé písmo na tlačítku je čitelné (kontrast),
//        3) animace jen tam, kde má být, a nikdy při „Omezit pohyb“, 4) tmavý režim,
//        5) náhled „jen pro mě“ a jeho ukončení, 6) uložení v Administraci › Motiv a jeho projevení na webu.
// Na konci vrátí nastavení do stavu před testem.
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
const ADMIN = [process.env.ADMIN_EMAIL ?? 'admin@dejinzerat.cz', process.env.ADMIN_PASSWORD ?? 'Admin12345'];
const IDS = ['vanoce', 'silvestr', 'valentyn', 'velikonoce', 'leto', 'halloween'];

const browser = await chromium.launch();
let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) failed++; };

async function context(device, { reducedMotion, dark, preview, login } = {}) {
  const ctx = await browser.newContext({ ...(device === 'mobil' ? devices['Pixel 7'] : { viewport: { width: 1366, height: 900 } }), reducedMotion: reducedMotion ? 'reduce' : 'no-preference' });
  await ctx.addInitScript((d) => { try { localStorage.setItem('dej_consent', 'denied'); if (d) localStorage.setItem('dej_theme', 'dark'); } catch { /* */ } }, !!dark);
  if (preview) await ctx.addCookies([{ name: 'dej_vzhled', value: preview, url: BASE }]);
  const p = await ctx.newPage();
  if (login) {
    const r = await p.request.post(`${BASE}/api/auth/login`, { data: { email: ADMIN[0], password: ADMIN[1] }, headers: { origin: BASE } });
    if (!r.ok()) throw new Error(`Přihlášení selhalo: ${r.status()}`);
  }
  return { ctx, p };
}
const go = (p, url) => p.goto(BASE + url, { waitUntil: 'load', timeout: 90_000 });

/** Stav stránky: téma, proužek, ozdoba, přání, animace, výška hlavičky, přetékání, barva tlačítka. */
const state = (p) => p.evaluate(() => {
  const strip = document.querySelector('.season-line');
  const hero = document.querySelector('.season-hero');
  const btn = document.querySelector('.btn-primary');
  return {
    season: document.documentElement.dataset.season ?? null,
    strip: strip ? strip.getBoundingClientRect().height : 0,
    stripBg: strip ? getComputedStyle(strip).backgroundImage : '',
    hero: hero ? { bg: getComputedStyle(hero).backgroundImage, bgColor: getComputedStyle(hero).backgroundColor, art: [...hero.querySelectorAll('img.season-art')].filter((i) => i.offsetParent && i.complete && i.naturalWidth > 0).length, title: getComputedStyle(hero.querySelector('.hero-title')).color } : null,
    icon: [...document.querySelectorAll('.season-greeting img.season-icon')].filter((i) => i.complete && i.naturalWidth > 0).length,
    scene: document.querySelectorAll('footer .season-scene img').length,
    ink: getComputedStyle(document.body).color,
    canvasInHero: !!document.querySelector('.season-hero canvas[data-season-effect]'),
    ornament: !!document.querySelector('header .season-ornament'),
    logoImg: [...document.querySelectorAll('header img.season-ornament')].some((i) => i.complete && i.naturalWidth > 0),
    greeting: document.querySelector('.season-greeting')?.textContent ?? null,
    canvas: !!document.querySelector('canvas[data-season-effect]'),
    header: Math.round(document.querySelector('header').getBoundingClientRect().height),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    btnBg: btn ? getComputedStyle(btn).backgroundColor : null,
    previewBar: !!document.querySelector('[role=status] .lucide-eye'),
  };
});
const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrastWhite = (s) => 1.05 / (lum(rgb(s)) + 0.05);

// Původní nastavení si zapamatujeme a na konci vrátíme
const { ctx: adminCtx, p: admin } = await context('pocitac', { login: true });
const api = (path, method = 'GET', data) => admin.request.fetch(`${BASE}/api${path}`, { method, data, headers: { origin: BASE } }).then(async (r) => { if (!r.ok()) throw new Error(`${method} ${path}: ${r.status()} ${await r.text()}`); return r.json(); });
const original = (await api('/admin/season')).config;
await api('/admin/season', 'PUT', { seasonTheme: { ...original, mode: 'off' } });

try {
  for (const device of ['mobil', 'pocitac']) {
    console.log(`\n— ${device === 'mobil' ? 'Telefon (Pixel 7)' : 'Počítač'} —`);
    const { ctx, p } = await context(device, { preview: 'zadny' });
    await go(p, '/');
    const base = await state(p);
    ok(!base.season && !base.strip && !base.hero && !base.ornament && !base.greeting && !base.canvas && !base.scene, 'běžný vzhled: žádné ozdoby, přání, motiv v patičce ani animace');
    base.title = await p.evaluate(() => getComputedStyle(document.querySelector('.hero-title')).color);
    await ctx.close();

    for (const id of IDS) {
      const { ctx, p } = await context(device, { preview: id });
      await go(p, '/');
      await p.waitForTimeout(3500); // animace startuje až po načtení stránky
      const s = await state(p);
      ok(s.season === id, `${id}: téma zapnuté (data-season)`);
      ok(s.strip === 3 && s.stripBg.includes('linear-gradient'), `${id}: barevná linka pod hlavičkou`);
      ok(!!s.hero && s.hero.bg.includes('gradient') && s.hero.art === (device === 'mobil' ? 0 : 2), `${id}: úvod s jemným světlem, ilustrace po stranách jen na počítači (${s.hero?.art ?? 0} viditelné)`);
      ok(!!s.hero && s.hero.title === base.title, `${id}: nadpis úvodu má běžnou barvu (bílé pozadí zůstává)`);
      ok(s.icon === 1, `${id}: přání s malou ikonkou`);
      ok(s.ornament && s.logoImg, `${id}: sváteční logo je ve výchozím stavu zapnuté a načtené`);
      ok(s.header === base.header, `${id}: hlavička stejně vysoká (${s.header} px)`);
      ok(s.overflow <= 0, `${id}: stránka nepřetéká do strany`);
      ok(!!s.greeting, `${id}: přání na úvodní stránce`);
      ok(s.btnBg !== base.btnBg && contrastWhite(s.btnBg) >= 3.4, `${id}: barva tlačítek změněná, bílé písmo čitelné (kontrast ${contrastWhite(s.btnBg).toFixed(1)})`);
      ok(s.previewBar, `${id}: lišta „Náhled vzhledu – vidíte jen vy“`);
      // Motiv vpravo dole v patičce: tři načtené ilustrace, nezakryté plovoucím tlačítkem Podpora
      await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await p.waitForFunction(() => [...document.querySelectorAll('footer .season-scene img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 20_000 }).catch(() => undefined);
      const scene = await p.evaluate(() => {
        const imgs = [...document.querySelectorAll('footer .season-scene img')];
        const fab = document.querySelector('.support-fab')?.getBoundingClientRect();
        const hit = (r) => fab && r.left < fab.right && r.right > fab.left && r.top < fab.bottom && r.bottom > fab.top;
        return { loaded: imgs.filter((i) => i.complete && i.naturalWidth > 0).length, covered: imgs.filter((i) => hit(i.getBoundingClientRect())).length };
      });
      ok(scene.loaded === 3 && scene.covered === 0, `${id}: motiv vpravo dole v patičce (${scene.loaded} ilustrace, zakryté tlačítkem Podpora: ${scene.covered})`);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/${id}-${device}-paticka.png` });
      await p.evaluate(() => window.scrollTo(0, 0));
      const effect = await p.evaluate(() => document.querySelector('canvas[data-season-effect]')?.dataset.seasonEffect ?? null);
      ok(['velikonoce', 'leto'].includes(id) ? effect === null : !!effect && s.canvasInHero, `${id}: animace ${effect ?? 'žádná'} jen uvnitř svátečního pásu`);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/${id}-${device}.png` });
      await go(p, '/hledat?q=kolo');
      const s2 = await state(p);
      ok(s2.season === id && s2.strip > 0 && s2.ornament && s2.scene === 3 && !s2.hero && !s2.greeting && !s2.canvas, `${id}: ve vyhledávání barvy, linka, sváteční logo a motiv v patičce ano, přání a animace ne`);
      await ctx.close();
    }
  }

  console.log('\n— Omezit pohyb, tmavý režim, náhled —');
  {
    const { ctx, p } = await context('mobil', { preview: 'vanoce', reducedMotion: true });
    await go(p, '/'); await p.waitForTimeout(3500);
    const s = await state(p);
    ok(s.season === 'vanoce' && !s.canvas, 'při „Omezit pohyb“ se sníh vůbec nespustí, ozdoby zůstanou');
    await ctx.close();
  }
  {
    const { ctx, p } = await context('mobil', { preview: 'valentyn', dark: true });
    await go(p, '/');
    const s = await state(p);
    const theme = await p.evaluate(() => document.documentElement.dataset.theme);
    ok(theme === 'dark' && s.season === 'valentyn' && rgb(s.btnBg).join() === '230,73,128', `tmavý režim má vlastní světlejší odstín tématu (${s.btnBg})`);
    ok(rgb(s.hero.bgColor).join() === '26,30,33' && rgb(s.hero.title).join() === rgb(s.ink).join(), 'tmavý režim: úvod zůstává tmavý s běžným světlým nadpisem');
    await ctx.close();
  }
  {
    const { ctx, p } = await context('mobil', { preview: 'halloween' });
    await go(p, '/');
    await p.click('[role=status] button:has-text("Ukončit")');
    await p.waitForFunction(() => !document.documentElement.dataset.season, null, { timeout: 30_000 });
    const s = await state(p);
    ok(!s.season && !s.previewBar, 'tlačítko „Ukončit“ vypne náhled a vrátí běžný vzhled');
    await ctx.close();
  }

  console.log('\n— Administrace › Motiv —');
  {
    const { ctx, p } = await context('mobil', { login: true });
    await go(p, '/admin/motiv');
    ok(await p.isVisible('h1:has-text("Motiv")'), 'stránka Motiv v administraci');
    ok((await p.$$('[data-season-preview]')).length === IDS.length, 'náhled každého tématu');
    ok((await state(p)).overflow <= 0, 'administrace na telefonu nepřetéká do strany');
    // datum se vybírá (den + měsíc), ne píše – na telefonu měla číselná klávesnice místo tečky čárku
    ok(!(await p.$('section[aria-labelledby=season-vanoce] input[inputmode]')), 'datum se nepíše z klávesnice, ale vybírá');
    await p.selectOption('#leto-to-den', '31');
    await p.selectOption('#leto-to-mesic', '9'); // září má 30 dní → den se sám zkrátí
    ok((await p.$$eval('#leto-to-den option', (o) => o.length)) === 30 && (await p.inputValue('#leto-to-den')) === '30', 'výběr data nedovolí neplatný den (31. 9. → 30. 9.)');
    await p.selectOption('#leto-from-den', '15');
    await p.selectOption('#leto-from-mesic', '6');
    await p.check('input[name=mode] >> nth=2');
    await p.selectOption('#season-manual', 'leto');
    await p.fill('#leto-greeting', 'Test přání z administrace');
    ok(await p.locator('section[aria-labelledby=season-leto] input[type=checkbox]').nth(1).isChecked(), '„Sváteční logo“ je v administraci ve výchozím stavu zaškrtnuté');
    await p.locator('section[aria-labelledby=season-leto] input[type=checkbox]').nth(1).uncheck();
    ok(await p.locator('section[aria-labelledby=season-leto] input[type=checkbox]').nth(2).isChecked(), '„Obrázek dole v rohu“ je ve výchozím stavu zaškrtnutý');
    await p.locator('section[aria-labelledby=season-leto] input[type=checkbox]').nth(2).uncheck();
    await p.click('button:has-text("Uložit")');
    await p.waitForSelector('text=Motiv uložen', { timeout: 20_000 });
    const saved = (await api('/admin/season')).config;
    ok(saved.mode === 'manual' && saved.manual === 'leto' && saved.themes.leto.greeting === 'Test přání z administrace' && saved.themes.leto.logo === false && saved.themes.leto.scene === false && saved.themes.leto.from === '06-15' && saved.themes.leto.to === '09-30', 'uložení: ručně Léto s vlastním přáním, obdobím 15. 6. – 30. 9., bez svátečního loga a bez obrázku dole v rohu');
    await ctx.close();

    // Web si nastavení načítá s cache 60 s – počkáme, až se projeví (bez náhledu)
    const { ctx: c2, p: v } = await context('pocitac');
    let s;
    for (let i = 0; i < 20; i++) { await go(v, '/'); s = await state(v); if (s.season === 'leto') break; await v.waitForTimeout(5000); }
    ok(s.season === 'leto' && s.greeting === 'Test přání z administrace' && !s.ornament && !s.scene && !s.previewBar, 'uložené téma (s běžným logem, bez obrázku v rohu) vidí všichni návštěvníci (do 2 minut)');
    await c2.close();
  }
} finally {
  await api('/admin/season', 'PUT', { seasonTheme: original });
  await adminCtx.close();
  await browser.close();
}
console.log(failed ? `\n${failed} kontrol selhalo` : '\nVše v pořádku');
process.exit(failed ? 1 : 0);
