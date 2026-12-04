# Topování a zvýraznění z administrace (zapnout / vypnout)

Administrátor může u kteréhokoli inzerátu **zapnout i vypnout** topování a zvýraznění a inzerát posunout na začátek.
Nejde o placenou službu – je to ruční zásah (kompenzace, reklamace, firemní tarif, test). Zapíše se do auditního logu.

Kdo smí: role s oprávněním `listings.promote` – Hlavní administrátor, Administrátor a Správce obchodních účtů.

## Kde to najdete

### 1. Přímo na stránce inzerátu
Když jste přihlášení jako administrátor a otevřete libovolný inzerát na webu, nahoře nad fotkami je lišta **Administrace**:

- **Topování** – vypínač. Šedý = vypnuto, zelený = zapnuto (s datem „do 7. 12.“). Kliknutím přepnete.
- **Zvýraznění** – vypínač, funguje stejně.
- **Posunout** – posune inzerát na začátek výpisu (jako by byl právě vložen).
- **V administraci** – otevře tento inzerát v Administrace › Inzeráty.

Běžní uživatelé ani autor inzerátu tuto lištu nevidí.

### 2. Administrace › Inzeráty
U každého inzerátu jsou stejné vypínače **Topování**, **Zvýraznění** a tlačítko **Posunout**.

Nový řádek filtrů **Propagace** rychle najde, co je právě propagované:
- **Vše** – bez filtru,
- **Topované i zvýrazněné** – vše, co má běžící topování nebo zvýraznění,
- **Topované**, **Zvýrazněné**.

Pozor: výchozí záložka je **Čeká na schválení**. Pro zveřejněné inzeráty klikněte na **Aktivní** nebo **Vše**.
Inzerát najdete i podle názvu, ID nebo e-mailu autora v poli Hledat.

## Jak se to chová
- Zapnutí = na **7 dní** od teď. Když je už zapnuté, vypínač ho vypne; pro nových 7 dní ho vypněte a znovu zapněte.
- Vypnutí = konec hned. Inzerát zmizí ze sekce „Prémiové a zvýrazněné nabídky“ na úvodní stránce a ztratí štítek Top / zelený rámeček.
- Topování a zvýraznění jsou nezávislé – vypnutí jednoho nechá druhé běžet.
- Po skončení 7 dní se propagace vypne sama.
- Každé zapnutí, vypnutí i posunutí se zapíše do Administrace › Auditní log („Přidělení propagace“). Důvod se nevyplňuje.

## Technicky
- API: `POST /admin/listings/:id/promote` s `{ topDays: 7 }` / `{ topDays: 0 }` (vypnout), `{ highlightDays: 7 | 0 }`, `{ bump: true }`.
  Odpověď vrací nový stav `{ ok, topUntil, highlightedUntil }`.
- API: `GET /admin/listings/:id/promote` – stav propagace pro lištu na stránce inzerátu (jen `listings.promote`).
- API: `GET /admin/listings?propagace=ano|top|zvyrazneni` – filtr v seznamu (`apps/api/src/admin/listing-list.ts`).
- Web: `apps/web/src/components/admin/promote-switches.tsx` (vypínače), použité v `components/admin/moderation.tsx`
  a na stránce inzerátu (`components/listing-detail.tsx`, adresy viz docs/ADRESY-INZERATU.md).
- Bez změny databáze (žádná migrace).

## Testy
- `pnpm --filter @dej/api test` – mimo jiné filtr propagace (`listing-list.spec.ts`).
- `pnpm --filter @dej/api promote:e2e` – proti skutečné databázi (po `pnpm db:seed`): zapnutí/vypnutí topování
  i zvýraznění, filtr, sekce na úvodní stránce, posunutí, audit, oprávnění. Na konci vrátí inzerát do původního stavu.

## Chyba „Nepovolený původ požadavku“
Ochrana proti CSRF dovolí ukládat jen z vlastních adres webu. Do 30. 11. 2026 to byla jen `https://www.dejinzerat.cz`,
takže na `dejinzerat.vercel.app` (stará vývojová adresa, web tam pořád běží) nefungovala žádná změna – ani smazání.
Nově je povoleno (`apps/api/src/auth/csrf.ts` › `allowedOrigins`, test `allowed-origins.spec.ts`):
- hlavní web z `WEB_ORIGIN` i jeho podoba bez / s `www`,
- `https://dejinzerat.vercel.app` (výchozí hodnota `EXTRA_ORIGINS`; další adresy lze přidat ve Vercel › Settings › Environment Variables jako `EXTRA_ORIGINS`, čárkami oddělené),
- adresy nasazení a náhledů na Vercelu.
Cizí weby a nešifrované `http://` zůstávají zakázané.
