import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { mixByCategory } from '@dej/shared';

const L = (id: string, createdAt: number) => ({ id, createdAt });

describe('úvodní stránka: nejnovější ze všech kategorií (mixByCategory)', () => {
  const auto = [L('a1', 100), L('a2', 99), L('a3', 98), L('a4', 97)];
  const obleceni = [L('o1', 95), L('o2', 50)];
  const zvirata = [L('z1', 10)];
  it('nejdřív nejnovější z každé kategorie (podle čerstvosti), pak druhé kolo', () => {
    assert.deepEqual(mixByCategory([auto, obleceni, zvirata], 6).map((x) => x.id), ['a1', 'o1', 'z1', 'a2', 'o2', 'a3']);
  });
  it('počet se nemění – když kategorie dojdou, doplní se z ostatních', () => {
    assert.equal(mixByCategory([auto, obleceni, zvirata], 7).length, 7);
    assert.deepEqual(mixByCategory([auto, obleceni, zvirata], 20).map((x) => x.id), ['a1', 'o1', 'z1', 'a2', 'o2', 'a3', 'a4']);
  });
  it('prázdné kategorie nevadí a stejný inzerát se neopakuje', () => {
    assert.deepEqual(mixByCategory([[], auto.slice(0, 1), auto.slice(0, 1)], 5).map((x) => x.id), ['a1']);
    assert.deepEqual(mixByCategory([], 5), []);
  });
});
