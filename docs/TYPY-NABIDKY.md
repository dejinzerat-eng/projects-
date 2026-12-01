# Typy nabídky: Služby a Za odvoz

Při vkládání inzerátu (krok „Co nabízíte“ › **Typ nabídky**) jsou kromě Prodám, Koupím, Vyměním, Daruji a Pronajmu
ještě dva typy:

| Typ | Kód v databázi | Cena | Stav zboží | Co se ukáže místo ceny |
|---|---|---|---|---|
| **Služby** | `SERVICE` | ano, nepovinná (např. za hodinu), nebo „Cena dohodou“ | ne (služba žádný stav nemá) | cena / „Dohodou“ |
| **Za odvoz** | `PICKUP` | ne, je to zdarma | ano (často „Poškozené – na díly“) | **Za odvoz** |

Pod výběrem typu se ukáže krátká nápověda, co typ znamená.

![Výběr typu Za odvoz](obrazky/typy-nabidky/1-pridat-za-odvoz.jpg)
![Výběr typu Služby](obrazky/typy-nabidky/2-pridat-sluzby.jpg)

## Jak se chovají

- **Za odvoz** je zdarma jako „Daruji“: zadaná cena se neuloží (ani když se typ změní při úpravě inzerátu). Rozdíl je
  v tom, že zájemce si věc musí sám odvézt nebo odnést – na kartě inzerátu se proto místo ceny píše „Za odvoz“.
- **Služby** mají pole „Cena služby“ s nápovědou (za hodinu / za zakázku, jednotku napsat do popisu) a nenabízí se u nich
  doporučená cena podle podobných inzerátů ani hlídání podezřele nízké ceny (ceny služeb se se zbožím nedají srovnat).
  Stav (nové / použité) se u služby neukládá. Služba může být v jakékoli kategorii (např. stěhování v kategorii Nábytek).
- Tlačítko **Navrhnout popis** dává u obou typů vlastní kostru textu (u služby „Co přesně dělám, zkušenosti…“, u odvozu
  „rozměry / patro / výtah, kdy lze vyzvednout“).

![Cena u služby](obrazky/typy-nabidky/3-cena-sluzby.jpg)

## Kde všude se typ projeví

- **Karta inzerátu:** u typů Koupím, Vyměním, Pronajmu a Služby je pod názvem zelený štítek s typem (u „Prodám“ nic,
  u „Daruji“ a „Za odvoz“ to říká už cena).
- **Detail inzerátu:** řádek „Typ nabídky“ v Parametrech – nově i v kategoriích, které jiné parametry nemají.
- **Hledání › Filtry › Typ nabídky:** přibyla tlačítka Služby a Za odvoz (adresa `?typ=SERVICE` / `?typ=PICKUP`).
- **Chytré hledání:** dotaz „skříň za odvoz Brno“ sám zapne filtr Za odvoz (dřív to zapínalo „Daruji“);
  „sedačka zdarma“ dál zapíná Daruji.
- **Google (strukturovaná data):** Za odvoz = nabídka za 0 Kč jako dar; Služby = typ `Service`.
- **XML export** (`/admin/xml-export`): `<typ_nabidky>služby</typ_nabidky>` a `<typ_nabidky>za odvoz</typ_nabidky>`.
- **XML import partnerů:** pole typu nabídky s hodnotou „služby“ nebo „za odvoz“ se načte jako Služby / Za odvoz
  (jen z výslovného pole typu, ne z textu inzerátu – slovo „služby“ v popisu auta nic neznamená).

![Filtr Typ nabídky](obrazky/typy-nabidky/4-filtr-typ.jpg)
![Detail inzerátu Za odvoz](obrazky/typy-nabidky/5-detail-za-odvoz.jpg)

## Databáze

Migrace `20261201230000_offer_types_service_pickup` jen **přidává** dvě hodnoty do výčtu `OfferType`
(`ALTER TYPE … ADD VALUE IF NOT EXISTS`). Existující inzeráty se nemění. Vrácení zpět není potřeba – nepoužitá hodnota
ničemu nevadí.

## Testy

- `pnpm --filter @dej/api test` – jednotkové testy (chytré hledání „za odvoz“, import/export XML pro oba typy).
- `pnpm --filter @dej/api offer-types:e2e` – proti skutečné databázi (po `pnpm seed`): vložení obou typů přes API,
  zahození ceny u Za odvoz, služba bez stavu, filtr `?typ=`, chytré hledání, změna typu při úpravě, odmítnutí
  neznámého typu, Daruji beze změny. Na konci po sobě uklidí.

Kód: `packages/shared/src/categories.ts` (`OFFER_TYPES`, `isFreeOffer`, `freeOfferPrice`, `offerHasCondition`),
`apps/web/src/components/listing-wizard.tsx`, `apps/web/src/lib/format.ts`, `apps/api/src/listings/listings.service.ts`.
