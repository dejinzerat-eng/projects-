# Ahrefs Web Analytics – měření návštěvnosti bez cookies

Web posílá návštěvnost do Ahrefs Web Analytics (projekt **dejinzerat.cz** v účtu Ahrefs). Data jsou v Ahrefsu v části **Web Analytics**.

## Jak to funguje

- Skript `https://analytics.ahrefs.com/analytics.js` s klíčem projektu vkládá komponenta `apps/web/src/components/ahrefs-analytics.tsx` (v `app/layout.tsx`). Pravidla jsou v `apps/web/src/lib/ahrefs.ts`.
- Ahrefs **nepoužívá cookies ani localStorage**, proto se načítá **bez souhlasu** z cookie lišty (§ 89 odst. 3 zák. 127/2005 Sb. se týká ukládání do prohlížeče). Google Analytics dál běží jen po kliknutí na **Přijmout**, beze změny.
- Měří se **jen na ostré adrese** (`www.dejinzerat.cz` a `dejinzerat.cz`, pevný seznam v `lib/ahrefs.ts`; jiné domény jde zadat proměnnou `NEXT_PUBLIC_AHREFS_HOSTS`, oddělené čárkou). Na `dejinzerat.vercel.app`, náhledech Vercelu a lokálně se skript nenačte. Pozor: `NEXT_PUBLIC_SITE_URL` se v prohlížeči nedá použít – na Vercelu při sestavení není, proto pevný seznam.
- **Neměří se** soukromé části a stránky otevírané tajným odkazem z e-mailu: `/admin…`, `/muj-ucet…`, `/zpravy…`, `/obnova-hesla`, `/overeni-emailu`, `/potvrzeni-inzeratu`, `/odhlaseni-novinek`, `/podpora/<číslo dotazu>`. Když návštěvník do nich přejde z veřejné stránky, skript nic neodešle ani při kliknutí.
- Do Ahrefsu posíláme **adresu bez parametrů** – hledaný text, tokeny ani klíče z e-mailů neodchází. Zůstávají jen `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content` a `ref`, aby šlo poznat, odkud návštěva přišla (kampaně, e-maily).
- Předchozí adresa z našeho webu (referrer) jde bez parametrů. Cizí zdroje (Google, Seznam, Bazoš…) zůstávají celé.
- Zobrazení stránek posílá naše komponenta (skript má `data-no-pageview-on-load` a `data-no-pageview-auto`), takže každá stránka se počítá jednou i při přechodech bez načtení celé stránky. Klikání na odkazy a odeslání formulářů měří skript Ahrefsu sám.
- Na webu není hlavička Content-Security-Policy, takže skript ani odesílání dat na `analytics.ahrefs.com` nic neblokuje. Kdyby se CSP někdy přidávala, je potřeba povolit `script-src` i `connect-src` pro `https://analytics.ahrefs.com`.

## Vypnutí nebo změna klíče (bez programátora)

Vercel › projekt **dejinzerat** › **Settings** › **Environment Variables**:

- **Vypnout měření:** přidat `NEXT_PUBLIC_AHREFS_KEY` s **prázdnou hodnotou** (prostředí Production) a v **Deployments** u posledního nasazení dát **Redeploy**.
- **Jiný projekt v Ahrefsu:** do `NEXT_PUBLIC_AHREFS_KEY` vložit novou hodnotu `data-key` z návodu Ahrefsu a dát **Redeploy**.

Bez proměnné se použije klíč `/9XMpukmuBv1PdrciLDXoQ`.

## Ověření v Ahrefsu

Po nasazení otevřít v Ahrefsu Web Analytics › projekt dejinzerat.cz › **Recheck installation**. Pak otevřít https://www.dejinzerat.cz a za pár minut by v přehledu měla být návštěva. Ahrefs nepočítá návštěvy robotů a automatických prohlížečů.

## Právní texty

- **Zásady cookies** (`/stranka/cookies`): nový odstavec „Měření návštěvnosti bez cookies“ (konstanta `AHREFS_COOKIES_SECTION` v `apps/api/src/seed-pages.ts`).
- **Zásady zpracování osobních údajů** (`/stranka/ochrana-udaju`), část 4: Ahrefs Pte. Ltd. (Singapur) mezi zpracovateli.
- Do ostré databáze texty doplní migrace `20261205010000_ahrefs_analytics_pages` – jen pokud je správce v administraci nepřepsal tak, že původní věta / nadpis chybí. Jinak je potřeba text doplnit ručně v Administrace › Stránky.
- **Ahrefs sídlí v Singapuru.** Předání údajů mimo EU chrání standardní smluvní doložky EU (Ahrefs Data Processing Addendum, modul 2 – Annex A). Doložky jsou ze strany Ahrefsu podepsané; provozovatel musí vyplnit a podepsat Annex I: https://ahrefs.com/legal/Data-Processing-Addendum.pdf
- Texty jsou návrh, před finálním zněním je má zkontrolovat právník (stejně jako ostatní právní stránky).

## Testy

- `node --test scripts/ahrefs-analytics.test.mjs` – pravidla (které stránky, čištění adresy a referreru, ostrá doména).
- `node scripts/ahrefs-analytics.mjs` – skutečný prohlížeč proti místnímu produkčnímu buildu (`next build` + `next start`, bez zvláštních proměnných – stejně jako na Vercelu) (prohlížeč si www.dejinzerat.cz přesměruje na místní web, události do Ahrefsu zachytí a zkontroluje, nic neodchází). Ověří načtení skriptu s klíčem, jedno zobrazení na stránku, čisté adresy, neměření administrace (přihlášený správce) a stránek s tokeny, referrer a dejinzerat.vercel.app.
- `pnpm --filter @dej/api test` – mimo jiné kontrola, že migrace a seed mají stejné texty.
