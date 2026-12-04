# Hotové důvody při zamítnutí a smazání inzerátu

Od 4. 12. 2026 okno **Zamítnout inzerát** a **Smazat inzerát** v administraci nabízí **seznam hotových důvodů**.
Stačí jeden vybrat – jeho text se hned vloží do pole „Důvod pro autora“. Text jde ještě upravit nebo doplnit.
Pořád jde také napsat **vlastní text**, nebo důvod nevyplnit vůbec.

## Kde to je

| Místo | Tlačítko |
| --- | --- |
| Administrace → Inzeráty | **Zamítnout**, **Smazat** |
| Administrace → Uživatelé → Inzeráty (N) | **Zamítnout**, **Smazat** |
| Administrace → Nahlášení | **Stáhnout inzerát** |

## Jak to funguje (klikání)

1. Klikněte na **Zamítnout** (nebo **Smazat**).
2. V okně otevřete pole **Vyberte důvod** a klepněte na důvod (na Androidu se otevře velký seznam přes celou obrazovku).
3. Pod ním se objeví text, který dostane autor. Můžete ho upravit.
4. Chcete-li psát úplně sami, vyberte poslední položku **✏️ Vlastní text…** – pole se vyprázdní a kurzor skočí do něj.
5. Potvrďte tlačítkem **Zamítnout** / **Smazat**. Tlačítko u inzerátu hned ukáže točící se kolečko („Zamítám…“, „Mažu…“) a pak hlášku „Zamítnuto“ / „Smazáno“.

- **Nic nevyberete a pole necháte prázdné** → autor dostane obecný text jako dřív
  („Inzerát nesplňuje pravidla portálu.“ / „Inzerát byl odstraněn, protože nesplňuje pravidla portálu.“) – viz [ADMIN-DUVODY.md](ADMIN-DUVODY.md).
- **Vyberete jiný důvod** → text v poli se nahradí textem nového důvodu.
- Text (vybraný i vlastní) dostane autor v upozornění v Můj účet a uloží se k inzerátu, stejně jako dřív.

## Předvybraný důvod

Okno samo předvybere vhodný důvod, když:
- inzerát označila **automatická kontrola** (např. „Možný zakázaný obsah“ → Zakázané zboží nebo služba, „Podezřele nízká cena“ → Zavádějící nebo nereálná cena, „Mnoho odkazů“ → Kontakt nebo odkazy, „Fotka z inzerátu jiného uživatele“ → Cizí fotky nebo texty),
- u **Stáhnout inzerát** v Nahlášení podle důvodu nahlášení (např. „Duplicitní inzerát“, „Špatná kategorie“, „Podvod nebo podezřelý prodejce“).

Předvýběr jde vždy změnit.

## Seznam důvodů

