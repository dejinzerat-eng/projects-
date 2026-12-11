# Zvýrazněné nadpisy inzerátů

Zadání (Kos, 5. 12. 2026): „nadpis inzerátů na hlavní stránce zvýraznit“.

## Co se změnilo
Nadpis na kartě inzerátu (`apps/web/src/components/listing-card.tsx`, `<h3>`):

| | Dříve | Nyní |
|---|---|---|
| Velikost | 14,5 px | 15,5 px na mobilu, 16 px od šířky 640 px |
| Tloušťka | běžná (400) | polotučná (600) |
| Barva | šedá `ink-2` | tmavá grafitová `ink` |
| Najetí myší | beze změny | smaragdová `brand-ink` |

Cena nad nadpisem zůstává tučná (700), takže pořadí důležitosti je cena → nadpis → místo/datum.
Nadpis má dál nejvýš 2 řádky (`line-clamp-2`).

## Kde se to projeví
Karta je společná pro celý web: hlavní stránka, kategorie, hledání, oblíbené, profil prodejce,
porovnání a doporučené inzeráty. Všude vypadá stejně.

## Ověření
Snímky před/po (mobil 390 px a počítač 1280 px) v projektových souborech `dejinzerat/nadpisy-inzeratu/`.
Funguje i v tmavém režimu (barvy jsou proměnné `--ink` / `--brand-ink`).
