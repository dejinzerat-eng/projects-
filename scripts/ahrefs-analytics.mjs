// Kontrola měření Ahrefs Web Analytics v prohlížeči (docs/AHREFS-ANALYTICS.md).
// Spuštění: produkční build webu (bez NEXT_PUBLIC_SITE_URL, jako na Vercelu) běží na :3000 (+ API), pak
//   node scripts/ahrefs-analytics.mjs [port]
// Prohlížeč přesměruje www.dejinzerat.cz i dejinzerat.vercel.app na místní web (nic neodchází na ostrý web).
// Odeslané události do Ahrefsu zachytí a ověří:
//  1) na veřejné stránce se skript načte s klíčem a pošle přesně jedno zobrazení stránky,
//  2) z adresy zmizí hledaný text a tokeny, zůstanou jen utm_* a ref,
//  3) přechod mezi stránkami bez načtení celé stránky pošle další zobrazení (jen jedno),
//  4) administrace a stránky s tajným odkazem z e-mailu skript vůbec nenačtou,
//  5) referrer z našeho webu přijde bez tokenu,
//  6) na dejinzerat.vercel.app se neměří,
//  7) po přechodu do soukromé části webu skript nic neodešle ani při kliknutí.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(`${execSync('npm root -g').toString().trim()}/playwright`); }
const PORT = process.argv[2] ?? '3000';
const WWW = 'http://www.dejinzerat.cz';
const KEY = '/9XMpukmuBv1PdrciLDXoQ';

const browser = await pw.chromium.launch({ args: [`--host-resolver-rules=MAP www.dejinzerat.cz 127.0.0.1:${PORT}, MAP dejinzerat.vercel.app 127.0.0.1:${PORT}`] });
let failed = 0;
const ok = (cond, msg, extra) => { console.log(`${cond ? '✓' : '✗'} ${msg}${!cond && extra !== undefined ? `  → ${JSON.stringify(extra)}` : ''}`); if (!cond) failed++; };

async function open({ login } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  if (login) {
    // přihlášení přes API na localhostu, cookie pak přeneseme na www.dejinzerat.cz (mapované na místní web)
    const local = `http://localhost:${PORT}`;
    const r = await ctx.request.post(`${local}/api/auth/login`, { data: { email: login[0], password: login[1] }, headers: { origin: local } });
    if (!r.ok()) throw new Error(`Přihlášení ${login[0]} selhalo: ${r.status()}`);
    await ctx.addCookies((await ctx.cookies(local)).map(({ name, value, httpOnly, sameSite }) => ({ name, value, httpOnly, sameSite, url: WWW })));
  }
  // Playwright se hlásí jako robot (navigator.webdriver) – Ahrefs by jinak události zahodil.
  await ctx.addInitScript(() => { window.__web_analytics = true; });
  const events = [];
  await ctx.route('https://analytics.ahrefs.com/api/**', async (r) => {
    if (r.request().url().endsWith('/api/event')) events.push(JSON.parse(r.request().postData() ?? '{}'));
    await r.fulfill({ status: 202, body: '' });
  });
  const p = await ctx.newPage();
  return { ctx, p, events };
}
const views = (ev) => ev.filter((e) => e.n === 'pageview');
const hasScript = (p) => p.evaluate(() => !!document.querySelector('script[src="https://analytics.ahrefs.com/analytics.js"]'));
const settle = (p) => p.waitForTimeout(1500);

