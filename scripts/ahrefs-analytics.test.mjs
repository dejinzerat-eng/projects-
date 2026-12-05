// Jednotkové testy pravidel měření Ahrefs (apps/web/src/lib/ahrefs.ts, docs/AHREFS-ANALYTICS.md).
// Spuštění: node --test scripts/ahrefs-analytics.test.mjs   (Node 22.18+ umí načíst .ts přímo)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanLocation, cleanReferrer, isProductionHost, isTrackedPath } from '../apps/web/src/lib/ahrefs.ts';

test('veřejné stránky se měří', () => {
  for (const p of ['/', '/hledat', '/auto-moto/osobni-automobily/skoda-octavia-10234', '/stranka/cookies', '/podpora', '/prihlaseni', '/registrace', '/zapomenute-heslo', '/pridat', '/administrace-neexistuje', '/adminx'])
    assert.equal(isTrackedPath(p), true, p);
});

test('administrace, účet, zprávy a stránky s tajným odkazem se neměří', () => {
  for (const p of ['/admin', '/admin/', '/admin/uzivatele', '/ADMIN/inzeraty', '/muj-ucet', '/muj-ucet/statistiky', '/zpravy', '/zpravy/abc',
    '/obnova-hesla', '/overeni-emailu', '/potvrzeni-inzeratu', '/odhlaseni-novinek', '/podpora/PD-1234'])
    assert.equal(isTrackedPath(p), false, p);
});

test('měří se jen na ostré doméně', () => {
  const site = 'https://www.dejinzerat.cz';
  assert.equal(isProductionHost('www.dejinzerat.cz', site), true);
  assert.equal(isProductionHost('dejinzerat.cz', site), true);
  assert.equal(isProductionHost('dejinzerat.vercel.app', site), false);
  assert.equal(isProductionHost('dejinzerat-git-x-dejinzerat-5803.vercel.app', site), false);
  assert.equal(isProductionHost('localhost', 'http://localhost:3000'), false);
  assert.equal(isProductionHost('dejinzerat.vercel.app', 'https://dejinzerat.vercel.app'), false);
  assert.equal(isProductionHost('www.dejinzerat.cz', 'není adresa'), false);
});

test('z adresy zůstanou jen utm_* a ref', () => {
  assert.equal(cleanLocation('/hledat', '?q=jan%40seznam.cz&kraj=PHA'), '/hledat');
  assert.equal(cleanLocation('/', '?utm_source=seznam&utm_medium=cpc&token=TAJNE&ref=bazos'), '/?utm_source=seznam&utm_medium=cpc&ref=bazos');
  assert.equal(cleanLocation('/', ''), '/');
});

test('referrer z našeho webu bez parametrů, cizí beze změny', () => {
  const o = 'https://www.dejinzerat.cz';
  assert.equal(cleanReferrer('https://www.dejinzerat.cz/obnova-hesla?token=TAJNE#x', o), 'https://www.dejinzerat.cz/obnova-hesla');
  assert.equal(cleanReferrer('https://www.google.com/search?q=inzerce', o), 'https://www.google.com/search?q=inzerce');
  assert.equal(cleanReferrer('', o), '');
  assert.equal(cleanReferrer('nesmysl', o), '');
});
