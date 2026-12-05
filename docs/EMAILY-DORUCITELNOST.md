# Doručitelnost e-mailů (aby nepadaly do spamu)

Stav k 2026-12-05. E-maily z webu (obnova hesla, ověření e-mailu, upozornění, hromadné e-maily)
posílá API přes Resend z adresy `DEJINZERAT.cz <noreply@dejinzerat.cz>`.

## Co dělá kód (`apps/api/src/common/mailer.service.ts`)

- **HTML i textová verze.** Každý e-mail má část `text/plain` z funkce `emailText()`. Dřív si ji Resend
  vyráběl sám a začínala adresou z loga (`https://www.dejinzerat.cz`), což filtry hodnotí hůř.
  Odkaz s popiskem se v textu píše jako „Popisek: adresa“.
- **Reply-To na skutečnou schránku.** `MAIL_REPLY_TO` (proměnná ve Vercelu), jinak `OPERATOR_EMAIL`.
  Když není ani jedna, Reply-To se neposílá. Volání s vlastním `replyTo` (podpora, přihlášky) mají přednost.
- **Obnova hesla a ověření e-mailu** mají oslovení, vysvětlení, tlačítko a pod ním odkaz pro případ,
  že tlačítko nefunguje (stejně jako e-mail pro inzerát bez registrace).
- Patička: „DEJINZERAT.cz · www.dejinzerat.cz · inzertní portál“.

Test: `pnpm --filter @dej/api test` (soubor `src/common/mailer.spec.ts`).

## DNS (Cloudflare, zóna dejinzerat.cz)

| Záznam | Hodnota | Stav |
|---|---|---|
| TXT `resend._domainkey` | DKIM klíč z Resendu (tým iremeslo) | ověřeno 2026-12-05 |
| MX + TXT `send` | Resend / Amazon SES (návratová adresa) | ověřeno |
| CNAME `rsend` | `send.forge.rmta.net` | ověřeno |
| TXT `@` | `v=spf1 a mx include:_spf.ignum.eu -all` | pro schránky Webglobe; Resend ho nepotřebuje (SPF se kontroluje na `send.`) |
| TXT `_dmarc` | viz níže | |

DMARC: zarovnání prochází přes DKIM (`d=dejinzerat.cz`) i SPF (`send.dejinzerat.cz` je pod doménou).
Doporučený postup: zapnout v Cloudflare **Email → DMARC Management** (zdarma, sám doplní `rua` a ukazuje
přehled), po 2–4 týdnech bez chyb přepnout na `p=quarantine`.

## Když e-mail přesto skončí ve spamu

1. Nový DKIM klíč a nový tým v Resendu nemají ještě reputaci – první dny je spam běžný.
   Pomáhá, když příjemci označí e-mail „Není spam“.
2. Otevřít e-mail ve spamu → „Zobrazit zdroj / originál“ a poslat hlavičky (`Authentication-Results`,
   `X-Spam-*`): z nich je vidět přesný důvod.
3. V Resendu (Emails) zkontrolovat stav „delivered“ vs. „bounced“.
