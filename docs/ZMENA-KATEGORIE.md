# Změna kategorie inzerátu (administrace)

Když někdo vloží inzerát do špatné kategorie, administrátor ho přesune jedním tlačítkem.

## Kde to najdu

1. **Administrace › Inzeráty** – u každého inzerátu (kromě smazaných) tlačítko **Změnit kategorii** vedle „Upravit“.
2. **Přímo na stránce inzerátu** – v liště **Administrace** nahoře (vidí ji jen přihlášený tým).

Tlačítko vidí role, které smějí upravovat cizí inzeráty (oprávnění `listings.edit`: moderátor, administrátor, superadministrátor).

## Jak to funguje

1. Klepněte na **Změnit kategorii**. Otevře se okno s dvěma velkými výběry: **Hlavní kategorie** a **Podkategorie**
   (předvybraná je ta, kde inzerát je teď, s poznámkou „(teď)“).
2. Po výběru jiné podkategorie okno hned ukáže:
   - odkud a kam se inzerát přesune,
   - novou adresu inzerátu,
   - **které parametry se odeberou**, protože do nové kategorie nepatří (např. „Značka (Škoda)“ při přesunu auta do Nábytku).
     Parametry, které nová kategorie zná a hodnota v ní platí, zůstanou (např. Značka mezi dvěma podkategoriemi aut).
3. **Upozornit prodejce** je zaškrtnuté – prodejce dostane upozornění v účtu (zvoneček) s odkazem na inzerát,
   s vaší nepovinnou poznámkou a se seznamem odebraných parametrů. Odškrtnutím se nepošle nic.
4. **Přesunout** – tlačítko hned ukáže „Přesouvám…“. Na stránce inzerátu se pak otevře jeho nová adresa,
   v seznamu se řádek obnoví.

## Co se stane automaticky

- **Adresa:** inzerát má v adrese kategorii (`/kategorie/podkategorie/nazev-ČÍSLO`, viz [ADRESY-INZERATU.md](ADRESY-INZERATU.md)),
  ale pozná se podle čísla. Stará adresa proto **trvale přesměruje (308)** na novou – odkazy i Google zůstanou funkční.
- **Sitemapa:** obsahuje inzerát s novou adresou nejpozději do 5 minut (obnovuje se sama).
- **Hledání:** inzerát se hned přeindexuje, ve výpisu nové kategorie je ihned.
- **Auditní log:** záznam „Změna kategorie inzerátu“ – kdo, odkud, kam, stará a nová adresa, odebrané parametry
  (i s hodnotami, kdyby bylo potřeba je vrátit), poznámka a zda byl prodejce upozorněn.

## Pro vývojáře

- API: `POST /admin/listings/:id/category` `{ categoryId, dryRun?, notify? = true, reason? }` (oprávnění `listings.edit`).
  `categoryId` musí být aktivní podkategorie s aktivním rodičem. `dryRun: true` nic neuloží a vrátí `{ from, to, oldPath, path, dropped }`.
- Převod parametrů: `moveParams()` v `packages/shared/src/params.ts` (unit testy `apps/api/src/tests/params.spec.ts`).
- Okno: `apps/web/src/components/admin/change-category.tsx` (`ChangeCategoryButton`).
- Test proti databázi: `pnpm --filter @dej/api category:e2e` (běží i v CI) – oprávnění, chybné vstupy, náhled,
  přesun se zachováním / odebráním parametrů, upozornění, audit, sitemapa.
- Bez změny databáze (žádná migrace).
