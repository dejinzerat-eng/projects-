import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifySource, deviceOf, hostOf, isBotUserAgent, normalizePath, osOf, regionKey, regionLabel, sectionOf, TRAFFIC_DEVICES, TRAFFIC_SECTIONS } from '@dej/shared';
import { buildTrafficReport, hitRows, parseTrafficPeriod } from './traffic';

const CHROME_PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD_AS_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';

test('zdroj: vyhledávače, sociální sítě, e-maily, AI, přímo a cizí weby', () => {
  const c = (referrer: string, extra = {}) => classifySource({ referrer, ...extra });
  assert.deepEqual(c('https://www.google.cz/'), { channel: 'search', source: 'Google', referrer: 'google.cz' });
  assert.equal(c('https://www.google.com/url?q=x').source, 'Google');
  assert.deepEqual(c('https://search.seznam.cz/?q=bazar'), { channel: 'search', source: 'Seznam', referrer: 'search.seznam.cz' });
  assert.equal(c('https://www.seznam.cz/').source, 'Seznam');
  assert.deepEqual([c('https://email.seznam.cz/').channel, c('https://email.seznam.cz/').source], ['email', 'Seznam E-mail']);
  assert.deepEqual([c('https://mail.google.com/').channel, c('https://mail.google.com/').source], ['email', 'Gmail']);
  assert.deepEqual([c('https://l.facebook.com/l.php?u=x').channel, c('https://lm.facebook.com/').source], ['social', 'Facebook']);
  assert.equal(c('https://m.facebook.com/').source, 'Facebook');
  assert.equal(c('https://l.instagram.com/').source, 'Instagram');
  assert.equal(c('https://t.co/abc').source, 'X (Twitter)');
  assert.deepEqual([c('https://chatgpt.com/').channel, c('https://chatgpt.com/').source], ['ai', 'ChatGPT']);
  assert.equal(c('android-app://com.google.android.gm/').source, 'Gmail');
  assert.equal(c('android-app://com.google.android.googlequicksearchbox/').source, 'Google');
  assert.deepEqual(c(''), { channel: 'direct', source: 'Přímo', referrer: '' });
  assert.deepEqual(c('https://www.auto-forum.cz/clanek/123?x=1'), { channel: 'referral', source: 'auto-forum.cz', referrer: 'auto-forum.cz' });
});

test('zdroj: utm parametry a prokliky z reklam mají přednost', () => {
  assert.deepEqual(classifySource({ referrer: 'https://l.facebook.com/', utmSource: 'facebook', utmMedium: 'cpc' }), { channel: 'ads', source: 'Facebook', referrer: 'l.facebook.com' });
  assert.equal(classifySource({ utmSource: 'newsletter', utmMedium: 'email' }).channel, 'email');
  assert.deepEqual(classifySource({ utmSource: 'Letak-Brno' }), { channel: 'campaign', source: 'letak-brno', referrer: '' });
  assert.deepEqual(classifySource({ referrer: 'https://www.google.com/', gclid: true }), { channel: 'ads', source: 'Google Ads', referrer: 'google.com' });
  assert.deepEqual(classifySource({ fbclid: true }), { channel: 'social', source: 'Facebook', referrer: '' });
  assert.equal(classifySource({ utmSource: 'sklik' }).channel, 'ads');
});

test('doména odkazu: bez www, cesty a parametrů; neplatná adresa = prázdná', () => {
  assert.equal(hostOf('https://WWW.Example.cz/a/b?token=tajne'), 'example.cz');
  assert.equal(hostOf('javascript:alert(1)'), '');
  assert.equal(hostOf(''), '');
});

test('zařízení, systém a roboti podle prohlížeče', () => {
  assert.equal(deviceOf(CHROME_PC), 'desktop');
  assert.equal(deviceOf(ANDROID), 'mobile');
  assert.equal(deviceOf(IPHONE), 'mobile');
  assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 Chrome/131 Safari/537.36'), 'tablet');
  assert.equal(deviceOf(IPAD_AS_MAC, true), 'tablet');
  assert.equal(deviceOf(IPAD_AS_MAC, false), 'desktop');
  assert.equal(osOf(ANDROID), 'Android');
  assert.equal(osOf(IPHONE), 'iOS / iPadOS');
  assert.equal(osOf(CHROME_PC), 'Windows');
  assert.ok(isBotUserAgent('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'));
  assert.ok(isBotUserAgent('Mozilla/5.0 (compatible; SeznamBot/4.0; +https://o-seznam.cz/napoveda/vyhledavani/en/seznambot-crawler/)'));
  assert.ok(isBotUserAgent('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/131.0 Safari/537.36'));
  assert.ok(isBotUserAgent(''));
  assert.ok(!isBotUserAgent(ANDROID));
});

