# Hledání podle e-mailu a IČO

Stav od 2026-11-29.

## Hlavní vyhledávání (pro návštěvníky)
Když je celý dotaz **e-mail** nebo **IČO**, hledá se podle prodejce, ne jako běžný text:

| Zadáno | Rozpozná se jako |
|---|---|
| `jan.novak@seznam.cz`, `Jan.Novak@Seznam.cz `, `mailto:…` | e-mail (velikost písmen a mezery okolo nevadí) |
| `27082440`, `270 82 440`, `IČO: 27082440`, `IČ 27082440`, `ico 6947814` | IČO (s předponou stačí 6–8 číslic, doplní se nuly) |
| `2018`, `123456`, `iphone 15`, `@seznam.cz` | běžné textové hledání |

Výsledky:
- **IČO** – všechny aktivní inzeráty účtů s tímto IČO (IČO je veřejný údaj z rejstříku, ukazuje se i na profilu firmy)
  a k tomu inzeráty, kde je IČO napsané v textu.
- **E-mail** – inzeráty prodejce s tímto e-mailem, **jen pokud prodejce svůj e-mail u inzerátů zveřejňuje**
  (stejné pravidlo jako tlačítko „Zobrazit e-mail“: `showEmail = true`, e-mail potvrzený, účet aktivní).
  E-mail se musí zadat celý, část adresy nic nenajde. K tomu inzeráty, kde je e-mail napsaný v textu.
  Skrytý e-mail hledání nikdy neprozradí. Účty ze starého webu mají volbu nerozhodnutou (`null`), takže
  se podle e-mailu najdou, až si prodejce zobrazování e-mailu zapne (Nastavení účtu → Kontakt u inzerátů).
- Inzeráty prodejce jsou ve výsledcích první, potom inzeráty se shodou v textu. Filtry a řazení fungují jako jindy.
- Nad výsledky je vysvětlující řádek („Hledání podle IČO …“), i když nic nenajde.
- Chytré hledání (rozpoznání ceny a města) se u e-mailu a IČO nepoužije.

API: `GET /search?q=…` vrací navíc `seller: { type: 'email' | 'ico', value, sellers }` (`sellers` = počet odpovídajících účtů).

## Administrace
Uživatelé, Firemní účty a Inzeráty (moderace) hledají v e-mailu (i jen části), jméně, názvu firmy, ID účtu a IČO.
- Mezery na začátku a konci (časté při kopírování) se ořežou – dřív kvůli nim hledání nic nenašlo.
- IČO jde zadat s mezerami nebo s „IČO:“, a stačí i začátek (3+ číslice).
- V Inzerátech se teď hledá i podle IČO, jména a firmy prodejce.

## Kód a testy
- Rozpoznání dotazu: `packages/shared/src/seller-query.ts` (`parseSellerQuery`)
- Vyhledávání: `apps/api/src/search/search.service.ts` (`sellerMatch`), SQL `search-query.ts` (`sellerMatchSql`, `wordPhrase`)
- Administrace: `apps/api/src/admin/user-search.ts` (`adminUserWhere`)
- Web: `apps/web/src/components/search-view.tsx` (`SellerNote`)
- Testy: `apps/api/src/search/seller-search.spec.ts`; ověřeno i proti PostgreSQL s demo daty
  (veřejný / skrytý e-mail, část e-mailu, IČO s mezerami a předponou, IČO v textu, běžné hledání beze změny).
- Bez změny databáze (žádná migrace).
