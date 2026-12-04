import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CATEGORIES, effectiveFilters } from '@dej/shared';
import { absolute, esc, exportParams, fitsFormat, renderFeed, toExportItem, type ExportFormat, type ExportListing } from './export-xml';
import { mapItem, normalizeAttrs, suggestCategory, suggestFieldMap, type CatRef } from './feed-map';
import { parseFeed } from './feed-parse';

const ORIGIN = 'https://dejinzerat.example';
const auto = CATEGORIES.find((c) => c.slug === 'auto-moto')!;
const car = auto.children.find((c) => c.name === 'Osobní automobily')!;
const carFilters = effectiveFilters(auto.slug, auto.filters, car.slug, car.filters ?? []);
const cats: CatRef[] = CATEGORIES.flatMap((p) => p.children.map((c) => ({ id: `${p.slug}/${c.slug}`, slug: c.slug, name: c.name, parentSlug: p.slug, parentName: p.name })));

const listing = (over: Partial<ExportListing> = {}): ExportListing => ({
  id: 'cmexport0001', number: 10234, slug: 'skoda-octavia-combi', title: 'Škoda Octavia Combi 2.0 TDI', description: 'Servisní knížka & 1. majitel "top stav"\u0007',
  price: 289000, priceNegotiable: false, currency: 'CZK', condition: 'USED', offerType: 'SELL', city: 'Brno', region: 'JHM', zip: '60200',
  attributes: { brand: 'Škoda', year: 2018, mileage: 125000, fuel: ['Nafta'], gearbox: 'Manuální', secret: 'nepatří sem' },
  publishedAt: new Date('2026-11-20T10:00:00Z'), updatedAt: new Date('2026-11-21T10:00:00Z'),
  images: [{ url: 'https://blob.example/1.jpg' }, { url: '/uploads/2.jpg' }],
  category: { name: car.name, slug: car.slug, parent: { name: auto.name, slug: auto.slug } },
  user: { isBusiness: false, companyName: null, name: 'Jan Novák' },
  ...over,
});
const head = { title: 'Test', link: ORIGIN, description: 'Test', generated: new Date('2026-11-30T00:00:00Z'), count: 1 };

