# Přidat autobazar / Přidat realitní kancelář

Autobazary a realitní kanceláře se na DEJINZERAT.cz přihlásí samy: vyplní krátký formulář s odkazem na svůj XML feed,
správce přihlášku schválí a nabídky se začnou automaticky načítat (import popisuje [XML-IMPORT-PARTNERU.md](XML-IMPORT-PARTNERU.md)).
Každá firma má pak svůj profil se všemi nabídkami a je ve veřejném seznamu firem.

Kód: `apps/api/src/feeds/partner-apply.ts` (pravidla, e-maily), `partner-applications.controller.ts` (API),
`packages/shared/src/partners.ts` (typy firem, adresy stránek), web `apps/web/src/components/partner-pages.tsx`,
`partner-apply-form.tsx`, administrace `components/admin/partner-applications.tsx`.

## Kde to návštěvník najde

| Místo | Co tam je |
|---|---|
| Kategorie **Auto-moto** (i podkategorie a stránky měst) | tlačítko **Přidat autobazar** vedle „Hlídat nové inzeráty“ a pod výpisem pruh „Jste autobazar? …“ s odkazem na seznam autobazarů |
| Kategorie **Reality** | totéž: **Přidat realitní kancelář** |
| Patička › Portál | odkazy Přidat autobazar, Přidat realitní kancelář |
| `/pridat-autobazar`, `/pridat-realitni-kancelar` | výhody, „Jak to probíhá“ a přihláška |
| `/autobazary`, `/realitni-kancelare` | veřejný seznam firem (název, město, počet nabídek, web) → profil firmy |
| `/uzivatel/<id>` | profil firmy: štítek Autobazar / Realitní kancelář, web firmy, tlačítko **Zobrazit telefon**, **všechny** aktivní nabídky (po 60, tlačítko „Zobrazit další“) |

Všechny čtyři nové stránky jsou v sitemapě.

## Zaváděcí akce: prvních 10 firem na 1 rok zdarma

- **Auto-moto:** „Prvních 10 autobazarů na 1 rok zdarma“. **Reality:** „Prvních 10 realitních kanceláří – prémiový účet na 1 rok zdarma“.
- Zobrazuje se jako zelený pruh v kategorii (pod nadpisem, i v podkategoriích), na kartě pod výpisem a nahoře na stránce přihlášky,
  vždy s počtem volných míst („zbývají 3 místa“). Každý typ firmy má svých 10 míst.
- Místo se obsadí **při schválení** přihlášky: v okně „Schválit…“ je zaškrtnuté „Zařadit do akce“ (dokud jsou volná místa; lze odškrtnout).
  Firmě se k účtu zapíše datum konce akce (`User.partnerPromoUntil` = den schválení + 1 rok), uvidíte ho v detailu partnera › Účet partnera
  a firma ho dostane v e-mailu o schválení. Dvě současná schválení limit nepřekročí (zámek v databázi).
- Jakmile je obsazeno všech 10 míst, akce **z webu sama zmizí** (veřejný stav: `GET /partners/promo`, web ho obnovuje každou minutu).
  Obsazenost je vidět i nahoře v Přihláškách firem.
- Počítají se firmy, které mají akci zapsanou a jsou v seznamu daného typu. Když firmu v detailu partnera přepnete na „Nezobrazovat v seznamu firem“,
  její místo se uvolní (datum akce u účtu zůstane).
- Placené služby zatím nejsou, takže akce teď znamená hlavně záruku: až se spustí prémiové účty (fáze Premium), firmy s platnou akcí je budou mít zdarma
  do zapsaného data. Limit a délka jsou v `packages/shared/src/partners.ts` (`PARTNER_PROMO`).
- **Změna 7. 12. 2026 (Kos):** akce zkrácena ze 2 let na **1 rok** (texty na webu, v administraci, v e-mailu o schválení i datum
  zapsané při schválení). Firmy, které už akci dostaly dřív, mají zapsané původní datum (+2 roky) a to se samo nemění.
- **11. firma:** když je obsazeno všech 10 míst daného typu, zaškrtávátko „Zařadit do akce“ je v okně schválení vypnuté a server
  akci nepřidělí ani při ručním pokusu (firma se schválí normálně, jen bez akce). Autobazary a realitní kanceláře mají každé svých 10 míst.

## Přihláška (formulář)

- Funguje bez přihlášení. Povinné: název firmy, **IČO** (kontroluje se kontrolní číslice), jméno kontaktní osoby, e-mail, telefon,
  **odkaz na XML feed** a souhlas s podmínkami. Nepovinné: web, město, přibližný počet nabídek, poznámka.
- Kdo feed nemá nebo neví, zaškrtne **„XML feed zatím nemám … ozvěte se mi“** – přihláška se uloží a správce firmě zavolá.
- Odkaz na feed musí vést na veřejnou adresu (ne do vnitřní sítě).
- Ochrana proti robotům: CAPTCHA (Cloudflare Turnstile, pokud je nastavená), skryté pole-past a nejvýše 3 odeslání za minutu z jedné adresy.
- Když stejná firma (stejný e-mail a typ) pošle přihlášku znovu, dokud není vyřízená, **aktualizuje** se původní – žádné duplicity.
- Telefon se zákazníkům **zobrazí** u nabídek firmy a v jejím profilu. Kdo nechce, zaškrtne **„Neukazovat telefon“** – číslo pak slouží jen pro domluvu se správcem.

