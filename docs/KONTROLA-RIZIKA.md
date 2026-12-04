# Kontrola rizika při vložení inzerátu

Každý inzerát se při odeslání automaticky zkontroluje (zakázané zboží, znaky podvodu, kopie cizího textu nebo
fotky, podezřele nízká cena, nadpis velkými písmeny…). Výsledkem je **riziko 0–100**. Podle něj uživatel
**hned po kliknutí na Zveřejnit** uvidí, co se s inzerátem stalo:

| Riziko | Co se stane | Co uživatel uvidí |
|---|---|---|
| **0** | inzerát se zveřejní hned | „Inzerát je zveřejněný!“ |
| **1–50** | inzerát jde ke schválení moderátorovi (Administrace › Inzeráty › Ke schválení) | velká obrazovka „Váš inzerát byl odeslán k moderaci ke schválení“ a **Riziko: N ze 100** |
| **nad 50** | inzerát se **nezveřejní a ani neuloží**, formulář zůstane vyplněný | červená hláška „Podle pravidel portálu jde o podezřelý obsah, proto inzerát nezveřejníme. Upravte prosím text inzerátu. Pokud jde o omyl, napište nám přes Podporu.“ |

Když je v Administraci zapnutá **předběžná moderace všech inzerátů**, jde ke schválení i inzerát s rizikem 0
(uživatel místo čísla uvidí „Všechny nové inzeráty teď před zveřejněním kontroluje moderátor“).

![Ke schválení s číslem rizika](obrazky/kontrola-rizika/1-ke-schvaleni.jpg)
![Podezřelý obsah se nezveřejní](obrazky/kontrola-rizika/2-podezrely.jpg)
![Bez registrace: po potvrzení e-mailu](obrazky/kontrola-rizika/3-bez-registrace-potvrzeni.jpg)

## Kde to platí

- **Nový inzerát** přihlášeného uživatele (i když se přihlásí až ve formuláři).
- **Úprava inzerátu**: podezřelá úprava (nad 50) se neuloží a zveřejněná verze zůstane, jak byla. Když úprava riziko
  **zvýší** (např. z 0 na 10), inzerát jde znovu ke schválení. Riziko, které už moderátor jednou schválil, se při
  další úpravě (např. změně ceny) znovu neschvaluje.
- **Koncept** jde uložit i s podezřelým textem (není veřejný); kontrola proběhne až při zveřejnění.
- **Vkládání bez registrace**: podezřelý obsah se odmítne hned při odeslání formuláře – nezaloží se účet ani se
  nepošle e-mail. U rizika 1–50 se na obrazovce „Zkontrolujte svůj e-mail“ ukáže, že po potvrzení půjde inzerát ke
  schválení, a po kliknutí na odkaz z e-mailu se ukáže „Váš inzerát byl odeslán k moderaci ke schválení“ s číslem rizika.
- Importy (XML od partnerů, starý web) se řídí dál svým pravidlem (ke schválení od rizika 50).

## Jak se riziko počítá (příklady)

| Co v inzerátu je | Riziko |
|---|---|
| zbraně, drogy, padělané doklady, sexuální služby | 80 (a účet se automaticky omezí) |
| padělky značek, léky na předpis, kradené zboží, rizikové půjčky | 60 |
| znaky podvodu (Western Union, kurýr po zaplacení, „pište jen na WhatsApp“…) | 50 |
| text nebo fotka z inzerátu jiného uživatele | +50 za každé |
| podezřele nízká cena (pod 30 % obvyklé ceny ve **stejné podkategorii**, jen když je v ní aspoň 8 aktivních inzerátů) | +30 |
| víc než 2 odkazy | +20 |
| nadpis velkými písmeny, opakované znaky | +10 |

Cena se dřív při malém počtu inzerátů v podkategorii srovnávala s celou hlavní kategorií. Tam se ale míchají
nesrovnatelné věci (auta s příslušenstvím, bazény se zahradní technikou), takže např. vysokotlaká myčka za 5 000 Kč
dostala +30 jako „podezřele levná“. Od 4. 12. 2026 se srovnává jen s podkategorií.

Pravidla jsou v `apps/api/src/listings/moderation.ts`, hranice v `apps/api/src/listings/lifecycle.ts`
(`BLOCK_ABOVE_SCORE = 50`, `nextStatus`, `isBlockedRisk`).

**Pozor:** číslo rizika ukazujeme na přání provozovatele. Kdo zkouší obejít kontrolu, podle čísla pozná, jak blízko
hranice je. Pokud by se to zneužívalo, stačí v `listing-wizard.tsx` a `guest-confirm.tsx` řádek „Riziko: N ze 100“
skrýt – pravidla moderace se tím nezmění.

## Technicky

- API vrací u `POST /listings`, `PATCH /listings/:id`, `POST /listings/guest` a `POST /listings/guest/confirm` pole
  `risk` (číslo). Odmítnutí je chyba 400 s `code: "RISKY_CONTENT"`.
- Web: `components/listing-wizard.tsx` (obrazovka `ReviewSent`, červená hláška se na telefonu sama posune do
  zorného pole), `components/guest-confirm.tsx`.
- Žádná změna databáze.

## Test

- `pnpm --filter @dej/api test` – pravidla (`lifecycle.spec.ts`).
- `pnpm --filter @dej/api risk:e2e` – celý průběh proti databázi: 0 → zveřejněno, 10 a 50 → ke schválení s číslem,
  60 → odmítnuto bez uložení, koncept, úpravy, bez registrace (11 kontrol). Běží i v GitHub kontrole.
