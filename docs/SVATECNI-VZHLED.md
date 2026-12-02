# Sváteční vzhled webu

Web umí na svátky a sezóny přepnout do svátečního vzhledu: **Vánoce, Silvestr a Nový rok, Valentýn, Velikonoce, Léto a Halloween**.
Sváteční vzhled je decentní, prémiová vrstva nad běžným designem („simple the best“). První návrh s kreslenými proužky
a čepicemi Kos 2. 12. 2026 označil za „moc amatérský“, proto je hlavním prvkem sváteční pás na úvodní stránce:

| Co se mění | Jak |
|---|---|
| Sváteční pás (jen úvodní stránka) | Úvod s hledáním dostane jemný barevný přechod se světlem (Vánoce tmavě zelená se zlatou, Silvestr půlnoční modrá, Halloween temně fialová; Valentýn, Velikonoce a Léto světlé pastelové, v tmavém režimu tmavé) a 3D ilustrace ve stylu ikon kategorií. Pole hledání zůstává bílé a výrazné. |
| Přání | Krátký text ve skleněném štítku nad nadpisem „Co hledáte?“. Prázdné = bez přání. |
| Animace | Sníh, konfety, srdíčka nebo listí – výchozí jen uvnitř svátečního pásu. |
| Linka pod hlavičkou | Tenká (3 px) barevná linka místo spodního okraje hlavičky, na všech stránkách. |
| Barva tlačítek a odkazů | Každé téma má vlastní odstín místo smaragdové (i pro tmavý režim). Bílé písmo na tlačítku má kontrast aspoň jako běžný vzhled. |
| Ozdoba u loga (volitelná, výchozí vypnutá) | Mikulášská čepice, párty čepička, srdíčka, zaječí uši, slaměný klobouk, čarodějnický klobouk. Písmena loga se nemění. |

**3D ilustrace** (`apps/web/public/img/sezona/<téma>-1..3.webp`, 192 × 192 px, ~8 kB): Microsoft Fluent Emoji, licence MIT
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

## Jak to zapnout (Administrace › Vzhled webu)

1. V administraci klikněte vlevo na **Vzhled webu** (vidí ji role s oprávněním „Texty a informační stránky“).
2. Nahoře je vidět, co se teď na webu zobrazuje a co je další v kalendáři.
3. **Kdy se sváteční vzhled zapne**:
   - **Vypnuto** – web vypadá jako vždy (výchozí stav).
   - **Automaticky podle kalendáře** – každé téma se samo zapne a vypne ve svém období.
   - **Ručně jedno téma** – zvolené téma platí, dokud ho nevypnete.
4. **Kde je animace**: nikde / ve svátečním pásu na úvodní stránce (doporučeno) / přes celou obrazovku na celém webu.
5. U každého tématu: malý náhled, zaškrtávátka „Zapínat automaticky podle kalendáře“ a „Ozdoba u loga“, období **Od – Do**
   (den a měsíc, např. `1. 12.` – `26. 12.`), druh animace a text přání.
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
- Ilustrace jsou malé WebP obrázky (3 × ~8 kB), stahují se jen při zapnutém tématu a jen na úvodní stránce. Lehce se vznášejí; při „Omezit pohyb“ stojí.
- Bez svátečního tématu se na stránce nic navíc nenačítá ani nevykresluje.

## Technicky

| Kde | Co |
|---|---|
| `packages/shared/src/seasons.ts` | Seznam témat (`SEASONS`), výchozí nastavení, výpočet Velikonoc, výběr tématu podle data (`activeSeason`) |
| `apps/api/src/admin/settings.service.ts` | Klíč `seasonTheme` v tabulce `Setting` (bez migrace), validace `SeasonConfigSchema` |
| `apps/api/src/admin/admin-content.controller.ts` | `GET/PUT /admin/season` (oprávnění `pages.edit`, auditní log `season.update`), veřejné `GET /settings/season` |
| `apps/web/src/lib/season.ts` | Načtení nastavení (cache 60 s) + cookie náhledu `dej_vzhled` → aktivní téma |
| `apps/web/src/app/layout.tsx` | `<html data-season="…">`, hlavička s ozdobou, animace, lišta náhledu |
| `apps/web/src/app/globals.css` | Barvy témat a pásu (`:root[data-season='…']`, světlý i tmavý režim), `.season-line`, `.season-hero`, `.season-greeting`, `.season-art` |
| `apps/web/src/components/season/` | Sváteční pás a ilustrace (`season-hero.tsx`), ozdoby loga, animace (`season-effect.tsx`, `particles.ts`), lišta náhledu |
| `apps/web/src/components/admin/season.tsx`, `app/admin/vzhled/` | Stránka Vzhled webu v administraci |

Nové téma: přidat id do `SEASON_IDS` a záznam do `SEASONS`, barvy a pás do `globals.css`, tři ilustrace
`public/img/sezona/<id>-1..3.webp` (z https://github.com/microsoft/fluentui-emoji, složka `3D`, zmenšit na 192 px),
případně ozdobu do `logo-ornament.tsx` a id do `DARK_HERO` v `season-hero.tsx`, má-li pás tmavý. Uložená nastavení se doplní výchozími hodnotami sama (`normalizeSeasonConfig`).

## Testy

```bash
pnpm test                                  # mj. apps/api/src/admin/seasons.spec.ts (kalendář, Velikonoce, přes Nový rok, ukládání)
node scripts/svatecni-vzhled.mjs [adresa] [složka-na-snímky]   # web + API běží lokálně po `pnpm seed`
```

Skript projde na telefonu (Pixel 7) i počítači všechna témata: barvy a kontrast tlačítek, linku pod hlavičkou, sváteční pás
s načtenými ilustracemi a přání jen na úvodní stránce, ozdobu loga jen po zapnutí, stejnou výšku hlavičky, žádné přetékání do strany,
animaci jen v pásu a nikdy při „Omezit pohyb“, tmavý režim, náhled a jeho ukončení a uložení v administraci. Na konci vrátí nastavení do původního stavu.
