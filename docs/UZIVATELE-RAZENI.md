# Administrace › Uživatelé – nejnovější, řazení a stránkování

## Co to umí

- **Nejnovější nahoře** – seznam je ve výchozím stavu seřazený podle data registrace od nejnovějších.
- **Filtr „Nejnovější (7 dní)“** – jen účty založené za posledních 7 dní (noví zájemci, kteří se právě registrovali
  nebo vložili inzerát bez registrace). Účty převzaté ze starého webu mají datum registrace ze starého webu, takže
  se sem nepletou.
- **Filtr „Aktivní“** – přihlášení uživatelé, kteří web použili za posledních 30 dní (přepnout jde na Dnes (24 h) /
  Za 7 dní). Otevře ho i dlaždice „Aktivní uživatelé“ v Přehledu – viz [PREHLED-DLAZDICE.md](PREHLED-DLAZDICE.md).
- **Řadit:** Nejnovější registrace (výchozí) · Nejstarší registrace · Naposledy aktivní · Nejvíc inzerátů · Jméno A–Z.
- **Počet** – nad seznamem je vidět, kolik uživatelů odpovídá filtru a hledání („74 uživatelů · strana 1 z 2“).
- **Stránkování** – 50 uživatelů na stránku, tlačítka Předchozí / Další (dřív se ukázalo jen prvních 100 a dál nic).
- **Přesné datum registrace** – u každého účtu „Registrace 29. 11. 2026 16:24 (před 3 min)“ v pražském čase.

Filtr, hledání a řazení jdou kombinovat; vše je v adrese stránky, takže se dá poslat odkaz nebo uložit záložka,
např. `/admin/uzivatele?stav=NEW` nebo `/admin/uzivatele?razeni=inzeraty&strana=2`.

## Jak to použít (klikání)

1. Přihlaste se jako administrátor a otevřete **Administrace › Uživatelé**.
2. Nahoře klikněte na **Nejnovější (7 dní)** – uvidíte jen nové účty, nejnovější úplně nahoře.
3. Vpravo nad seznamem je **Řadit:** – vyberte jiné pořadí (např. „Naposledy aktivní“).
4. Dole pod seznamem je **Další** pro další stránku.

## Technicky

- API `GET /admin/users?q=&stav=ALL|NEW|AKTIVNI|ACTIVE|BLOCKED|RESTRICTED|STAFF&dni=1|7|30&razeni=nejnovejsi|nejstarsi|aktivita|inzeraty|jmeno&strana=1`
  vrací `{ rows, total, page, pages, pageSize }`. Neplatné hodnoty spadnou na výchozí.
- Podmínky a řazení: `apps/api/src/admin/user-list.ts` (testy `user-list.spec.ts`). Každé řazení končí klíčem `id`,
  aby pořadí bylo stabilní a při stránkování se nikdo neopakoval.
- Stránka `apps/web/src/app/admin/uzivatele/page.tsx`, volba řazení `components/admin/users-sort.tsx`,
  datum `dateTime()` v `lib/format.ts`.
- Bez změny databáze (žádná migrace).
