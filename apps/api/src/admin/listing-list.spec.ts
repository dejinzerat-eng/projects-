import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { adminListingList, LISTINGS_PAGE_SIZE, ListingsQuery } from './listing-list';

const now = new Date('2026-11-29T15:00:00Z');
const list = (raw: Record<string, string>) => adminListingList(ListingsQuery.parse(raw), now);

describe('seznam inzerátů v administraci', () => {
  it('výchozí: fronta ke schválení, nejrizikovější nahoře', () => {
    const a = list({});
    assert.deepEqual(a.where, { status: 'PENDING' });
    assert.deepEqual(a.orderBy, [{ spamScore: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }]);
    assert.equal(a.skip, 0);
    assert.equal(a.take, LISTINGS_PAGE_SIZE);
  });
  it('Vše bez smazaných (ty mají záložku Smazané); u jednoho uživatele Vše smazané ukazuje', () => {
    assert.deepEqual(list({ status: 'ALL' }).where, { status: { not: 'DELETED' } });
    assert.deepEqual(list({ status: 'DELETED' }).where, { status: 'DELETED' });
    assert.deepEqual(list({ status: 'ALL', uzivatel: 'u1' }).where, { userId: 'u1' });
  });
  it('dlaždice Nové inzeráty: všechny stavy kromě smazaných za 7 dní, od nejnovějších', () => {
    const a = list({ status: 'ALL', dni: '7' });
    assert.deepEqual(a.where, { AND: [{ status: { not: 'DELETED' } }, { createdAt: { gte: new Date('2026-11-22T15:00:00Z') } }] });
    assert.deepEqual(a.orderBy, [{ createdAt: 'desc' }, { id: 'desc' }]);
  });
  it('období 24 h a 30 dní se kombinuje se stavem', () => {
    assert.deepEqual(list({ status: 'ACTIVE', dni: '1' }).where, { AND: [{ status: 'ACTIVE' }, { createdAt: { gte: new Date('2026-11-28T15:00:00Z') } }] });
    assert.deepEqual((list({ status: 'ALL', dni: '30' }).where as { AND: { createdAt?: unknown }[] }).AND[1].createdAt, { gte: new Date('2026-10-30T15:00:00Z') });
  });
  it('neplatné hodnoty z adresy spadnou na výchozí', () => {
    const a = list({ status: 'xyz', dni: '3', strana: '-1' });
    assert.deepEqual(a.where, { status: 'PENDING' });
    assert.equal(a.skip, 0);
  });
  it('hledání se kombinuje s obdobím; stránkování po 100', () => {
    const a = list({ status: 'ALL', dni: '7', q: ' kolo ', strana: '2' });
    const w = a.where as { AND: Record<string, unknown>[] };
    assert.equal(w.AND.length, 3);
    assert.ok('OR' in w.AND[2]);
    assert.equal(a.skip, LISTINGS_PAGE_SIZE);
  });
  it('filtr propagace: topované, zvýrazněné nebo obojí – jen právě běžící', () => {
    assert.deepEqual(list({ status: 'ALL', propagace: 'top' }).where, { AND: [{ status: { not: 'DELETED' } }, { topUntil: { gt: now } }] });
    assert.deepEqual(list({ status: 'ALL', propagace: 'zvyrazneni' }).where, { AND: [{ status: { not: 'DELETED' } }, { highlightedUntil: { gt: now } }] });
    assert.deepEqual(list({ status: 'ACTIVE', propagace: 'ano' }).where, { AND: [{ status: 'ACTIVE' }, { OR: [{ topUntil: { gt: now } }, { highlightedUntil: { gt: now } }] }] });
    assert.deepEqual(list({ status: 'ALL', propagace: 'top' }).orderBy[0], { topUntil: { sort: 'desc', nulls: 'last' } });
    assert.deepEqual(list({ status: 'ALL', propagace: 'zvyrazneni' }).orderBy[0], { highlightedUntil: { sort: 'desc', nulls: 'last' } });
  });
  it('neplatná propagace se ignoruje', () => {
    assert.deepEqual(list({ status: 'ACTIVE', propagace: 'xyz' }).where, { status: 'ACTIVE' });
  });
  it('inzeráty jednoho uživatele: všechny stavy, od nejnovějších, kombinuje se se stavem', () => {
    const a = list({ status: 'ALL', uzivatel: 'cmabc123' });
    assert.deepEqual(a.where, { userId: 'cmabc123' });
    assert.deepEqual(a.orderBy, [{ createdAt: 'desc' }, { id: 'desc' }]);
    assert.deepEqual(list({ status: 'DRAFT', uzivatel: 'cmabc123' }).where, { AND: [{ userId: 'cmabc123' }, { status: 'DRAFT' }] });
  });
  it('neznámé nebo nesmyslné ID uživatele nevrátí cizí inzeráty (filtr zůstane, nic nenajde)', () => {
    assert.equal(ListingsQuery.parse({ uzivatel: '  cmabc123 ' }).uzivatel, 'cmabc123');
    assert.equal(ListingsQuery.parse({ uzivatel: 'x'.repeat(200) }).uzivatel, '-');
    assert.deepEqual(list({ status: 'ALL', uzivatel: 'x'.repeat(200) }).where, { userId: '-' });
  });
});
