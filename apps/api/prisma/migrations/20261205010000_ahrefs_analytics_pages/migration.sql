-- Ahrefs Web Analytics (docs/AHREFS-ANALYTICS.md): doplní zmínku do Zásad zpracování osobních údajů a Zásad cookies.
-- Jen pokud stránka Ahrefs ještě nezmiňuje a obsahuje původní větu / nadpis – texty upravené v administraci jinak zůstanou beze změny.
-- Otisk seedu (seededHash) se posune jen u neupraveného znění, aby ho seed mohl dál aktualizovat. Stejné texty má apps/api/src/seed-pages.ts.

UPDATE "Page" SET
  "content" = replace("content", 'jen s vaším souhlasem s analytickými cookies.', 'jen s vaším souhlasem s analytickými cookies,' || '
- Ahrefs Pte. Ltd. (Singapur) – měření návštěvnosti bez cookies (Ahrefs Web Analytics); předání chrání standardní smluvní doložky EU.'),
  "seededHash" = CASE WHEN "seededHash" = left(encode(sha256(convert_to(btrim(replace("content", E'\r\n', E'\n'), E' \n\r\t'), 'UTF8')), 'hex'), 32) THEN left(encode(sha256(convert_to(btrim(replace(replace("content", 'jen s vaším souhlasem s analytickými cookies.', 'jen s vaším souhlasem s analytickými cookies,' || '
- Ahrefs Pte. Ltd. (Singapur) – měření návštěvnosti bez cookies (Ahrefs Web Analytics); předání chrání standardní smluvní doložky EU.'), E'\r\n', E'\n'), E' \n\r\t'), 'UTF8')), 'hex'), 32) ELSE "seededHash" END
WHERE "slug" = 'ochrana-udaju'
  AND "content" NOT LIKE '%Ahrefs%'
  AND "content" LIKE '%jen s vaším souhlasem s analytickými cookies.%';

UPDATE "Page" SET
  "content" = replace("content", E'\n\n## Jak cookies spravovat', E'\n\n' || '## Měření návštěvnosti bez cookies

Na veřejných stránkách měříme návštěvnost také nástrojem Ahrefs Web Analytics (Ahrefs Pte. Ltd.). Nepoužívá cookies ani jiné úložiště v prohlížeči, IP adresu neukládá a návštěvníky nesleduje napříč dny, proto ho nemusíte povolovat v liště cookies. Zjistí jen, kterou stránku jste otevřeli (bez hledaných výrazů a dalších parametrů adresy), odkud jste přišli, jazyk prohlížeče a velikost obrazovky. V administraci, ve vašem účtu, ve zprávách ani na stránkách otevřených odkazem z e-mailu neměříme. Právní základ: náš oprávněný zájem na zlepšování webu (čl. 6 odst. 1 písm. f GDPR).' || E'\n\n## Jak cookies spravovat'),
  "seededHash" = CASE WHEN "seededHash" = left(encode(sha256(convert_to(btrim(replace("content", E'\r\n', E'\n'), E' \n\r\t'), 'UTF8')), 'hex'), 32) THEN left(encode(sha256(convert_to(btrim(replace(replace("content", E'\n\n## Jak cookies spravovat', E'\n\n' || '## Měření návštěvnosti bez cookies

Na veřejných stránkách měříme návštěvnost také nástrojem Ahrefs Web Analytics (Ahrefs Pte. Ltd.). Nepoužívá cookies ani jiné úložiště v prohlížeči, IP adresu neukládá a návštěvníky nesleduje napříč dny, proto ho nemusíte povolovat v liště cookies. Zjistí jen, kterou stránku jste otevřeli (bez hledaných výrazů a dalších parametrů adresy), odkud jste přišli, jazyk prohlížeče a velikost obrazovky. V administraci, ve vašem účtu, ve zprávách ani na stránkách otevřených odkazem z e-mailu neměříme. Právní základ: náš oprávněný zájem na zlepšování webu (čl. 6 odst. 1 písm. f GDPR).' || E'\n\n## Jak cookies spravovat'), E'\r\n', E'\n'), E' \n\r\t'), 'UTF8')), 'hex'), 32) ELSE "seededHash" END
WHERE "slug" = 'cookies'
  AND "content" NOT LIKE '%Ahrefs%'
  AND "content" LIKE E'%\n\n## Jak cookies spravovat%';