describe('XML export inzerátů', () => {
  it('escapuje text a odstraní znaky, které XML nedovoluje', () => {
    assert.equal(esc('A & B <c> "d"\u0000\u0007'), 'A &amp; B &lt;c&gt; &quot;d&quot;');
    assert.equal(esc('emoji 🚗 ok'), 'emoji 🚗 ok');
  });

  it('relativní adresy fotek doplní o adresu webu', () => {
    assert.equal(absolute('/uploads/a.jpg', `${ORIGIN}/`), `${ORIGIN}/uploads/a.jpg`);
    assert.equal(absolute('https://cdn.x/a.jpg', ORIGIN), 'https://cdn.x/a.jpg');
  });

  it('položka: odkaz na inzerát, kraj, parametry podle filtrů kategorie, bez jména soukromé osoby', () => {
    const it = toExportItem(listing(), carFilters, ORIGIN);
    assert.equal(it.url, `${ORIGIN}/${auto.slug}/${car.slug}/skoda-octavia-combi-10234`);
    assert.equal(toExportItem(listing({ number: null }), carFilters, ORIGIN).url, `${ORIGIN}/inzerat/cmexport0001/skoda-octavia-combi`);
    assert.equal(it.region, 'Jihomoravský kraj');
    assert.deepEqual(it.images, ['https://blob.example/1.jpg', `${ORIGIN}/uploads/2.jpg`]);
    assert.equal(it.category, 'Auto-moto › Osobní automobily');
    assert.equal(it.brand, 'Škoda');
    assert.deepEqual(it.params.find((p) => p.name === 'Najeto'), { name: 'Najeto', value: '125000', unit: 'km' });
    assert.ok(!it.params.some((p) => p.value === 'nepatří sem'));
    assert.deepEqual(it.seller, { type: 'soukromá osoba', name: null });
    const firm = toExportItem(listing({ user: { isBusiness: true, companyName: 'Autobazar Novák s.r.o.', name: 'Jan Novák' } }), carFilters, ORIGIN);
    assert.deepEqual(firm.seller, { type: 'firma', name: 'Autobazar Novák s.r.o.' });
  });

  it('bez ceny: do Google a Heureky nejde, do DEJINZERAT XML ano (prázdná cena = dohodou)', () => {
    const it = toExportItem(listing({ price: null }), carFilters, ORIGIN);
    assert.equal(it.price, null);
    assert.equal(fitsFormat(it, 'google'), false);
    assert.equal(fitsFormat(it, 'heureka'), false);
    assert.equal(fitsFormat(it, 'dejinzerat'), true);
    assert.match(renderFeed('dejinzerat', head, [it]), /<cena><\/cena>/);
  });

  it('parametry: více hodnot, ano/ne, prázdné hodnoty se vynechají', () => {
    const defs = [{ key: 'fuel', label: 'Palivo', type: 'multiselect' as const }, { key: 'warranty', label: 'V záruce', type: 'boolean' as const }, { key: 'year', label: 'Rok výroby', type: 'range' as const }];
    assert.deepEqual(exportParams({ fuel: ['Benzín', 'LPG'], warranty: true, year: '' }, defs), [{ name: 'Palivo', value: 'Benzín, LPG' }, { name: 'V záruce', value: 'ano' }]);
    assert.deepEqual(exportParams(null, defs), []);
  });

  // Nejlepší kontrola formátu: náš vlastní import (stejný jako u partnerů) feed přečte zpět se stejnými údaji
  for (const format of ['dejinzerat', 'google', 'heureka'] as ExportFormat[]) {
    it(`${format}: platné XML, které import přečte zpět (název, cena, fotky, odkaz, kategorie, parametry)`, () => {
      const xml = renderFeed(format, head, [toExportItem(listing(), carFilters, ORIGIN), toExportItem(listing({ id: 'cmexport0002', title: 'Druhý vůz' }), carFilters, ORIGIN)]);
      assert.ok(!xml.includes('\u0007'));
      assert.ok(!xml.includes('Jan Novák'));
      const feed = parseFeed(xml);
      assert.equal(feed.total, 2);
      const expected = format === 'dejinzerat' ? 'generic' : format;
      assert.equal(feed.format, expected);
      const { item } = mapItem(feed.items[0], suggestFieldMap(feed.format, feed.fields));
      assert.ok(item);
      assert.equal(item.id, 'cmexport0001');
      assert.equal(item.title, 'Škoda Octavia Combi 2.0 TDI');
      assert.equal(item.description, 'Servisní knížka & 1. majitel "top stav"');
      assert.equal(item.price, 289000);
      assert.equal(item.url, `${ORIGIN}/${auto.slug}/${car.slug}/skoda-octavia-combi-10234`);
      assert.deepEqual(item.images, ['https://blob.example/1.jpg', `${ORIGIN}/uploads/2.jpg`]);
      assert.equal(item.condition, 'USED');
      const cat = suggestCategory(item.category, cats, { attrs: item.attrs })!;
      assert.equal(`${cat.parentName} › ${cat.name}`, 'Auto-moto › Osobní automobily');
      const attrs = normalizeAttrs(item, carFilters);
      assert.equal(attrs.brand, 'Škoda');
      assert.equal(attrs.year, 2018);
      assert.equal(attrs.mileage, 125000);
      if (format === 'dejinzerat') {
        assert.equal(item.city, 'Brno');
        assert.equal(item.zip, '60200');
        assert.equal(item.offer, 'SELL');
      }
    });
  }

  it('stejný název podkategorie pod dvěma hlavními kategoriemi se rozliší podle hlavní kategorie', () => {
    const dupes = cats.filter((c) => cats.filter((x) => x.name === c.name).length > 1);
    assert.ok(dupes.length >= 2, 'strom kategorií nemá žádný zdvojený název podkategorie');
    for (const c of dupes) assert.equal(suggestCategory(`${c.parentName} › ${c.name}`, cats)!.id, c.id);
  });

  it('pronájem bytu v DEJINZERAT XML se přečte jako pronájem', () => {
    const re = CATEGORIES.find((c) => c.slug === 'reality')!;
    const flat = re.children.find((c) => c.name === 'Byty k pronájmu')!;
    const defs = effectiveFilters(re.slug, re.filters, flat.slug, flat.filters ?? []);
    const l = listing({ title: 'Pronájem bytu 2+kk', offerType: 'RENT', price: 18500, attributes: { layout: '2+kk', area: 54 }, category: { name: flat.name, slug: flat.slug, parent: { name: re.name, slug: re.slug } } });
    const feed = parseFeed(renderFeed('dejinzerat', head, [toExportItem(l, defs, ORIGIN)]));
    const { item } = mapItem(feed.items[0], suggestFieldMap(feed.format, feed.fields));
    assert.equal(item!.offer, 'RENT');
    const cat = suggestCategory(item!.category, cats, { offer: item!.offer, attrs: item!.attrs })!;
    assert.equal(cat.name, 'Byty k pronájmu');
    assert.equal(normalizeAttrs(item!, defs).area, 54);
  });

  it('typy „Služby“ a „Za odvoz“ projdou exportem a zpět importem', () => {
    const re = CATEGORIES.find((c) => c.slug === 'reality')!;
    const flat = re.children.find((c) => c.name === 'Byty k pronájmu')!;
    const defs = effectiveFilters(re.slug, re.filters, flat.slug, flat.filters ?? []);
    const cat = { name: flat.name, slug: flat.slug, parent: { name: re.name, slug: re.slug } };
    for (const [offerType, cs] of [['SERVICE', 'služby'], ['PICKUP', 'za odvoz']] as const) {
      const l = listing({ title: `Test ${offerType}`, offerType, price: null, priceNegotiable: offerType === 'SERVICE', attributes: {}, category: cat });
      const xml = renderFeed('dejinzerat', head, [toExportItem(l, defs, ORIGIN)]);
      assert.match(xml, new RegExp(`<typ_nabidky>${cs}</typ_nabidky>`));
      const feed = parseFeed(xml);
      const { item } = mapItem(feed.items[0], suggestFieldMap(feed.format, feed.fields));
      assert.equal(item!.offer, offerType);
    }
  });
});