test('cesta stránky: bez parametrů, malými písmeny, podivné adresy do jedné položky', () => {
  assert.equal(normalizePath('/Hledat?q=kolo&token=x'), '/hledat');
  assert.equal(normalizePath('/auto-moto/osobni-automobily/skoda-octavia-10234/'), '/auto-moto/osobni-automobily/skoda-octavia-10234');
  assert.equal(normalizePath('/'), '/');
  assert.equal(normalizePath('/wp-login.php'), '(jiná adresa)');
  assert.equal(normalizePath('/a/b/c/d/e/f'), '(jiná adresa)');
  assert.equal(normalizePath(`/${'x'.repeat(200)}`), '(jiná adresa)');
});

test('část webu podle adresy', () => {
  assert.equal(sectionOf('/'), 'home');
  assert.equal(sectionOf('/auto-moto/osobni-automobily/skoda-octavia-10234'), 'listing');
  assert.equal(sectionOf('/elektronika/notebook-77'), 'listing');
  assert.equal(sectionOf('/auto-moto'), 'category');
  assert.equal(sectionOf('/auto-moto/osobni-automobily'), 'category');
  assert.equal(sectionOf('/hledat'), 'search');
  assert.equal(sectionOf('/pridat'), 'add');
  assert.equal(sectionOf('/stranka/podminky'), 'info');
  assert.equal(sectionOf('/uzivatel/abc'), 'seller');
});

test('kraj a země z hlaviček Vercelu', () => {
  assert.equal(regionKey('CZ', '64'), 'CZ-64');
  assert.equal(regionKey('cz', 'CZ-10'), 'CZ-10');
  assert.equal(regionKey('CZ', '99'), 'CZ');
  assert.equal(regionKey('SK', 'BL'), 'SK');
  assert.equal(regionKey(undefined, undefined), '');
  assert.equal(regionLabel('CZ-64'), 'Jihomoravský kraj');
  assert.equal(regionLabel('CZ-10'), 'Praha');
  assert.equal(regionLabel('CZ-63'), 'Kraj Vysočina');
  assert.equal(regionLabel('SK'), 'Slovensko (zahraničí)');
  assert.equal(regionLabel(''), 'Nezjištěno');
});

test('zpráva z prohlížeče: příchod zvenku započte zdroj i vstupní stránku, další stránka jen zobrazení', () => {
  const first = hitRows({ p: '/auto-moto?utm_source=x', e: 1, r: 'https://www.google.cz/search?q=auto' }, { userAgent: ANDROID, country: 'CZ', region: '64' })!;
  const get = (dim: string) => first.filter((r) => r.dim === dim).map((r) => [r.key, r.views, r.visits]);
  assert.deepEqual(get('all'), [['', 1, 1]]);
  assert.deepEqual(get('page'), [['/auto-moto', 1, 1]]);
  assert.deepEqual(get('channel'), [['search', 0, 1]]);
  assert.deepEqual(get('source'), [['Google', 0, 1]]);
  assert.deepEqual(get('referrer'), [['google.cz', 0, 1]]);
  assert.deepEqual(get('landing'), [['/auto-moto', 0, 1]]);
  assert.deepEqual(get('device'), [['mobile', 1, 1]]);
  assert.deepEqual(get('region'), [['CZ-64', 1, 1]]);
  assert.deepEqual(get('section'), [['category', 1, 1]]);

  const next = hitRows({ p: '/hledat', e: 0, r: 'https://www.google.cz/' }, { userAgent: ANDROID })!;
  assert.deepEqual(next.find((r) => r.dim === 'all'), { dim: 'all', key: '', views: 1, visits: 0 });
  assert.ok(!next.some((r) => ['channel', 'source', 'referrer', 'landing', 'campaign'].includes(r.dim)), 'další stránka nemění zdroje');

  const camp = hitRows({ p: '/', e: 1, us: 'facebook', um: 'cpc', uc: 'Vánoce 2026<script>' }, { userAgent: CHROME_PC })!;
  assert.deepEqual(camp.find((r) => r.dim === 'campaign'), { dim: 'campaign', key: 'vánoce 2026script', views: 0, visits: 1 });
  assert.equal(camp.find((r) => r.dim === 'channel')!.key, 'ads');
});

