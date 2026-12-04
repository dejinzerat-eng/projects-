# Statistiky pro prodejce

Hotovo 4. 12. 2026 (navazuje na nedokončený PR #3 z 25. 11., přenesený na současnou verzi webu).

Každý přihlášený prodejce vidí v **Můj účet → Statistiky** (`/muj-ucet/statistiky`), jak si vedou jeho inzeráty.
Odkaz je i v **Moje inzeráty** (tlačítko „Statistiky“ vedle „Přidat inzerát“).

![Statistiky na telefonu](obrazky/statistiky/mobil-1.jpg)

## Co stránka ukazuje

- **Období**: 7, 30 nebo 90 dní (štítky nahoře; po klepnutí se hned ukáže kolečko, než se čísla načtou).
- **Čtyři dlaždice** za zvolené období:
  - *Zobrazení inzerátů* (a pod tím celkem za celou dobu),
  - *Zobrazení kontaktu* – kolikrát si někdo zobrazil telefon a e-mail (rozepsáno zvlášť),
  - *Uložení do oblíbených*,
  - *Noví zájemci ve zprávách* – kolik lidí k inzerátu napsalo poprvé.
- **Graf zobrazení**: za 7 a 30 dní po dnech, za 90 dní po týdnech (90 tenkých sloupců by na telefonu nešlo trefit
  prstem). Klepnutím na sloupec se pod grafem ukážou čísla toho dne / týdne; vybraný sloupec ztmavne.
- **Podle inzerátů**: všechny inzeráty prodejce (kromě smazaných), seřazené podle zobrazení v období. U každého
  zobrazení, kontakt, uložení a zájemci; za lomítkem celkem za celou dobu inzerátu. Klepnutím se otevře inzerát.
- Prodejce bez inzerátů uvidí tlačítko „Vložit první inzerát“.

| Klepnutí na sloupec | 90 dní po týdnech | Počítač |
|---|---|---|
| ![](obrazky/statistiky/mobil-graf-klepnuti.jpg) | ![](obrazky/statistiky/mobil-90.jpg) | ![](obrazky/statistiky/pocitac.jpg) |

## Co se počítá a co ne

| Událost | Počítá se | Nepočítá se |
|---|---|---|
| Zobrazení inzerátu | návštěvník nebo přihlášený uživatel, **jednou za hodinu** (stejné pravidlo jako dosavadní celkový počet zobrazení) | vlastník inzerátu, členové týmu (moderátor, podpora, admin) |
| Zobrazení telefonu / e-mailu | přihlášený zájemce, **jednou za den** u daného inzerátu | vlastník, tým, opakované klepnutí |
| Uložení do oblíbených | den, kdy ho někdo uložil (z existující tabulky oblíbených) | uložení vlastního inzerátu |
| Nový zájemce | první zpráva kupce k inzerátu (z existujících konverzací) | zprávy z profilu bez inzerátu |

Dny se počítají podle **českého času** (půlnoc v Praze, ne UTC).

Zobrazení a kontakty se denně evidují až od nasazení této funkce. Dřívější zobrazení jsou jen v celkovém součtu
(„celkem …“); stránka to pod přehledem napíše („Denní statistiky evidujeme od …“). Uložení a zájemci se počítají
z existujících dat, takže jsou vidět i zpětně.

## Technicky

- Tabulka `ListingStatDay` (inzerát + den → `views`, `phoneReveals`, `emailReveals`). Migrace
  `20261125221500_listing_stats` (z PR #3, beze změny) a `20261204120000_listing_stats_email` (přidá sloupec
  `emailReveals`). **Jen přidávají**, nic nemažou ani nepřepisují; druhá jde bezpečně pustit i opakovaně.
- Zápis: `apps/api/src/stats/seller-stats.ts` → `recordListingStat()`, jeden atomický příkaz
  (`INSERT … ON CONFLICT DO UPDATE`), chyba statistik nikdy nerozbije zobrazení inzerátu (jen se zapíše do logu).
  Volá se z `ListingsService.detail()`, `revealPhone()` a `revealEmail()` (`apps/api/src/listings/listings.service.ts`).
- Přehled: `GET /me/stats?dny=7|30|90` (`apps/api/src/stats/stats.controller.ts`), jen přihlášený, jen vlastní
  inzeráty (max. 200 nejnovějších). Výpočet je čistá funkce `buildSellerStats()`.
- Stránka: `apps/web/src/app/muj-ucet/statistiky/page.tsx`, graf `apps/web/src/components/stats-chart.tsx`.
- Smazání inzerátu natrvalo (Administrace) smaže i jeho denní statistiky (cizí klíč s `ON DELETE CASCADE`).
- Ukázková data: `pnpm seed` v **úplně nové** (vývojové) databázi doplní 30 dní ukázkových statistik.
  Na ostrém webu se nic ukázkového nevytváří.

## Testy

- `pnpm --filter @dej/api test` – výpočet (pražský den, přelom měsíce/roku, období, součty po dnech a inzerátech).
- `pnpm --filter @dej/api seller-stats:e2e` (spouští ho i GitHub kontrola) – proti skutečné databázi a Redisu:
  401 bez přihlášení; nový inzerát má nuly; návštěva kupce se počítá jednou, host zvlášť; vlastník a moderátor se
  nepočítají; telefon a e-mail jednou za den, vlastník ne; uložení a nový zájemce; období 7/90, neplatné = 30;
  starší den mimo období; jiný prodejce vidí jen své; smazaný inzerát se neukazuje; smazání natrvalo smaže statistiky.
