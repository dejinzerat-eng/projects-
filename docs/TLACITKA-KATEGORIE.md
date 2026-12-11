# Tlačítka vedle nadpisu kategorie

Kos 2026-12-05: „Přidat autobazar“ / „Přidat realitní kancelář“ a hlídání nových inzerátů přesunout nahoru vedle nadpisu, u hlídání nechat jen zvonek.

## Jak to vypadá

- Na každé stránce výpisu (kategorie, podkategorie, hledání, města) jsou tlačítka **vpravo vedle nadpisu** – na počítači i na telefonu. Pod nadpisem už nezabírají místo.
- **Přidat autobazar / Přidat realitní kancelář** (jen Auto-moto a Reality): na telefonu se text zalomí do dvou řádků, aby se tlačítko vešlo vedle nadpisu.
- **Zvonek** = Hlídat nové inzeráty (všude): jen ikona, bez textu.
  - Nehlídáte: zvonek s plusem, bílé tlačítko.
  - Hlídáte: zvonek „zvoní“, zelené tlačítko. Další klepnutí hlídání zruší.
  - Po klepnutí se hned točí kolečko, pak přijde hláška (uloženo / zrušeno). Nepřihlášeného pošle na přihlášení.
  - Popis „Hlídat nové inzeráty“ je pro čtečky obrazovky (`aria-label`) a ukáže se po najetí myší (`title`).
  - Velikost na telefonu 44 × 44 px (pravidlo velkých cílů na Androidu), na počítači 36 × 36 px.

![Telefon – Auto-moto](obrazky/tlacitka-kategorie/mobil-auto-moto.jpg)
![Telefon – Reality](obrazky/tlacitka-kategorie/mobil-reality.jpg)
![Počítač – Reality](obrazky/tlacitka-kategorie/pocitac-reality.jpg)

## Kde v kódu

- `apps/web/src/components/search-view.tsx` – záhlaví výpisu (nadpis vlevo, tlačítka vpravo, nezalamuje se).
- `apps/web/src/components/partner-pages.tsx` – `PartnerCtaButton`.
- `apps/web/src/components/save-search.tsx` – zvonek `SaveSearch`.

## Ověřeno

Telefon Pixel 7 (412 px) a počítač 1280 px: Auto-moto, Reality, Osobní automobily (dlouhý nadpis se zalomí), Elektronika (jen zvonek). Stránka se nikde neroztáhne do šířky.
