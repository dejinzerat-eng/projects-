# Pracovní nabídky a Google (strukturovaná data JobPosting)

## Co se stalo (7. 12. 2026)
Google Search Console poslal e-mail „Ve službě dejinzerat.cz byly zjištěny problémy typu Strukturovaná data Pracovní nabídky“ (6 položek):

- **Kritické:** *Neplatný typ objektu v poli hiringOrganization* – web posílal u inzerátů soukromých osob zaměstnavatele jako `Person`. Google u pracovních nabídek přijímá jen firmu (`Organization`).
- **Nekritické:** chybí `employmentType`, `streetAddress`, `postalCode`, `addressRegion`, `baseSalary`.

## Jak to funguje teď
Soubor `apps/web/src/lib/jsonld.ts`, funkce `jobPosting()` a `jobAddress()`.

| Inzerát v Práce a brigády | Co dostane Google |
|---|---|
| Firma (účet firmy s vyplněným názvem firmy) | `JobPosting` se zaměstnavatelem `Organization` = název firmy |
| Soukromá osoba, nebo firma bez názvu firmy | **žádný** `JobPosting`, jen drobečková navigace. Inzerát se dál normálně indexuje a hledá, jen se neukáže v boxu „Práce“ ve vyhledávání Google |
| Hledám práci | beze změny (`Service`) |

Vyplňujeme jen skutečné údaje z inzerátu, nic nevymýšlíme:

- `addressRegion` – název kraje podle kódu kraje inzerátu (např. JHC → Jihočeský kraj), `addressCountry` CZ/SK podle kraje.
- `addressLocality` – obec; když je v obci napsaný jen kraj (staré importované inzeráty), obec vynecháme.
- `postalCode` – jen když inzerát má PSČ.
- `streetAddress` – inzeráty ulici nemají, proto se neposílá (Google to bere jen jako doporučení).
- `employmentType` – z políčka „Typ úvazku“ (Plný úvazek → FULL_TIME, Částečný úvazek / DPP/DPČ → PART_TIME, Brigáda → TEMPORARY, IČO → CONTRACTOR). Když není vyplněno, pole chybí.
- `baseSalary` – z políčka mzda nebo z ceny inzerátu, jen když je větší než 0. Částky pod 1 000 jako hodinová mzda, jinak měsíční.

Nekritická upozornění se proto mohou u některých firemních inzerátů dál objevovat (chybí ulice, úvazek nebo mzda) – nebrání zobrazení v Googlu.

## Test
`pnpm --filter @dej/api jobposting:e2e` – 6 kontrol (soukromá osoba bez JobPosting, firma s platným JobPosting, adresa z kraje, SK, Hledám práci beze změny).

## Po nasazení
V Search Console: Vylepšení → Pracovní nabídky → otevřít chybu „Neplatný typ objektu v poli hiringOrganization“ → **Ověřit opravu**. Google pak stránky projde znovu (obvykle několik dní až 2 týdny).
