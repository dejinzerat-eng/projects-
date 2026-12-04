# XML export inzerátů

Feed s inzeráty z DEJINZERAT.cz ke stažení: pro partnery (autobazar, realitka, jiný portál), srovnávače zboží
(Heureka, Zboží.cz) nebo Google Nákupy a katalog Meta (Facebook, Instagram). Každý export má vlastní adresu,
formát a výběr kategorií a krajů. Feed se obnovuje sám (nejpozději po 15 minutách), nic se negeneruje ručně.

Opačný směr (nabídky partnerů k nám) popisuje [XML-IMPORT-PARTNERU.md](XML-IMPORT-PARTNERU.md).

Kód: `apps/api/src/feeds/export-xml.ts` (převod a formáty), `export.service.ts` (výběr inzerátů),
`export.controller.ts` (veřejná adresa a administrace), administrace `apps/web/src/app/admin/xml-export`.

## Jak založit export (administrace)

1. **Administrace › XML export inzerátů › Nový export** (role Správce obchodních účtů, Administrátor, Hlavní administrátor).
2. Vyplňte **název** (jen pro vás, např. „Google Nákupy – auta“) a vyberte **formát** (viz níže).
3. **Co se exportuje:**
   - **Kategorie**: zaškrtnutím hlavní kategorie se vezmou všechny její podkategorie, nebo otevřete kategorii a vyberte jen některé podkategorie. Nic nevybráno = všechny.
   - **Kraje**: kliknutím vyberete kraje. Nic nevybráno = celá ČR i SR.
   - **Jen inzeráty s fotkou** (výchozí zapnuto), **Jen inzeráty firem**, **Zahrnout nabídky partnerů z XML importu** (výchozí vypnuto).
   - **Nejvýše inzerátů**: berou se nejnovější (výchozí 5 000, nejvýše 20 000).
4. **Načíst náhled** ukáže, kolik inzerátů feed bude mít, prvních 10 a ukázku XML. Nic se neukládá.
5. **Založit export** → v detailu je **adresa feedu** s tlačítky **Kopírovat** a **Otevřít**. Tuto adresu pošlete partnerovi
   nebo ji vložte do Google Merchant Center / Heureky / Zboží.cz.

V detailu exportu vidíte, kolikrát byl feed stažen a kdy naposledy. Dál můžete:

- **Uložit nastavení**: změny se ve feedu projeví nejpozději do 15 minut.
- Vypnout **Feed zapnutý**: adresa pak nic nevrací, nastavení zůstane.
- **Vygenerovat novou adresu**, když chcete někomu přístup odebrat. Stará adresa přestane fungovat (nejpozději do 15 minut).
- **Smazat export**.

## Formáty

| Formát | Pro koho | Poznámka |
|---|---|---|
| **DEJINZERAT XML** | partneři, jiné portály, vlastní zpracování | Všechny údaje: místo, PSČ, kraj, typ nabídky, stav, parametry. Stejný formát, jaký doporučujeme partnerům pro import, takže ho náš import i jiné weby rovnou přečtou. |
| **Google Nákupy / Merchant Center** (RSS 2.0, pole `g:`) | Google Nákupy, katalog Meta, většina srovnávačů a reklamních systémů | Inzeráty bez ceny se vynechají (Google cenu vyžaduje). Stav `new` / `used`, parametry jako `g:product_detail`. |
| **Heureka / Zboží.cz** (`SHOP` › `SHOPITEM`) | Heureka.cz, Zboží.cz, české srovnávače | Inzeráty bez ceny se vynechají. Použité věci jako `ITEM_TYPE` `bazaar`, parametry jako `PARAM`. |

Ukázka položky ve formátu DEJINZERAT XML:

```xml
<inzeraty vygenerovano="2026-11-30T08:00:00.000Z" pocet="1" zdroj="https://dejinzerat.cz">
  <inzerat>
    <id>cm1a2b3c4d</id>
    <nazev>Škoda Octavia Combi 2.0 TDI</nazev>
    <popis>Servisní knížka, 1. majitel…</popis>
    <cena>289000</cena>                <!-- prázdné = dohodou -->
    <mena>CZK</mena>
    <kategorie>Auto-moto › Osobní automobily</kategorie>
    <typ_nabidky>prodej</typ_nabidky>  <!-- prodej / pronájem / koupím / výměna / daruji / služby / za odvoz -->
    <stav>použité</stav>
    <mesto>Brno</mesto>
    <psc>60200</psc>
    <kraj>Jihomoravský kraj</kraj>
    <url>https://www.dejinzerat.cz/auto-moto/osobni-automobily/skoda-octavia-combi-10234</url>
    <foto>https://…/1.jpg</foto>
    <parametr nazev="Značka">Škoda</parametr>
    <parametr nazev="Najeto" jednotka="km">125000</parametr>
    <prodejce typ="firma">Autobazar Novák s.r.o.</prodejce>
    <zverejneno>2026-11-20T10:00:00.000Z</zverejneno>
    <aktualizovano>2026-11-21T10:00:00.000Z</aktualizovano>
  </inzerat>
</inzeraty>
```

## Co feed obsahuje a co ne

- Jen **zveřejněné a platné** inzeráty (ne čekající na schválení, rezervované, prodané, vypršelé ani zamítnuté), v aktivních kategoriích a od aktivních účtů.
- Název, popis, cena, kategorie, místo, kraj, stav, parametry kategorie (značka, rok výroby, dispozice…), až 10 fotek a **odkaz na inzerát u nás**. Zájemci tak přicházejí na náš web.
- **Žádné kontakty**: e-mail ani telefon se nikdy neexportují. U firem je název firmy, u soukromých osob jen „soukromá osoba“ bez jména
  (na webu jméno vidět je, ale předání třetím stranám je další zpracování osobních údajů).
- Nabídky partnerů z XML importu se ve výchozím stavu neexportují: partneři souhlasili se zveřejněním u nás, ne dál.
  Zapněte je, jen pokud to s partnery máte domluvené.

## Technické podrobnosti

- Adresa: `https://<web>/xml/<klíč>.xml` (web ji předá API `/api/export/<klíč>.xml`). Klíč (24 znaků) je zároveň přístupové heslo.
- Odpověď se ukládá do cache Vercelu na 15 minut (`s-maxage=900`), opakovaná stažení proto nezatěžují databázi a v počítadle stažení se neobjeví.
- Feed se zapisuje průběžně po 500 inzerátech, takže zvládne i desítky tisíc položek. Kódování UTF-8, neplatné znaky XML se odstraní.
- Vyhledávače feed neindexují (`X-Robots-Tag: noindex`).

## Testy

- `apps/api/src/feeds/export.spec.ts`: převod inzerátu, escapování, kraj, fotky s absolutní adresou, soukromá osoba bez jména,
  inzeráty bez ceny. U všech tří formátů kontroluje, že **náš vlastní import feed přečte zpět** se stejným názvem, cenou,
  fotkami, odkazem, kategorií a parametry.
- `pnpm --filter @dej/api exports:e2e`: celý průběh nad databází (náhled, založení, stažení všech formátů, filtry kategorií,
  krajů, firem a počtu, žádné kontakty, vypršelé inzeráty, vypnutí, nová adresa, smazání). Navíc „kruh“: import partnerských
  feedů načte exportovaný feed se stejnými inzeráty a kategoriemi. Běží i v GitHub kontrole.
