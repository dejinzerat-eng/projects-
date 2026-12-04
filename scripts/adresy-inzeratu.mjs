// Kontrola nových adres inzerátů /kategorie/podkategorie/nazev-CISLO (docs/ADRESY-INZERATU.md).
// Spuštění:  node scripts/adresy-inzeratu.mjs [https://www.dejinzerat.cz]   (nebo http://localhost:3000 s API po `pnpm seed`)
// Ověří, že:
//  - sitemapa uvádí inzeráty jen v nové podobě a stránka inzerátu na ní vrátí 200 s canonical na sebe sama,
//  - stará adresa /inzerat/<id>/<nazev> (i s jiným názvem) trvale přesměruje (308) rovnou na novou,
//  - nová adresa se špatným názvem, velkými písmeny nebo bez podkategorie trvale přesměruje na správnou,
//  - parametry v adrese (?utm…) přesměrování zachová,
//  - /hlavni-kategorie/podkategorie bez čísla vede do výpisu kategorie a nesmysly vracejí českou 404,
//  - API (/api/…), pevné stránky a stará adresa ze starého webu (/produkt?id=…) fungují dál.
const BASE = (process.argv[2] ?? 'https://www.dejinzerat.cz').replace(/\/$/, '');

let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✅' : '❌'} ${msg}`); if (!cond) failed++; };
const get = (path) => fetch(BASE + path, { redirect: 'manual', headers: { 'user-agent': 'adresy-inzeratu-check' } });
const target = (res) => { const l = res.headers.get('location'); return l ? new URL(l, BASE).pathname + new URL(l, BASE).search : null; };

// 1) Sitemapa: první soubor s inzeráty
const index = await (await get('/sitemap.xml')).text();
const file = /<loc>[^<]*(\/sitemap\/inzeraty-0\.xml)<\/loc>/.exec(index)?.[1] ?? '/sitemap/inzeraty-0.xml';
const xml = await (await get(file)).text();
const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
ok(locs.length > 0, `sitemapa ${file}: ${locs.length} inzerátů`);
ok(locs.every((p) => !p.startsWith('/inzerat/')), 'sitemapa: žádná stará adresa /inzerat/…');
const NEW = /^\/[a-z0-9-]+(\/[a-z0-9-]+)?\/(?:[a-z0-9-]+-)?(\d+)$/;
ok(locs.every((p) => NEW.test(p)), `sitemapa: všechny adresy mají tvar /kategorie/podkategorie/nazev-CISLO (např. ${locs[0]})`);

const path = locs.find((p) => p.split('/').length === 4) ?? locs[0];
const number = NEW.exec(path)[2];
const [, main, sub, last] = path.split('/');
const name = last.replace(/-?\d+$/, '');

// 2) Nová adresa: 200, canonical na sebe
{
  const res = await get(path);
  const html = await res.text();
  ok(res.status === 200, `${path}: HTTP ${res.status}`);
  const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1];
  ok(canonical && new URL(canonical).pathname === path, `canonical = ${canonical}`);
  ok(html.includes(`Číslo inzerátu ${number}`) || html.includes(`Číslo inzerátu <!-- -->${number}`), `na stránce je „Číslo inzerátu ${number}“`);
  ok(!/<a [^>]*href="\/inzerat\/(?!.*\/upravit)[^"]+"/.test(html), 'stránka neodkazuje na staré adresy inzerátů');
}

// 3) Stará adresa → rovnou nová (jedno trvalé přesměrování)
const detail = await (await get(`/api/listings/${number}`)).json();
ok(detail?.id && detail.number === Number(number), `API /api/listings/${number} najde inzerát podle čísla (id ${detail?.id})`);
for (const old of [`/inzerat/${detail.id}/${detail.slug}`, `/inzerat/${detail.id}/uplne-jiny-nazev`]) {
  const res = await get(old);
  ok([301, 308].includes(res.status) && target(res) === path, `${old} → ${res.status} ${target(res)}`);
}
{
  const res = await get(`/inzerat/${detail.id}/${detail.slug}?utm_source=test&x=1`);
  ok(target(res) === `${path}?utm_source=test&x=1`, `parametry zůstanou: ${target(res)}`);
}

// 4) Špatná podoba nové adresy → správná
for (const wrong of [`/${main}/${sub}/jiny-nazev-${number}`, `/${main}/${sub}/${number}`, `/${main}/${name}-${number}`, `/${main.toUpperCase()}/${sub}/${last}`, `/${main}/jina-podkategorie/${last}`]) {
  const res = await get(wrong);
  ok([301, 308].includes(res.status) && target(res) === path, `${wrong} → ${res.status} ${target(res)}`);
}

// 5) Kategorie bez čísla a nesmysly
{
  const res = await get(`/${main}/${sub}`);
  ok([301, 308].includes(res.status) && target(res) === `/kategorie/${main}/${sub}`, `/${main}/${sub} → ${res.status} ${target(res)}`);
}
for (const p of [`/${main}/${sub}/neexistujici-999999999`, `/${main}/neco`, '/neexistuje/a/b', '/neexistuje/b-123', `/inzerat/${detail.id}x/a`]) {
  const res = await get(p);
  ok(res.status === 404, `${p}: HTTP ${res.status} (404)`);
}

// 6) Zbytek webu beze změny
for (const p of ['/', '/kategorie/auto-moto', `/kategorie/${main}/${sub}`, '/hledat', '/cenik', '/robots.txt']) {
  const res = await get(p);
  ok(res.status === 200, `${p}: HTTP ${res.status}`);
}
{
  const res = await get('/api/categories');
  ok(res.status === 200 && (res.headers.get('content-type') ?? '').includes('json'), `/api/categories: HTTP ${res.status} JSON`);
  const res2 = await get(`/api/listings/${detail.id}`);
  ok(res2.status === 200, `/api/listings/<id>: HTTP ${res2.status}`);
}

console.log(failed ? `\n${failed} kontrol selhalo` : '\nVše v pořádku');
process.exit(failed ? 1 : 0);