| Důvod v nabídce | Co uvidí autor |
| --- | --- |
| Spam nebo reklama | Inzerát je spam nebo slouží jen jako reklama (např. na jiný web, e-shop nebo službu). |
| Duplicitní inzerát | Stejný inzerát už na portálu máte. Jeden inzerát = jedna nabídka – stejný inzerát nevkládejte opakovaně ani do více kategorií. |
| Špatná kategorie | Inzerát je ve špatné kategorii. Vložte ho prosím znovu do kategorie, která odpovídá nabízené věci nebo službě. |
| Zakázané zboží nebo služba | Nabízené zboží nebo služba patří mezi zakázané podle Pravidel inzerování (např. zbraně a střelivo, drogy, léky na předpis, padělky, doklady). |
| Zavádějící nebo nereálná cena | Cena je zavádějící nebo nereálná. Uveďte prosím skutečnou cenu, nebo „dohodou“ – cena 1 Kč jako lákadlo není povolena. |
| Chybějící nebo nevhodné fotky | Fotky chybí, nezobrazují nabízenou věc nebo jsou nevhodné. Přidejte prosím vlastní fotky skutečné věci. |
| Kontakt nebo odkazy v textu či na fotkách | V textu nebo na fotkách jsou kontaktní údaje, odkazy nebo reklama na jiné servery. Kontakt patří jen do určených polí inzerátu. |
| Nepravdivý nebo nedostatečný popis | Název nebo popis neodpovídá nabízené věci, je nesrozumitelný nebo příliš stručný. Popište prosím pravdivě, co nabízíte. |
| Více nabídek v jednom inzerátu | Jeden inzerát smí nabízet jen jednu věc nebo službu. Další věci prosím vložte jako samostatné inzeráty. |
| Urážlivý, vulgární nebo diskriminační obsah | Inzerát obsahuje urážlivý, vulgární, diskriminační nebo jinak nevhodný obsah. |
| Podezření na podvod | Inzerát vykazuje znaky podvodu (např. požadavek platby předem nebo nereálně výhodná nabídka). |
| Cizí fotky nebo texty (autorská práva) | Inzerát používá cizí fotky nebo texty bez svolení autora, což porušuje autorská práva. |
| Erotika nebo obsah pro dospělé | Erotické služby, eskort a obsah pro dospělé nejsou na portálu povoleny. |
| Zvířata v rozporu s pravidly | Inzerát zvířat porušuje pravidla (např. zvířata z množíren, mladší 8 týdnů nebo chráněné druhy bez dokladů). |
| Nevhodná nabídka práce nebo výdělku | Nabídka práce neuvádí skutečného zaměstnavatele, vyžaduje poplatek od uchazeče nebo slibuje rychlé zbohatnutí (pyramidové hry). |
| Porušení zákona (kradené věci apod.) | Inzerát porušuje právní předpisy (např. kradené věci nebo věci, k nimž nemáte vlastnické právo). |
| Firma bez názvu a IČO v profilu | Nabízíte zboží nebo služby v rámci podnikání, ale v profilu chybí název firmy a IČO. Doplňte je prosím v nastavení účtu a inzerát vložte znovu. |
| Testovací nebo prázdný inzerát | Inzerát vypadá jako testovací nebo nemá skutečný obsah. |
| Neaktuální inzerát (prodáno, skončilo) – *jen u smazání* | Inzerát už není aktuální – věc je prodaná nebo nabídka skončila. |
| Na žádost autora – *jen u smazání* | Inzerát byl odstraněn na vaši žádost. |

Texty vycházejí z [Pravidel inzerování](/stranka/pravidla-inzerovani).

## Jak přidat nebo změnit důvod

Seznam je v souboru `packages/shared/src/moderation-reasons.ts` (`MODERATION_REASONS`). Každý důvod má
`id` (neměnit), `label` (název v nabídce), `text` (pro autora, max. 500 znaků) a případně `only: 'delete'`.
Předvýběr podle automatické kontroly a nahlášení je v `REASON_HINTS` ve stejném souboru.

## Technicky

- Web: `apps/web/src/components/admin/dialog.tsx` – `useReasonDialog().ask({ presets, initialPreset, … })` ukáže nad polem výběr
  (nativní `<select>`, na mobilu 48 px vysoký, písmo 16 px). Použito v `moderation.tsx` (Zamítnout/Smazat) a `reports.tsx` (Stáhnout inzerát).
- API ani databáze se nemění – posílá se jen text v poli `reason` jako dřív (`POST /admin/listings/:id/moderate`). Žádná migrace.
- Testy:
  - `apps/api/src/admin/moderation-reasons.spec.ts` (v `pnpm test`): unikátní id, délka textů, projdou API beze změny,
    důvody „jen pro smazání“, předvýběr, a že každá značka v `REASON_HINTS` doslova existuje ve zdrojácích.
  - `node scripts/duvody-zamitnuti.mjs [http://localhost:3000] [složka-na-snímky]` – na lokálně běžícím webu po `pnpm seed`
    (mění data!) na telefonu Pixel 7 skutečně zamítne/smaže inzeráty s hotovým důvodem, vlastním textem i bez důvodu,
    stáhne nahlášený inzerát s předvybraným důvodem a ověří, že autor dostal v upozornění správný text.
