# Inzeráty uživatele v administraci

Admin si u každého uživatele jedním klepnutím zobrazí **všechny jeho inzeráty** – i ty, které na webu nejsou vidět.

## Jak to použít (návod na klikání)

1. Otevřete **Administrace › Uživatelé**.
2. Najděte uživatele (hledání podle e-mailu, jména, firmy nebo IČO).
3. Klepněte na zelené tlačítko **Inzeráty (N)** – číslo je počet všech jeho inzerátů.
4. Otevře se stránka **Inzeráty uživatele**:
   - nahoře karta uživatele: jméno, e-mail, telefon, město, firma a IČO, registrace, poslední aktivita, počet inzerátů;
   - pod ní stavy s počty: **Vše**, Aktivní, Čeká na schválení, Koncept, Rezervováno, Prodáno, Vypršelo, Zamítnuto, Smazáno (zobrazí se jen stavy, ve kterých něco je);
   - pak inzeráty od nejnovějších s fotkami (klepnutím se zvětší), popisem, cenou, důvodem zamítnutí a stejnými akcemi jako v seznamu Inzeráty: **Schválit, Zamítnout, Upravit, Smazat, Topování, Zvýraznění, Posunout**;
   - políčko **Hledat v inzerátech uživatele…** hledá jen v jeho inzerátech.
5. Klepnutím na název se inzerát otevře na webu v nové kartě. Tým vidí i neveřejné inzeráty (koncept, čeká na schválení, zamítnutý). Smazaný inzerát už na webu otevřít nejde, proto u něj název není odkaz – fotky a text jsou vidět přímo v administraci.
6. Zpět: **Zpět na účet** (vrátí se na kartu uživatele), **Veřejný profil** (jak ho vidí návštěvníci), **Všechny inzeráty webu** (zruší filtr uživatele).

Další cesty na stejnou stránku:

- **Detail** u uživatele: pod seznamem posledních inzerátů tlačítko **Zobrazit všechny s fotkami**.
- **Administrace › Inzeráty**: u každého inzerátu odkaz **všechny jeho inzeráty**.

Každé tlačítko a odkaz při stisknutí hned zareaguje (zmáčkne se), a dokud se stránka načítá, točí se u něj kolečko.

| Uživatelé – tlačítko Inzeráty (N) | Inzeráty uživatele | Inzerát s akcemi | Jen zamítnuté |
|---|---|---|---|
| ![](obrazky/inzeraty-uzivatele/1-uzivatele.jpg) | ![](obrazky/inzeraty-uzivatele/2-inzeraty-uzivatele.jpg) | ![](obrazky/inzeraty-uzivatele/2a-inzeraty-uzivatele-dal.jpg) | ![](obrazky/inzeraty-uzivatele/3-jen-zamitnute.jpg) |

## Co tu záměrně není: soukromé zprávy

Obsah soukromých zpráv mezi uživateli se v administraci nezobrazuje (stejně jako na stránce Zprávy, viz [PREHLED-DLAZDICE.md](PREHLED-DLAZDICE.md)). Číst se dají jen konverzace, které někdo **nahlásil** (Administrace › Nahlášení). Důvod: ochrana osobních údajů (GDPR) a listovní tajemství – čtení cizích zpráv bez důvodu by bylo nutné popsat v zásadách ochrany osobních údajů a mít k němu oprávněný důvod.

## Technicky

- API: `GET /admin/listings?uzivatel=<ID účtu>&status=ALL|DRAFT|…` (oprávnění `listings.read`). S `uzivatel` se řadí od nejnovějších a odpověď obsahuje `owner` = údaje účtu + `counts` (počty podle stavů) + `total`. Neexistující nebo nesmyslné ID vrátí prázdný seznam a `owner: null` (nikdy ne cizí inzeráty).
- Logika filtru: `apps/api/src/admin/listing-list.ts` (`uzivatel`), hlavička: `listingOwner()` v `apps/api/src/admin/admin.controller.ts`.
- Web: `apps/web/src/app/admin/inzeraty/page.tsx` (bez `status` v adrese je u uživatele výchozí „Vše“), `components/admin/moderation.tsx` (stavy s počty, hledání jen u uživatele), `components/admin/users.tsx` (tlačítko Inzeráty (N)), `components/admin/link-pending.tsx` (kolečko při načítání).
- Bez změny databáze (žádná migrace).

## Testy

- `pnpm --filter @dej/api test` – jednotkové testy filtru (`listing-list.spec.ts`).
- `pnpm --filter @dej/api user-listings:e2e` – proti skutečné databázi po `pnpm seed`: jen inzeráty daného uživatele, všechny stavy včetně konceptu / zamítnutého / smazaného, pořadí, počty v hlavičce, filtr stavu, hledání, neexistující účet, tým otevře zamítnutý inzerát, běžný uživatel dostane 403 a nepřihlášený 401. Na konci vrátí stavy inzerátů.
