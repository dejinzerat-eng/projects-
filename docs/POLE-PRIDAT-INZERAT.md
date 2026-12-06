# Pole „Máte něco na prodej?“ s ilustrací

Na konci úvodní stránky je karta „Máte něco na prodej? Inzerát vložíte do minuty.“ s tlačítkem **Přidat inzerát**
(a pro nepřihlášené **Registrovat**). Od 6. 12. 2026 v ní je ilustrace věcí, které se dají prodat
(auto, dům, byt, elektronika, zvířata, oblečení, hračky, nářadí…), dodaná objednatelem.

## Jak vypadá
- **Mobil (do 640 px):** obrázek nahoře přes celou šířku karty (2 : 1), pod ním nadpis, text a velká tlačítka přes celou šířku
  (nejdřív „Přidat inzerát“, pod ním „Registrovat“).
- **Tablet (640–1023 px):** obrázek nahoře, trochu nižší (5 : 2), tlačítka vedle sebe.
- **Počítač (od 1024 px):** text a tlačítka vlevo, obrázek v pravé polovině; levý okraj obrázku se jemně prolíná do bílé karty.
- Tlačítka jsou velká (`btn-lg`) a při stisku se viditelně zmáčknou (společné pravidlo z docs/MOBIL-CITELNOST.md).

## Soubory
- Obrázek: `apps/web/public/img/uvod/mate-neco-na-prodej.webp` (1200 × 600, WebP, ~105 kB).
  Prohlížeč si přes optimalizaci Vercelu (`sellPromoImg` v `apps/web/src/lib/img.ts`) stáhne jen potřebnou velikost
  (na mobilu cca 30–60 kB). Načítá se líně (až když se k poli doroluje).
- Kód: `apps/web/src/app/page.tsx`, sekce „Pole Máte něco na prodej?“.

## Výměna obrázku
Nový obrázek ideálně v poměru 2 : 1 (např. 1200 × 600), uložit jako WebP pod stejným názvem do `apps/web/public/img/uvod/`.
Důležité věci držet ve středu obrázku – na tabletu se ořízne kousek nahoře a dole, na počítači kousek po stranách.

## Test
Ručně: úvodní stránka na šířce 390, 820, 1024 a 1366 px – obrázek celý vidět, tlačítka se nepřekrývají s obrázkem,
„Přidat inzerát“ vede na /pridat, „Registrovat“ na /registrace (jen nepřihlášení).

## Text pod nadpisem
Nepřihlášení vidí „Inzerát vložíte do minuty, klidně i bez registrace.“ (vkládání bez registrace, docs/VKLADANI-BEZ-REGISTRACE.md),
přihlášení jen „Inzerát vložíte do minuty.“ Dřívější zmínka o registraci přes Google byla odstraněna: přihlášení přes Google
je v kódu hotové, ale na ostrém webu zatím nejsou zadané klíče GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET, takže nefunguje.
