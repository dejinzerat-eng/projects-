# Reklamní bannery mezi inzeráty

Aktivní reklamní bannery (Administrace › Reklamní bannery) se ukazují **po jednom zamíchané mezi inzeráty**:

- **úvodní stránka** (přání Kose 2. 12. 2026): **12 řad inzerátů po 2** (na mobilu; Doporučené 8 + Nejnovější 16)
  a **po každých 4 řadách (8 inzerátech) jeden banner, na stránce nejvýš 3**. Řady se počítají přes sekce, takže banner je
  na konci Doporučených, uprostřed a na konci Nejnovějších. Jsou-li na webu Prémiové nabídky, počítají se do 12 řad
  (Nejnovějších se ukáže méně, ale aspoň 4 řady). Samostatná řada 3 bannerů vedle sebe z úvodní stránky zmizela.
  **Nejnovější jsou ze všech kategorií** (přání Kose 2. 12. 2026): stejný počet, ale nejdřív nejnovější inzerát z každé
  hlavní kategorie, pak druhý nejnovější atd. (`GET /listings/latest?mix=kategorie`, `mixByCategory()` v
  `packages/shared/src/home-latest.ts`, mezipaměť 30 s, test `apps/api/src/listings/home-latest.spec.ts`).
  Na počítači stejná logika: banner po 8 inzerátech, vždy **v mřížce přes 2 sloupce vedle inzerátů**. Aby na počítači
  nevznikla díra ani banner sám na řádku, doplní se do sekce až 3 inzeráty navíc, které jsou vidět **jen na počítači**
  (při 3 i 4 sloupcích jsou všechny řady plné; na mobilu se neukazují) – `ListingGrid` parametr `fill`, `gridFillCount()`.
- stránky kategorií a podkategorií (i kategorie ve městě) a výsledky hledání (`/hledat`) – podle nastavení „Jak často“.

Neukazují se v „Doporučeno pro vás“, v podobných inzerátech u detailu, na profilu prodejce ani v oblíbených.

| Mobil | Počítač |
|---|---|
| ![Banner mezi inzeráty na mobilu](obrazky/bannery-mezi-inzeraty/mobil-uvod.jpg) | ![Banner na konci sekce na počítači](obrazky/bannery-mezi-inzeraty/pocitac-uvod.jpg) |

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

**Jak často** (kategorie a hledání): za každým 4., **6. (výchozí, doporučeno)**, 8., 10., 12., 16. nebo 24. inzerátem, nebo **Vypnuto**
(vypne bannery všude, i na úvodní stránce). Úvodní stránka má pevné pravidlo výše. Vyberte a klikněte **Uložit**. Na webu se změna projeví do půl minuty.

- V kategoriích a hledání se banner nedává na konec mřížky (za ním je vždy aspoň jeden inzerát).
- Příklad při „každý 6.“: výsledky hledání mají 24 inzerátů na stránku → 3 bannery (za 6., 12. a 18. inzerátem).
- Počet inzerátů, stránkování ani řazení se nemění – banner je jen vložená karta navíc.
- Bez aktivního banneru se mezi inzeráty nic nezobrazí.

Oprávnění: `banners.manage` (stejné jako správa bannerů). Změna se zapisuje do auditního logu jako `banner.feed`.

## Které bannery a varianty se ukážou

- Bannery se berou **postupně dokola v pořadí z administrace** (šipky ↑ ↓), s **náhodným začátkem** při každém
  načtení stránky. Dva stejné bannery tedy nejsou za sebou (je-li aktivních víc než jeden) a všechny se dostanou na řadu.
- Na úvodní stránce pokračuje každá další sekce dalším bannerem v pořadí.
- **Místo střídá firmy** (přání Kose 2. 12. 2026 „spodní banner pořád stejná reklama“ a volba „Jiná firma každých
  6 sekund“): je-li aktivních bannerů víc, než má stránka míst (např. 4 bannery a 3 místa na úvodní stránce), místo
  při každém střídání (podle „Střídání variant“, výchozí 6 s) přejde na další banner v pořadí, který zrovna na stránce
  není. Varianty jednoho banneru se ukazují postupně – když se banner do místa vrátí, pokračuje dalším obrázkem.
  Stejná reklama tak nikdy není ve dvou místech naráz a během prohlížení se ukážou všechny. Při stejném nebo menším
  počtu bannerů než míst se jako dřív střídají jen varianty.
  „Volný“ = není zrovna **na obrazovce** (ne „na stránce“): místo mimo obrazovku svou firmu nedrží, takže viditelné
  místo projde všechny firmy dokola (Kos 3. 12. 2026: „bannery nemají rotace všech reklam“ – dřív na mobilu viditelné
  místo střídalo jen 2 firmy ze 4). Když se karta objeví na obrazovce a stejnou firmu už ukazuje jiné viditelné místo,
  hned přejde na jinou.
  Logika výběru: `nextFreeBanner()` v `packages/shared/src/feed-banners.ts`.
- U banneru s více variantami se nejdřív ukáže **náhodná varianta** a pak se varianty v kartě **plynule prolínají**
  podle volby „Střídání variant“ (výchozí 6 s). Nestřídá se, když karta není na obrazovce, když je karta prohlížeče
  na pozadí a při „omezit pohyb“ v systému. Obrázky dalších variant se načítají až při prvním ukázání.
- Kliknutí se počítá **banneru i variantě, které jsou právě vidět**, stejně jako na úvodní stránce (počítadlo v administraci).

## Vyhledávače (SEO)

- Odkaz na cizí web má `rel="sponsored noopener"` a otevře se v novém okně; odkaz na stránku našeho webu je běžný odkaz.
- Strukturovaná data (JSON-LD) a počty inzerátů se počítají jen z inzerátů – bannery do nich nepatří.
- Banner je v HTML jako `<aside aria-label="Reklama">`, obrázek se načítá líně (až když se k němu stránka posune).

## Technicky

- Logika vkládání (bez Reactu): `packages/shared/src/feed-banners.ts` – `mixFeed()` (pořadí karet; volby `offset`,
  `limit`, `trailing`), volby `FEED_BANNER_CHOICES`, výchozí `DEFAULT_FEED_BANNER_EVERY` (6). Úvodní stránka:
  `HOME_BANNER_EVERY` (8), `HOME_MAX_BANNERS` (3), `HOME_FEATURED` / `HOME_LATEST` (8 / 16), `homeAdSlots()`, `homeLatestCount()`.
- Nastavení je v tabulce `Setting`, klíč `feedBannerEvery` (žádná migrace; bez záznamu platí 6).
  Formulář Systémová nastavení ho nepřepisuje.
- API: `GET /banners/feed` → `{ every, banners }` (bannery stejně jako `GET /banners`);
  správa `GET /admin/banners/feed`, `PUT /admin/banners/feed` (`{ feedBannerEvery }`).
- Web: `lib/feed-banners.ts` (`getFeedBanners`, `planGridAds` – náhodný začátek a varianty, `planHomeAds` – úvodní
  stránka), `components/feed-banner.tsx` (karta, prolínání variant), `ListingGrid` v `components/listing-card.tsx` (parametr `ads`),
  použití v `app/page.tsx` a `components/search-view.tsx`. Nastavení v `components/admin/banners.tsx` (`FeedSetting`).
- Testy: `apps/api/src/banners/banners.spec.ts` (mixFeed), `apps/api/src/admin/admin.spec.ts` (nastavení),
  `apps/api/scripts/banners-e2e.mjs` (uložení, vypnutí, neplatná hodnota, oprávnění, audit – pouští ho i GitHub kontrola).
