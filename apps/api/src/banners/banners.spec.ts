import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { canRotate, DEFAULT_BANNER_SECONDS, DEFAULT_FEED_BANNER_EVERY, FEED_BANNER_CHOICES, type FeedEntry, feedBannerCount, mixFeed, type RotationState, slotDelay, startRotation, stepRotation } from '@dej/shared';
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

describe('střídání bannerů ve 3 místech (víc než 3 aktivní)', () => {
  const one = (rotateSeconds = 6) => ({ variants: 1, rotateSeconds });
  const shown = (s: RotationState) => s.slots.map((x) => x.banner);

  it('start: první 3 v místech, zbytek ve frontě; offset posune začátek', () => {
    const banners = [one(), one(), one(), one(), one()];
    assert.deepEqual(startRotation(banners), { slots: [0, 1, 2].map((banner) => ({ banner, variant: 0, seen: 1 })), queue: [3, 4] });
    const s = startRotation(banners, 3);
    assert.deepEqual(shown(s), [3, 4, 0]);
    assert.deepEqual(s.queue, [1, 2]);
    assert.deepEqual(shown(startRotation([one(), one()])), [0, 1], 'méně bannerů než míst');
  });

  it('banner s jednou variantou se vymění za první čekající, odchozí jde na konec fronty', () => {
    const banners = [one(), one(), one(), one(), one()];
    let s = startRotation(banners);
    s = stepRotation(s, 0, banners);
    assert.deepEqual(shown(s), [3, 1, 2]);
    assert.deepEqual(s.queue, [4, 0]);
    s = stepRotation(s, 1, banners);
    assert.deepEqual(shown(s), [3, 4, 2]);
    assert.deepEqual(s.queue, [0, 1]);
  });

  it('nikdy neukáže stejný banner dvakrát naráz a všechny se dostanou na řadu stejně často', () => {
    const banners = Array.from({ length: 7 }, () => one());
    let s = startRotation(banners, 2);
    const count = new Array(7).fill(0);
    for (let t = 0; t < 700; t++) {
      s = stepRotation(s, t % 3, banners);
      assert.equal(new Set(shown(s)).size, 3, `krok ${t}`);
      assert.equal(new Set([...shown(s), ...s.queue]).size, 7, 'banner se ztratil');
      for (const b of shown(s)) count[b]++;
    }
    assert.ok(Math.max(...count) - Math.min(...count) <= 3, count.join(','));
  });

  it('banner s variantami nejdřív ukáže všechny své varianty, pak se vymění', () => {
    const banners = [{ variants: 3, rotateSeconds: 6 }, one(), one(), one()];
    let s = startRotation(banners, 0, () => 1);
    assert.deepEqual(s.slots[0], { banner: 0, variant: 1, seen: 1 });
    s = stepRotation(s, 0, banners);
    assert.deepEqual(s.slots[0], { banner: 0, variant: 2, seen: 2 });
    s = stepRotation(s, 0, banners);
    assert.deepEqual(s.slots[0], { banner: 0, variant: 0, seen: 3 });
    s = stepRotation(s, 0, banners);
    assert.equal(s.slots[0].banner, 3);
    assert.deepEqual(s.queue, [0]);
  });

  it('nestřídat varianty (0 s): banner ve frontě se po 6 s vymění; bez fronty se nic nemění', () => {
    const banners = [{ variants: 4, rotateSeconds: 0 }, one(), one(), one()];
    let s = startRotation(banners);
    assert.equal(slotDelay(s, 0, banners), DEFAULT_BANNER_SECONDS);
    s = stepRotation(s, 0, banners);
    assert.equal(s.slots[0].banner, 3);
    const three = [{ variants: 4, rotateSeconds: 0 }, one(), one()];
    const t = startRotation(three);
    assert.equal(canRotate(t, three), false);
    assert.equal(stepRotation(t, 0, three), t);
  });

  it('jen 3 bannery: varianty se střídají dokola, bannery zůstávají na místě', () => {
    const banners = [{ variants: 2, rotateSeconds: 8 }, one(), one()];
    let s = startRotation(banners);
    assert.equal(canRotate(s, banners), true);
    assert.equal(slotDelay(s, 0, banners), 8);
    for (let i = 0; i < 5; i++) s = stepRotation(s, 0, banners);
    assert.equal(s.slots[0].banner, 0);
    assert.equal(s.slots[0].variant, 1);
    assert.equal(stepRotation(s, 1, banners), s);
  });

  it('pick mimo rozsah variant se ořízne', () => {
    const s = startRotation([{ variants: 2, rotateSeconds: 6 }], 0, () => 9);
    assert.equal(s.slots[0].variant, 1);
  });
});

describe('bannery mezi inzeráty (mixFeed)', () => {
  const items = Array.from({ length: 24 }, (_, i) => `L${i + 1}`);
  const shape = (e: FeedEntry<string>[]) => e.map((x) => (x.kind === 'listing' ? x.item : `B${x.banner}`));
  it('banner za každým 6. inzerátem, ne na konci mřížky', () => {
    const out = shape(mixFeed(items, 6, 3));
    assert.deepEqual(out.filter((x) => x.startsWith('B')), ['B0', 'B1', 'B2']);
    assert.equal(out[6], 'B0'); assert.equal(out[13], 'B1'); assert.equal(out[20], 'B2');
    assert.equal(out.at(-1), 'L24');
    // pořadí inzerátů zůstane beze změny
    assert.deepEqual(out.filter((x) => x.startsWith('L')), items);
  });
  it('bannery jdou dokola od zadaného začátku – dva stejné nejsou za sebou', () => {
    assert.deepEqual(shape(mixFeed(items, 4, 2, 1)).filter((x) => x.startsWith('B')), ['B1', 'B0', 'B1', 'B0', 'B1']);
    assert.deepEqual(shape(mixFeed(items, 4, 3, 5)).filter((x) => x.startsWith('B')), ['B2', 'B0', 'B1', 'B2', 'B0']);
  });
  it('vypnuto (0), neplatná volba, bez bannerů nebo málo inzerátů = jen inzeráty', () => {
    for (const [every, count, n] of [[0, 3, 24], [5, 3, 24], [6, 0, 24], [6, 3, 6], [6, 3, 3]] as const) {
      const out = mixFeed(items.slice(0, n), every, count);
      assert.equal(out.length, n, `${every}/${count}/${n}`);
      assert.ok(out.every((x) => x.kind === 'listing'));
    }
  });
  it('banner vždy za sudým počtem inzerátů (na mobilu se 2 sloupci začne nový řádek)', () => {
    for (const every of FEED_BANNER_CHOICES.filter((v) => v > 0)) {
      assert.equal(every % 2, 0);
      const out = mixFeed(items, every, 2);
      out.forEach((x, i) => { if (x.kind === 'banner') assert.equal(out.slice(0, i).filter((y) => y.kind === 'listing').length % 2, 0); });
    }
  });
  it('feedBannerCount odpovídá počtu bannerů v mřížce (pokračování na další mřížce stránky)', () => {
    for (const n of [0, 5, 6, 7, 8, 12, 13, 24]) for (const every of [4, 6, 8]) {
      assert.equal(feedBannerCount(n, every), mixFeed(items.slice(0, n), every, 1).filter((x) => x.kind === 'banner').length, `${n}/${every}`);
    }
    assert.equal(feedBannerCount(24, 0), 0);
    assert.equal(DEFAULT_FEED_BANNER_EVERY, 6);
  });
});
