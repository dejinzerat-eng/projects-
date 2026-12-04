# Důvod u zásahů administrace (nepovinný)

Od 29. 11. 2026 administrátor **nemusí vyplňovat důvod** u žádné běžné akce v administraci.
Každá akce se dál zapisuje do **auditního logu** (kdo, kdy, co, změny) – jen pole „důvod“ je prázdné (`reason: null`).

## Co se změnilo

| Akce | Kde | Dřív | Teď |
| --- | --- | --- | --- |
| Topovat 7 dní / Zrušit topování | Administrace → Inzeráty | dialog s povinným důvodem | provede se **hned po kliknutí**, bez dialogu |
| Zvýraznit 7 dní / Zrušit zvýraznění | Administrace → Inzeráty | dialog s povinným důvodem | provede se **hned po kliknutí** |
| Posunout na začátek | Administrace → Inzeráty | dialog s povinným důvodem | provede se **hned po kliknutí** |
| Upravit cizí inzerát | Administrace → Inzeráty → Upravit | „Důvod úpravy (povinné)“ | „Poznámka pro autora (nepovinné)“ |
| Zamítnout / Smazat inzerát | Administrace → Inzeráty | povinný důvod | potvrzovací okno, důvod **nepovinný** |
| Stáhnout inzerát z nahlášení | Administrace → Nahlášení | povinný důvod | důvod **nepovinný** |
| Zablokovat / Omezit účet | Administrace → Uživatelé, Nahlášení | povinný důvod | důvod **nepovinný** |

U zamítnutí, smazání a blokace zůstalo potvrzovací okno (aby se nedalo nic smazat omylem),
jen tlačítko jde zmáčknout i s prázdným polem.

## Co uvidí uživatel, když důvod nevyplníte

- Zamítnutý inzerát: „Inzerát nesplňuje pravidla portálu.“
- Smazaný inzerát: „Inzerát byl odstraněn, protože nesplňuje pravidla portálu.“
- Omezený účet (záznam v historii omezení): „Omezeno administrátorem.“
- Upravený inzerát: upozornění „Moderátor upravil váš inzerát …“ bez poznámky.

Když důvod vyplníte, uživatel uvidí váš text (jako dřív).

U zamítnutí, smazání a stažení inzerátu lze od 4. 12. 2026 vybrat **hotový důvod ze seznamu** – viz [DUVODY-ZAMITNUTI.md](DUVODY-ZAMITNUTI.md).

## Co zůstalo povinné a proč

**Nezákonný obsah a námitky** (Administrace → Nezákonný obsah) dál vyžadují odůvodnění.
Rozhodnutí se posílá oznamovateli i autorovi a nařízení EU o digitálních službách (DSA, čl. 16, 17 a 20)
odůvodnění u těchto rozhodnutí přímo vyžaduje.

## Technicky

- Schémata vstupů jsou v `apps/api/src/admin/admin-dto.ts` (`optionalReason`, `DEFAULT_REASON`, `moderationReason`).
  Prázdný text i text jen z mezer se bere jako „bez důvodu“; maximum je 500 znaků.
- API: `POST /admin/listings/:id/promote`, `PATCH /admin/listings/:id`, `POST /admin/listings/:id/moderate`,
  `POST /admin/users/:id/status` – pole `reason` je nepovinné.
- Web: `apps/web/src/components/admin/dialog.tsx` má důvod ve výchozím stavu nepovinný;
  topování/zvýraznění/posunutí v `moderation.tsx` dialog vůbec neotevírá.
- Bez změny databáze (žádná migrace).
- Testy: `apps/api/src/admin/admin.spec.ts`, sada „důvod u zásahů administrace je nepovinný“.
