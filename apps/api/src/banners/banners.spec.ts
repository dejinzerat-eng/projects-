import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { canRotate, DEFAULT_BANNER_SECONDS, DEFAULT_FEED_BANNER_EVERY, FEED_BANNER_CHOICES, type FeedEntry, feedBannerCount, gridFillCount, gridFit, HOME_FEATURED, listPageSize, HOME_LATEST, homeAdSlots, homeLatestCount, mixFeed, nextFreeBanner, type RotationState, slotDelay, startRotation, stepRotation } from '@dej/shared';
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

describe('úvodní stránka: 12 řad po 2, banner po 4 řadách, nejvýš 3', () => {
  const items = (n: number, p = 'L') => Array.from({ length: n }, (_, i) => `${p}${i + 1}`);
  const run = (counts: number[]) => {
    const slots = homeAdSlots(counts);
    return counts.map((n, i) => mixFeed(items(n, `S${i}-`), 8, 5, slots[i].first, { offset: slots[i].offset, limit: slots[i].limit, trailing: true }));
  };
  it('Doporučené 8 + Nejnovější 16 = 24 inzerátů (12 řad) a 3 bannery: za 8., 16. a 24. inzerátem', () => {
    assert.equal(HOME_FEATURED + HOME_LATEST, 24);
    const [dop, nove] = run([HOME_FEATURED, HOME_LATEST]);
    const ban = (e: FeedEntry<string>[]) => e.map((x, i) => (x.kind === 'banner' ? i : -1)).filter((i) => i >= 0);
    assert.deepEqual(ban(dop), [8]); // na konci Doporučených
    assert.deepEqual(ban(nove), [8, 17]); // po 8 inzerátech a na konci Nejnovějších
    const all = [...dop, ...nove].filter((x) => x.kind === 'banner') as Extract<FeedEntry<string>, { kind: 'banner' }>[];
    assert.deepEqual(all.map((x) => x.banner), [0, 1, 2]); // tři různé bannery za sebou
    assert.deepEqual(all.map((x) => x.trailing), [true, false, true]);
  });
  it('s Prémiovými nabídkami se řady počítají přes sekce a bannerů zůstanou nejvýš 3', () => {
    const out = run([8, 8, 16]).flat();
    assert.equal(out.filter((x) => x.kind === 'banner').length, 3);
    const odd = run([5, 8, 16]).flat();
    assert.equal(odd.filter((x) => x.kind === 'banner').length, 3);
  });
  it('celkem 12 řad i s Prémiovými: Nejnovějších méně, ale aspoň 4 řady', () => {
    assert.equal(homeLatestCount(0, 8), 16);
    assert.equal(homeLatestCount(8, 8), 8);
    assert.equal(homeLatestCount(4, 8), 12);
    assert.equal(homeLatestCount(0, 3), 16);
  });
  it('málo inzerátů = méně bannerů; žádný inzerát = žádný banner', () => {
    assert.equal(run([0, 7]).flat().filter((x) => x.kind === 'banner').length, 0);
    assert.equal(run([3, 6]).flat().filter((x) => x.kind === 'banner').length, 1);
    assert.deepEqual(homeAdSlots([]), []);
  });
  it('mimo úvodní stránku zůstává: banner ne na konci mřížky', () => {
    assert.equal(mixFeed(items(8), 8, 2).filter((x) => x.kind === 'banner').length, 0);
    assert.equal(mixFeed(items(8), 8, 2, 0, { trailing: true }).filter((x) => x.kind === 'banner').length, 1);
  });
});

describe('úvodní stránka na počítači: plné řady bez děr (gridFillCount)', () => {
  const items = (n: number) => Array.from({ length: n }, (_, i) => `L${i + 1}`);
  const home = (n: number, offset: number, limit: number) => mixFeed(items(n), 8, 3, 0, { offset, limit, trailing: true });
  it('Doporučené 8 + banner = 10 míst → doplnit 2 (3 i 4 sloupce), na mobilu nic', () => {
    const e = home(8, 0, 1);
    assert.equal(gridFillCount(e, 4), 2); assert.equal(gridFillCount(e, 3), 2); assert.equal(gridFillCount(e, 2), 0);
  });
  it('Nejnovější 16 + 2 bannery = 20 míst → 4 sloupce plné, 3 sloupce doplnit 1', () => {
    const e = home(16, 8, 2);
    assert.equal(e.filter((x) => x.kind === 'banner').length, 2);
    assert.equal(gridFillCount(e, 4), 0); assert.equal(gridFillCount(e, 3), 1);
  });
  it('bez banneru se nic nedoplňuje navíc oproti běžné mřížce', () => {
    assert.equal(gridFillCount(mixFeed(items(8), 0, 0), 4), 0);
  });
});

