import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { adminMessageList, CONVERSATIONS_PAGE_SIZE, MessagesQuery } from './message-list';
import { since } from './period';

const now = new Date('2026-11-29T15:00:00Z');
const list = (raw: Record<string, string>, reported: string[] | null = null) => adminMessageList(MessagesQuery.parse(raw), reported, now);

describe('přehled zpráv v administraci', () => {
  it('výchozí 7 dní jako dlaždice Zprávy: konverzace s aspoň jednou zprávou za období, naposledy aktivní nahoře', () => {
    const a = list({});
    assert.deepEqual(a.from, new Date('2026-11-22T15:00:00Z'));
    assert.deepEqual(a.where, { messages: { some: { createdAt: { gte: new Date('2026-11-22T15:00:00Z') } } } });
    assert.deepEqual(a.orderBy, [{ lastMessageAt: 'desc' }, { id: 'desc' }]);
    assert.equal(a.take, CONVERSATIONS_PAGE_SIZE);
  });
  it('období 24 h a 30 dní; neplatné = 7 dní', () => {
    assert.deepEqual(list({ dni: '1' }).from, new Date('2026-11-28T15:00:00Z'));
    assert.deepEqual(list({ dni: '30' }).from, new Date('2026-10-30T15:00:00Z'));
    assert.deepEqual(list({ dni: 'abc' }).from, new Date('2026-11-22T15:00:00Z'));
  });
  it('hledání účastníka (zájemce nebo inzerent) a jen nahlášené', () => {
    const w = list({ q: 'jana@' }, ['c1']).where as { AND: Record<string, unknown>[] };
    assert.equal(w.AND.length, 3);
    assert.deepEqual(Object.keys((w.AND[1] as { OR: object[] }).OR[0]), ['buyer']);
    assert.deepEqual(w.AND[2], { id: { in: ['c1'] } });
  });
  it('filtr nahlášené jde zapnout jen hodnotou 1', () => {
    assert.equal(MessagesQuery.parse({ nahlasene: '1' }).nahlasene, true);
    assert.equal(MessagesQuery.parse({ nahlasene: '0' }).nahlasene, false);
    assert.equal(MessagesQuery.parse({}).nahlasene, false);
  });
  it('stránkování po 50', () => assert.equal(list({ strana: '3' }).skip, 2 * CONVERSATIONS_PAGE_SIZE));
  it('období se počítá stejně jako čísla v Přehledu', () => assert.deepEqual(since(7, now), new Date(now.getTime() - 7 * 864e5)));
});
