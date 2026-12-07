# Google: „Chybí pole hasMerchantReturnPolicy (v offers)“

## Co Google hlásil (Search Console, poprvé 2. 12. 2026)
Nekritické upozornění u 5 položek. Inzeráty zboží a vozidel posíláme Googlu jako `Product` / `Car` / `Vehicle` s nabídkou (`Offer`, cena). Google je bere jako „obchodní nabídku“ (merchant listing) a doporučuje uvést podmínky vrácení.

## Poctivé řešení (bez vymýšlení)
Soubor `apps/web/src/lib/jsonld.ts`, funkce `returnPolicy()`.

| Prodejce | Co posíláme |
|---|---|
| Soukromá osoba | `hasMerchantReturnPolicy` = `MerchantReturnNotPermitted` (vrácení není možné), `applicableCountry` CZ nebo SK podle kraje |
| Firma | nic – jejich podmínky neznáme (u firem může platit 14denní lhůta na vrácení), proto je nevymýšlíme |

Proč je to pravda: u soukromého prodeje mezi lidmi zákonné právo vrátit zboží do 14 dnů neplatí (to platí jen při nákupu od podnikatele na dálku). Bazarový inzerát soukromníka tedy vrácení nenabízí. Pokud se kupující s prodejcem domluví jinak, je to jejich dohoda mimo web.

Týká se jen zboží a vozidel. Reality, služby a práce se nemění.

U firemních inzerátů může upozornění dál zůstat – je nekritické a nebrání zobrazení v Googlu. Firma ho může vyřešit tím, že své podmínky vrácení nastaví sama v Google Search Console / Merchant Center.

## Test
`pnpm --filter @dej/api jsonld:e2e` (pracovní nabídky + 4 kontroly podmínek vrácení).

## Po nasazení
Search Console → Vylepšení → Obchodní informace (Merchant listings) → řádek „Chybí pole hasMerchantReturnPolicy (v offers)“ → **Ověřit opravu**.
