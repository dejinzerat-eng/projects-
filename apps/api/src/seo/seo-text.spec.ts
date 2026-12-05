import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { cutWords, DESC_FILLERS, DESC_MAX, DESC_MIN, fitDescription, fitTitle, TITLE_MAX } from '@dej/shared';
import { sitemapLocations } from './seo.logic';

/** Délky titulků a popisů pro audit Ahrefs (docs/SEO-DELKY.md). */
describe('seo délky', () => {
  it('cutWords zkracuje po slovech a doplní …', () => {
    const t = cutWords('Prodám nový mini dumper GORILA s výkonným motorem a pásovým podvozkem', 40);
    assert.ok(t.length <= 40, t);
    assert.ok(t.endsWith('…'));
    assert.ok(!/\s…$/.test(t));
    assert.equal(cutWords('krátký text', 40), 'krátký text');
  });

  it('fitTitle vybere první variantu do 60 znaků', () => {
    assert.equal(fitTitle(['Kytara – 600 Kč, Praha | DEJINZERAT.cz', 'Kytara | DEJINZERAT.cz']), 'Kytara – 600 Kč, Praha | DEJINZERAT.cz');
    const long = '🔥 MECHANIK NÁSTAVEB NA KAMIÓNY – NĚMECKO | 24 €/HOD. | 60 KM OD HRANIC';
    const t = fitTitle([`${long} – 95 000 Kč, Jihočeský kraj | DEJINZERAT.cz`, `${long} | DEJINZERAT.cz`], { head: long, tail: ' | DEJINZERAT.cz' });
    assert.ok(t.length <= TITLE_MAX, `${t.length}: ${t}`);
    assert.ok(t.endsWith(' | DEJINZERAT.cz'));
    assert.ok(t.startsWith('🔥 MECHANIK'));
  });

  it('fitDescription: dlouhý zkrátí, krátký doplní do 110–160', () => {
    const long = fitDescription('84 900 Kč · Moravskoslezský kraj · ' + 'Prodám nový mini dumper GORILA G-800L PRO s výkonným motorem. '.repeat(5));
    assert.ok(long.length <= DESC_MAX && long.length >= DESC_MIN, String(long.length));
    const short = fitDescription('Osobní automobily: aktuální inzeráty, nové i použité.', DESC_FILLERS);
    assert.ok(short.length >= DESC_MIN && short.length <= DESC_MAX, `${short.length}: ${short}`);
    const ok = 'x'.repeat(130);
    assert.equal(fitDescription(ok, DESC_FILLERS), ok);
  });

  it('kategorie z webu se vejdou', () => {
    for (const name of ['Domy', 'Děti a kojenecké potřeby', 'Sport, hobby a volný čas']) {
      const d = fitDescription(`${name}: aktuální inzeráty, nové i použité. Prodávejte a nakupujte bezpečně na DEJINZERAT.cz.`, [`Nové i použité zboží v kategorii ${name} od soukromých inzerentů i firem.`, ...DESC_FILLERS]);
      assert.ok(d.length >= DESC_MIN && d.length <= DESC_MAX, `${d.length}: ${d}`);
    }
  });
});

describe('sitemapLocations', () => {
  const regions = new Map([['Brno', 'JHM'], ['Praha', 'PHA']]);
  it('vynechá obec s jiným krajem a obce mimo seznam, sečte stejné kategorie', () => {
    const out = sitemapLocations([
      { cat: 'auto-moto', city: 'Brno', region: 'PHA', n: 3n },
      { cat: 'auto-moto', city: 'Praha', region: 'PHA', n: 2n },
      { cat: 'auto-moto', city: 'Praha', region: '', n: 1n },
      { cat: 'auto-moto', city: 'Lhota', region: 'STC', n: 5n },
    ], regions);
    assert.deepEqual(out, [{ category: 'auto-moto', city: 'Praha', count: 3 }]);
  });
});
