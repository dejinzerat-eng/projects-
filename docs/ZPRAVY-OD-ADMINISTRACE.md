# Zprávy od administrace konkrétnímu uživateli

Tým může napsat zprávu jednomu konkrétnímu uživateli – např. „doplňte prosím fotky“, „upravte cenu“, „ověřte telefon“.
Uživatel ji dostane **na web do Zpráv** (nahoře v rámečku „Zprávy od DEJINZERAT.cz“), **do zvonečku upozornění**
a – když to nevypnete – **i e-mailem**. Může na ni odpovědět a odpověď přijde do **Administrace › Podpora**.

(Hromadné zprávy všem nebo skupině uživatelů jsou jinde: Administrace › Hromadné e-maily – `docs/HROMADNE-EMAILY.md`.)

## Kde je tlačítko

| Místo | Tlačítko | Poznámka |
|---|---|---|
| Administrace › Uživatelé | **Napsat zprávu** u každého uživatele | |
| Administrace › Inzeráty | **Napsat autorovi** u každého inzerátu | zpráva se váže k inzerátu, předmět se předvyplní |
| Administrace › Inzeráty uživatele (`?uzivatel=`) | **Napsat zprávu** v kartě uživatele | |
| Detail inzerátu na webu (lišta „Administrace“) | **Napsat prodejci** | vidí jen tým s oprávněním podpory |
| Administrace › Podpora | **Napsat uživateli** nahoře | zadáte e-mail – musí patřit existujícímu účtu |

## Jak se píše (klikání)

1. Klepněte na **Napsat zprávu** (nebo Napsat autorovi / prodejci / uživateli).
2. Otevře se okno: **Předmět** a **Zpráva** (text začíná „Dobrý den, jméno,“).
3. **Poslat i e-mailem** je zaškrtnuté. Odškrtněte, když stačí zpráva na webu. U účtů bez skutečného e-mailu (smazané, ze starého webu bez e-mailu) jde zpráva jen na web.
4. **Odeslat zprávu** – tlačítko hned ukáže „Odesílám…“ s kolečkem, pak okno napíše **Zpráva odeslána** a nabídne **Otevřít v Podpoře**.
5. Zavřít jde křížkem, **Zrušit**, Esc nebo tlačítkem/gestem **Zpět** v telefonu (stránka pod oknem zůstane).

| Admin › Uživatelé | Okno | Odesláno | Na inzerátu |
|---|---|---|---|
| ![](obrazky/zpravy-od-administrace/1-admin-uzivatele-tlacitko.jpg) | ![](obrazky/zpravy-od-administrace/2-admin-okno-napsat-zpravu.jpg) | ![](obrazky/zpravy-od-administrace/3-admin-odeslano.jpg) | ![](obrazky/zpravy-od-administrace/9-inzerat-napsat-prodejci.jpg) |

## Co uvidí uživatel

- Odznak u **Zpráv** v hlavičce i ve spodní liště se zvýší o 1 a ve zvonečku je „Nová zpráva od DEJINZERAT.cz“.
- Ve **Zprávách** je nahoře rámeček **Zprávy od DEJINZERAT.cz** (předmět, začátek textu, štítek „Nová“). V rámečku jsou i nepřečtené odpovědi podpory na jeho dotazy.
- Po klepnutí se otevře zpráva (stránka `/podpora/PD-…`): předmět, štítek „Zpráva od nás“, odkaz na inzerát (když se zpráva týká inzerátu) a pole **Odpovědět**.
- Odesílatel je vždy **„Tým DEJINZERAT.cz“** – jméno člena týmu uživatel nevidí (je jen v administraci a v auditním logu).
- E-mail: předmět „*Předmět* – zpráva od DEJINZERAT.cz“, text zprávy a tlačítko **Přečíst a odpovědět** (odkaz funguje i bez přihlášení). Odpověď e-mailem jde na adresu podpory (SUPPORT_NOTIFY_EMAIL / OPERATOR_EMAIL), ale k vláknu se neuloží – lepší je odpovídat na webu.

| Zprávy | Zpráva | Odpověď |
|---|---|---|
| ![](obrazky/zpravy-od-administrace/4-uzivatel-zpravy.jpg) | ![](obrazky/zpravy-od-administrace/5-uzivatel-zprava-detail.jpg) | ![](obrazky/zpravy-od-administrace/6-uzivatel-odpoved.jpg) |

## Když uživatel odpoví

- Vlákno se přesune do **Administrace › Podpora › Čeká na nás** se štítkem **Zpráva od nás** a předmětem; týmu přijde e-mail jako u běžných dotazů.
- Odpovídá se stejně jako na dotazy (Odeslat odpověď, případně uzavřít). Uživateli přijde „Re: *předmět*“ e-mailem i na web.
- V Podpoře jde hledat i podle předmětu.

## Kdo smí psát

Oprávnění `support.handle`: **Zákaznická podpora, Administrátor, Hlavní administrátor** (stejně jako odpovídání na dotazy – odpovědi uživatelů přicházejí do Podpory). Moderátor a správce firem tlačítko nevidí a API je odmítne (403). Sám sobě psát nejde (tlačítko se u vlastního účtu neukáže). Smazaným účtům zpráva nejde poslat.

## Jak to funguje uvnitř

- Zpráva od týmu = vlákno v Podpoře (`SupportTicket`) s `fromTeam = true`, tématem `MESSAGE`, předmětem `subject`, stavem `ANSWERED` a `userUnread = true`; první zpráva je `SupportMessage` s `fromStaff = true` a `staffId`. Inzerát se ukládá jako cesta v `pageUrl`.
- Migrace `20261204000000_admin_messages` jen **přidává** dva sloupce (`fromTeam` s výchozí hodnotou false, `subject`). Stávající dotazy se nemění.
- API: `POST /admin/support/message` `{ userId | email, subject, message, listingId?, sendEmail? }` → `{ id, ref, emailed, to }`. Ochrana CSRF jako u všech zápisů, limit 20 zpráv za minutu.
- Odznak Zpráv (`unreadCounts` v `apps/api/src/users/unread.ts`) počítá i vlákna podpory s `userUnread`; otevřením vlákna se odznak i upozornění ve zvonečku vynulují.
- Uživatel si téma `MESSAGE` sám vybrat nemůže (formulář Podpory ho odmítne), takže se za tým nevydává.
- GDPR: jako ostatní vlákna podpory – v exportu dat (bez jmen týmu), smaže se se zrušením účtu a 12 měsíců po poslední zprávě.
- Auditní log: `support.message` (kdo, komu, předmět, inzerát, zda odešel e-mail), další odpovědi `support.reply`.
- Web: `components/admin/team-message.tsx` (tlačítko + okno), `components/messages/team-messages.tsx` (rámeček ve Zprávách), úpravy v `components/support/*` a `components/admin/support.tsx`.

## Testy

- Jednotkové (`apps/api/src/support/support.spec.ts`): validace zprávy, kdy se posílá e-mail, escapování e-mailu, téma MESSAGE nejde vybrat.
- Proti databázi a falešnému Resendu: `pnpm --filter @dej/api admin-messages:e2e` (11 kontrol: oprávnění a CSRF, chyby, zpráva k inzerátu s e-mailem, zvonečkem a auditem, odznak a detail u uživatele bez jména agenta, odpověď zpět do Podpory, další zpráva „Re:“, zpráva podle e-mailu bez e-mailové kopie, účet bez e-mailu, smazaný účet, podvržené téma, export dat). Běží i v GitHub kontrole.
