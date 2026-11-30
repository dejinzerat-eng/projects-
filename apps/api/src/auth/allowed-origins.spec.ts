import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { allowedOrigins, isTrustedWrite } from './csrf';

/** Stejné nastavení jako na ostrém webu (WEB_ORIGIN = https://www.dejinzerat.cz, Vercel produkční doména). */
const prod = allowedOrigins({
  webOrigin: 'https://www.dejinzerat.cz', publicApiUrl: 'https://www.dejinzerat.cz', extra: 'https://dejinzerat.vercel.app',
  vercelHosts: ['dejinzerat-abc123-dejinzerat-5803.vercel.app', undefined, 'www.dejinzerat.cz'],
});
const post = (origin: string) => isTrustedWrite({ method: 'POST', path: '/admin/listings/x/promote', origin, hasCookie: true, hasBearer: false }, prod);

describe('povolené adresy webu pro ukládání (Nepovolený původ požadavku)', () => {
  it('hlavní web s www i bez www', () => {
    assert.ok(post('https://www.dejinzerat.cz'));
    assert.ok(post('https://dejinzerat.cz'));
  });
  it('stará adresa dejinzerat.vercel.app a adresa nasazení', () => {
    assert.ok(post('https://dejinzerat.vercel.app'));
    assert.ok(post('https://dejinzerat-abc123-dejinzerat-5803.vercel.app'));
  });
  it('cizí weby a http zůstávají zakázané', () => {
    assert.ok(!post('https://evil.example'));
    assert.ok(!post('http://www.dejinzerat.cz'));
    assert.ok(!post('https://www.dejinzerat.vercel.app'));
    assert.ok(!post('https://dejinzerat.cz.evil.example'));
  });
  it('více adres v EXTRA_ORIGINS, mezery a nesmysly se ignorují', () => {
    const a = allowedOrigins({ webOrigin: 'http://localhost:3000', extra: ' https://a.example , nesmysl ,https://b.example/cesta' });
    assert.deepEqual([...a].sort(), ['http://localhost:3000', 'https://a.example', 'https://b.example', 'https://www.a.example', 'https://www.b.example']);
  });
  it('localhost se s www nepáruje', () => {
    assert.ok(![...allowedOrigins({ webOrigin: 'http://localhost:3000' })].some((o) => o.includes('www.localhost')));
  });
});
