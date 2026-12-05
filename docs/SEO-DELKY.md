# SEO: délky titulků a popisů, čerstvá sitemapa

Vzniklo podle auditu Ahrefs (prosinec 2026): 23× stránka 404 v sitemapě, 135× moc dlouhý popis,
126× moc krátký popis, 106× moc dlouhý titulek, 5× stránka s `noindex`.

## Pravidla

| Co | Délka | Kde se hlídá |
|---|---|---|
| Titulek (`<title>`) | nejvýše 60 znaků včetně „ \| DEJINZERAT.cz“ | `fitTitle()` v `packages/shared/src/seo-text.ts` |
| Popis (meta description) | 110–160 znaků | `fitDescription()` tamtéž |

- `fitTitle(varianty, {head, tail})` vezme první variantu, která se vejde. Když se nevejde žádná,
  zkrátí proměnnou část (název inzerátu, jméno prodejce…) po slovech a doplní „…“, značka na konci zůstane.
- `fitDescription(text, doplňky)` dlouhý text zkrátí po slovech, krátký doplní celými větami z `doplňky`,
  dokud nemá aspoň 110 znaků (věta, která by přesáhla 160, se přeskočí).

Použito v: inzerát (`components/listing-detail.tsx`), kategorie / podkategorie / lokality
(`components/category-landing.tsx`), profil prodejce (`app/uzivatel/[id]/page.tsx`), stránky
autobazarů a realitek (`components/partner-pages.tsx`), textové stránky (`app/stranka/[slug]/page.tsx`), ceník.
Vlastní SEO titulek a popis z administrace (Správa SEO) se také jen zkrátí / doplní – text v databázi se nemění.

## Sitemapa

- `sitemap/inzeraty-N.xml` a `sitemap/profily-N.xml` se obnovují do 5 minut (dříve 1 hodina + CDN až 1 den
  „stale-while-revalidate“). Skrytý, zamítnutý nebo smazaný inzerát tak v sitemapě nezůstane a robot nenarazí na 404.
- Lokality (`/lokalita/…`, `/kategorie/…/mesto/…`) jdou do sitemapy jen tehdy, když je stránka opravdu ukáže:
  vyhledávání bere obec podle názvu **a kraje**. Inzerát s městem „Brno“, ale jiným krajem, dřív dal do sitemapy
  prázdnou stránku s `noindex` (Brno, Olomouc, Liberec). Stejné pravidlo platí pro odkazy na města u kategorií (`/seo/cities`).

## Záměrně `noindex`

`/podpora` (osobní dotazy), výpisy s filtry (`?kraj=…`, `?cena_do=…`), prázdné lokality, stránky za koncem stránkování
a neaktivní inzeráty. Ty v sitemapě nejsou.

## Test

`pnpm --filter @dej/shared build && pnpm --filter @dej/api build && node --test apps/api/dist/seo/seo-text.spec.js`