describe('výpis kategorie / hledání: plné řady na stránce (listPageSize)', () => {
  /** Rozmístění jako CSS `grid-auto-flow: row dense` – vrátí obsazenost buněk po řadách. */
  const place = (spans: number[], cols: number) => {
    const rows: boolean[][] = [];
    for (const span of spans) {
      for (let r = 0; ; r++) {
        rows[r] ??= Array(cols).fill(false);
        const c = rows[r].findIndex((_, i) => i + span <= cols && rows[r].slice(i, i + span).every((x) => !x));
        if (c >= 0) { for (let k = 0; k < span; k++) rows[r][c + k] = true; break; }
      }
    }
    return rows;
  };
  const items = (n: number) => Array.from({ length: n }, (_, i) => `L${i + 1}`);
  for (const every of FEED_BANNER_CHOICES) {
    it(`banner po ${every || 'nikdy'}: plná stránka má plné řady při 2, 3 i 4 sloupcích`, () => {
      const { limit, trailing } = listPageSize(every, 4);
      assert.ok(limit >= 24 && limit <= 48 && limit % 2 === 0);
      const spans = mixFeed(items(limit), every, 4, 0, { trailing }).map((e) => (e.kind === 'banner' ? 2 : 1));
      for (const cols of [2, 3, 4]) assert.ok(place(spans, cols).every((r) => r.every(Boolean)), `${cols} sloupce`);
    });
  }
  it('výchozí banner po 6 → 28 inzerátů (25 aut se vejde na 1 stránku); bez bannerů 24', () => {
    assert.deepEqual(listPageSize(6, 4), { limit: 28, trailing: false });
    assert.deepEqual(listPageSize(6, 0), { limit: 24, trailing: false });
    assert.deepEqual(listPageSize(0, 4), { limit: 24, trailing: false });
  });
});

describe('střídání reklam v místě (nextFreeBanner)', () => {
  it('4 bannery na 3 místech: místo s bannerem 2 přejde na volný banner 3, pak dokola na volný 0', () => {
    assert.equal(nextFreeBanner(2, 4, (i) => [0, 1, 2].includes(i)), 3);
    assert.equal(nextFreeBanner(3, 4, (i) => [1, 2, 3].includes(i)), 0);
  });
  it('bere první volný v pořadí z administrace', () => {
    assert.equal(nextFreeBanner(0, 6, (i) => [0, 1, 2].includes(i)), 3);
  });
  it('když žádný volný není (bannerů je stejně nebo méně než míst), vrátí -1', () => {
    assert.equal(nextFreeBanner(1, 3, () => true), -1);
    assert.equal(nextFreeBanner(0, 1, () => false), -1);
  });
});

describe('plné řady i bez banneru – tablet na šířku (gridFit)', () => {
  it('8 inzerátů bez banneru, 3 sloupce: doplnit 1 záložní', () => {
    assert.deepEqual(gridFit(8, 8, 3, 3), { fill: 1, hide: 0 });
    assert.deepEqual(gridFit(8, 8, 3, 4), { fill: 0, hide: 0 });
    assert.deepEqual(gridFit(8, 8, 3, 2), { fill: 0, hide: 0 });
  });
  it('bez záložních a s trim: schovat konec (8 → 6 při 3 sloupcích)', () => {
    assert.deepEqual(gridFit(8, 8, 0, 3, true), { fill: 0, hide: 2 });
    assert.deepEqual(gridFit(8, 8, 0, 3, false), { fill: 0, hide: 0 });
  });
  it('lichý počet na mobilu se doplní nebo zkrátí', () => {
    assert.deepEqual(gridFit(5, 5, 3, 2), { fill: 1, hide: 0 });
    assert.deepEqual(gridFit(5, 5, 0, 2, true), { fill: 0, hide: 1 });
  });
  it('méně než jedna řada se neschovává', () => {
    assert.deepEqual(gridFit(2, 2, 0, 3, true), { fill: 0, hide: 0 });
  });
  it('s bannerem: Doporučené 8 + banner = 10 míst, 3 sloupce → doplnit 2', () => {
    assert.deepEqual(gridFit(10, 8, 3, 3), { fill: 2, hide: 0 });
  });
});