test('nepočítá roboty, soukromé stránky ani nesmyslné zprávy', () => {
  assert.equal(hitRows({ p: '/', e: 1 }, { userAgent: 'Googlebot/2.1' }), null);
  assert.equal(hitRows({ p: '/admin/inzeraty', e: 1 }, { userAgent: CHROME_PC }), null);
  assert.equal(hitRows({ p: '/muj-ucet', e: 0 }, { userAgent: CHROME_PC }), null);
  assert.equal(hitRows({ p: '/obnova-hesla?token=abc', e: 1 }, { userAgent: CHROME_PC }), null);
  assert.equal(hitRows({ p: '/podpora/PD-123', e: 1 }, { userAgent: CHROME_PC }), null);
  assert.equal(hitRows({ p: 'https://evil.example/', e: 1 }, { userAgent: CHROME_PC }), null);
  assert.equal(hitRows({ p: 42 as unknown as string }, { userAgent: CHROME_PC }), null);
});

test('období: dnes, 7, 30, 90 a 365 dní, jinak 30', () => {
  assert.equal(parseTrafficPeriod('1'), 1);
  assert.equal(parseTrafficPeriod('365'), 365);
  assert.equal(parseTrafficPeriod('14'), 30);
  assert.equal(parseTrafficPeriod(undefined), 30);
});

test('přehled: denní řada, součty, předchozí období a seřazené seznamy', () => {
  const day = (s: string) => new Date(`${s}T00:00:00Z`);
  const r = buildTrafficReport({
    days: 7, today: '2026-12-05',
    daily: [{ day: day('2026-12-05'), views: 30, visits: 10 }, { day: day('2026-12-01'), views: 20, visits: 5 }, { day: day('2026-11-20'), views: 999, visits: 999 }],
    grouped: [
      { dim: 'channel', key: 'search', views: 0, visits: 9 }, { dim: 'channel', key: 'direct', views: 0, visits: 6 },
      { dim: 'source', key: 'Seznam', views: 0, visits: 4 }, { dim: 'source', key: 'Google', views: 0, visits: 5 },
      { dim: 'page', key: '/', views: 12, visits: 7 }, { dim: 'page', key: '/auto-moto/skoda-10', views: 25, visits: 3 }, { dim: 'page', key: '/hledat', views: 13, visits: 0 },
      { dim: 'device', key: 'mobile', views: 35, visits: 11 }, { dim: 'device', key: 'desktop', views: 15, visits: 4 },
      { dim: 'region', key: 'CZ-64', views: 10, visits: 3 }, { dim: 'region', key: '', views: 2, visits: 1 },
      { dim: 'landing', key: '/', views: 0, visits: 7 }, { dim: 'referrer', key: 'google.cz', views: 0, visits: 0 },
    ],
    previous: { views: 25, visits: 10 }, trackingSince: day('2026-11-28'),
    labels: { section: TRAFFIC_SECTIONS, device: TRAFFIC_DEVICES, region: regionLabel },
    pageTitles: new Map([['/auto-moto/skoda-10', 'Škoda Octavia']]),
  });
  assert.equal(r.from, '2026-11-29');
  assert.equal(r.daily.length, 7);
  assert.deepEqual(r.totals, { views: 50, visits: 15, viewsPerVisit: 3.3 });
  assert.deepEqual(r.previous, { from: '2026-11-22', to: '2026-11-28', views: 25, visits: 10 });
  assert.deepEqual(r.channels.map((c) => [c.label, c.visits]), [['Vyhledávače', 9], ['Přímo (záložka, napsaná adresa)', 6]]);
  assert.deepEqual(r.sources.map((s) => s.key), ['Google', 'Seznam']);
  assert.deepEqual(r.pages.map((p) => [p.label, p.views, p.href]), [['Škoda Octavia', 25, '/auto-moto/skoda-10'], ['/hledat', 13, '/hledat'], ['Úvodní stránka', 12, '/']]);
  assert.deepEqual(r.devices.map((d) => d.label), ['Mobil', 'Počítač']);
  assert.deepEqual(r.regions.map((d) => d.label), ['Jihomoravský kraj', 'Nezjištěno']);
  assert.deepEqual(r.referrers, [], 'položky s nulou se neukazují');
  assert.equal(r.trackingSince, '2026-11-28');
});
