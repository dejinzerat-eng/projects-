import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { parseMarker, planDbStep } from './db-guard';

const db = (marker: 'production' | 'preview' | null, migrated = true) => ({ marker, migrated });

describe('ochrana ostré databáze při sestavení', () => {
  it('ostrý web migruje a označí databázi jako ostrou', () => {
    assert.deepEqual(planDbStep('production', db(null)), { migrate: true, seed: true, mark: 'production' });
    assert.deepEqual(planDbStep('production', db('production')), { migrate: true, seed: true, mark: 'production' });
  });
  it('ostrý web připojený k testovací databázi sestavení zastaví', () => {
    const p = planDbStep('production', db('preview'));
    assert.equal(p.migrate, false);
    assert.ok(p.fail);
  });
  it('zkušební verze nikdy nemigruje ostrou databázi', () => {
    for (const env of ['preview', 'development']) {
      const p = planDbStep(env, db('production'));
      assert.equal(p.migrate, false);
      assert.equal(p.seed, false);
      assert.ok(p.warn && !p.fail);
    }
  });
  it('zkušební verze nemigruje neoznačenou databázi s daty (dnešní ostrá DB před prvním označením)', () => {
    const p = planDbStep('preview', db(null, true));
    assert.equal(p.migrate, false);
    assert.equal(p.mark, undefined);
  });
  it('zkušební verze migruje testovací nebo úplně prázdnou databázi a označí ji', () => {
    assert.deepEqual(planDbStep('preview', db('preview')), { migrate: true, seed: true, mark: 'preview' });
    assert.deepEqual(planDbStep('preview', db(null, false)), { migrate: true, seed: true, mark: 'preview' });
  });
  it('mimo Vercel (lokálně, CI) se chová jako dřív', () => {
    assert.deepEqual(planDbStep(undefined, db(null, false)), { migrate: true, seed: true });
  });
  it('značka přijme jen známé hodnoty', () => {
    assert.equal(parseMarker('production'), 'production');
    assert.equal(parseMarker('preview'), 'preview');
    assert.equal(parseMarker('Production'), null);
    assert.equal(parseMarker(null), null);
  });
});
