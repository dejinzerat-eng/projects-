# Zákaznická podpora přímo na webu

Na každé stránce je vpravo dole tlačítko **Podpora** (na telefonu nad spodní lištou). Otevře okno **„Podpora DEJINZERAT.cz“**:

1. Pozdrav **„Dobrý den, čím Vám můžeme pomoci?“** a tlačítka s častými dotazy (rychlé odpovědi).
2. Klepnutím na dotaz se hned ukáže odpověď, případně odkaz (např. Ceník) a u některých tlačítko, které věc rovnou udělá (viz níže).
3. Člověk může napsat i vlastní otázku – okno najde nejbližší rychlé odpovědi podle slov (bez diakritiky, různé tvary slov nevadí).
4. Pod každou odpovědí je **„Pomohlo vám to? Ano, děkuji / Napsat člověku“** a velké tlačítko **„Zpět na otázky“** (stejně funguje šipka vlevo nahoře v okně). Systémové **Zpět** v telefonu (tlačítko na Androidu, gesto na iPhonu) jde v okně o krok zpět – z formuláře k odpovědím, z odpovědi na seznam otázek – a teprve pak okno zavře; stránka pod ním zůstane. Když nic nesedí, okno napíše „Teď vám odpoví člověk z podpory“ a nabídne krátký formulář.
5. Dotaz dostane číslo (např. `PD-7K3M9Q`), přijde do **Administrace › Podpora** a vám (týmu) e-mail. Odpověď uživateli přijde **e-mailem i na web** (stránka `/podpora`).

| Okno Podpora | Odpověď s akcí | Napsat člověku | Moje dotazy | Administrace |
|---|---|---|---|---|
| ![](obrazky/podpora/1-mobil-okno.jpg) | ![](obrazky/podpora/2-mobil-odpoved-akce.jpg) | ![](obrazky/podpora/3-mobil-napsat-cloveku.jpg) | ![](obrazky/podpora/5-mobil-dotaz.jpg) | ![](obrazky/podpora/6-mobil-admin-odpoved.jpg) |

| Dva odkazy (autobazar i realitní kancelář) + Zpět na otázky |
|---|
| ![](obrazky/podpora/10-mobil-realitni-kancelar.jpg) |

Okno nikde nepíše „bot“ – vystupuje jako „Podpora DEJINZERAT.cz“ s naším logem. Zároveň se nevydává za konkrétního člověka (žádné vymyšlené jméno ani fotka) a při předání dotazu jasně řekne, že teď odpoví člověk.

Okno jde otevřít i odjinud: tlačítko **Napsat na podporu** v patičce, na stránkách **Kontakt** a **Nápověda**, na stránce **Moje dotazy** (`/podpora`), a jakýkoli odkaz končící `#podpora` (např. `https://www.dejinzerat.cz/#podpora`). Plovoucí tlačítko se neukazuje v administraci, při vkládání a úpravě inzerátu, v otevřené konverzaci a když je dole lišta cookies nebo porovnání.

Tým může i sám napsat zprávu konkrétnímu uživateli (tlačítko „Napsat zprávu“ u uživatele či inzerátu, „Napsat uživateli“ v Podpoře) – viz `docs/ZPRAVY-OD-ADMINISTRACE.md`.

## Odpovídání (Administrace › Podpora)