**E-maily po odeslání** (přes Resend; bez nastaveného klíče se jen zapíšou do logu):
- firmě potvrzení s číslem přihlášky (např. `SP-2026-7K3M9Q`); odpověď na e-mail jde na adresu provozovatele (`OPERATOR_EMAIL`),
- správci upozornění se všemi údaji a odkazem do administrace. Adresát: proměnná **`PARTNER_NOTIFY_EMAIL`** (víc adres oddělte čárkou),
  jinak e-mail provozovatele (`OPERATOR_EMAIL`, výchozí podpora@dejinzerat.cz).

## Vyřízení v administraci

**Administrace › Partneři a XML import › Přihlášky firem** (oprávnění Správce obchodních účtů / Administrátor). Záložky Nové / Schválené / Zamítnuté / Vše.
U každé přihlášky jsou kontakty (klikací e-mail a telefon), odkaz do ARES podle IČO, feed, web a poznámka.

1. **Schválit…** otevře okno: název partnera, adresa feedu (lze opravit nebo doplnit, když ji firma neuvedla), formát, místo pro nabídky bez adresy,
   „Nové nabídky schvalovat ručně“ (doporučeno) a „Poslat firmě e-mail o schválení“.
   - **Zkontrolovat feed** načte feed a ukáže počet nabídek a kam spadnou do kategorií (nic neukládá).
   - **Schválit a založit partnera**: vznikne firemní účet bez hesla (nebo se použije existující účet se stejným e-mailem), firma se zařadí
     do seznamu autobazarů / realitních kanceláří a vznikne partner s XML importem. Pak vás administrace přepne do detailu partnera.
   - E-mail o schválení obsahuje odkaz na nastavení hesla k firemnímu účtu (platí 14 dní).
2. V detailu partnera spusťte **Synchronizovat teď** a po kontrole **Schválit čekající**. Když to neuděláte, první import proběhne sám při denní synchronizaci.
3. **Zamítnout…** s nepovinným důvodem; e-mail firmě se pošle jen po zaškrtnutí (u spamu nechte prázdné). Zamítnutou přihlášku lze **Vrátit mezi nové**.

Vše se zapisuje do auditního logu (`partner_application.approve` / `reject` / `reopen`, `feed.company`).

## Telefon firmy

- Firma v přihlášce vyplní telefon a může zaškrtnout **„Neukazovat telefon“** (výchozí stav: telefon se ukazuje). Správce volbu vidí u přihlášky
  i v e-mailu („Telefon na webu“) a v okně **Schválit…** ji může změnit.
- Po schválení má každá nabídka firmy v kontaktu tlačítko **Zobrazit telefon** a stejné tlačítko je i v profilu firmy pod „Napsat zprávu“.
  Číslo se ukáže po kliknutí přihlášenému návštěvníkovi (jako u ostatních inzerátů – ochrana před roboty, nejvýše 50 zobrazení denně).
- Změnit nebo skrýt telefon jde kdykoli: správce v **detailu partnera › Účet partnera › Telefon firmy / Neukazovat telefon**, firma sama
  v **Nastavení účtu** (stejně jako běžný prodejce, viz [TELEFON.md](TELEFON.md)).
- Firma, která už u nás účet má: když účet telefon nemá nebo má stejné číslo, platí volba z přihlášky; jiné číslo, které si firma nastavila sama, zůstává.
- Přihlášky odeslané před touto změnou (formulář tehdy sliboval, že se telefon nezobrazí) mají „Neukazovat telefon“ zaškrtnuté.
  Firmám schváleným dřív zapněte telefon v detailu partnera (odškrtnout „Neukazovat telefon“ a Uložit).

## Seznam firem

- Ve veřejném seznamu je firma, která má nastavený typ (Autobazar / Realitní kancelář), není zablokovaná a má **aspoň jednu zveřejněnou nabídku**.
  Řadí se podle počtu nabídek. Zobrazuje se název, město, počet nabídek a web – žádné e-maily ani telefony.
- Typ a web firmy změníte v **detailu partnera › Účet partnera › Veřejný seznam firem** (nebo rovnou při ručním „Přidat partnera“).
  Volba „Nezobrazovat v seznamu firem“ firmu ze seznamu odebere; její nabídky zůstanou.

## Databáze

Migrace `20261130050000_partner_applications` a `20261130060000_partner_promo` jen **přidávají**: tabulku `PartnerApplication` (+ sloupec `showPhone` v migraci `20261130070000_partner_application_phone`) a nepovinné sloupce `User.partnerKind`, `User.website` a `User.partnerPromoUntil`.
Nic stávajícího nemění ani nemaže.

## Testy

- `apps/api/src/feeds/partner-apply.spec.ts` – pravidla formuláře (IČO, telefon, web, feed, souhlas), číslo přihlášky, texty e-mailů a escapování.
- `pnpm --filter @dej/api partners:e2e` – celý průběh nad skutečnou databází a falešným webem autobazaru (65 vozů): chyby formuláře, past na roboty,
  e-maily firmě i správci, opakované odeslání bez duplicit, přihláška bez feedu, limit odeslání, oprávnění, zamítnutí a vrácení,
  schválení (nový účet, partner, e-mail s heslem), synchronizace, veřejný seznam, profil s nabídkami po stránkách, změna typu/webu,
  telefon firmy (tlačítko u inzerátu i v profilu, jen pro přihlášené, skrytí a změna v administraci, „Neukazovat telefon“ v přihlášce),
  schválení k existujícímu účtu, akce prvních 10 firem (přidělení na 1 rok, počet volných míst, obsazení, nezaškrtnutá akce). Běží i v GitHub kontrole.
