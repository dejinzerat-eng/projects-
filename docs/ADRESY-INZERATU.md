# Adresy inzerátů s kategorií (prosinec 2026)

Kos (4. 12. 2026): „místo `cmwxjmx8d0014kz072w6sudgx` kategorie/podkategorie inzerátu“.

## Jak adresa vypadá

| Dřív | Teď |
|---|---|
| `https://www.dejinzerat.cz/inzerat/cmwxjmx8d0014kz072w6sudgx/opel-meriva-1-4-turbo` | `https://www.dejinzerat.cz/auto-moto/osobni-automobily/opel-meriva-1-4-turbo-10234` |

* **hlavní kategorie / podkategorie / název inzerátu – číslo inzerátu**
* Inzerát přímo v hlavní kategorii (bez podkategorie) má adresu `/hlavni-kategorie/nazev-CISLO`.
* Na stránce inzerátu je dole „Číslo inzerátu 10234“ (místo dřívějšího „ID …“) – hodí se pro podporu a námitky.

### Proč je na konci číslo

Bez něj by dva inzeráty se stejným názvem ve stejné podkategorii (třeba dvě „Opel Meriva“) měly stejnou adresu.
Každý inzerát proto dostal krátké číslo (`Listing.number`, řada od 10001; stávající inzeráty očíslované podle data vložení).
Podle čísla web inzerát najde, kategorie a název jsou „popisek“ pro lidi a Google. Stejně to dělají Bazoš a Sbazar.

Výhody: adresa je čitelná, má v sobě kategorii i název (lepší pro Google), je kratší a nikdy se nestane, že by
dvě adresy patřily dvěma inzerátům. Když prodejce změní název nebo kategorii, stará adresa nepřestane fungovat –
trvale přesměruje na novou.

## Přesměrování (nic se nerozbije)

Všechny tyto adresy vedou **jedním trvalým přesměrováním (HTTP 308, pro Google totéž co 301)** rovnou na správnou adresu:

* stará adresa `/inzerat/<id>/<nazev>` – odkazy v Googlu, sdílené odkazy, staré e-maily, záložky,
* nová adresa s jiným názvem, bez názvu (`/auto-moto/osobni-automobily/10234`), bez podkategorie, s jinou kategorií nebo velkými písmeny,
* adresa ze starého webu `/produkt?id=…` (rovnou na novou, bez mezikroku).

Parametry za otazníkem (např. `?utm_source=…`) přesměrování zachová.
`/hlavni-kategorie/podkategorie` bez čísla (kdo z adresy umaže název) vede do výpisu kategorie `/kategorie/…`.
Ostatní neznámé adresy zkusí tabulku přesměrování ze Správy SEO a jinak ukážou českou stránku 404.

Úprava inzerátu zůstává na `/inzerat/<id>/upravit` (není pro Google, robots.txt ji zakazuje).

## Kde se nová adresa používá

* všechny karty inzerátů (úvod, kategorie, hledání, podobné, oblíbené, porovnání, Moje inzeráty, Statistiky),
* `canonical`, Open Graph (sdílení na Facebooku) a strukturovaná data (schema.org) na stránce inzerátu i ve výpisech,
* sitemapa `/sitemap/inzeraty-N.xml`,
* XML export pro partnery (`<url>`), e-maily s novými inzeráty z uloženého hledání, odkaz u zpráv od administrace,
* zprávy (konverzace) a administrace (moderace, nahlášení, uživatelé, oznámení DSA, zprávy).
* Oznámení nezákonného obsahu a námitky rozpoznají novou adresu i samotné číslo inzerátu.

Kde zbyl starý tvar (např. odkaz z importu starého webu nebo partnerského feedu v administraci, potvrzení
inzerátu bez registrace), funguje přes přesměrování.

## Kolize s jinými stránkami

Nové adresy začínají přímo hlavní kategorií, takže se nesmí plést s pevnými stránkami webu (`/kategorie`, `/stranka`,
`/uzivatel`, `/hledat`, `/api` …). Pevné stránky mají v Next.js vždy přednost. Seznam vyhrazených slov je
`RESERVED_ROOT_SEGMENTS` v `packages/shared/src/listing-url.ts`; test `listing-url.spec` hlídá, že obsahuje všechny
složky `apps/web/src/app` a že s nimi žádná hlavní kategorie nekoliduje. Kdyby přesto vznikla hlavní kategorie s takovou
adresou (např. „Podpora“), její inzeráty si ponechají starou podobu `/inzerat/<id>/<nazev>` – nic se nerozbije.

## Technicky

| Soubor | Co dělá |
|---|---|
| `apps/api/prisma/migrations/20261205000000_listing_number` | Přidá sloupec `Listing.number` (jen přidává, nic nemaže; opakovatelná). |
| `packages/shared/src/listing-url.ts` | `listingPath()` – jediné místo, kde se adresa skládá; `listingNumberFromSegment/Url()` – čtení čísla. |
| `apps/api/src/common/listing-path.ts` | `LISTING_PATH_SELECT` (co načíst z DB) a `listingAbsUrl()` pro e-maily. |
| `apps/web/src/app/[kategorie]/[druhy]/page.tsx`, `…/[druhy]/[treti]/page.tsx` | Nové adresy; společná logika `components/listing-route.tsx`. |
| `apps/web/src/app/inzerat/[id]/[slug]/page.tsx` | Stará adresa → přesměrování. |
| `apps/web/src/components/listing-detail.tsx` | Stránka inzerátu (dřív přímo v `app/inzerat/[id]/[slug]`); přesměruje, když adresa není ta správná. |

API `GET /listings/:ref` a `GET /seo/gone/:ref` berou ID inzerátu i jeho číslo.
Karta inzerátu z API (`ListingCard`) má nově pole `number`.

Hledání přes Meilisearch (pokud je zapnuté): dokumenty v indexu bez `number` vedou na starou adresu (přesměruje),
po přeindexování (`reindexAll`, běží i automaticky) už rovnou na novou.

## Testy

* `pnpm --filter @dej/api test` – mimo jiné `listings/listing-url.spec` (skládání a čtení adresy, kolize) a `feeds/export.spec` (adresa v XML).
* `node scripts/adresy-inzeratu.mjs [https://www.dejinzerat.cz]` – proti běžícímu webu: sitemapa, 200 + canonical na nové adrese,
  308 ze staré adresy a ze špatných podob, zachování parametrů, kategorie bez čísla, 404, API a pevné stránky.
* `node scripts/stranka-404.mjs` – česká 404 funguje dál.

Po nasazení: v Google Search Console není potřeba nic dělat – Google si přesměrování sám projde a nové adresy převezme
(postupně, obvykle během několika týdnů). Pomůže odeslat znovu sitemapu (`https://www.dejinzerat.cz/sitemap.xml`).
