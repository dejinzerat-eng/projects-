# Karty kategorií s 3D ilustracemi (úvodní stránka)

Vzhled vybral Kos 29. 11. 2026 (návrh „B: 3D karty“ z náhledu https://claude.ai/artifact/DtyjiAkjSSq2DVxfcVFZjw; dřívější návrhy s čárovými ikonami odmítl).

## Jak to funguje
- Úvodní stránka (`apps/web/src/app/page.tsx`, sekce „Kategorie“): každá hlavní kategorie je bílá karta s 3D obrázkem vlevo a názvem vpravo. Mřížka: 2 sloupce na mobilu, 3 na tabletu, 5 na počítači.
- Komponenta `CategoryArt` (`apps/web/src/components/icons.tsx`) vybere obrázek podle pole `icon` kategorie (např. `car`, `house`) a podbarví ho pastelem podle barev v `HUES` (klíč = slug kategorie).
- Obrázky: `apps/web/public/img/kategorie/<icon>.webp`, 128 × 128 px (~5 kB každý).
- Vzhled: třídy `.cat-card` a `.cat-art` v `apps/web/src/app/globals.css`; síla pastelu je token `--cat-tint` (16 % světlý, 22 % tmavý režim). Při najetí myší se karta zvedne a obrázek se lehce zvětší a natočí.
- Průvodce vložením inzerátu dál používá jednoduché čárové ikony (`CategoryIcon`).

## Nová kategorie nebo jiný obrázek
1. Obrázek vyberte na https://github.com/microsoft/fluentui-emoji (složka `assets/<název>/3D/…_3d.png`).
2. Zmenšete na 128 × 128 px, uložte jako WebP do `public/img/kategorie/<icon>.webp` a název ikony přidejte do `MAP` v `icons.tsx`.
3. Barvu podkladu doplňte do `HUES` pod slug kategorie (jinak bude šedá). Neznámá ikona dostane obrázek „Ostatní“ (`shapes`).

## Licence
Ilustrace Microsoft Fluent Emoji, licence MIT (smí se používat i komerčně), text licence v `apps/web/public/img/kategorie/LICENSE.txt`.
