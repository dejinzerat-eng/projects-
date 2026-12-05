# Návštěvnost webu v administraci

**Kde:** Administrace › **Návštěvnost** (`/admin/navstevnost`). Vidí ji každý, kdo vidí Přehled (oprávnění `stats.read`: podpora, moderátor, správce firem, administrátor). V Přehledu je navíc dlaždice „Návštěvnost webu“ s počtem návštěv za 7 dní.

## Co stránka ukazuje

- **Období:** Dnes, 7 dní, 30 dní, 90 dní, Rok (tlačítka nahoře; po klepnutí se hned točí kolečko).
- **Dlaždice:** návštěvy a zobrazení stránek (+ změna oproti stejně dlouhému období předtím), stránek na návštěvu, podíl návštěv z vyhledávačů, podíl mobilů a tabletů.
- **Graf:** návštěvy (tmavě) a zobrazení stránek (světle) po dnech, u 90 dní po týdnech, u roku po měsících. Klepnutím na sloupec se ukážou čísla.
- **Odkud přišli:** druh zdroje (vyhledávače, přímo, sociální sítě, odkazy z jiných webů, e-maily, placená reklama, AI asistenti, kampaně), konkrétní zdroje (Google, Seznam, Facebook, cizí doména…), odkazující weby (domény), vstupní stránky, kampaně (`utm_campaign`).
- **Co si prohlížejí:** nejnavštěvovanější stránky (u inzerátu název místo adresy, odkaz se otevře v nové kartě) a části webu (úvod, detail inzerátu, kategorie, hledání…).
- **Na čem a odkud:** zařízení, kraje ČR (zahraničí zvlášť), operační systém, prohlížeč.
- Odkazy na Google Analytics a Ahrefs Web Analytics.

## Jak se počítá

- **Zobrazení stránky** = otevření jakékoli veřejné stránky (i přechod mezi stránkami bez načtení celého webu).
- **Návštěva** = příchod na web zvenku: první stránka, kterou člověk otevře z Googlu, odkazu, e-mailu nebo záložky. Obnovení stránky (F5) a tlačítko Zpět novou návštěvu nezakládají. Zdroje, odkazující weby, vstupní stránky a kampaně se počítají jen u návštěv.
- **Zdroj** se určí z domény předchozí stránky (`document.referrer`), z `utm_source`/`utm_medium`/`utm_campaign` a z `gclid` (Google Ads) / `fbclid` (Facebook). Seznam domén je v `packages/shared/src/traffic.ts`.
- **Kraj** podle hlaviček Vercelu `x-vercel-ip-country` a `x-vercel-ip-country-region` (odhad podle IP adresy; u mobilních sítí často Praha). IP adresa se nikam neukládá.
- **Nepočítá se:** roboti (Googlebot, SeznamBot, kontrolní nástroje, automatické prohlížeče), přihlášení členové týmu (role jiná než Uživatel), administrace, Můj účet, zprávy, stránky s tajným odkazem z e-mailu (obnova hesla, ověření e-mailu, potvrzení inzerátu, odhlášení novinek, `/podpora/<číslo>`), náhledy na Vercelu a `dejinzerat.vercel.app` (sdílejí ostrou databázi).
- Jedinečné návštěvníky (kolik různých lidí) záměrně nepočítáme – vyžadovalo by to cookie nebo otisk prohlížeče, a tím osobní údaje. To umí Google Analytics (jen se souhlasem).

## Soukromí (GDPR, cookies)

V prohlížeči se nic neukládá (žádné cookies, localStorage ani identifikátor), na serveru jen denní součty v tabulce `TrafficDay` (den, druh čísla, hodnota, počet zobrazení, počet návštěv). Z adresy předchozí stránky se posílá jen doména. Z adresy stránky se posílá jen cesta bez parametrů (hledané výrazy, tokeny se neposílají). Proto se měří i u lidí, kteří v cookie liště nic nepovolili. Zmínka je v Zásadách cookies (migrace `20261205221000_traffic_stats_cookies_page`, stejný text v `apps/api/src/seed-pages.ts`). Právní základ: oprávněný zájem (čl. 6 odst. 1 písm. f GDPR).

## Technika

- Prohlížeč: `apps/web/src/components/traffic-tracker.tsx` (v `app/layout.tsx`) pošle `navigator.sendBeacon('/api/stats/hit', …)` s `{ p: cesta, e: 1|0, r: doména, us/um/uc: utm, g/f: gclid/fbclid, t: dotyková obrazovka }`.
- API: `apps/api/src/stats/traffic.controller.ts` – `POST /stats/hit` (vždy 204, max. 120 zpráv/min z jedné adresy), `GET /admin/traffic?dny=1|7|30|90|365`. Rozpad zprávy na řádky a sestavení přehledu: `apps/api/src/stats/traffic.ts` (čisté funkce, testy `traffic.spec.ts`). Jedna zpráva = jeden příkaz `INSERT … ON CONFLICT DO UPDATE`.
- Tabulka: `TrafficDay` (migrace `20261205220000_traffic_stats`, jen přidává tabulku). Velikost: řádově jednotky až stovky řádků za den (podle počtu různých stránek); divné adresy od robotů spadnou do jedné položky „(jiná adresa)“.
- Den se počítá podle pražského času.

## Nastavení (Vercel › Settings › Environment Variables)

| Proměnná | Výchozí | K čemu |
|---|---|---|
| `NEXT_PUBLIC_TRAFFIC` | (prázdné) | `0` = vypnout měření v prohlížeči (pak Redeploy) |
| `NEXT_PUBLIC_TRAFFIC_HOSTS` | `www.dejinzerat.cz,dejinzerat.cz` | domény, kde prohlížeč měří |
| `TRAFFIC_HOSTS` | `www.dejinzerat.cz,dejinzerat.cz` | domény (z hlavičky Origin), ze kterých API zprávy přijme |

## Testy

- `pnpm --filter @dej/api test` – rozpoznání zdrojů, zařízení, krajů, cest, co se nepočítá, sestavení přehledu (`src/stats/traffic.spec.ts`), text v Zásadách cookies (`src/tests/seed-pages.spec.ts`).
- `pnpm --filter @dej/api traffic:e2e` – celý průběh proti databázi (příchod z Googlu, další stránky, kampaň, roboti, administrace, cizí doména, přihlášený tým, oprávnění, období, dlaždice v Přehledu). Běží i v GitHub Actions. Dnešní součty po sobě vrátí do původního stavu.
- Ručně: otevřít www.dejinzerat.cz v anonymním okně (nepřihlášený), proklikat 2–3 stránky, pak v Administraci › Návštěvnost › Dnes musí přibýt 1 návštěva a 2–3 zobrazení.
