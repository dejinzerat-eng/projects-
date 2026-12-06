# Pole „Máte něco na prodej?“ s ilustrací

Na konci úvodní stránky je karta „Máte něco na prodej? Inzerát vložíte do minuty.“ s tlačítkem **Přidat inzerát**
(a pro nepřihlášené **Registrovat**). Od 6. 12. 2026 v ní je ilustrace „telefon s inzerátem“ (varianta A, vybral Kos): telefon s ukázkou inzerátu a kolem
něj dlaždice s věcmi na prodej. Ikony jsou stejné 3D ilustrace kategorií jako na webu (Microsoft Fluent Emoji, licence MIT,
`public/img/kategorie`), barvy webu (smaragdová, grafitová). Původně dodaná fotokoláž byla nahrazena.

## Jak vypadá
Obrázek je celý (nic se neořezává), se zaoblenými rohy, poloviční velikosti oproti první verzi (Kos 6. 12. 2026: „zmenši 2x“).
- **Mobil a tablet (do 1023 px):** obrázek nahoře uprostřed, polovina šířky karty (nejvýš 340 px), pod ním nadpis, text a velká tlačítka
  (na mobilu přes celou šířku, nejdřív „Přidat inzerát“, pod ním „Registrovat“).
- **Počítač (od 1024 px):** text a tlačítka vlevo, obrázek vpravo, široký 340 px.
- Tlačítka jsou velká (`btn-lg`) a při stisku se viditelně zmáčknou (společné pravidlo z docs/MOBIL-CITELNOST.md).

## Soubory
- Obrázek: `apps/web/public/img/uvod/prodej-telefon.webp` (1200 × 600, WebP, ~12 kB). Zdroj (HTML, vykreslený prohlížečem) je v `docs/obrazky/pole-pridat-inzerat/`.
  Prohlížeč si přes optimalizaci Vercelu (`sellPromoImg` v `apps/web/src/lib/img.ts`) stáhne jen potřebnou velikost
  (cca 15–40 kB). Načítá se líně (až když se k poli doroluje).
- Kód: `apps/web/src/app/page.tsx`, sekce „Pole Máte něco na prodej?“.

## Výměna obrázku
Nový obrázek ideálně v poměru 2 : 1 (např. 1200 × 600), uložit jako WebP pod stejným názvem do `apps/web/public/img/uvod/`.
Obrázek se zobrazuje celý, jen zmenšený.

## Test
Ručně: úvodní stránka na šířce 390, 820, 1024 a 1366 px – obrázek celý vidět, tlačítka se nepřekrývají s obrázkem,
„Přidat inzerát“ vede na /pridat, „Registrovat“ na /registrace (jen nepřihlášení).

## Text pod nadpisem
Nepřihlášení vidí „Inzerát vložíte do minuty, klidně i bez registrace.“ (vkládání bez registrace, docs/VKLADANI-BEZ-REGISTRACE.md),
přihlášení jen „Inzerát vložíte do minuty.“ Dřívější zmínka o registraci přes Google byla odstraněna: přihlášení přes Google
je v kódu hotové, ale na ostrém webu zatím nejsou zadané klíče GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET, takže nefunguje.
