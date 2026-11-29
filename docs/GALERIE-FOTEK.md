# Galerie fotek (prohlížení přes celou obrazovku)

## Co to dělá
Klik (ťuknutí) na fotku **nikdy neotevře samotný soubor** z úložiště v novém okně.
Fotka se otevře v galerii přímo na stránce:

- černé pozadí přes celou obrazovku, fotka celá (nic se neořízne),
- listování: šipky ‹ ›, swipe doleva/doprava, na počítači klávesy ← →,
- zavření: křížek vpravo nahoře, **tlačítko / gesto Zpět v prohlížeči**, swipe dolů, klávesa Esc nebo ťuknutí do černé plochy,
- po zavření zůstanete na inzerátu a na fotce, na které jste skončili,
- počítadlo „2 / 5“ dole,
- dlouhé podržení prstu na fotce na iPhonu nenabízí „Otevřít v nové kartě / Stáhnout“ (`-webkit-touch-callout: none`).

Kde se používá:

| Místo | Soubor |
|---|---|
| Detail inzerátu (hlavní fotka, tlačítko „1 / 5“) | `apps/web/src/components/gallery.tsx` |
| Fotky ve zprávách (uživatel) | `apps/web/src/components/thread.tsx` |
| Administrace › Inzeráty (náhledy ke schválení) | `apps/web/src/components/admin/moderation.tsx` |
| Administrace › Nahlášení (příloha zprávy) | `apps/web/src/components/admin/reports.tsx` |
| Administrace › Konverzace | `apps/web/src/components/messages/admin-conversation.tsx` |

Dřív byly fotky v administraci a ve zprávách odkazy `target="_blank"` na soubor
v úložišti (Vercel Blob). Na iPhonu se tak fotka otevřela v nové kartě s nabídkou
stažení a nešlo se vrátit tlačítkem Zpět.

## Jak to funguje (pro vývojáře)
Komponenta `apps/web/src/components/lightbox.tsx`:

- `Lightbox` – samotná galerie (`role="dialog"`, vykreslená přes portál do `<body>`, `z-[90]`, nad spodní mobilní lištou i cookie lištou).
- `PhotoButton` – náhled fotky jako tlačítko, které galerii otevře (pro jednotlivé fotky i sady).
- Při otevření se přidá záznam do historie (`history.pushState({ dejLightbox: true })`), takže Zpět galerii zavře.
  Zavření křížkem/Esc volá `history.back()`, aby v historii nezůstal prázdný krok. Next.js tento záznam
  zná (jeho `pushState` si do něj zkopíruje své interní údaje), stránka se znovu nenačítá.
- Fokus skočí na křížek a zůstává uvnitř galerie (Tab), po zavření se vrátí na fotku. Posouvání stránky je během prohlížení vypnuté.
- Sousední fotky se načítají dopředu, aby listování neblikalo.
- Bez databázových změn a bez nových knihoven.

## Jak otestovat (klikání)
1. Na mobilu otevřete libovolný inzerát s více fotkami.
2. Ťukněte na fotku → otevře se černá galerie, adresa stránky se nezmění.
3. Přejeďte prstem doleva/doprava → mění se fotka a počítadlo.
4. Stiskněte Zpět (šipka prohlížeče nebo gesto) → galerie se zavře, jste pořád na inzerátu.
5. Znovu otevřete a zavřete křížkem; pak Zpět → vrátíte se na předchozí stránku (ne na prázdný krok).
6. V administraci › Inzeráty ťukněte na náhled fotky → otevře se stejná galerie, ne nové okno.

Automatický test (Playwright, emulace iPhone 13 + počítač) prošel ve všech bodech výše
včetně swipe dolů, šipek, Esc, fokusu a obnovení posouvání stránky.
