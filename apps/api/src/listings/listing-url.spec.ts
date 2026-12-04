import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  CATEGORIES, isListingRootSegment, legacyListingPath, listingNumberFromSegment, listingNumberFromUrl, listingPath, RESERVED_ROOT_SEGMENTS, slugify,
} from '@dej/shared';

// Adresy inzerátů /kategorie/podkategorie/nazev-CISLO (docs/ADRESY-INZERATU.md)
describe('Adresa inzerátu', () => {
  const card = { id: 'cmwxjmx8d0014kz072w6sudgx', number: 10234, slug: 'opel-meriva-1-4-turbo', categorySlug: 'osobni-automobily', parentCategorySlug: 'auto-moto' };

  it('karta i záznam z databáze dají stejnou adresu s kategorií, podkategorií a číslem', () => {
    assert.equal(listingPath(card), '/auto-moto/osobni-automobily/opel-meriva-1-4-turbo-10234');
    const row = { id: card.id, number: 10234, slug: card.slug, category: { slug: 'osobni-automobily', parent: { slug: 'auto-moto' } } };
    assert.equal(listingPath(row), listingPath(card));
  });

  it('inzerát přímo v hlavní kategorii má jen jednu kategorii v adrese', () => {
    assert.equal(listingPath({ ...card, categorySlug: 'auto-moto' }), '/auto-moto/opel-meriva-1-4-turbo-10234');
    assert.equal(listingPath({ id: card.id, number: 5, slug: 'kolo', category: { slug: 'sport', parent: null } }), '/sport/kolo-5');
  });

  it('bez čísla nebo s vyhrazenou či podivnou kategorií zůstane stará podoba /inzerat/<id>/<nazev>', () => {
    assert.equal(listingPath({ ...card, number: undefined }), `/inzerat/${card.id}/opel-meriva-1-4-turbo`);
    assert.equal(listingPath({ ...card, number: 0 }), legacyListingPath(card));
    assert.equal(listingPath({ ...card, parentCategorySlug: 'kategorie' }), legacyListingPath(card));
    assert.equal(listingPath({ ...card, parentCategorySlug: 'stranka' }), legacyListingPath(card));
    assert.equal(listingPath({ ...card, categorySlug: 'a/b' }), legacyListingPath(card));
    assert.equal(listingPath({ id: 'x', slug: 'kolo', number: 7 }), '/inzerat/x/kolo');
  });

  it('název bez písmen a číslic → v adrese jen číslo', () => {
    assert.equal(listingPath({ ...card, slug: '' }), '/auto-moto/osobni-automobily/10234');
    assert.equal(listingNumberFromSegment('10234'), 10234);
  });

  it('číslo se čte vždy z konce, i když název sám končí číslem', () => {
    assert.equal(listingNumberFromSegment('iphone-13-10234'), 10234);
    assert.equal(listingNumberFromSegment('opel-meriva-1-4-turbo-10234'), 10234);
    assert.equal(listingNumberFromSegment(listingPath({ ...card, slug: slugify('iPhone 13 Pro 256 GB') }).split('/').pop()!), 10234);
    assert.equal(listingNumberFromSegment('OPEL-10234'), 10234);
  });

  it('bez čísla na konci, nula nebo příliš velké číslo → není to inzerát', () => {
    for (const s of ['osobni-automobily', 'opel-', '', 'abc10234', 'x-0', 'x-99999999999', 'x-2147483648']) assert.equal(listingNumberFromSegment(s), null, s);
    assert.equal(listingNumberFromSegment('x-2147483647'), 2147483647);
  });

  it('číslo z celé adresy (oznámení nezákonného obsahu, námitky)', () => {
    assert.equal(listingNumberFromUrl('https://www.dejinzerat.cz/auto-moto/osobni-automobily/opel-meriva-1-4-turbo-10234'), 10234);
    assert.equal(listingNumberFromUrl('https://www.dejinzerat.cz/auto-moto/opel-10234?x=1#foto'), 10234);
    assert.equal(listingNumberFromUrl('/auto-moto/osobni-automobily/opel-10234'), 10234);
    assert.equal(listingNumberFromUrl('https://www.dejinzerat.cz/inzerat/cmwxjmx8d0014kz072w6sudgx/opel'), null);
    assert.equal(listingNumberFromUrl('https://www.dejinzerat.cz/kategorie/auto-moto/12'), null);
    assert.equal(listingNumberFromUrl('https://www.dejinzerat.cz/opel-10234'), null);
    assert.equal(listingNumberFromUrl('https://www.dejinzerat.cz/a/b/c/opel-10234'), null);
  });

  it('žádná hlavní kategorie nemá adresu, kterou už používá jiná stránka webu', () => {
    for (const c of CATEGORIES) assert.ok(isListingRootSegment(c.slug), c.slug);
    for (const c of CATEGORIES) assert.ok(isListingRootSegment(slugify(c.name)), c.name);
  });

  it('seznam vyhrazených adres obsahuje všechny pevné složky webu (apps/web/src/app)', () => {
    const appDir = join(__dirname, '../../../web/src/app');
    const folders = readdirSync(appDir, { withFileTypes: true }).filter((d) => d.isDirectory() && !/^[[(@_]/.test(d.name)).map((d) => d.name);
    assert.ok(folders.includes('kategorie') && folders.length > 10, 'složka aplikace nenalezena');
    const missing = folders.filter((f) => /^[a-z0-9-]+$/.test(f) && !RESERVED_ROOT_SEGMENTS.includes(f));
    assert.deepEqual(missing, [], `doplňte do RESERVED_ROOT_SEGMENTS (packages/shared/src/listing-url.ts): ${missing.join(', ')}`);
  });
});
