import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { cleanParams, effectiveFilters, moveParams, type FilterDef } from '@dej/shared';

const defs: FilterDef[] = [
  { key: 'brand', label: 'Značka', type: 'select', options: ['Škoda', 'BMW'] },
  { key: 'year', label: 'Rok výroby', type: 'range', min: 1950, max: 2026 },
  { key: 'size', label: 'Velikost', type: 'multiselect', options: ['S', 'M', 'L'] },
  { key: 'warranty', label: 'Záruka', type: 'boolean' },
];

describe('cleanParams', () => {
  it('převezme platné hodnoty a zahodí neznámé klíče', () => {
    const r = cleanParams(defs, { brand: 'Škoda', year: '2018', size: ['M', 'L'], warranty: true, hack: 'x' });
    assert.equal(r.error, null);
    assert.deepEqual(r.values, { brand: 'Škoda', year: 2018, size: ['M', 'L'], warranty: true });
  });
  it('v přísném režimu odmítne hodnotu mimo nabídku nebo rozsah', () => {
    assert.match(cleanParams(defs, { brand: 'Tatra' }).error ?? '', /Značka/);
    assert.match(cleanParams(defs, { year: 1800 }).error ?? '', /nejméně 1950/);
    assert.match(cleanParams(defs, { year: 'loni' }).error ?? '', /číslo/);
    assert.match(cleanParams(defs, { size: ['XXL'] }).error ?? '', /Velikost/);
  });
  it('u konceptu neplatné hodnoty jen vynechá', () => {
    const r = cleanParams(defs, { brand: 'Tatra', year: 2010 }, false);
    assert.equal(r.error, null);
    assert.deepEqual(r.values, { year: 2010 });
  });
});

describe('effectiveFilters', () => {
  it('spojí filtry rodiče a podkategorie (podkategorie přepíše stejný klíč)', () => {
    const f = effectiveFilters('nova', [defs[0], defs[1]], 'pod', [{ key: 'year', label: 'Rok', type: 'range' }, { key: 'color', label: 'Barva', type: 'select', options: ['Bílá'] }]);
    assert.deepEqual(f.map((x) => x.key), ['brand', 'year', 'color']);
    assert.equal(f.find((x) => x.key === 'year')?.label, 'Rok');
  });
  it('podkategorie bez parametrů ve výchozím stromu nezdědí parametry rodiče', () => {
    assert.deepEqual(effectiveFilters('auto-moto', [defs[0]], 'nahradni-dily', []), []);
    // vlastní parametr přidaný v administraci platí, parametry rodiče ani tak ne
    const own: FilterDef = { key: 'part', label: 'Díl', type: 'select', options: ['Motor'] };
    assert.deepEqual(effectiveFilters('auto-moto', [defs[0]], 'nahradni-dily', [own]), [own]);
  });
  it('ignoruje poškozené definice z databáze', () => {
    assert.deepEqual(effectiveFilters('x', 'nesmysl', 'y', [{ key: 'a' }, null, { key: 'b', label: 'B', type: 'boolean' }]).map((x) => x.key), ['b']);
  });
});

describe('moveParams (změna kategorie v administraci)', () => {
  const phones: FilterDef[] = [
    { key: 'brand', label: 'Značka', type: 'select', options: ['Apple', 'Samsung', 'Jiná'] },
    { key: 'storage', label: 'Úložiště', type: 'select', options: ['64 GB', '128 GB'] },
  ];
  it('ponechá parametry, které nová kategorie zná a hodnota v ní platí', () => {
    const r = moveParams(defs, [...defs.slice(0, 2)], { brand: 'Škoda', year: 2018, warranty: true });
    assert.deepEqual(r.values, { brand: 'Škoda', year: 2018 });
    assert.deepEqual(r.dropped, [{ key: 'warranty', label: 'Záruka', value: true }]);
  });
  it('zahodí hodnotu mimo nabídku nové kategorie a pojmenuje ji popiskem ze staré', () => {
    const r = moveParams(defs, phones, { brand: 'Škoda', year: 2018 });
    assert.deepEqual(r.values, {});
    assert.deepEqual(r.dropped.map((d) => d.label), ['Značka', 'Rok výroby']);
  });
  it('převezme platnou hodnotu se stejným klíčem a nevadí mu prázdné nebo chybné parametry', () => {
    assert.deepEqual(moveParams(defs, phones, { brand: 'Jiná', size: [] }), { values: { brand: 'Jiná' }, dropped: [] });
    assert.deepEqual(moveParams(defs, phones, null), { values: {}, dropped: [] });
    assert.deepEqual(moveParams(defs, phones, ['x']), { values: {}, dropped: [] });
  });
});
