# Úvodní stránka – dlaždice kategorií bez nadpisu

**Co:** Nad dlaždicemi kategorií na hlavní stránce už není viditelný nadpis „Kategorie“ (přání Kose, 5. 12. 2026).
Dlaždice začínají hned pod vyhledáváním, na mobilu je tak vidět zhruba o jeden řádek kategorií víc.

**Přístupnost:** Nadpis „Kategorie“ v kódu zůstává jako skrytý (`sr-only`), takže ho čtečky obrazovky dál přečtou
a sekce má správné pojmenování (`aria-labelledby="kat"`). Pro Google se nic nemění k horšímu – dlaždice jsou dál odkazy s názvy kategorií.

**Kde v kódu:**
- `apps/web/src/components/home-section.tsx` – nová volba `hideTitle` (skrytý nadpis + menší odstup shora `pt-4 sm:pt-5` místo `pt-6` + `mb-4` pod nadpisem).
- `apps/web/src/app/page.tsx` – sekce `kat` používá `hideTitle`.

**Jak vrátit:** v `page.tsx` změnit `hideTitle` zpět na `compact`.

**Jak ověřit:** otevřít https://www.dejinzerat.cz na mobilu – pod tlačítky „iPhone 15 / Byt 2+kk…“ hned následují dlaždice (Auto-moto, Reality…).

Snímky před/po: `docs/obrazky/nadpis-kategorie/`.

## Plné řady na tabletu i počítači (6. 12. 2026)

**Přání Kose:** „Na hlavní stránce dírka“ – na tabletu na šířku (3 sloupce) končila sekce nad „Nejnovější nabídky“ řadou se 2 kartami a prázdným místem.

**Příčina:** doplňování posledních řad (`fill`, PR #53) fungovalo jen u sekcí, kde byl banner. Sekce bez banneru („Doporučeno pro vás“, někdy „Doporučené nabídky“) s 8 inzeráty měla při 3 sloupcích díru (8 = 3 + 3 + 2).

**Řešení:** `ListingGrid` dorovná poslední řadu vždy, při 2 (mobil), 3 (tablet, od 768 px) i 4 (počítač, od 1280 px) sloupcích:
- přednostně doplní záložní inzeráty (`fill`) – úvodní stránka si jich načte 3 navíc v každé sekci, „Doporučeno pro vás“ také (11 místo 8),
- když záložní nestačí a je zapnuto `trim`, schová z konce tolik inzerátů, aby řada byla plná (zůstane-li aspoň jedna celá řada). Platí pro úvodní stránku a „Podobné inzeráty“ u detailu; Oblíbené a profil prodejce ukazují vše.
- Logika: `gridFit()` v `packages/shared/src/feed-banners.ts`, testy `apps/api/src/banners/banners.spec.ts` („plné řady i bez banneru“).

**Jak ověřit:** otevřít https://www.dejinzerat.cz na tabletu na šířku i na počítači – každá sekce končí plnou řadou.