- **Kdo:** role Zákaznická podpora, Administrátor a Hlavní administrátor (oprávnění `support.handle`).
- Záložky **Čeká na nás / Odpověděli jsme / Uzavřené / Vše** s počty; nejstarší čekající dotaz je nahoře. Hledání podle čísla dotazu, e-mailu nebo jména.
- Detail dotazu ukáže celou konverzaci, odkud člověk psal (stránka), jakou rychlou odpověď si předtím přečetl a jestli má e-mail u nás účet (odkaz na uživatele a jeho inzeráty).
- **Odeslat odpověď** → uživatel ji dostane e-mailem a uvidí ji na webu; přihlášený i ve zvonečku upozornění. Zaškrtnutím „Po odeslání dotaz uzavřít“ se dotaz rovnou označí jako vyřízený.
- Uživatel vidí jako odesílatele vždy „Podpora DEJINZERAT.cz“, jméno člena týmu je jen v administraci a v auditním logu (`support.reply`, `support.close`, `support.reopen`).
- Když uživatel dotaz doplní (i uzavřený), dotaz se vrátí do „Čeká na nás“ a tým dostane e-mail.
- Upozornění na nové dotazy chodí na `SUPPORT_NOTIFY_EMAIL` (víc adres oddělte čárkou), jinak na `OPERATOR_EMAIL` (výchozí podpora@dejinzerat.cz). Na upozornění jde odpovědět i z pošty (odpověď jde přímo uživateli), ale pak se neuloží k dotazu – lepší je odpovídat v administraci.

## Rychlé odpovědi (Administrace › Podpora › Rychlé odpovědi)

- Přidat, upravit, skrýt (zaškrtávátko „Zobrazovat na webu“), smazat a posouvat šipkami (pořadí = pořadí tlačítek v okně).
- **Klíčová slova** – slova, kterými se lidé ptají jinak („heslo zapomněl přihlásit“). Diakritika ani tvary slov nevadí.
- **Odkaz** a nepovinný **druhý odkaz** (např. „Přihláška autobazaru“ a „Přihláška realitní kanceláře“ pod sebou) – jen cesta na našem webu (`/cenik`) nebo `https://` adresa; nic jiného (např. `javascript:`) se neuloží. Druhý odkaz přidala migrace `20261202100000_support_second_link` a rovnou ho doplnila k výchozí odpovědi „Jsem autobazar nebo realitní kancelář“ (jen pokud nebyla v administraci změněná).
- U každé je vidět, kolikrát si ji někdo zobrazil a kolikrát pomohla / nepomohla – podle toho jde texty vylepšovat.
- Výchozích 10 rychlých odpovědí přidala migrace `20261202000000_support` (jen když byla tabulka prázdná): přidání inzerátu, zapomenuté heslo, ověřovací e-mail, prodloužení, úprava/smazání, proč nevidím inzerát, topování, podvodníci, zrušení účtu, autobazary a RK.

## Co okno umí udělat rovnou – a proč to nejde zneužít

| Akce (u rychlé odpovědi) | Co se stane | Kdo |
|---|---|---|
| Poslat odkaz na nové heslo | stejné jako stránka Zapomenuté heslo (`POST /auth/password/forgot`, s ochranou proti robotům, max. 3× za minutu; nikdy neprozradí, jestli účet existuje) | kdokoli, na zadaný e-mail |
| Znovu poslat ověřovací e-mail | stejné jako tlačítko v Nastavení (`POST /auth/resend-verification`, limit za hodinu) | jen přihlášený, na svůj e-mail |
| Prodloužit moje inzeráty | ukáže vlastní inzeráty, které do 7 dní končí nebo skončily, a u každého tlačítko „Prodloužit o 30 dní“ (`POST /listings/:id/renew`) | jen přihlášený, jen své inzeráty |

Bezpečnost:
- Okno **nemá žádná vlastní práva**. Každá akce jen zavolá stejné API jako běžné tlačítko na webu – platí stejné přihlášení, kontrola vlastnictví, ochrana CSRF, limity i CAPTCHA.
- Akce jsou **pevný seznam v kódu** (`SUPPORT_ACTIONS` v `packages/shared/src/support.ts`). Správce ji u rychlé odpovědi jen vybere ze seznamu; API jinou hodnotu odmítne. Napsaným textem se nedá spustit nic – text se jen porovná s otázkami.
- Každou akci uživatel **potvrdí klepnutím** na tlačítko, které říká, co se stane.
- Nic z administrace, žádné mazání, žádné cizí účty.

