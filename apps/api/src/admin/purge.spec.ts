import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { canPurge } from './purge';

describe('trvalé smazání inzerátu', () => {
  it('smazaný a zamítnutý inzerát jde smazat natrvalo', () => {
    assert.equal(canPurge('DELETED', 0), null);
    assert.equal(canPurge('REJECTED', 0), null);
  });
  it('ostatní stavy ne – nejdřív se musí smazat', () => {
    for (const s of ['ACTIVE', 'PENDING', 'DRAFT', 'RESERVED', 'SOLD', 'EXPIRED']) assert.match(canPurge(s, 0) ?? '', /Nejdřív ho smažte/);
  });
  it('otevřená námitka autora smazání zablokuje', () => {
    assert.match(canPurge('DELETED', 1) ?? '', /námitka/);
  });
});
