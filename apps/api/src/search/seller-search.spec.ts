import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { Prisma } from '@prisma/client';
import { parseSellerQuery } from '@dej/shared';
import { adminUserWhere } from '../admin/user-search';
import { sellerMatchSql, wordPhrase } from './search-query';

describe('hledání podle e-mailu a IČO – rozpoznání dotazu', () => {
  it('e-mail (i s mezerami okolo, velkými písmeny a mailto:)', () => {
    assert.deepEqual(parseSellerQuery(' Jan.Novak@Seznam.cz '), { type: 'email', value: 'jan.novak@seznam.cz' });
    assert.deepEqual(parseSellerQuery('mailto:info@firma.cz'), { type: 'email', value: 'info@firma.cz' });
  });
  it('IČO: 8 číslic, s mezerami, s předponou IČO / IČ', () => {
    assert.deepEqual(parseSellerQuery('27082440'), { type: 'ico', value: '27082440' });
    assert.deepEqual(parseSellerQuery('270 82 440'), { type: 'ico', value: '27082440' });
    assert.deepEqual(parseSellerQuery('IČO: 27082440'), { type: 'ico', value: '27082440' });
    assert.deepEqual(parseSellerQuery('ič 27082440'), { type: 'ico', value: '27082440' });
    assert.deepEqual(parseSellerQuery('ICO 6947814'), { type: 'ico', value: '06947814' });
  });
  it('běžné dotazy zůstanou textovým hledáním', () => {
    for (const q of ['iphone 15', '2018', '123456', '1234567', '123456789', 'kolo@', '@seznam.cz', 'jan seznam cz', '', undefined, 'ico'])
      assert.equal(parseSellerQuery(q), null, String(q));
  });
});

describe('hledání podle prodejce – SQL', () => {
  it('fráze jen jako celá slova', () => {
    const s = wordPhrase(Prisma.sql`t`, '27082440');
    assert.deepEqual(s.values, ['27082440', '27082440 %', '% 27082440 %', '% 27082440']);
  });
  it('bez účtu jen text, s účtem i jeho inzeráty (a ty první)', () => {
    const none = sellerMatchSql([], 'jan seznam cz');
    assert.ok(!none.where.sql.includes('userId'));
    assert.equal(none.quality, undefined);
    const own = sellerMatchSql(['u1', 'u2'], 'jan seznam cz');
    assert.match(own.where.sql, /l\."userId" IN \(\?::text,\?::text\) OR/);
    assert.deepEqual(own.where.values.slice(0, 2), ['u1', 'u2']);
    assert.match(own.quality!.sql, /CASE WHEN l\."userId" IN/);
  });
});

describe('hledání účtů v administraci', () => {
  it('ořízne mezery a hledá e-mail jako část', () => {
    const w = adminUserWhere('  novak@seznam.cz ')!;
    assert.deepEqual(w.OR![0], { email: { contains: 'novak@seznam.cz', mode: 'insensitive' } });
  });
  it('IČO s mezerami i předponou, i jen začátek IČO', () => {
    assert.ok(adminUserWhere('IČO: 270 82 440')!.OR!.some((x) => JSON.stringify(x) === JSON.stringify({ companyId: '27082440' })));
    assert.ok(adminUserWhere('2708')!.OR!.some((x) => JSON.stringify(x) === JSON.stringify({ companyId: { startsWith: '2708' } })));
    assert.ok(!adminUserWhere('novak')!.OR!.some((x) => 'companyId' in x));
  });
  it('prázdný dotaz nefiltruje', () => {
    assert.equal(adminUserWhere('   '), undefined);
    assert.equal(adminUserWhere(undefined), undefined);
  });
});

