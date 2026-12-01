# Hromadné e-maily uživatelům

**Kde:** Administrace › **Hromadné e-maily** (`/admin/emaily`). Vidí ji hlavní administrátor a administrátor (oprávnění `emails.bulk`).

## Jak poslat e-mail (návod na klikání)

1. **Co posíláte** – vyberte jednu ze dvou možností:
   - **Novinky a nabídky** – reklama, akce, nové funkce. Dostanou jen lidé, kteří si novinky zapnuli. V e-mailu je automaticky odkaz „Odhlásit z novinek“ a věta „Toto je obchodní sdělení“.
   - **Důležité oznámení** – jen provozní věci (změna podmínek, bezpečnost, výpadek). Dostanou všichni. **Nesmí obsahovat reklamu** – jinak by to bylo obchodní sdělení bez souhlasu.
2. **Komu** – všichni uživatelé / jen prodejci s aktivním inzerátem / jen firmy / nově registrovaní za posledních N dní. Hned pod výběrem uvidíte, **kolik lidí e-mail dostane** a kolik a proč ne.
3. **Předmět** a **text**. Prázdný řádek = nový odstavec, adresy `https://…` budou klikací, `**takhle**` = tučně. Logo nahoře a patičku doplní web sám.
4. Nepovinně **zelené tlačítko** (text + odkaz začínající `https://`).
5. **Zobrazit náhled** → **Poslat zkušební e-mail mně** (přijde na váš e-mail s předmětem `[ZKOUŠKA] …`) → zaškrtnout „Zkušební e-mail mi přišel a vypadá dobře“ → **Rozeslat N lidem** → potvrdit v okně.
6. Během rozesílání nechte stránku otevřenou (ukazuje průběh). Jde ho **zastavit**; zastavené nebo přerušené rozesílání dokončíte v **Historii** tlačítkem **Pokračovat v rozesílání** – nikdo nedostane e-mail dvakrát.

Když text po zkoušce změníte, je potřeba poslat zkoušku znovu (tlačítko Rozeslat se zase zamkne).

| Psaní na mobilu | Náhled | Potvrzení | Historie |
|---|---|---|---|
| ![](obrazky/hromadne-emaily/1-mobil-novy-email.jpg) | ![](obrazky/hromadne-emaily/2-mobil-nahled.jpg) | ![](obrazky/hromadne-emaily/4-mobil-potvrzeni.jpg) | ![](obrazky/hromadne-emaily/5-mobil-historie.jpg) |

## Kdo e-mail nikdy nedostane

- zablokovaný účet,
- neověřený e-mail (např. prodejci ze starého webu, kteří si účet ještě nepřevzali – ti mají vlastní pozvánku v Importu),
- smazaný účet,
- u **novinek** navíc každý, kdo nemá novinky zapnuté.

Při odesílání se to kontroluje znovu: kdo se mezi potvrzením a odesláním odhlásil nebo byl zablokován, je v historii jako „přeskočeno“.

## Souhlas s novinkami (zákon 480/2004 Sb., GDPR)

- Pole `User.newsletter`: `null` = nerozhodnuto, `true` = souhlasí, `false` = odhlásil se. `User.newsletterAt` = kdy (doklad souhlasu). Každá změna je i v auditním logu (`newsletter.subscribe` / `newsletter.unsubscribe`).
- Souhlas se dává:
  - při **registraci** – nepovinné zaškrtávátko „Chci e-mailem dostávat novinky a nabídky“ (ve výchozím stavu **nezaškrtnuté**, jak zákon vyžaduje),
  - v **Nastavení účtu › E-maily od nás** (`/muj-ucet/nastaveni#emaily`), kde ho jde i kdykoli vypnout.
- **Odhlášení** jde z každého e-mailu s novinkami:
  - odkazem v patičce → stránka `/odhlaseni-novinek` s jedním velkým tlačítkem (samotné otevření odkazu nic neodhlásí, protože odkazy otevírají i antiviry) a možností „Odhlásil(a) jsem se omylem“,
  - tlačítkem **Odhlásit** přímo v Gmailu / Seznamu / Apple Mail (hlavičky `List-Unsubscribe` a `List-Unsubscribe-Post`, RFC 8058 – Gmail je u hromadné pošty vyžaduje).
