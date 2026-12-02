# Reklamní bannery a hledání v okolí na úvodní stránce

## Reklamní bannery

Na úvodní stránce je pod „Doporučenými nabídkami“ řada až **3 reklamních bannerů** vedle sebe
(na mobilu pod sebou). Je-li aktivních bannerů víc než 3, v těchto 3 místech se **střídají**. Každý banner
může mít navíc až 10 variant (obrázků), které se také střídají. Nahradila dřívější sekci „Nabídky v okolí“.
Každý banner má v levém dolním rohu malý štítek „Reklama“ (obchodní sdělení musí být rozpoznatelné).

**Od 2. 12. 2026 už řada 3 bannerů na úvodní stránce není** – bannery se ukazují jen **po jednom mezi inzeráty**
(úvodní stránka: po 4 řadách, nejvýš 3; kategorie a hledání podle nastavení) – viz [BANNERY-MEZI-INZERATY.md](BANNERY-MEZI-INZERATY.md).
Popis řady 3 míst níže platí pro komponentu `components/home-banners.tsx`, která zůstala v kódu, ale na webu se nepoužívá.

### Správa (Administrace › Reklamní bannery, `/admin/bannery`)

1. **Vybrat obrázky** – JPG, PNG, WebP nebo GIF (animace zůstane) do 4 MB. Doporučený rozměr
   **1200 × 600 px** (poměr 2 : 1); jiný poměr se na webu ořízne na střed (administrace na to
   u náhledu upozorní). Můžete vybrat **víc obrázků najednou** – každý je jedna **varianta** banneru
   (nejvýše 10). Křížkem u náhledu variantu před nahráním odeberete.
2. **Popis obrázku** – krátký text pro nevidomé a vyhledávače (povinný, platí pro všechny varianty).
3. **Odkaz** – `https://…` (otevře se v novém okně, `rel="sponsored"`), nebo cesta na našem webu
   začínající `/` (např. `/kategorie/auto-moto`). Bez odkazu je banner jen obrázek. Platí pro všechny varianty.
4. **Střídání variant** (ukáže se při 2 a více obrázcích) – viz níže.
5. **Přidat banner**.

U každého banneru je řada náhledů variant. U každé varianty: počet kliknutí, šipky ← → (pořadí
střídání), **Vyměnit obrázek** (kruhové šipky; kliknutí varianty se vynulují) a **Smazat** (koš;
poslední variantu smazat nejde – smaže se celý banner košem nahoře). Dlaždice **+ Přidat variantu**
nahraje další obrázky (i víc najednou). Dále lze změnit popis, odkaz, střídání, zapnout/vypnout
(„Aktivní“), posunout banner šipkami ↑ ↓ v pořadí a smazat ho i se všemi obrázky.

Na webu jsou **všechny aktivní** bannery (štítek „Na webu“). Je-li jich víc než 3, administrace to nahoře
oznámí a u bannerů je „Na webu – střídá se“. Bez aktivního banneru se řada vůbec nezobrazí. Změny se na webu projeví do půl minuty
(krátká mezipaměť).

### Víc než 3 bannery – střídání ve 3 místech

- Na stránce jsou vždy jen **3 místa**. Ostatní aktivní bannery čekají ve frontě v pořadí z administrace (šipky ↑ ↓).
- Když místo ukáže svůj banner – u banneru s více variantami **všechny jeho varianty**, u banneru s jedním
  obrázkem (nebo s volbou „nestřídat“) po **6 sekundách** – předá ho na konec fronty a plynule ukáže první čekající.
- Žádný banner není nikdy vidět ve dvou místech zároveň a všechny se dostanou na řadu stejně často.
- Každý návštěvník začíná na **náhodném místě pořadí**, takže i bannery na konci seznamu jsou vidět hned.
- Při „omezit pohyb“ v systému se nestřídá – návštěvník při každém načtení uvidí jinou náhodnou trojici.
- Logika je v `packages/shared/src/banner-rotation.ts` (`startRotation`, `stepRotation`), testy v `banners.spec.ts`.

### Jak se varianty střídají

- Při načtení stránky se u každého banneru ukáže **náhodná varianta** (každý návštěvník tak vidí
  jinou a varianty dostanou zhruba stejně zobrazení).