{ // 1) + 2) úvodní stránka s utm a tokenem
  const { ctx, p, events } = await open();
  await p.goto(`${WWW}/?utm_source=test&utm_medium=email&token=TAJNE&q=jan%40seznam.cz`, { waitUntil: 'load' });
  await settle(p);
  ok(await hasScript(p), 'úvodní stránka: skript Ahrefs je načtený');
  const v = views(events);
  ok(v.length === 1, 'úvodní stránka: odešlo právě 1 zobrazení', v.length);
  ok(v[0]?.k === KEY, 'zobrazení nese klíč projektu', v[0]?.k);
  ok(v[0]?.u === `${WWW}/?utm_source=test&utm_medium=email`, 'adresa bez tokenu a hledaného e-mailu, utm zůstalo', v[0]?.u);
  ok(!JSON.stringify(events).includes('TAJNE') && !JSON.stringify(events).includes('seznam.cz'), 'v žádné události není token ani e-mail');

  // 3) přechod přes menu (bez načtení celé stránky)
  await p.click('header a[href="/cenik"], a[href="/cenik"]');
  await p.waitForURL('**/cenik');
  await settle(p);
  const v2 = views(events);
  ok(v2.length === 2 && v2[1].u === `${WWW}/cenik`, 'přechod na /cenik: další zobrazení s čistou adresou', v2.map((e) => e.u));

  // 7) přechod do soukromé části (Zprávy) – nic se neměří, ani kliknutí
  const before = events.length;
  await p.click('a[href="/zpravy"]');
  await p.waitForURL(/\/(zpravy|prihlaseni)/);
  await settle(p);
  const path = new URL(p.url()).pathname;
  if (path.startsWith('/zpravy')) {
    await p.evaluate(() => document.querySelector('main a[href]')?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
    await settle(p);
    ok(events.length === before, 'Zprávy: po přechodu se neodeslala žádná událost', events.slice(before));
  } else {
    ok(views(events).at(-1)?.u === `${WWW}/prihlaseni`, 'Zprávy bez přihlášení vedou na přihlášení – změřeno jako /prihlaseni', events.slice(before).map((e) => e.u));
  }
  await ctx.close();
}

{ // 4) administrace (přihlášený správce) – přímo i přechodem z veřejné stránky
  const { ctx, p, events } = await open({ login: ['admin@dejinzerat.cz', process.env.ADMIN_PASSWORD ?? 'Admin12345'] });
  await p.goto(`${WWW}/admin/uzivatele`, { waitUntil: 'load' });
  await settle(p);
  ok(new URL(p.url()).pathname === '/admin/uzivatele', 'správce je přihlášený a vidí administraci', p.url());
  ok(!(await hasScript(p)) && events.length === 0, '/admin/uzivatele: skript se nenačetl, nic neodešlo', events);
  await p.goto(`${WWW}/cenik`, { waitUntil: 'load' });
  await settle(p);
  ok(views(events).length === 1, 'správce na veřejné stránce /cenik: změřeno', events.map((e) => e.u));
  const before = events.length;
  await p.evaluate(() => window.next?.router?.push('/admin'));
  await p.waitForURL('**/admin');
  await settle(p);
  await p.click('main a[href^="/admin/"]');
  await settle(p);
  ok(new URL(p.url()).pathname.startsWith('/admin/') && events.length === before, 'přechod do administrace a kliknutí v ní: nic neodešlo', events.slice(before));
  await ctx.close();
}

{ // stránky s tajným odkazem z e-mailu
  for (const url of ['/obnova-hesla?token=TAJNE', '/overeni-emailu?token=TAJNE', '/odhlaseni-novinek?t=TAJNE', '/podpora/PD-0001?k=TAJNE']) {
    const { ctx, p, events } = await open();
    await p.goto(WWW + url, { waitUntil: 'load' });
    await settle(p);
    ok(!(await hasScript(p)) && events.length === 0, `${url}: skript se nenačetl, nic neodešlo`, events);
    await ctx.close();
  }
}

{ // odkaz z e-mailu → přechod na veřejnou stránku: měří se až ta, bez tokenu
  const { ctx, p, events } = await open();
  await p.goto(`${WWW}/obnova-hesla?token=TAJNE`, { waitUntil: 'load' });
  await p.click('a[href="/cenik"]');
  await p.waitForURL('**/cenik');
  await settle(p);
  const v = views(events);
  ok(v.length === 1 && v[0].u === `${WWW}/cenik`, 'z /obnova-hesla na /cenik: změřena jen /cenik', v.map((e) => e.u));
  ok(!JSON.stringify(events).includes('TAJNE'), 'token z e-mailu se do Ahrefsu nedostal');
  await ctx.close();
}

{ // 5) referrer z našeho webu s tokenem
  const { ctx, p, events } = await open();
  await p.goto(`${WWW}/`, { waitUntil: 'load', referer: `${WWW}/obnova-hesla?token=TAJNE` });
  await settle(p);
  const v = views(events);
  ok(v[0]?.r === `${WWW}/obnova-hesla`, 'referrer z našeho webu bez tokenu', v[0]?.r);
  await ctx.close();
}

{ // cizí referrer (Google) zůstane celý
  const { ctx, p, events } = await open();
  await p.goto(`${WWW}/hledat?q=kolo`, { waitUntil: 'load', referer: 'https://www.google.com/' });
  await settle(p);
  const v = views(events);
  ok(v[0]?.r === 'https://www.google.com/' && v[0]?.u === `${WWW}/hledat`, 'Google jako zdroj návštěvy zůstal, hledaný text ne', v[0]);
  await ctx.close();
}

{ // 6) dejinzerat.vercel.app se neměří
  const { ctx, p, events } = await open();
  await p.goto('http://dejinzerat.vercel.app/', { waitUntil: 'load' });
  await settle(p);
  ok(!(await hasScript(p)) && events.length === 0, 'dejinzerat.vercel.app: skript se nenačetl');
  await ctx.close();
}

await browser.close();
console.log(failed ? `\n${failed} kontrol selhalo` : '\nVše v pořádku');
process.exit(failed ? 1 : 0);
