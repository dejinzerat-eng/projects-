# Tlačítko „Zpět“

Hotovo 2. 12. 2026 na přání Kose: *„Všude kde chybí musíš dát tlačítko Zpět (decentní) … jenom kde je třeba a není.“*

## Jak vypadá

Nenápadný smaragdový text **„← Zpět“** vlevo nahoře nad nadpisem stránky (na detailu inzerátu vedle drobečkové navigace).
Bez rámečku a pozadí, takže neruší design „simple the best“. Dotyková plocha je ale velká:
**48 px na telefonu** (písmo 17 px), 44 px na počítači. Po stisku se tlačítko zmáčkne, podbarví a místo šipky se
hned točí kolečko, dokud se stránka nezmění (pravidlo „každé tlačítko musí viditelně zareagovat“).

Snímky z telefonu: `docs/obrazky/tlacitko-zpet/`.

## Jak se chová

1. **Přišel jsem z jiné stránky našeho webu** → Zpět vrátí přesně tam, odkud jsem přišel, jako tlačítko prohlížeče:
   zůstanou filtry hledání, stránkování i pozice na stránce. (Typicky: výsledky hledání → inzerát → Zpět.)
2. **Otevřel jsem stránku přímo** (z Googlu, z e-mailu, ze záložky, v nové kartě) → Zpět nevyhodí z webu,
   ale otevře logickou nadřazenou stránku (tabulka níže).
3. Ve formuláři přidání / úpravy inzerátu vrací Zpět nahoře **o krok zpět**; v prvním kroku formulář opustí
   (rozepsaný inzerát zůstane uložený v prohlížeči, resp. v konceptech).

Rozpoznání „přišel z našeho webu“: v moderních prohlížečích přes Navigation API (vidí jen záznamy historie z našeho webu),
ve starších (starší Safari / Firefox) si `BackTracker` v `app/layout.tsx` zapisuje do historie, kolikátá stránka webu to je.

## Kde tlačítko je

| Stránka | Když stránku otevřu přímo, Zpět vede na |
|---|---|
| Detail inzerátu `/kategorie/podkategorie/nazev-CISLO` (dřív `/inzerat/…`) | podkategorii inzerátu |
| Profil prodejce `/uzivatel/…` | úvodní stránku |
| Přidat inzerát `/pridat` a Upravit inzerát (nahoře, v 2.–5. kroku o krok zpět) | úvod / Moje inzeráty |
| Přihlášení, Registrace | úvodní stránku |
| Zapomenuté heslo | Přihlášení |
| Ceník, informační stránky `/stranka/…` (podmínky, kontakt, nápověda…) | úvodní stránku |
| Porovnání inzerátů | Hledat |
| Nahlásit nezákonný obsah | úvodní stránku |
| Námitka proti rozhodnutí | Moje inzeráty |
| Podpora – moje dotazy | úvodní stránku |
| Administrace: Partneři – detail a Nový partner | Partneři a XML import |
| Administrace: XML export – detail a Nový export | XML export inzerátů |
| Administrace: Nahlášená konverzace | Nahlášený obsah |

U pěti stránek administrace nahradilo dřívější drobný šedý odkaz „← …“, který byl na telefonu špatně trefitelný.

## Kde tlačítko záměrně není

Kde je navigace jasná nebo „Zpět“ už existuje: úvodní stránka, hledání, kategorie a lokality (mají drobečkovou navigaci),
firemní stránky autobazarů a realitek (drobečková navigace), Můj účet (záložky sekcí), administrace – hlavní sekce
(postranní menu), zprávy (na telefonu už šipka zpět je), detail dotazu na podporu („Moje dotazy“), okno Podpora
(řešeno zvlášť), potvrzovací stránky po akci (ověření e-mailu, odhlášení novinek – mají tlačítko na úvod).

## Pro vývojáře

- Komponenta: `apps/web/src/components/back-button.tsx` – `<BackButton fallback="/nadrazena-stranka" />`
  (volitelně `label`, `className`). Vzhled: třídy `.back-link`, `.back-link-spin` v `apps/web/src/app/globals.css`.
- `AuthShell` má volitelný `back` (kam vede Zpět); bez něj se tlačítko neukáže.
- `ListingWizard` má volitelný `intro` – obsah, který se ukáže v 1. kroku pod tlačítkem Zpět (koncepty, odkaz na přihlášení).
- Nová stránka: přidejte `<BackButton>` jen tam, kde chybí jiná cesta zpět – a doplňte řádek do tabulky výše.

## Test

```bash
# lokálně běžící web + API po `pnpm seed`
node scripts/tlacitko-zpet.mjs http://localhost:3000 [složka-na-snímky]
```

Na telefonu (Pixel 7) i počítači ověří 24 situací (celkem 48 kontrol): návrat z inzerátu na stejné výsledky hledání,
přímo otevřené stránky → nadřazená stránka, totéž v prohlížeči bez Navigation API, kroky formuláře, administraci,
kolečko po stisku, výšku dotykové plochy a že tlačítko není tam, kam nepatří. Výsledek 2. 12. 2026: **48/48 v pořádku**.
