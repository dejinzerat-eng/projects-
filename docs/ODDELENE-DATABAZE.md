# Oddělené databáze: ostrý web, zkušební verze, vývoj

Stav k 1. 12. 2026: testovací databáze `dejinzerat-test` je založená v „dejinzerat-eng's Org“ a připojená k zkušebním verzím (proměnné jen pro Preview).

## Tři prostředí

| Prostředí | Kde běží | Databáze |
|---|---|---|
| **Ostrý web** (Vercel *Production*) | https://www.dejinzerat.cz (i stará adresa dejinzerat.vercel.app – je to tentýž web) | ostrá Supabase v organizaci „dejinzerat-eng's Org“ |
| **Zkušební verze** (Vercel *Preview*) | adresa `dejinzerat-git-<větev>-….vercel.app`, vzniká pro každou větev / pull request | **samostatná testovací Supabase** (proměnné ve Vercelu jen pro *Preview*) |
| **Vývoj** | počítač vývojáře nebo cloud Claude, `localhost` | lokální PostgreSQL (`docker-compose.yml`, `apps/api/.env.example`), v CI dočasná databáze GitHubu |

Dříve měly zkušební verze stejné proměnné jako ostrý web, takže každé sestavení větve spouštělo
migrace a seed **na ostré databázi** (stalo se 28. 11. 2026 u PR #16).

## Pojistka v kódu (od PR „Oddělené databáze“)

Sestavení na Vercelu (`pnpm --filter @dej/api vercel-build`) už nespouští migrace napřímo, ale přes
`apps/api/src/vercel-db.ts`. Rozhodnutí je v `apps/api/src/deploy/db-guard.ts` (testy `db-guard.spec.ts`).

Každá databáze nese značku v tabulce `Setting`, klíč `_dbEnvironment`:

| Sestavení | Značka v databázi | Co se stane |
|---|---|---|
| ostrý web | žádná / `production` | migrace + seed, databáze se označí `production` |
| ostrý web | `preview` | **sestavení skončí chybou** – ostrý web by běžel nad testovacími daty |
| zkušební verze | `preview` | migrace + seed |
| zkušební verze | úplně prázdná databáze | migrace + seed (ukázková data), označí se `preview` |
| zkušební verze | `production` | migrace a seed **přeskočí**, v logu sestavení je „POZOR … OSTRÉ databázi“ |
| zkušební verze | bez značky, ale s daty | migrace a seed **přeskočí** (mohla by to být ostrá databáze) |

Mimo Vercel (lokálně, CI) se nic nemění – migrace a seed běží jako dřív.

Řádek se značkou administrace nezobrazuje ani nemění (neznámé klíče nastavení ignoruje). V logu
každého sestavení je řádek `[databáze] prostředí=… server=… značka=…`, podle kterého je vidět,
kam se sestavení připojilo.

Pojistka chrání migrace. **Za běhu** by zkušební verze s ostrými proměnnými pořád četla a zapisovala
ostrá data – proto je potřeba i krok níže.

## Návod: testovací databáze pro zkušební verze (klikání)

### 1. Založit testovací databázi v Supabase

1. Přihlaste se na https://supabase.com/dashboard účtem, který vlastní „dejinzerat-eng's Org“.
2. Vyberte organizaci **dejinzerat-eng's Org** → **New project**.
3. Název `dejinzerat-test`, region **Central EU (Frankfurt)**, heslo databáze nechte vygenerovat
   a uložte do správce hesel. Supabase před založením ukáže cenu (na plánu Pro se platí výpočetní
   instance každého dalšího projektu).
4. Po založení klikněte nahoře na **Connect** a zkopírujte dvě adresy:
   - **Transaction pooler** (port 6543) → bude `DATABASE_URL`, na konec doplňte `?pgbouncer=true&schema=app`
   - **Session pooler** (port 5432) → bude `DIRECT_URL`, na konec doplňte `?schema=app`

   Místo `[YOUR-PASSWORD]` vložte heslo z bodu 3.

Nic dalšího v Supabase nastavovat nemusíte: schéma `app`, rozšíření `pg_trgm` i ukázková data
vytvoří první sestavení zkušební verze.

### 2. Nastavit proměnné ve Vercelu jen pro Preview

1. https://vercel.com → tým **dejinzerat-5803** → projekt **dejinzerat** → **Settings** → **Environment Variables**.
2. U proměnné `DATABASE_URL` klikněte na **⋯ → Edit** a zkontrolujte, že je zaškrtnuté **jen Production**
   (odškrtněte Preview a Development). Totéž u `DIRECT_URL`.
3. **Add New**: klíč `DATABASE_URL`, hodnota = Transaction pooler z kroku 1, prostředí **jen Preview**
   (a Development), typ **Sensitive** → Save. Totéž pro `DIRECT_URL` (Session pooler).
4. Doporučeno ve stejném duchu (jen Preview, vlastní hodnoty):
   - `JWT_SECRET` – jiný náhodný text (aspoň 32 znaků), aby přihlášení ze zkušební verze nikdy neplatilo na ostrém webu,
   - `ADMIN_PASSWORD` – heslo admina v testovací databázi (seed ho založí jako `admin@dejinzerat.cz`),
   - `RESEND_API_KEY` u Preview raději **nenastavovat** – zkušební verze pak e-maily jen zapíše do logu.
5. **Deployments** → u poslední zkušební verze **⋯ → Redeploy**. V logu sestavení musí být
   `[databáze] prostředí=preview … značka=žádná migrace=ne` a pak `označeno: preview`.

Fotky ze zkušebních verzí zatím jdou do stejného úložiště Vercel Blob (`BLOB_READ_WRITE_TOKEN`).
Úplné oddělení: **Storage → Create → Blob** (např. `dejinzerat-test-blob`) → **Connect Project** jen pro Preview.

### Kontrola

- Ostrý web: v logu sestavení `prostředí=production … značka=production`.
- Zkušební verze: `prostředí=preview … značka=preview`. Když je tam `POZOR … OSTRÉ databázi`,
  Preview proměnné pořád ukazují na ostrou databázi.

### Kopie ostrých dat do testovací databáze (volitelné)

Obnovou zálohy (`docs/ZALOHY.md`) se do testovací databáze přenese i značka `production` a zkušební
verze by ji pak nemigrovaly. Po obnově v SQL editoru **testovacího** projektu spusťte:

```sql
UPDATE app."Setting" SET value = '"preview"' WHERE key = '_dbEnvironment';
```

Pozor: kopie obsahuje osobní údaje skutečných uživatelů (GDPR) – raději používejte ukázková data.
