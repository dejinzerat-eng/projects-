# Google Search Console, pozice v Googlu a rychlost webu

Návod pro majitele webu DEJINZERAT.cz. Vše se dělá klikáním, bez příkazů.

## Proč

Google Search Console (dále GSC) je zdarma a jako jediná ukazuje přesně:

- na jaká slova lidé web v Googlu našli a na jakém místě (průměrná pozice),
- kolikrát se web zobrazil a kolikrát na něj někdo klikl,
- které stránky Google zaindexoval a které ne (a proč),
- chyby na mobilu, problémy s rychlostí, ruční zásahy a bezpečnostní varování.

Data se začnou sbírat až od chvíle, kdy je web v GSC ověřený, a zobrazí se se
zpožděním 2–3 dny. Proto je dobré ho ověřit co nejdřív.

## Jak web připravit (hotovo, jen pro kontrolu)

| Co | Stav (1. 12. 2026) |
|---|---|
| `https://www.dejinzerat.cz/robots.txt` | povoluje indexaci, blokuje jen admin, účet, zprávy, přihlášení apod., odkazuje na sitemapu |
| `https://www.dejinzerat.cz/sitemap.xml` | index se 3 částmi: statické stránky a kategorie (170 adres), inzeráty (195), profily (59) |
| `dejinzerat.cz` → `www.dejinzerat.cz` | přesměrování 308 |
| `dejinzerat.vercel.app` | obsah je stejný, ale každá stránka má `canonical` na www, Google tedy počítá jen www |
| Staré adresy (`/podminky`, `/uzivatel`) | přesměrují na nové stránky |
| DNS `www` | záznam A 216.198.79.1 (CNAME nahrazen) |

Sitemapa se generuje sama z databáze (`apps/web/src/app/sitemap*`), nic není
potřeba ručně aktualizovat.

## Ověření webu v GSC (cca 5 minut)

Používáme typ **Doména** – pokryje najednou `dejinzerat.cz`, `www.dejinzerat.cz`,
http i https. Ověřuje se přes DNS v Cloudflare.

1. Otevřete <https://search.google.com/search-console> a přihlaste se Google
   účtem, pod kterým má web zůstat (doporučeno `dejinzerat@gmail.com`).
2. Vlevo nahoře klikněte na výběr služby → **Přidat službu**.
3. V levém rámečku **Doména** napište `dejinzerat.cz` (bez www, bez https) →
   **Pokračovat**.
4. Google pozná, že DNS je u Cloudflare, a nabídne tlačítko
   **Začít ověřování** / **Ověřit pomocí Cloudflare**:
   - klikněte na něj, otevře se okno Cloudflare, přihlaste se a klikněte
     **Authorize / Povolit**. Cloudflare sám přidá TXT záznam a Google web ověří.
5. Pokud tlačítko Cloudflare nenabídne, použijte ruční cestu:
   1. V GSC zkopírujte text, který začíná `google-site-verification=` (tlačítko
      **Kopírovat**). Okno GSC nechte otevřené.
   2. V novém panelu otevřete <https://dash.cloudflare.com> → doména
      **dejinzerat.cz** → vlevo **DNS** → **Records** → **Add record**.
   3. Type: **TXT**, Name: **@**, Content: vložte zkopírovaný text, TTL: Auto →
      **Save**.
   4. Vraťte se do GSC a klikněte **Ověřit**. Když to hned nevyjde, zkuste to
      za 10–30 minut znovu.

TXT záznam `google-site-verification` v Cloudflare **nemažte** – je to doklad,
že web patří vám. Ostatní TXT záznamy (SPF, DKIM, DMARC) zůstávají beze změny.

## Odeslání sitemapy

1. V GSC vlevo **Indexování → Soubory Sitemap**.
2. Do pole napište `https://www.dejinzerat.cz/sitemap.xml` → **Odeslat**.
3. Stav by měl být **Úspěch**. Počet nalezených adres se do pár dní ukáže.

## Kde pak najdete pozice

- **Výkon → Výsledky vyhledávání**: zapněte nahoře dlaždici **Průměrná pozice**.
  Dole záložka **Dotazy** ukazuje slova a pozici, záložka **Stránky** jednotlivé
  stránky.
- **Indexování → Stránky**: kolik stránek je v Googlu a proč některé ne.
- **Kontrola URL** (lupa nahoře): vložte adresu nového inzerátu a klikněte
  **Požádat o indexování**, když chcete důležitou stránku dostat do Googlu rychleji.

Pozice 1–10 = první strana výsledků. U nového webu je normální, že první
týdny jsou pozice u obecných slov (např. „inzerce zdarma“) daleko a postupně
se zlepšují s počtem inzerátů, odkazů a stářím domény.

## Přidání dalšího člověka

GSC → **Nastavení → Uživatelé a oprávnění → Přidat uživatele** → e-mail,
oprávnění **Úplné** nebo **Omezené**. Vlastníkem zůstává váš účet.

## Doporučeno: Seznam

V Česku hledá velká část lidí přes Seznam. Obdoba GSC je
**Seznam Webmaster** (<https://webmaster.seznam.cz>): přihlásit se Seznam
účtem, přidat `https://www.dejinzerat.cz`, ověřit (nabízí soubor nebo meta
značku – v tom případě je potřeba drobná úprava kódu) a vložit stejnou sitemapu.

## Stav k 1. 12. 2026 (4 dny po spuštění)

Kontrola přímo v Googlu (dotazy v češtině, bez přihlášení):

- `site:dejinzerat.cz` – Google už má zaindexovaných přes 50 stránek
  (titulní strana, ceník, nápověda, kategorie, lokality, profily prodejců).
  Některé popisky jsou ještě ze starého webu, Google je postupně přepíše.
- dotaz `dejinzerat` (i „dej inzerát“) – **1. místo** titulní strana, pod ní
  další stránky webu.
- dotaz `inzerce zdarma` – zatím **ne na 1. straně** (tam jsou Sbazar, Bazoš,
  Hyperinzerce, Annonce a další). To je u 4 dny starého webu očekávané.

## Rychlost (Lighthouse = totéž měření jako Google PageSpeed)

Titulní strana, 1. 12. 2026:

| | Mobil | Počítač |
|---|---|---|
| Výkon | 97 | 99 |
| Přístupnost | 93 | 96 |
| Doporučené postupy | 100 | 100 |
| SEO | 100 | 100 |
| Největší prvek načten (LCP) | 1,7 s | 0,9 s |
| Posun rozvržení (CLS) | 0 | 0 |

Vše je v zeleném pásmu (90+). Drobnosti k vylepšení:

- obrázky inzerátů a bannerů se posílají větší, než se zobrazují (úspora cca
  0,4–0,5 MB na titulní straně),
- zelená tlačítka „Přidat inzerát“ mají těsně nedostatečný kontrast textu,
- dva odkazy s ikonou (přihlášení, „Přidat“ ve spodní liště na mobilu) nemají
  textový popis pro čtečky.

Měření si můžete kdykoliv zopakovat na <https://pagespeed.web.dev>
(vložit `https://www.dejinzerat.cz` → **Analyzovat**).
