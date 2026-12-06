# Pole „Máte něco na prodej?“ s ilustrací

Na konci úvodní stránky je karta „Máte něco na prodej? Inzerát vložíte do minuty.“ s tlačítkem **Přidat inzerát**
(a pro nepřihlášené **Registrovat**). Od 6. 12. 2026 v ní je ilustrace „telefon s inzerátem“ (varianta A, vybral Kos): telefon s ukázkou inzerátu a kolem
něj dlaždice s věcmi na prodej. Ikony jsou stejné 3D ilustrace kategorií jako na webu (Microsoft Fluent Emoji, licence MIT,
`public/img/kategorie`), barvy webu (smaragdová, grafitová). Původně dodaná fotokoláž byla nahrazena.

## Jak vypadá (Kos 6. 12. 2026: „decentní pro mobil, ať se vejde do prázdného místa, pro počítače jiné“)
- **Mobil a tablet (do 1023 px):** karta zůstává jako dřív (nadpis, text, tlačítka vlevo). Do prázdného místa vpravo se vejde
  malý telefon s inzerátem (`prodej-telefon-mobil.webp`, průhledné pozadí): na mobilu 92 px vpravo dole, na tabletu 130 px
  vpravo uprostřed. Text má vpravo odsazení, aby obrázek nepřekrýval.
- **Počítač (od 1024 px):** vpravo velká ilustrace „telefon s inzerátem“ (`prodej-telefon.webp`), 460 px, od 1280 px 520 px.
- Tlačítka jsou velká (`btn-lg`) a při stisku se viditelně zmáčknou (společné pravidlo z docs/MOBIL-CITELNOST.md).

## Soubory
- Obrázky: `apps/web/public/img/uvod/prodej-telefon.webp` (počítač, 1200 × 600, ~12 kB) a `prodej-telefon-mobil.webp` (mobil/tablet, 300 × 360, ~11 kB). Na každém zařízení se stáhne jen ten jeden, který je vidět. Zdroj (HTML, vykreslený prohlížečem) je v `docs/obrazky/pole-pridat-inzerat/`.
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
