# Čitelnost na mobilu a odezva tlačítek

Hotovo 1. 12. 2026 na základě fotky z Androidu (Chrome, stránka Nastavení účtu): drobné písmo a ikony, a hlavně
**nešlo poznat, že jsem tlačítko zmáčknul** – kvůli tomu se třeba „Poslat ověřovací e-mail“ mačkalo víckrát
a odkaz v e-mailu pak hlásil „vypršel“.

## 1. Větší písmo a ovládací prvky na telefonu

Platí jen na úzkých obrazovkách (do 639 px, tj. telefony). Počítač a tablet vypadají stejně jako dřív.
Vše je v `apps/web/src/app/globals.css`, část „Čitelnost na mobilu“ – nic se nemusí měnit v jednotlivých stránkách.

| Co | Dřív | Teď na telefonu |
|---|---|---|
| Běžný drobný text (`text-sm`) – popisky, nápovědy, karty | 14 px | **16 px** |
| Nejmenší text (`text-xs`) – poznámky pod poli, datumy | 12 px | **14 px** |
| Základní text (`text-base`) | 16 px | 17 px |
| Pevné velikosti 10–15 px (štítky, karty inzerátů, spodní lišta) | 10–15 px | o 2 px větší (12–16 px) |
| Pole formulářů | 44 px vysoká, písmo 15 px | **48 px, písmo 16 px** (iPhone už při psaní nepřibližuje stránku) |
| Tlačítka | 44 px (malá 36 px) | **48 px (malá 44 px)**, písmo 16 px, ikony 20 px |
| Štítky filtrů (chip) | 32 px | 40 px |
| Zaškrtávátka a přepínače | 16–20 px | **22 px** |
| Spodní lišta (Domů, Oblíbené, …) | ikony 22 px, text 11 px | ikony 24 px, text 13 px |
| Hlášky dole („Uloženo“, chyby) | malé, 3,5 s | větší písmo s ikonou ✓ / ✗, 4,5 s (chyby 6 s) |

Velikosti se mění přes proměnné Tailwindu (`--text-sm`, `--text-xs`, …), takže stačí upravit jedno místo.

### Pozor: fotka od Kose ukazovala „počítačové“ rozložení

Na fotce byla pole „Současné heslo“ a „Nové heslo“ vedle sebe – tak se zobrazují jen na obrazovkách širších než
640 px. Na běžném telefonu jsou pod sebou. Telefon tedy stránku zobrazoval zmenšenou (oddálenou). Obvyklé příčiny
v Chrome na Androidu:

1. **⋮ (tři tečky vpravo nahoře) → „Verze pro počítač“** – musí být **vypnuto** (bez zaškrtnutí).
2. **⋮ → Nastavení → Usnadnění přístupu → Přiblížení / Velikost textu** – nastavit na 100 % nebo víc.
3. Nastavení Androidu → Displej → Velikost zobrazení / Velikost písma – menší hodnoty zmenší i web.

Web sám tohle nastavení telefonu přebít nemůže (značku `viewport` má správně: `width=device-width, initial-scale=1`).

## 2. Odezva tlačítek na celém webu

Tři stupně, vše automaticky pro **každé** tlačítko a odkaz (i administrace, průvodce vložením inzerátu, zprávy):

1. **Stisknutí** – v okamžiku dotyku se tlačítko viditelně zmáčkne (zmenší na 95 %) a ztmavne; odkazy na chvíli
   zesvětlí. Navíc se na Androidu vrátil zelený záblesk při dotyku (Tailwind ho ve výchozím stavu vypíná).
   (`globals.css`: `.btn:active`, `:where(button…):active`, `-webkit-tap-highlight-color`)
2. **Pracuji** – když tlačítko posílá něco na server, ukáže se točící kolečko a tlačítko **nejde znovu zmáčknout**,
   dokud server neodpoví (min. 0,35 s, aby bylo kolečko vidět). Druhé kliknutí se zahodí.
3. **Hotovo** – po úspěchu se na 1,6 s objeví fajfka ✓ a dole hláška (např. „Ověřovací e-mail odeslán“).
   Při chybě fajfka není a hláška je červená.

Kroky 2 a 3 dělá `apps/web/src/components/press-feedback.tsx` (vložená v `app/layout.tsx`): pamatuje si naposledy
stisknuté tlačítko a každý požadavek na `/api/…`, který začne do 1,5 s po stisku, k němu přiřadí. Jednotlivé
komponenty se proto upravovat nemusí a nová tlačítka to umí sama. Atributy: `data-busy` (+ `aria-busy`) a `data-done`.

### Kontrola každého tlačítka

`node scripts/tlacitka-audit.mjs` (lokálně běžící web a API po `pnpm seed`, Playwright) projde na telefonu Pixel 7
stránky jako host, přihlášený prodejce i administrátor, u **každého** viditelného tlačítka, odkazu a zaškrtávátka
podrží prst a změří, jestli se vzhled hned změnil. Výsledný seznam je v [TLACITKA-KONTROLA.md](TLACITKA-KONTROLA.md).

## 3. „Poslat ověřovací e-mail“ – starší odkazy platí dál

Dřív každé odeslání zneplatnilo všechny předchozí odkazy. Kdo klikl třikrát, měl ve schránce tři e-maily a fungoval
jen ten poslední – první otevřený hlásil „Odkaz je neplatný nebo vypršel“. Navíc se tím rušily i odkazy pro
potvrzení inzerátu vloženého bez registrace.

Teď (`apps/api/src/auth/auth.service.ts`, `auth.controller.ts`):

- **Všechny poslané odkazy platí** 48 hodin, kterýkoli z nich e-mail ověří.
- Odkaz otevřený po ověření (nebo podruhé) ukáže „Váš e-mail už je ověřený“, ne chybu.
- Nejvýš **5 ověřovacích e-mailů za hodinu**; pak srozumitelná hláška „Zkontrolujte schránku i složku Spam“.
- Ověřenému účtu se už další ověřovací e-mail neposílá.
- V Nastavení účtu se po odeslání tlačítko změní na „Odesláno – znovu za 60 s“ a pod ním se ukáže, kam e-mail
  odešel, že starší odkazy platí dál a ať se podívá i do Spamu.

Test: `pnpm --filter @dej/api verify-email:e2e` (spouští ho i GitHub kontrola): registrace → 5 e-mailů → nejstarší
odkaz ověří → další hlásí „už ověřeno“ → 6. e-mail zamítnut → neplatný odkaz je chyba → ověřený účet nic nedostane.

## Snímky před / po (telefon Pixel 7)

| Nastavení účtu | Úvodní stránka |
|---|---|
| ![](obrazky/mobil/pred-po-nastaveni.png) | ![](obrazky/mobil/pred-po-home.png) |
| **Přihlášení** | **Tlačítko: odesílám → odesláno** |
| ![](obrazky/mobil/pred-po-prihlaseni.png) | ![](obrazky/mobil/tlacitko-odesilam-odeslano.png) |
