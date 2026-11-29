# Mapa krajů (Reality)

V kategorii **Reality** a ve všech jejích podkategoriích je v levém sloupci (na mobilu nad výsledky) malá klikací mapa ČR rozdělená na 14 krajů.

## Jak funguje

- **Klik na kraj** zobrazí jen inzeráty z daného kraje. Do adresy se přidá `?kraj=JHM` (kódy krajů jsou v `packages/shared/src/locations.ts`, `REGIONS`), takže odkaz jde sdílet i uložit jako hlídané hledání.
- Je to **stejný filtr jako „Kraj“ v panelu filtrů**: obojí se ukazuje navzájem (vyberete kraj na mapě → rozbalovací seznam ukazuje stejný kraj a naopak).
- Klik na kraj zruší zadanou obec / polohu a okruh (kraj a obec se vylučují). Ostatní filtry (cena, parametry, řazení) zůstanou.
- **Druhý klik na vybraný kraj** nebo odkaz **„Celá ČR“** filtr zruší.
- Čísla v krajích = počet aktivních inzerátů v kraji v aktuální kategorii / podkategorii. Kraje bez inzerátů číslo nemají, ale kliknout na ně jde.
- Pod mapou je název kraje pod myší (nebo vybraného kraje) a počet inzerátů.
- Kraje jsou běžné odkazy: fungují z klávesnice (Tab + Enter) i bez JavaScriptu, čtečky obrazovky čtou „Jihomoravský kraj (12 inzerátů)“.
- Na stránkách konkrétního města (`/kategorie/reality/mesto/brno`) se mapa nezobrazuje – lokalitu tam určuje adresa.
- Mapa se zobrazí i v obecném hledání, když je vybraná kategorie Reality (`/hledat?kategorie=reality`).

Inzeráty se do kraje řadí podle pole `region`, které se vyplní automaticky z obce / PSČ při vložení inzerátu (`resolveLocation`). Inzerát bez rozpoznané obce v žádném kraji není.

## Technicky

| Část | Soubor |
| --- | --- |
| Obrysy krajů (SVG, vygenerované) | `packages/shared/src/region-map.ts` |
| Generátor obrysů | `scripts/kraje-mapa.mjs` |
| Ve kterých kategoriích se mapa ukazuje | `REGION_MAP_CATEGORIES` v `packages/shared/src/locations.ts` |
| Komponenta mapy | `apps/web/src/components/region-map.tsx` (vzhled: `.region-map` v `globals.css`) |
| Umístění ve výpisu | `apps/web/src/components/search-view.tsx` |
| Počty podle krajů | API `GET /seo/regions?kategorie=reality[&pod=…]` (`apps/api/src/seo/seo.controller.ts`), cache 5 min |
| Testy | `apps/api/src/seo/seo.logic.spec.ts` (sekce „mapa krajů“) |

Filtrování samotné obstarává existující parametr hledání `kraj` – žádná změna databáze ani migrace.

**Mapu přidat i do jiné kategorie** (např. Auto-moto): doplnit slug do `REGION_MAP_CATEGORIES`.

### Obrysy krajů

Zdroj: [Natural Earth](https://www.naturalearthdata.com) 1:10m „Admin 1 – States, Provinces“ – volné dílo (public domain), bez povinnosti uvádět autora. Generátor obrysy zjednoduší tak, aby společné hranice sousedních krajů zůstaly totožné (bez mezer a překryvů); výsledek má asi 14 kB.

Přegenerování (jen pokud by bylo potřeba změnit podrobnost):

```bash
curl -LO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson
node scripts/kraje-mapa.mjs ne_10m_admin_1_states_provinces.geojson
```

Podrobnost určuje `TOLERANCE` ve skriptu (menší číslo = podrobnější a větší soubor).
