# Sváteční vzhled webu

Web umí na svátky a sezóny přepnout do svátečního vzhledu: **Vánoce, Silvestr a Nový rok, Valentýn, Velikonoce, Léto a Halloween**.
Sváteční vzhled je **jen v jemných detailech** – web zůstává bílý a přehledný jako vždy („simple the best“).
Vývoj návrhu: kreslené proužky a čepice (Kos 2. 12. 2026: „moc amatérský“) → barevný úvodní pás → na přání Kose
„design jenom detailů a decentní“ a „logo, tlačítka atd. a úplně dole s pravé strany na pozadí taky něco o tom“:

| Co se mění | Jak |
|---|---|
| Sváteční logo (výchozí zapnuté, jde vypnout u každého tématu) | Místo běžného loga se ukáže ilustrované sváteční logo, dobře viditelné i z dálky. Vánoce = obrázek vánočního loga od Kose (čepice, sníh na písmenech, větvičky, baňka, dárek, vločky; originál `dejinzerat/svatecni-vzhled/v3/vanoce-logo-od-kose.png`). Ostatní témata vytvořená stejným principem (Kos: „A další sváteční a sezónní motivy udělej stejným principem“) – Silvestr: večírková čepička, ohňostroj, šampaňské, serpentiny; Valentýn: srdce s mašlí, růže, girlanda srdíček, balónky; Velikonoce: zaječí uši, kočičky, kraslice, kuřátko, tulipány; Léto: slaměný klobouk s brýlemi, palmy, sluníčko, slunečník, moře a písek; Halloween: čarodějnický klobouk, netopýři, duch, měsíc, dýně. Ozdoby navržené ve Figmě (soubor https://www.figma.com/design/e1OwN6maqqpUuDi9hIxvIX, originály v projektových souborech `dejinzerat/svatecni-vzhled/v3/logo-<téma>-original.png`); písmena DEJINZERAT, štítek .cz a oblouk jsou u všech témat stejná jako ve vánočním logu (Kos: „samo logo tam dej původní“) – vytažená z vánočního loga (`pismena.py`) a vložená do návrhů (`slozit.py`, obojí ve stejné složce projektových souborů, výsledky `logo-<téma>-puvodni-pismena.png`). **Skromná verze (Kos 3. 12. 2026: „Pojďme sváteční loga trochu uskromnit“):** na webu jsou jen písmena (bez zeleného oblouku pod nápisem – Kos: „Dej pryč tu křivý pruh dole zelený“), jedna „čepice“ na písmenu D a jedna drobnost u štítku .cz – Vánoce: čepice + dárek; Silvestr: čepička + šampaňské; Valentýn: srdíčko + balónky s dárkem; Velikonoce: zaječí uši + kuřátko; Léto: slaměný klobouk + sluníčko; Halloween: čarodějnický klobouk + měsíc. Vznikají skriptem `skromne.py` (ve stejné složce projektových souborů; vybrané ozdoby z originálů, bez listí, jehličí a useknutých kousků sousedních ozdob), srovnání `skromne-srovnani.jpg`. Bohatší verze zůstávají v projektových souborech (`logo-<téma>-puvodni-pismena.png`). Soubory `apps/web/public/img/sezona/logo-<téma>.webp`, výška 168 px, průhledné pozadí, 30–60 kB. V hlavičce je logo vysoké 46 px (telefon 38 px; skromná verze nemá oblouk, takže písmena zůstala stejně velká jako dřív), hlavička zůstává stejně vysoká. Písmena a barvy loga zůstávají jako v originálu. |
| Barva tlačítek a odkazů | Každé téma má vlastní odstín místo smaragdové (i pro tmavý režim). Bílé písmo na tlačítku má kontrast aspoň jako běžný vzhled. |
| Linka pod hlavičkou | Tenká (3 px) barevná linka místo spodního okraje hlavičky, na všech stránkách. |
| Úvod na úvodní stránce | Zůstává bílý (v tmavém režimu tmavý). Přibude jen slabé barevné světlo v rozích, krátké přání s malou ikonkou nad „Co hledáte?“ (prázdné = bez přání) a na počítači dvě drobné 3D ilustrace po stranách. |
| Motiv vpravo dole v patičce | Tři malé 3D ilustrace na jemném světle, na všech stránkách. Na počítači je posazený výš, aby ho nezakrývalo tlačítko Podpora. Jde vypnout u každého tématu zaškrtávátkem „Obrázek dole v rohu“ (výchozí zapnuté). |
| Animace | Sníh, konfety, srdíčka nebo listí – výchozí jen v úvodu, řídká (10–22 částic). |

**3D ilustrace** (`apps/web/public/img/sezona/<téma>-1..3.webp`, 192 × 192 px, ~8 kB; 1 = ikonka u přání, 2 a 3 = po stranách úvodu, všechny tři v patičce): Microsoft Fluent Emoji, licence MIT
(`LICENSE.txt` ve stejné složce), stejně jako ikony kategorií (docs/IKONY-KATEGORII.md).

| Téma | Ilustrace |
|---|---|
| Vánoce | stromeček, dárek, sněhulák |
| Silvestr a Nový rok | šampaňské, přípitek, vystřelovací konfety |
| Valentýn | srdce s mašlí, růže, dopis se srdcem |
| Velikonoce | zajíček, kuřátko ve skořápce, tulipán |
| Léto | slunečník na pláži, sluníčko, zmrzlina |
| Halloween | dýně, strašidlo, netopýr |

Co se **nemění**: logo (tvar ani barvy písmen), písmo, velikost textu, velikost tlačítek a dotykových ploch, rozložení stránek.

## Jak to zapnout (Administrace › Motiv)

1. V administraci klikněte vlevo na **Motiv** (vidí ji role s oprávněním „Texty a informační stránky“).
2. Nahoře je vidět, co se teď na webu zobrazuje a co je další v kalendáři.
3. **Kdy se sváteční vzhled zapne**:
   - **Vypnuto** – web vypadá jako vždy.
   - **Automaticky podle kalendáře** – každé téma se samo zapne a vypne ve svém období (výchozí stav, Kos 2. 12. 2026).
   - **Ručně jedno téma** – zvolené téma platí, dokud ho nevypnete.
4. **Kde je animace**: nikde / v úvodu na úvodní stránce (doporučeno) / přes celou obrazovku na celém webu.
5. U každého tématu: malý náhled, zaškrtávátka „Zapínat automaticky podle kalendáře“, „Sváteční logo“ a „Obrázek dole v rohu“ (všechna výchozí zapnutá), období **Od – Do**
   (den a měsíc se **vybírají** ze dvou seznamů, nepíšou se – na telefonu má číselná klávesnice místo tečky čárku; neplatné datum jako 31. 9. vybrat nejde), druh animace a text přání.
6. Klikněte na **Uložit**. Na webu se změna projeví do 2 minut.

**Náhled jen pro mě**: tlačítko „Náhled na webu (jen pro mě)“ zapne téma na celém webu jen ve vašem prohlížeči (na hodinu).
Dole je lišta „Náhled vzhledu … – vidíte jen vy“ s tlačítkem **Ukončit**. Tlačítko „Náhled bez svátku“ ukáže běžný vzhled,
i když je sváteční téma zapnuté pro všechny.

### Výchozí období

| Téma | Období | Animace |
|---|---|---|
| Vánoce | 1. 12. – 26. 12. | sníh |
| Silvestr a Nový rok | 27. 12. – 6. 1. (přes Nový rok) | konfety |
| Valentýn | 7. 2. – 14. 2. | srdíčka |
| Velikonoce | od Květné neděle do Velikonočního pondělí – termín se každý rok spočítá sám | – |
| Léto | 1. 7. – 31. 8. | – |
| Halloween | 25. 10. – 31. 10. | listí |

Den se počítá podle českého času (téma se přepne o půlnoci v Praze). Když se období dvou zapnutých témat překrývají,
ukáže se to s kratším obdobím (konkrétnější svátek má přednost).

## Ohleduplnost a rychlost

- Animace se nespustí, když má návštěvník v telefonu nebo počítači zapnuté **Omezit pohyb** (prefers-reduced-motion).
- Animace je jedno plátno přes obrazovku, na které nejde kliknout, s malým počtem částic (telefon ~18, počítač ~40) a ~30 snímky za vteřinu;
  stojí, když je karta prohlížeče na pozadí. Její kód se stáhne až po načtení stránky, takže nezdržuje první zobrazení.
- Ilustrace jsou malé WebP obrázky (3 × ~8 kB), stahují se jen při zapnutém tématu; v patičce až při doscrollování (lazy). Po stranách úvodu se lehce vznášejí; při „Omezit pohyb“ stojí.
- Bez svátečního tématu se na stránce nic navíc nenačítá ani nevykresluje.

## Technicky

| Kde | Co |
|---|---|
| `packages/shared/src/seasons.ts` | Seznam témat (`SEASONS`), výchozí nastavení, výpočet Velikonoc, výběr tématu podle data (`activeSeason`) |
| `apps/api/src/admin/settings.service.ts` | Klíč `seasonTheme` v tabulce `Setting` (bez migrace), validace `SeasonConfigSchema` |
| `apps/api/src/admin/admin-content.controller.ts` | `GET/PUT /admin/season` (oprávnění `pages.edit`, auditní log `season.update`), veřejné `GET /settings/season` |
| `apps/web/src/lib/season.ts` | Načtení nastavení (cache 60 s) + cookie náhledu `dej_vzhled` → aktivní téma |
| `apps/web/src/app/layout.tsx` | `<html data-season="…">`, hlavička se svátečním logem, animace, lišta náhledu |
| `apps/web/src/app/globals.css` | Barvy témat (`:root[data-season='…']`, světlý i tmavý režim: `--brand…`, `--season-line`, `--season-accent`, `--season-glow-a/b`), `.season-line`, `.season-hero`, `.season-greeting`, `.season-art`, `.season-scene` |
| `apps/web/src/components/season/` | Úvod, ikonka přání a motiv v patičce (`season-hero.tsx`: `HomeHero`, `SeasonIcon`, `SeasonScene`), sváteční loga (`logo-ornament.tsx`: `SEASON_LOGOS`, `SeasonLogo`), animace (`season-effect.tsx`, `particles.ts`), lišta náhledu |
| `apps/web/src/components/footer.tsx` | Motiv vpravo dole v patičce |
| `apps/web/src/components/admin/season.tsx`, `app/admin/motiv/` | Stránka Motiv v administraci |

Nové téma: přidat id do `SEASON_IDS` a záznam do `SEASONS`, barvy do `globals.css`, tři ilustrace
`public/img/sezona/<id>-1..3.webp` (z https://github.com/microsoft/fluentui-emoji, složka `3D`, zmenšit na 192 px),
sváteční logo `public/img/sezona/logo-<id>.webp` (bílé pozadí odstranit, výška 168 px) a záznam do `SEASON_LOGOS` v `logo-ornament.tsx`. Uložená nastavení se doplní výchozími hodnotami sama (`normalizeSeasonConfig`).

## Testy

```bash
pnpm test                                  # mj. apps/api/src/admin/seasons.spec.ts (kalendář, Velikonoce, přes Nový rok, ukládání)
node scripts/svatecni-vzhled.mjs [adresa] [složka-na-snímky]   # web + API běží lokálně po `pnpm seed`
```

Skript projde na telefonu (Pixel 7) i počítači všechna témata: barvy a kontrast tlačítek, linku pod hlavičkou, sváteční logo
(výchozí zapnutou), přání s ikonkou jen na úvodní stránce, bílý úvod s běžným nadpisem, ilustrace po stranách jen na počítači,
motiv v patičce nezakrytý tlačítkem Podpora, stejnou výšku hlavičky, žádné přetékání do strany, animaci jen v úvodu a nikdy
při „Omezit pohyb“, tmavý režim, náhled a jeho ukončení a uložení v administraci (včetně vypnutí svátečního loga). Na konci vrátí nastavení do původního stavu.
