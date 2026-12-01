# Kompaktní filtry na telefonu

Hotovo 2. 12. 2026 podle fotky od Kose z iPhonu: panel „Filtry“ byl moc velký – zabral celou obrazovku
a půlku dalšího (Kategorie, Cena, Lokalita, Stav, 7 typů nabídky, Přidáno, Prodejce… vše rozbalené).

![Před a po](obrazky/filtry-mobil-pred-po.jpg)

## Jak to funguje teď (jen telefon, do 1023 px)

- **Každý filtr je jeden řádek**: vlevo název, vpravo vybraná hodnota („Nezáleží“, „Celá ČR“, „Prodám“,
  „Brno +20 km“, „do 5 000 Kč“…). Vybraná hodnota je zelená a tučná, takže je hned vidět, co je zapnuté.
- **Klepnutím se řádek rozbalí** a ukáže volby. Rozbalený je vždy jen jeden – otevřením jiného se předchozí zavře.
- U filtrů, kde se vybírá **jedna** možnost (Typ nabídky, Přidáno, Prodejce), se řádek po výběru sám zavře.
  U **více** možností (Stav, výbava…) zůstane otevřený.
- „Jen ověření prodejci“ a ano/ne filtry kategorií jsou rovnou zaškrtávátko vpravo, nic se nerozbaluje.
- V kategorii (např. Auto-moto) jsou pod tím i její vlastní filtry (Značka, Rok výroby, Najeto…).
- Dole stále viditelné tlačítko **„Zobrazit 123 inzerátů“** s aktuálním počtem. Během načítání ukáže
  točící kolečko a „Hledám…“. Když je zapnutý aspoň jeden filtr, vedle je **„Vymazat“** (hledaný text zůstane).
- V záhlaví zelený odznak s počtem zapnutých filtrů. Panel je jen tak vysoký, jak je potřeba (max. 88 % obrazovky),
  stránka pod ním se neposouvá, zavírá se ✕, klepnutím vedle nebo klávesou Esc.

Panel bez rozbaleného řádku má na iPhonu 13 výšku 568 px z 664 px – vejde se celý bez posouvání
(dřív 774 px obsahu + záhlaví a tlačítko).

### Čitelnost (pravidlo z docs/MOBIL-CITELNOST.md zůstává)

Písmo se **nezmenšilo**: názvy řádků 16 px tučně, hodnoty 16 px, volby (chip) 40 px vysoké s písmem 15 px,
řádky 52 px vysoké, tlačítka 48 px. Úspora místa je jen tím, že se zavřené filtry neukazují celé.
Odezva při stisknutí funguje jako všude jinde (zmáčknutí + zezelenání).

## Počítač

Beze změny – sloupec vlevo se všemi filtry rozbalenými („Zrušit filtry“ teď navíc nechá řazení).

## Kód

- `apps/web/src/components/filters.tsx` – `Filters` (sdílené ovládací prvky pro počítač i telefon),
  `MobileFilterList` (řádky s rozbalením), `priceSummary`, `locationSummary`, `attrRow` (souhrn hodnoty).
- `apps/web/src/components/search-view.tsx` – předává `total` (počet výsledků) do tlačítka.
- Bez změn v API a databázi.

## Test

`node scripts/filtry-mobil.mjs [http://localhost:3000]` (lokálně běžící web + API po `pnpm seed`, Playwright,
iPhone 13). Ověří 25 věcí: panel se vejde bez posouvání, řádky ≥ 48 px, písmo ≥ 15 px, rozbalení jen jednoho
řádku, propsání výběru do adresy, řádku a počtu, samozavření u jedné volby, „Vymazat“, Esc / ✕, filtry kategorie
a že na počítači je sloupec beze změny.
