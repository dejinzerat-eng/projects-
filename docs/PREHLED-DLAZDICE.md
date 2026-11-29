# Administrace › Přehled – klikací dlaždice

Dlaždice **Aktivní uživatelé**, **Uživatelé celkem**, **Nové inzeráty** a **Zprávy** jdou v Přehledu zmáčknout.
Otevřou seznam se **stejným filtrem**, ze kterého je spočítané číslo na dlaždici – počet nad seznamem se
s číslem na dlaždici shoduje. Klikací dlaždice mají vpravo nahoře šipku ›.

| Dlaždice | Co otevře | Filtr (stejný jako číslo) |
|---|---|---|
| Aktivní uživatelé | Uživatelé › **Aktivní** › Za 30 dní, řazení *Naposledy aktivní* | přihlášení uživatelé, kteří web použili za posledních 30 dní |
| Uživatelé celkem | Uživatelé › Všichni (nejnovější registrace nahoře) | všechny účty |
| Nové inzeráty | Inzeráty › Vše › Vloženo **Za 7 dní**, od nejnovějších | inzeráty vložené za posledních 7 dní (všechny stavy) |
| Zprávy | nová stránka **Zprávy** › Za 7 dní | zprávy odeslané za posledních 7 dní |

Dlaždice „Ke schválení“, „Nahlášení“ a „Omezené účty“ byly klikací už dřív.
Dlaždice se ukáže jako klikací jen tomu, kdo cílový seznam smí otevřít (např. Správce obchodních účtů nemá
přístup ke Zprávám, takže u něj dlaždice Zprávy zůstane jen s číslem).

## Jak to použít (klikání)

1. Přihlaste se jako administrátor a otevřete **Administrace** (vlevo nahoře je **Přehled**).
2. Klikněte na dlaždici, např. **Nové inzeráty**.
3. Otevře se seznam. Nahoře jde přepnout období:
   - Uživatelé › Aktivní: **Dnes (24 h) · Za 7 dní · Za 30 dní** (odpovídá „dnes / za 7 dní / za 30 dní“ na dlaždici),
   - Inzeráty: **Vloženo: Kdykoli · Za 24 h · Za 7 dní · Za 30 dní** (lze kombinovat se stavem, např. *Čeká na schválení*),
   - Zprávy: **Za 24 h · Za 7 dní · Za 30 dní** a **Jen nahlášené**.

Vše je v adrese stránky, takže jde poslat odkaz nebo uložit záložku, např.
`/admin/uzivatele?stav=AKTIVNI&dni=7`, `/admin/inzeraty?status=ALL&dni=1`, `/admin/zpravy?dni=30`.

## Nová stránka Zprávy

V menu administrace přibyla položka **Zprávy** (pro role, které vidí nahlášený obsah: podpora, moderátor,
administrátor). Ukazuje konverzace, ve kterých za zvolené období přibyla aspoň jedna zpráva, naposledy aktivní nahoře:

- u čeho se píše (inzerát, nebo „přímá zpráva z profilu“),
- kdo s kým (zájemce a inzerent, odkaz na jejich účet v Uživatelích),
- kolik zpráv za období a celkem, kdy byla poslední zpráva, kdy konverzace začala,
- štítek **Nahlášeno** a tlačítko **Otevřít nahlášenou konverzaci**.

Nad seznamem je souhrn „X zpráv v Y konverzacích · z toho Z nových konverzací“. Hledat jde účastníka podle
e-mailu, jména, firmy nebo IČO. Stránkování po 50.

**Soukromí:** obsah zpráv se tu nezobrazuje. Přečíst jde jen konverzace, kterou někdo nahlásil (jako dosud,
zobrazení se zapisuje do auditního logu). Nenahlášené konverzace zůstávají soukromé.

## Technicky

- Období se počítá stejně jako čísla v Přehledu (`GET /admin/stats`): teď minus 1 / 7 / 30 dní – `apps/api/src/admin/period.ts`.
- Uživatelé: `GET /admin/users?stav=AKTIVNI&dni=1|7|30` (výchozí 30) – filtr `lastActiveAt >= od`,
  `apps/api/src/admin/user-list.ts`. Viz i [UZIVATELE-RAZENI.md](UZIVATELE-RAZENI.md).
- Inzeráty: `GET /admin/listings?status=&q=&dni=1|7|30&strana=` vrací `{ rows, total, page, pages, pageSize }`
  (dřív jen pole prvních 100). S `dni` jen vložené za období, od nejnovějších; bez `dni` jako dřív (nejrizikovější
  nahoře). Stránkování po 100. Logika `apps/api/src/admin/listing-list.ts`.
- Zprávy: `GET /admin/messages?dni=1|7|30&q=&nahlasene=1&strana=` (oprávnění `reports.read`) vrací konverzace
  bez obsahu zpráv + `summary { messages, conversations, conversationsNew }`. Logika `apps/api/src/admin/message-list.ts`,
  stránka `apps/web/src/app/admin/zpravy/page.tsx`.
- Testy: `listing-list.spec.ts`, `message-list.spec.ts`, `user-list.spec.ts`.
- Bez změny databáze (žádná migrace).
