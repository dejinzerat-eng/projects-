# Ikony kategorií (úvodní stránka)

Vzhled „Duotón“ vybral Kos 29. 11. 2026 ze tří návrhů (náhled: https://claude.ai/artifact/7eYJfMtYaiempQkrnejqMV).

- Komponenta `CategoryTile` v `apps/web/src/components/icons.tsx` – každá z 20 hlavních kategorií má dvojici barev v `HUES` (sytá `c1`, světlá `c2`).
- Vzhled je ve třídě `.cat-tile` v `apps/web/src/app/globals.css`: pastelový přechod, tenký barevný rámeček, ikona 28 px s jemnou výplní (22 %), při najetí se dlaždice zvedne s barevným stínem.
- Tmavý režim: tokeny `--cat-top`, `--cat-bottom` (síla pastelu) a `--cat-ic-mix` (ikona se posune ke světlejšímu odstínu) v `:root[data-theme='dark']`.
- Starší varianta „solid“ (barevný přechod, bílá ikona) zůstává jako náhled na `/?ikony=b`.
- Nová kategorie: doplňte její slug a dvě barvy do `HUES`, jinak dostane šedou.
