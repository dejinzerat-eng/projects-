# Hromadné akce s inzeráty v administraci

Od 5. 12. 2026 jde v **Administrace → Inzeráty** (i v přehledu inzerátů jednoho uživatele) **zaškrtnout víc inzerátů najednou**
a všechny je jedním kliknutím **schválit / obnovit, zamítnout, smazat nebo smazat natrvalo**.

## Jak na to (klikání)

1. U každého inzerátu je nahoře zaškrtávátko **Vybrat**. Klepněte na ně – inzerát dostane zelený rámeček a nápis „Vybráno“.
2. Nad seznamem je **Vybrat vše na stránce (N)** – zaškrtne všechny inzeráty, které právě vidíte. Druhým klepnutím výběr zrušíte.
3. Jakmile je něco vybrané, dole se objeví lišta **Vybráno N inzerátů** s tlačítky:
   - **Schválit (N)** – zveřejní čekající / zamítnuté; když jsou vybrané jen smazané, tlačítko se jmenuje **Obnovit**,
   - **Zamítnout (N)**,
   - **Smazat (N)**,
   - **Smazat natrvalo (N)** – jen když jsou vybrané smazané nebo zamítnuté inzeráty,
   - **Zrušit výběr**.
   Číslo v závorce říká, u kolika vybraných inzerátů akce jde provést (např. už smazaný inzerát nejde znovu smazat – přeskočí se).
4. U **Zamítnout** a **Smazat** se otevře stejné okno se seznamem **hotových důvodů** jako u jednoho inzerátu
   ([DUVODY-ZAMITNUTI.md](DUVODY-ZAMITNUTI.md)). Vybraný důvod (nebo vlastní text) dostanou **všichni** autoři vybraných inzerátů.
   Když nevyberete nic, dostanou obecný text.
5. Po potvrzení tlačítko v liště hned ukáže točící se kolečko „Pracuji…“, potom hláška např. „Zamítnuto: 5 inzerátů“ a výběr se zruší.
   Kdyby některý inzerát nešel zpracovat (např. trvalé smazání při otevřené námitce autora), objeví se červená hláška s důvodem
   a tento inzerát zůstane zaškrtnutý; ostatní se zpracují.

Najednou jde zpracovat nejvýše **100 inzerátů**.

## Co se děje s každým inzerátem

Úplně totéž jako po kliknutí na tlačítko u jednoho inzerátu: změna stavu, upozornění autorovi (s důvodem),
záznam v auditním logu (pro každý inzerát zvlášť), aktualizace vyhledávání. Trvalé smazání smaže i fotky
a je zablokované, dokud u inzerátu běží námitka ([SMAZAT-NATRVALO.md](SMAZAT-NATRVALO.md)).

## Kdo to vidí

Jen role s oprávněním `listings.moderate` (moderátor, administrátor, superadministrátor). Ostatní zaškrtávátka nevidí
a API jim vrátí 403.

## Technicky

- API: `POST /admin/listings/bulk` `{ ids: string[] (1–100), action: 'approve' | 'reject' | 'delete' | 'purge', reason? }`
  → `{ ok, done, failed: [{ id, error }] }`. Schéma `BulkModerateDto` v `apps/api/src/admin/admin-dto.ts`;
  zpracování v `admin.controller.ts` (`moderateOne` / `purgeOne` – stejný kód jako jednotlivá tlačítka). Žádná migrace.
- Web: `apps/web/src/components/admin/moderation.tsx` (zaškrtávátka, „Vybrat vše“, spodní lišta `role="region"` „Hromadné akce“).
- Testy:
  - `pnpm --filter @dej/api bulk:e2e` (i v CI) – oprávnění, limity, zamítnutí s jedním důvodem, upozornění, audit, smazání,
    obnovení, trvalé smazání s jedním zablokovaným inzerátem.
  - `node scripts/hromadne-akce.mjs [http://localhost:3000] [složka-na-snímky]` – na lokálním webu po `pnpm seed` (mění data!)
    na telefonu zaškrtne a hromadně zamítne / smaže inzeráty a ověří výsledek.