## Osobní údaje (GDPR)

- Ukládá se jen: e-mail (u přihlášeného z účtu), nepovinné jméno, téma, text zpráv, cesta stránky, ze které psal (bez parametrů), a čas. Žádná IP adresa.
- Dotazy se **automaticky smažou 12 měsíců po poslední zprávě** (denní úloha `runRetention`, `RETENTION.supportMonths`).
- Dotazy jsou v **exportu dat** uživatele (Nastavení › Stáhnout moje data, bez jmen členů týmu) a **smažou se se zrušením účtu** – i ty, které napsal dřív bez přihlášení na svůj ověřený e-mail.
- Pod formulářem je věta „Údaje použijeme jen k vyřízení dotazu a po 12 měsících je smažeme“ s odkazem na Ochranu osobních údajů. **Doporučení:** doplnit do textu Zásad ochrany osobních údajů odstavec o zákaznické podpoře (účel: vyřízení dotazu, doba uložení 12 měsíců).

## Ochrana proti zahlcení

- Nepřihlášený: CAPTCHA (když je nastavená), skryté pole na roboty, nejvýš 5 dotazů z jednoho e-mailu a 10 z jedné IP za hodinu.
- Do jednoho dotazu nejvýš 10 doplnění za hodinu.
- Dotaz bez přihlášení jde otevřít jen **odkazem z e-mailu** (náhodný klíč). Cizí číslo dotazu se tváří jako neexistující. Přihlášený s **ověřeným** e-mailem vidí i dotazy, které dřív napsal bez přihlášení.

## Jak to funguje uvnitř

- Tabulky `SupportTicket` (číslo, e-mail, téma, stav `OPEN | ANSWERED | CLOSED`, klíč do odkazu, stránka, `userUnread`), `SupportMessage` (zprávy, `fromStaff`, `staffId`) a `SupportFaq` (rychlé odpovědi, pořadí, akce, statistiky). Migrace `20261202000000_support` jen přidává.
- API (`apps/api/src/support/`):
  - veřejně: `GET /support/faq`, `POST /support/faq/:id/view`, `POST /support/faq/:id/feedback`, `POST /support/tickets`, `GET /support/tickets/:ref?k=`, `POST /support/tickets/:ref/messages`; přihlášený `GET /support/tickets`,
  - administrace: `GET /admin/support?stav=&q=&strana=`, `GET /admin/support/:id`, `POST /admin/support/:id/reply`, `POST /admin/support/:id/status`, `GET|POST /admin/support-faq`, `PUT|DELETE /admin/support-faq/:id`, `POST /admin/support-faq/order`.
- Web: `components/support/` (plovoucí tlačítko – okno se načte až po prvním otevření, aby web zůstal rychlý; stránky `/podpora` a `/podpora/[číslo]`), `components/admin/support.tsx`, `app/admin/podpora/`.
- Hledání rychlé odpovědi: `matchFaq` v `packages/shared/src/support.ts` (běží v prohlížeči, nic se kvůli tomu neposílá).

## Testy

- Jednotkové: `apps/api/src/support/support.spec.ts` (hledání odpovědí, pevný seznam akcí, validace, bezpečné odkazy, přístup k dotazu, e-maily bez HTML z textu uživatele) a `users/gdpr.spec.ts` (export, smazání účtu, retence) – v `pnpm test`.
- Proti databázi a falešnému Resendu: `pnpm --filter @dej/api support:e2e` (14 kontrol: rychlé odpovědi a statistiky, chyby a past na roboty, e-maily uživateli i týmu, přístup jen s klíčem, limit, dotaz přihlášeného, dřívější dotazy na ověřený e-mail, oprávnění, odpověď s upozorněním, doplnění a znovuotevření, úprava rychlých odpovědí jen s bezpečnými odkazy a akcemi, akce jen na vlastní účet, CSRF, mazání po 12 měsících a export). Běží i v GitHub kontrole.
