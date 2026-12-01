# Reklamní bannery mezi inzeráty

Aktivní reklamní bannery (Administrace › Reklamní bannery) se kromě řady 3 bannerů na úvodní stránce
ukazují i **po jednom zamíchané mezi inzeráty**:

- úvodní stránka – Prémiové a zvýrazněné nabídky, Doporučené nabídky, Nejnovější nabídky,
- stránky kategorií a podkategorií (i kategorie ve městě),
- výsledky hledání (`/hledat`).

Neukazují se v „Doporučeno pro vás“, v podobných inzerátech u detailu, na profilu prodejce ani v oblíbených.

| Mobil | Počítač |
|---|---|
| ![Banner mezi inzeráty na mobilu](obrazky/bannery-mezi-inzeraty/mobil-uvod.jpg) | ![Banner mezi inzeráty na počítači](obrazky/bannery-mezi-inzeraty/pocitac-hledani.jpg) |

## Jak to vypadá

- Banner je **karta široká jako dva inzeráty** (na mobilu celý řádek). Nahoře obrázek v poměru **2 : 1**
  (stejný obrázek jako na úvodní stránce, doporučeno 1200 × 600 px) – nic se neořízne.
- Pod obrázkem je řádek se štítkem **„REKLAMA“** a popisem banneru (pole „Popis obrázku“ z administrace).
  Obchodní sdělení tak jde hned poznat. U odkazu na cizí web je ikonka „otevře se v novém okně“.
- Při stisknutí se karta viditelně zmáčkne (pravidlo „každé tlačítko hned reaguje“).
- Na mobilu se 2 sloupci začíná banner vždy na novém řádku (vkládá se jen za sudý počet inzerátů).
  Na počítači sdílí řádek s inzeráty; když se na konec řádku nevejde, prázdné místo zaplní další inzerát.

## Nastavení (Administrace › Reklamní bannery › Bannery mezi inzeráty)

![Nastavení v administraci](obrazky/bannery-mezi-inzeraty/admin-nastaveni.jpg)

**Jak často:** za každým 4., **6. (výchozí, doporučeno)**, 8., 10., 12., 16. nebo 24. inzerátem, nebo **Vypnuto**
(bannery jsou pak jen nahoře na úvodní stránce). Vyberte a klikněte **Uložit**. Na webu se změna projeví do půl minuty.

- Banner se nikdy nedává na konec mřížky (za ním je vždy aspoň jeden inzerát).
- Příklad při „každý 6.“: výsledky hledání mají 24 inzerátů na stránku → 3 bannery (za 6., 12. a 18. inzerátem).
  Na úvodní stránce je v každé sekci jeden.
- Počet inzerátů, stránkování ani řazení se nemění – banner je jen vložená karta navíc.
- Bez aktivního banneru se mezi inzeráty nic nezobrazí.

Oprávnění: `banners.manage` (stejné jako správa bannerů). Změna se zapisuje do auditního logu jako `banner.feed`.

## Které bannery a varianty se ukážou

- Bannery se berou **postupně dokola v pořadí z administrace** (šipky ↑ ↓), s **náhodným začátkem** při každém
  načtení stránky. Dva stejné bannery tedy nejsou za sebou (je-li aktivních víc než jeden) a všechny se dostanou na řadu.
- Na úvodní stránce pokračuje každá další sekce dalším bannerem v pořadí.
- U banneru s více variantami se ukáže **náhodná varianta** (mezi inzeráty se varianty neprolínají – karta mezi
  inzeráty má být klidná). Volba „Střídání variant“ platí jen pro řadu 3 bannerů na úvodní stránce.
- Kliknutí se počítá **banneru i variantě** stejně jako na úvodní stránce (počítadlo v administraci).

## Vyhledávače (SEO)

- Odkaz na cizí web má `rel="sponsored noopener"` a otevře se v novém okně; odkaz na stránku našeho webu je běžný odkaz.
- Strukturovaná data (JSON-LD) a počty inzerátů se počítají jen z inzerátů – bannery do nich nepatří.
- Banner je v HTML jako `<aside aria-label="Reklama">`, obrázek se načítá líně (až když se k němu stránka posune).

## Technicky

- Logika vkládání (bez Reactu): `packages/shared/src/feed-banners.ts` – `mixFeed()` (pořadí karet),
  `feedBannerCount()`, volby `FEED_BANNER_CHOICES`, výchozí `DEFAULT_FEED_BANNER_EVERY` (6).
- Nastavení je v tabulce `Setting`, klíč `feedBannerEvery` (žádná migrace; bez záznamu platí 6).
  Formulář Systémová nastavení ho nepřepisuje.
- API: `GET /banners/feed` → `{ every, banners }` (bannery stejně jako `GET /banners`);
  správa `GET /admin/banners/feed`, `PUT /admin/banners/feed` (`{ feedBannerEvery }`).
- Web: `lib/feed-banners.ts` (`getFeedBanners`, `planGridAds` – náhodný začátek a varianty, `chainGridAds` – pokračování
  na další sekci), `components/feed-banner.tsx` (karta), `ListingGrid` v `components/listing-card.tsx` (parametr `ads`),
  použití v `app/page.tsx` a `components/search-view.tsx`. Nastavení v `components/admin/banners.tsx` (`FeedSetting`).
- Testy: `apps/api/src/banners/banners.spec.ts` (mixFeed), `apps/api/src/admin/admin.spec.ts` (nastavení),
  `apps/api/scripts/banners-e2e.mjs` (uložení, vypnutí, neplatná hodnota, oprávnění, audit – pouští ho i GitHub kontrola).