- Kdo novinky dostane, určuje `NEWS_REQUIRES_OPT_IN` v `apps/api/src/emails/bulk-email.ts`: `true` (výchozí) = jen ti, kdo souhlasili; `false` = všichni kromě odhlášených (zákaznická výjimka § 7 odst. 3 – rizikovější, protože stávající uživatelé při registraci možnost odmítnout nedostali).
- Patička novinek obsahuje „Toto je obchodní sdělení“, odkaz na odhlášení a odesílatele (provozovatel z `OPERATOR_*`, viz `notices/operator.ts`).

**Doporučení:** do textu Zásad ochrany osobních údajů (Administrace › Texty a stránky › ochrana-udaju) doplnit odstavec o zasílání novinek na základě souhlasu a o možnosti ho kdykoli odvolat.

## Jak to funguje uvnitř

- Tabulky `BulkEmail` (e-mail, druh, skupina, stav `SENDING | DONE | STOPPED`, počty) a `BulkEmailRecipient` (příjemce, stav `PENDING | SENT | FAILED | SKIPPED`, chyba, vlastní náhodný klíč pro odhlášení). Migrace `20261201220000_bulk_emails` jen přidává.
- **Potvrzení** (`POST /admin/bulk-emails`) uloží seznam příjemců. Když se počet mezitím změnil oproti tomu, co administrátor viděl, nic se nevytvoří (409) a ukáže se nový počet. Stejný předmět do 10 minut podruhé nejde.
- **Rozesílání** (`POST /admin/bulk-emails/:id/send`) pošle další část – dávky po 50 přes Resend batch API (`/emails/batch`), nejvýš 40 s na jedno volání (funkce na Vercelu má limit 60 s); web volá opakovaně, dokud nic nezbývá. Mezi dávkami pauza `MAIL_INTERVAL_MS` (600 ms), při 429 se čeká a opakuje.
- Vadná adresa: Resend odmítne celou dávku (400/422) → ta se pošle po jednom a chyba se zapíše jen u vadné adresy, rozesílání pokračuje. Chyba celé služby (neplatný klíč, neověřená doména, výpadek) rozesílání zastaví, zbytek čeká na „Pokračovat“.
- Zámek `lockedUntil` brání rozesílání stejného e-mailu ze dvou oken naráz.
- API: `GET /admin/bulk-emails` (historie), `GET /admin/bulk-emails/audience?kind=&group=&days=` (počty), `POST …/preview`, `POST …/test`, `POST /admin/bulk-emails`, `GET …/:id` (text a komu neodešlo), `POST …/:id/send`, `POST …/:id/stop`; veřejné `POST /newsletter/unsubscribe` (výjimka z CSRF, chrání ho klíč), `POST /newsletter/subscribe`; přihlášený `GET/PUT /me/email-settings`.
- Kód: `apps/api/src/emails/` (logika, služba, kontrolery), `apps/web/src/components/admin/bulk-emails.tsx`, `components/newsletter-setting.tsx`, `components/unsubscribe-box.tsx`, `app/odhlaseni-novinek/`.

## Testy

- Jednotkové: `apps/api/src/emails/bulk-email.spec.ts` (text → HTML, zákonné náležitosti, výběr příjemců, CSRF výjimka) – v `pnpm test`.
- Proti databázi a falešnému Resendu: `pnpm --filter @dej/api bulk-emails:e2e` (15 kontrol: oprávnění, počty, náhled, zkouška, potvrzení počtu, dvojí odeslání, zámek, dávka s vadnou adresou a 429, přeskočení odhlášeného, historie, odhlášení jedním kliknutím z pošty, stránka odhlášení, oznámení všem + zastavit/pokračovat, Nastavení účtu, souhlas při registraci). Běží i v GitHub kontrole.
