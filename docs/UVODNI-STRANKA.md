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