- Potom se varianty **plynule prolínají** (0,7 s) v pořadí z administrace, výchozí **každých 6 sekund**.
  Volby: 4, 6, 8, 10, 15, 30 s, nebo **„nestřídat – jen náhodně při načtení stránky“**.
- Místa vedle sebe se nemění naráz (každé další začíná o 2 s později).
- Střídání se **zastaví**, když na banner návštěvník najede myší nebo na něj přejde klávesnicí, když
  banner není na obrazovce vidět a když je karta prohlížeče na pozadí.
- Má-li návštěvník v systému zapnuté **omezení pohybu**, varianty se nestřídají (jen náhodná při načtení).
- Obrázky se nenačítají všechny naráz: jen aktuální a následující varianta.
- Kliknutí se počítá **banneru celkem i konkrétní variantě** – v administraci je tak vidět, která
  varianta funguje líp.

U každého banneru je vidět **počet kliknutí** (počítá se na pozadí, odkaz vede přímo na cíl).

Oprávnění: `banners.manage` – hlavní administrátor, administrátor a správce obchodních účtů.
Všechny změny se zapisují do auditního logu (`banner.create`, `banner.update`, `banner.move`, `banner.delete`,
`banner.image.add`, `banner.image.replace`, `banner.image.move`, `banner.image.delete`).

### Technicky

- Tabulky `Banner` (migrace `20261128170000_banners`) a `BannerImage` = varianty (migrace
  `20261129120000_banner_variants`; přidá i `Banner.rotateSeconds`, výchozí 6). Migrace jen přidává –
  dosavadní obrázek každého banneru se stal jeho první variantou (i s kliknutími).
- `Banner.imageUrl` zůstává a drží obrázek **první varianty** (kvůli zpětné kompatibilitě). Banner
  bez řádku v `BannerImage` (vytvořený starší verzí) má jednu variantu – svůj `imageUrl`; administrace
  mu řádek při načtení doplní.
- Veřejně: `GET /banners` (všechny aktivní v pořadí, max. 30, každý s `images[]` a `rotateSeconds`),
  `POST /banners/:id/click?v=<id varianty>` (počítadlo banneru i varianty).
- Správa: `GET/POST /admin/banners`, `PUT/DELETE /admin/banners/:id`, `POST /admin/banners/:id/move`
  (formulář multipart: `file`, `alt`, `linkUrl`, `active`, `rotateSeconds`; `PUT` s `file` vymění první variantu).
  Varianty: `POST /admin/banners/:id/images` (multipart `file`), `PUT/DELETE /admin/banners/:id/images/:imageId`,
  `POST /admin/banners/:id/images/:imageId/move` (`{ direction: 'up' | 'down' }`). Obrázky se nahrávají
  po jednom (limit velikosti požadavku na Vercelu), zmenší se na max. 1200 px a uloží jako WebP.
  Nastavení: `MAX_BANNER_IMAGES` (10), `ROTATE_CHOICES`, `DEFAULT_ROTATE_SECONDS` v `banners.logic.ts`.
- Web: `components/home-banners.tsx` (3 místa, střídání bannerů i variant), `components/admin/banners.tsx` (správa).
- Testy: `apps/api/src/banners/banners.spec.ts` (odkazy, pole formuláře, volby střídání, pořadí) a
  `apps/api/scripts/banners-e2e.mjs` – celý průběh proti databázi (`pnpm --filter @dej/api banners:e2e`,
  pouští ho i GitHub kontrola).

## Hledání v okolí (lokalita ve vyhledávání)

Vyhledávací pole na úvodní stránce má vpravo volbu lokality („Celá ČR“ / „Brno +30 km“).
Po kliknutí: **Použít moji polohu**, nebo obec či PSČ (našeptávač všech obcí ČR), a okruh
10 / 30 / 50 / 100 km. Tlačítko **Zobrazit nabídky v okolí** ukáže vše v okolí bez hledaného
slova; s napsaným slovem hledá **Hledat** jen v okolí. Volba se pamatuje jen v prohlížeči
(stejně jako ve filtrech výsledků); „Celá ČR“ ji zruší.

Obec se do výsledků předává jako `mesto=…&okruh=…` (ve filtrech je pak vidět název obce),
poloha z prohlížeče jako `lat=…&lng=…&okruh=…`. Kód: `components/search-location.tsx`, `components/search-box.tsx` (`withLocation`).
