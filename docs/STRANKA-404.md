# Česká stránka 404 „Stránka nenalezena“

Opraveno 2. 12. 2026. Na ostrém webu se u neexistujících adres (např. `/neexistuje-xyz`) místo naší stránky
ukazovala holá anglická stránka Next.js **„404 This page could not be found“** bez loga, menu a patičky.
Lokálně přitom vše fungovalo – rozdíl byl jen na Vercelu.

## Jak vypadá

Pro **každou** neexistující adresu – překlep v adrese, smazaný / prodaný inzerát, neznámá kategorie,
podkategorie, uživatel nebo informační stránka – se ukáže:

- hlavička webu (logo, vyhledávání, menu) a patička, na telefonu i spodní lišta,
- velké smaragdové **404**, nadpis **„Stránka nenalezena“** a vysvětlení
  („Inzerát mohl být prodán nebo smazán, případně je v adrese překlep.“),
- tlačítka **„Zpět na úvod“** a **„Hledat inzeráty“** (běžná velká tlačítka webu s reakcí na stisk),
- titulek panelu prohlížeče **„Stránka nenalezena | DEJINZERAT.cz“**.

Server dál vrací **HTTP 404** a stránka má `noindex`, takže ji Google neindexuje.

Snímky: `docs/obrazky/stranka-404/telefon.jpg`, `docs/obrazky/stranka-404/pocitac.jpg`.

## Proč to dřív nefungovalo

Web používá dva „routery“ Next.js: stránky jsou v `apps/web/src/app` (App Router), ale API běží na Vercelu
přes `apps/web/src/pages/api/[...path].ts` (Pages Router). Kvůli složce `src/pages` Next.js při buildu vyrobí
i starou výchozí stránku **`/404`** z Pages Routeru (anglickou, bez našeho layoutu).

Vercel pak adresy, které neodpovídají žádné stránce, posílá přednostně na tuto statickou `/404`
(v odpovědi je hlavička `x-matched-path: /404`) a naši `app/not-found.tsx` vůbec nespustí.
Lokální `next start` se chová jinak (použije App Router), proto se chyba projevila jen na ostrém webu.

Inzeráty, kategorie a další stránky s proměnnou adresou fungovaly i předtím – ty volají `notFound()`
a česká stránka se ukázala. Jen v prohlížeči měly v titulku výchozí název webu místo „Stránka nenalezena“.

## Jak je to opravené

| Soubor | Co dělá |
|---|---|
| `apps/web/src/app/[...nenalezeno]/page.tsx` | „Zachytávací“ stránka pro **všechny** adresy, které nemají vlastní stránku. Jen zavolá `notFound()`, takže se vykreslí `app/not-found.tsx` s celým layoutem a HTTP 404. Vercel tak už nikdy nesáhne po anglické `/404`. Konkrétní stránky (`/inzerat/…`, `/kategorie/…`, `/api/…`, `/robots.txt`, obrázky ve `public/` …) mají vždy přednost, tahle se použije až úplně nakonec. Má i `metadata` s titulkem, jinak by ho prohlížeč po načtení přepsal výchozím. |
| `apps/web/src/app/not-found.tsx` | Vzhled stránky 404 (nadpis, text, tlačítka) a `metadata.title = 'Stránka nenalezena'`. |

Bez změn v databázi. Přesměrování starých adres (`next.config.ts › redirects`) a přepisy `/uploads/…` a `/xml/…`
se vyhodnocují dřív než zachytávací stránka, takže fungují beze změny.

**Pozor při dalším vývoji:** pokud někdy přibude nová stránka, má přednost před zachytávací stránkou automaticky –
nic není potřeba upravovat. Zachytávací stránku nemazat, dokud existuje složka `src/pages`.

## Test

```
node scripts/stranka-404.mjs https://www.dejinzerat.cz
```

(nebo `http://localhost:3000` s lokálně běžícím webem a API po `pnpm seed`). Skript ověří HTTP 404 a že nejde
o anglickou stránku pro neexistující adresu, inzerát, kategorii, podkategorii, uživatele a stránku; že existující
stránky vracejí 200; a v prohlížeči na počítači i telefonu český nadpis, logo, patičku, tlačítko „Zpět na úvod“
(a že vede na úvod), titulek panelu a `noindex`.
