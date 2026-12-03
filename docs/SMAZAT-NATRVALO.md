# Smazání inzerátu natrvalo (Administrace › Inzeráty)

## Co bylo špatně (2026-12-03)

V Administraci › Inzeráty se u inzerátu ve stavu **Smazáno** (např. spam s půjčkami) ukazovala tlačítka
Schválit / Zamítnout / Upravit, ale žádné „Smazat“ – inzerát už byl smazaný, jen „měkce“ (zůstal v databázi,
aby šel obnovit při námitce autora). V záložce **Vše** přitom smazané inzeráty s vysokým rizikem visely úplně nahoře,
takže to vypadalo, že smazat nejdou. „Upravit“ u smazaného navíc končilo chybou.

## Jak to funguje teď

| Kde | Co uvidíte |
| --- | --- |
| Záložka **Vše** | všechny inzeráty **kromě smazaných** |
| Nová záložka **Smazané** | jen smazané inzeráty |
| Inzeráty jednoho uživatele (Uživatelé › Inzeráty) | „Vše“ dál ukazuje i smazané – je to přehled všeho, co kdy vložil |
| Dlaždice „Nové inzeráty“ v Přehledu | počítá bez smazaných (stejně jako seznam, kam vede) |

U **smazaného** inzerátu jsou jen dvě tlačítka:

- **Obnovit** – inzerát se znovu zveřejní (stejné jako dřív „Schválit“).
- **Smazat natrvalo** – po potvrzení inzerát zmizí úplně.

U **zamítnutého** inzerátu přibylo také **Smazat natrvalo** (vedle Schválit / Upravit / Smazat).
U ostatních stavů (čeká, aktivní…) natrvalo smazat nejde – nejdřív se použije obyčejné **Smazat**.

Každé tlačítko hned po stisknutí ukáže točící se kolečko („Mažu natrvalo…“, „Obnovuji…“) a ostatní tlačítka
u toho inzerátu se zablokují, aby nešlo kliknout dvakrát.

![Smazaný inzerát: Obnovit a Smazat natrvalo](obrazky/smazat-natrvalo/1-smazany-inzerat.jpg)
![Potvrzení](obrazky/smazat-natrvalo/2-potvrzeni.jpg)
![Po stisknutí](obrazky/smazat-natrvalo/3-mazu-natrvalo.jpg)
![Hotovo](obrazky/smazat-natrvalo/4-hotovo.jpg)

## Návod (mobil i počítač)

1. Administrace › **Inzeráty** › záložka **Smazané** (nebo najděte inzerát hledáním a přepněte na Smazané).
2. U inzerátu klepněte na **Smazat natrvalo**.
3. Poznámku můžete nechat prázdnou (uloží se jen do auditního logu) a klepněte na **Smazat natrvalo**.
4. Objeví se „Smazáno natrvalo“ a inzerát ze seznamu zmizí.

## Co se smaže a co zůstane

- **Smaže se:** inzerát, jeho fotky (záznamy i soubory v úložišti), uložení do oblíbených.
- **Soubor fotky zůstane**, když ho používá ještě jiný inzerát (nic se nerozbije).
- **Zůstanou:** konverzace a zprávy lidí s autorem – jen už bez odkazu na inzerát (mohou sloužit jako důkaz u podvodu).
- **Auditní log:** záznam `listing.purge` – kdo, kdy, název inzerátu, autor, stav, riziko, počet fotek a konverzací, poznámka.
- Autor **nedostane** další upozornění (dostal ho už při smazání / zamítnutí).
- Vrátit to **nejde**.

## Pojistky

- Trvale smazat jde jen inzerát ve stavu Smazáno nebo Zamítnuto (jinak chyba „Nejdřív ho smažte tlačítkem Smazat“).
- Když proti rozhodnutí běží **námitka autora** (DSA čl. 20, Administrace › Nezákonný obsah › Námitky),
  smazat natrvalo nejde, dokud ji nevyřídíte – při kladném vyřízení se inzerát musí dát obnovit.
- Oprávnění `listings.moderate` (moderátor, administrátor, hlavní administrátor). Ostatní dostanou 403.
- Žádná změna databázové struktury (bez migrace).

## Technicky

- API: `DELETE /admin/listings/:id` (tělo nepovinné `{ reason }`) v `apps/api/src/admin/admin.controller.ts`,
  pravidla `apps/api/src/admin/purge.ts`, „Vše“ bez smazaných v `apps/api/src/admin/listing-list.ts`.
- Web: `apps/web/src/components/admin/moderation.tsx` (záložka Smazané, tlačítka s kolečkem, potvrzovací okno).
- Testy: `pnpm --filter @dej/api test` (purge.spec, listing-list.spec) a celý průběh proti databázi
  `pnpm --filter @dej/api purge:e2e` (běží i v CI).
