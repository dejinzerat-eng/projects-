import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { BannerFields, moveInList, validBannerLink, variantsOf } from './banners.logic';

describe('validBannerLink', () => {
  it('přijme https/http adresu a cestu na našem webu', () => {
    for (const v of ['https://firma.cz', 'https://firma.cz/akce?utm_source=dej', 'http://stary-web.cz', '/kategorie/auto-moto', '/']) assert.equal(validBannerLink(v), true, v);
  });
  it('odmítne javascript:, data:, adresu bez protokolu, //cizí-doménu a přihlašovací údaje v URL', () => {
    for (const v of ['javascript:alert(1)', 'data:text/html,x', 'firma.cz', '//evil.cz', 'https://user:pass@firma.cz', 'ftp://firma.cz', 'https://firma.cz/a b']) assert.equal(validBannerLink(v), false, v);
  });
});

describe('BannerFields', () => {
  it('formulář (multipart) – text přepínače převede na boolean, prázdný odkaz na null', () => {
    const r = BannerFields.parse({ alt: '  Jarní akce  ', linkUrl: '  ', active: 'false' });
    assert.deepEqual(r, { alt: 'Jarní akce', linkUrl: null, active: false });
    assert.equal(BannerFields.parse({ alt: 'Akce', active: 'on' }).active, true);
  });
  it('vyžaduje popis a hlídá odkaz', () => {
    assert.equal(BannerFields.safeParse({ alt: '' }).success, false);
    const bad = BannerFields.safeParse({ alt: 'Akce', linkUrl: 'javascript:alert(1)' });
    assert.equal(bad.success, false);
    assert.match(bad.error!.issues[0].message, /https:\/\//);
  });
  it('úprava (partial) smí poslat jen část polí', () => {
    assert.deepEqual(BannerFields.partial().parse({ active: 'true' }), { active: true });
  });
});

describe('střídání variant', () => {
  it('rotateSeconds z formuláře převede na číslo a pustí jen volby z nabídky', () => {
    assert.equal(BannerFields.parse({ alt: 'Akce', rotateSeconds: '8' }).rotateSeconds, 8);
    assert.equal(BannerFields.parse({ alt: 'Akce', rotateSeconds: '0' }).rotateSeconds, 0);
    assert.equal(BannerFields.parse({ alt: 'Akce' }).rotateSeconds, undefined);
    assert.equal(BannerFields.parse({ alt: 'Akce', rotateSeconds: '' }).rotateSeconds, undefined, 'prázdné pole nesmí nastavit 0');
    for (const v of ['7', '-1', '1000', 'abc', '6.5']) assert.equal(BannerFields.safeParse({ alt: 'Akce', rotateSeconds: v }).success, false, v);
    assert.deepEqual(BannerFields.partial().parse({ rotateSeconds: '15' }), { rotateSeconds: 15 });
  });
  it('variantsOf: varianty v pořadí, banner ze starší verze bez variant má jednu – svůj obrázek', () => {
    assert.deepEqual(variantsOf({ imageUrl: '/a.webp', images: [{ id: 'x', imageUrl: '/b.webp' }, { id: 'y', imageUrl: '/c.webp' }] }), [{ id: 'x', imageUrl: '/b.webp' }, { id: 'y', imageUrl: '/c.webp' }]);
    assert.deepEqual(variantsOf({ imageUrl: '/a.webp', images: [] }), [{ id: null, imageUrl: '/a.webp' }]);
    assert.deepEqual(variantsOf({ imageUrl: '/a.webp' }), [{ id: null, imageUrl: '/a.webp' }]);
  });
  it('moveInList prohodí se sousedem, na kraji nic nezmění, neznámé id = null', () => {
    assert.deepEqual(moveInList(['a', 'b', 'c'], 'b', 'up'), ['b', 'a', 'c']);
    assert.deepEqual(moveInList(['a', 'b', 'c'], 'b', 'down'), ['a', 'c', 'b']);
    assert.deepEqual(moveInList(['a', 'b', 'c'], 'a', 'up'), ['a', 'b', 'c']);
    assert.deepEqual(moveInList(['a', 'b', 'c'], 'c', 'down'), ['a', 'b', 'c']);
    assert.equal(moveInList(['a'], 'z', 'up'), null);
  });
});
