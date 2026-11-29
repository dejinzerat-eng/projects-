import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { adminUserList, USERS_PAGE_SIZE, UsersQuery } from './user-list';

const now = new Date('2026-11-29T15:00:00Z');
const list = (raw: Record<string, string>) => adminUserList(UsersQuery.parse(raw), now);

describe('seznam uživatelů v administraci', () => {
  it('výchozí: všichni, nejnovější registrace nahoře, první strana', () => {
    const a = list({});
    assert.deepEqual(a.where, {});
    assert.deepEqual(a.orderBy, [{ createdAt: 'desc' }, { id: 'desc' }]);
    assert.equal(a.skip, 0);
    assert.equal(a.take, USERS_PAGE_SIZE);
  });
  it('neplatné hodnoty z adresy spadnou na výchozí', () => {
    const a = list({ stav: 'nesmysl', razeni: 'xyz', strana: '-3' });
    assert.deepEqual(a.where, {});
    assert.deepEqual(a.orderBy, [{ createdAt: 'desc' }, { id: 'desc' }]);
    assert.equal(a.skip, 0);
  });
  it('filtr Nejnovější = registrace za posledních 7 dní', () => {
    assert.deepEqual(list({ stav: 'NEW' }).where, { createdAt: { gte: new Date('2026-11-22T15:00:00Z') } });
  });
  it('ostatní filtry zůstávají', () => {
    assert.deepEqual(list({ stav: 'BLOCKED' }).where, { status: 'BLOCKED' });
    assert.deepEqual(list({ stav: 'RESTRICTED' }).where, { status: 'RESTRICTED' });
    assert.deepEqual(list({ stav: 'STAFF' }).where, { role: { not: 'USER' } });
  });
  it('hledání se kombinuje s filtrem', () => {
    const w = list({ q: ' jana@ ', stav: 'NEW' }).where as { AND: Record<string, unknown>[] };
    assert.equal(w.AND.length, 2);
    assert.ok('OR' in w.AND[0]);
    assert.ok('createdAt' in w.AND[1]);
  });
  it('řazení – vždy stabilní (poslední klíč je id)', () => {
    assert.deepEqual(list({ razeni: 'nejstarsi' }).orderBy, [{ createdAt: 'asc' }, { id: 'asc' }]);
    assert.deepEqual(list({ razeni: 'aktivita' }).orderBy[0], { lastActiveAt: { sort: 'desc', nulls: 'last' } });
    assert.deepEqual(list({ razeni: 'inzeraty' }).orderBy[0], { listings: { _count: 'desc' } });
    assert.deepEqual(list({ razeni: 'jmeno' }).orderBy, [{ name: 'asc' }, { id: 'asc' }]);
    for (const r of ['nejnovejsi', 'nejstarsi', 'aktivita', 'inzeraty', 'jmeno']) assert.ok('id' in list({ razeni: r }).orderBy.at(-1)!);
  });
  it('stránkování po 50', () => {
    assert.equal(list({ strana: '3' }).skip, 2 * USERS_PAGE_SIZE);
  });
});
