# Rychlé načítání obrázků

Fotky inzerátů a bannery se ukládají do Vercel Blob v jedné velké velikosti (fotka do 1600 px, náhled 640 × 480,
banner do 1200 px, vše WebP). Na stránce jsou ale často mnohem menší – karta inzerátu na počítači má asi 300 px,
banner na mobilu asi 400 px. Web proto obrázky posílá přes optimalizaci obrázků Vercelu ve velikosti podle obrazovky.

## Jak to funguje

- Každý obrázek má `srcset` s několika šířkami (např. 256 / 384 / 512 / 640 px) a `sizes` (jak široký bude na stránce).
  Prohlížeč si sám vybere nejmenší dostatečnou velikost podle šířky místa a hustoty displeje.
- Adresy vedou na `/_next/image?url=…&w=…&q=75` na našem webu. Vercel obrázek jednou zmenší a pak ho drží v mezipaměti
  (soubory v Blob se nikdy nemění – nová fotka = nová adresa), takže další návštěvníci dostanou hotový soubor.
- Obrázky jsou na stejné adrese jako web, prohlížeč tedy nemusí navazovat další spojení na úložiště.
- Optimalizují se jen naše soubory: Vercel Blob a statické obrázky webu v `/img/`. Ostatní (lokální `/uploads/` při
  vývoji, profilové fotky z Google) zůstanou beze změny. Proxy `/_next/image` nepřijme žádný cizí web (dřív povoleno vše).
- Fotka v celé obrazovce (lightbox) se dál otevírá v plné velikosti originálu – kvůli přiblížení.
- První fotka v galerii inzerátu se načítá přednostně (`fetchpriority="high"`) – je to největší prvek stránky.
- Sváteční logo zůstává přímý statický soubor: je to největší prvek úvodní stránky a cesta přes zmenšování ho zdržovala
  (změřeno Lighthousem), úspora by byla jen ~13 KB. Karty inzerátů proto také nemají přednost před logem.

| Místo | Šířky | Soubor |
|---|---|---|
| Karta inzerátu | 256–640 | `cardImg` |
| Hlavní fotka v galerii | 640–1200 (nejvýš originál) | `galleryImg` |
| Proužek fotek, Moje inzeráty, zprávy, porovnání | 64–640 podle místa | `thumbImg` |
| Banner mezi inzeráty / na úvodní stránce | 384–1200 | `feedBannerImg`, `homeBannerImg` |
| Fotka ve zprávě | 384–640 | `messageImg` |

Kód: `packages/shared/src/image-url.ts` (výpočet adres a srcset), `apps/web/src/lib/img.ts` (předvolby pro jednotlivá místa),
`apps/web/next.config.ts` (`images`: povolené šířky, kvalita, mezipaměť 31 dní). Povolené šířky musí sedět na obou místech –
hlídá to test `apps/api/src/common/image-url.spec.ts` (jinak by `/_next/image` vrátil chybu 400).

## Změřeno (2. 12. 2026, data z ostrého webu)

Objem stažených obrázků při otevření stránky (Pixel 7 = mobil, 1366 px = počítač):

| Stránka | Mobil před → po | Počítač před → po |
|---|---|---|
| Úvodní stránka | 668 KB → 426 KB | 963 KB → 456 KB |
| Detail inzerátu | 655 KB → 396 KB | 675 KB → 253 KB |
| Kategorie Auto-moto | ~800 KB → 483 KB | 926 KB → 334 KB |

## Cena

Vercel účtuje zmenšování obrázků podle počtu „transformací“ (jedna fotka × jedna šířka, uložená v mezipaměti),
na Pro tarifu asi 0,05 USD za 1 000. Při dnešním počtu inzerátů jde o jednotky tisíc měsíčně, tedy desítky centů –
vejde se do měsíčního kreditu Pro tarifu. Spotřeba je vidět ve Vercelu: projekt › Usage › Image Optimization.

## Nouzové vypnutí

Kdyby se obrázky přestaly zobrazovat: Vercel › projekt dejinzerat › Settings › Environment Variables › přidat
`NEXT_PUBLIC_IMG_OPT` = `0` (Production) › Deployments › u posledního nasazení „Redeploy“. Web pak zase posílá původní soubory.
