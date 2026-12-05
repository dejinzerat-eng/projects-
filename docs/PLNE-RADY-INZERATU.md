# Plné řady inzerátů ve výpisu (kategorie, hledání)

**Přání (Kos, 5. 12. 2026):** „Tady ještě je místo na 2 inzeráty, ale on jeden dává na 2. stránku.“

## Co se dělo
Výpis měl pevně 24 inzerátů na stránku. Mezi inzeráty jsou ale bannery (každý zabírá 2 místa),
takže stránka měla 24 + 3 × 2 = 30 míst. Na počítači se 4 sloupci to je 7 plných řad a v poslední
jen 2 karty – a 25. inzerát přitom spadl na 2. stránku.

## Jak to funguje teď
Počet inzerátů na stránku se spočítá podle nastavení „Bannery mezi inzeráty“
(Administrace › Reklamní bannery), aby počet míst v mřížce byl dělitelný 12 – tedy plné řady
na mobilu (2 sloupce) i na počítači (3 a 4 sloupce).

| Banner po N inzerátech | Inzerátů na stránku | Banner i za posledním |
|---|---|---|
| vypnuto / žádné bannery | 24 | – |
| 4 | 24 | ano |
| 6 (výchozí) | 28 | ne |
| 8 | 30 | ne |
| 10 | 30 | ano |
| 12 | 32 | ne |
| 16 | 32 | ano |
| 24 | 24 | – |

- Logika: `listPageSize()` v `packages/shared/src/feed-banners.ts`, použití `listPage()` v `apps/web/src/lib/feed-banners.ts`.
- Web posílá API parametr `limit` (API dovolí 1–48). Stejný počet se používá i pro SEO data (ItemList) a stránkování.
- Banner za posledním inzerátem se dává jen na plné stránce, kde je potřeba k doplnění řad.

## Co nejde
Poslední stránka (nebo jediná stránka) s lichým počtem inzerátů nemůže mít poslední řadu plnou
při 2 nebo 4 sloupcích – chybí prostě inzeráty. Plné jsou všechny ostatní řady.

## Test
`pnpm --filter @dej/shared build && pnpm --filter @dej/api build && node --test apps/api/dist/banners/banners.spec.js`
– test „výpis kategorie / hledání“ rozmístí karty stejně jako prohlížeč (`grid-auto-flow: row dense`)
a ověří plné řady pro všechny volby bannerů při 2, 3 i 4 sloupcích.
