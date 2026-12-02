import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { activeSeason, defaultSeasonConfig, easterSunday, easterWindow, normalizeSeasonConfig, pragueDate, seasonWindowFor, upcomingSeasons } from '@dej/shared';
import { envDefaults, mergeSettings, SeasonThemeDto, SystemSettingsDto } from './settings.service';

// Sváteční vzhled webu (docs/SVATECNI-VZHLED.md)
const auto = () => ({ ...defaultSeasonConfig(), mode: 'auto' as const });
const at = (iso: string) => new Date(iso);

describe('sváteční vzhled – kalendář', () => {
  it('Velikonoční neděle podle známých dat', () => {
    assert.deepEqual(easterSunday(2025), [4, 20]);
    assert.deepEqual(easterSunday(2026), [4, 5]);
    assert.deepEqual(easterSunday(2027), [3, 28]);
    assert.deepEqual(easterSunday(2038), [4, 25]);
  });
  it('velikonoční výzdoba od Květné neděle do Velikonočního pondělí (i přes konec měsíce)', () => {
    assert.deepEqual(easterWindow(2026), { from: '2026-03-29', to: '2026-04-06' });
    assert.deepEqual(easterWindow(2027), { from: '2027-03-21', to: '2027-03-29' });
  });
  it('den se počítá v českém čase (o půlnoci v Praze, ne v UTC)', () => {
    assert.equal(pragueDate(at('2026-11-30T23:30:00Z')), '2026-12-01');
    assert.equal(pragueDate(at('2026-07-31T22:30:00Z')), '2026-08-01');
  });
  it('období přes Nový rok platí v prosinci i v lednu', () => {
    const t = { from: '12-27', to: '01-06' };
    assert.deepEqual(seasonWindowFor('silvestr', t, '2026-12-31'), { from: '2026-12-27', to: '2027-01-06' });
    assert.deepEqual(seasonWindowFor('silvestr', t, '2027-01-06'), { from: '2026-12-27', to: '2027-01-06' });
    assert.equal(seasonWindowFor('silvestr', t, '2027-01-07'), null);
    assert.equal(seasonWindowFor('silvestr', t, '2026-12-26'), null);
  });
});

describe('sváteční vzhled – které téma se ukáže', () => {
  it('výchozí stav je automaticky podle kalendáře, vypnuto = běžný vzhled', () => {
    assert.equal(activeSeason({ ...defaultSeasonConfig(), mode: 'off' }, at('2026-12-24T12:00:00Z')), null);
    // výchozí = automaticky podle kalendáře (i bez uloženého nastavení)
    assert.equal(activeSeason(undefined, at('2026-12-24T12:00:00Z'))?.id, 'vanoce');
    assert.equal(activeSeason(defaultSeasonConfig(), at('2026-07-15T12:00:00Z'))?.id, 'leto');
  });
  it('automaticky podle data', () => {
    const c = auto();
    assert.equal(activeSeason(c, at('2026-12-02T10:00:00Z'))?.id, 'vanoce');
    assert.equal(activeSeason(c, at('2026-12-02T10:00:00Z'))?.until, '2026-12-26');
    assert.equal(activeSeason(c, at('2026-12-30T10:00:00Z'))?.id, 'silvestr');
    assert.equal(activeSeason(c, at('2027-01-03T10:00:00Z'))?.id, 'silvestr');
    assert.equal(activeSeason(c, at('2027-02-14T10:00:00Z'))?.id, 'valentyn');
    assert.equal(activeSeason(c, at('2027-03-25T10:00:00Z'))?.id, 'velikonoce');
    assert.equal(activeSeason(c, at('2027-07-15T10:00:00Z'))?.id, 'leto');
    assert.equal(activeSeason(c, at('2027-10-31T10:00:00Z'))?.id, 'halloween');
    assert.equal(activeSeason(c, at('2027-05-10T10:00:00Z')), null);
  });
  it('vypnuté téma se automaticky nezapne', () => {
    const c = auto(); c.themes.vanoce.auto = false;
    assert.equal(activeSeason(c, at('2026-12-10T10:00:00Z')), null);
  });
  it('při překryvu vyhraje kratší období (Velikonoce uprostřed léta, které si někdo roztáhl)', () => {
    const c = auto(); c.themes.leto.from = '03-01'; c.themes.leto.to = '08-31';
    assert.equal(activeSeason(c, at('2026-04-02T10:00:00Z'))?.id, 'velikonoce');
    assert.equal(activeSeason(c, at('2026-04-20T10:00:00Z'))?.id, 'leto');
  });
  it('ručně zvolené téma platí kdykoli', () => {
    const c = { ...defaultSeasonConfig(), mode: 'manual' as const, manual: 'halloween' as const };
    const s = activeSeason(c, at('2026-05-05T10:00:00Z'));
    assert.equal(s?.id, 'halloween'); assert.equal(s?.source, 'manual'); assert.equal(s?.effect, 'listi');
  });
  it('náhled z administrace má přednost, neznámý náhled se ignoruje', () => {
    assert.equal(activeSeason(defaultSeasonConfig(), at('2026-05-05T10:00:00Z'), 'valentyn')?.source, 'preview');
    assert.equal(activeSeason(defaultSeasonConfig(), at('2026-05-05T10:00:00Z'), '<script>'), null);
  });
  it('přání a animace se berou z nastavení tématu', () => {
    const c = auto(); c.themes.vanoce.greeting = 'Ahoj'; c.themes.vanoce.effect = 'zadna'; c.effects = 'all';
    assert.deepEqual(activeSeason(c, at('2026-12-02T10:00:00Z')), { id: 'vanoce', source: 'auto', greeting: 'Ahoj', effect: 'zadna', effects: 'all', logo: true, scene: true, until: '2026-12-26' });
  });
  it('nejbližší termíny pro přehled v administraci', () => {
    const u = upcomingSeasons(auto(), at('2026-12-02T10:00:00Z'));
    assert.deepEqual(u.slice(0, 3).map((x) => x.id), ['vanoce', 'silvestr', 'valentyn']);
    assert.deepEqual(u.find((x) => x.id === 'velikonoce'), { id: 'velikonoce', from: '2027-03-21', to: '2027-03-29' });
  });
});

describe('sváteční vzhled – uložení nastavení', () => {
  it('poškozené nebo neúplné nastavení se doplní výchozími hodnotami', () => {
    const n = normalizeSeasonConfig({ mode: 'auto', themes: { vanoce: { from: '13-40', greeting: 5, auto: false } } });
    assert.equal(n.mode, 'auto');
    assert.equal(n.themes.vanoce.from, '12-01');
    assert.equal(n.themes.vanoce.auto, false);
    assert.equal(n.themes.vanoce.logo, true);
    assert.equal(n.themes.vanoce.scene, true);
    assert.equal(n.themes.vanoce.greeting, defaultSeasonConfig().themes.vanoce.greeting);
    assert.deepEqual(n.themes.leto, defaultSeasonConfig().themes.leto);
    assert.deepEqual(normalizeSeasonConfig('nesmysl'), defaultSeasonConfig());
  });
  it('mergeSettings doplní starší uložené nastavení bez nového tématu', () => {
    const old = defaultSeasonConfig() as unknown as { themes: Record<string, unknown>; mode: string };
    delete old.themes.halloween; old.mode = 'manual';
    const s = mergeSettings(envDefaults({}), [{ key: 'seasonTheme', value: old }]);
    assert.equal(s.seasonTheme.mode, 'manual');
    assert.deepEqual(s.seasonTheme.themes.halloween, defaultSeasonConfig().themes.halloween);
  });
  it('formulář administrace: platné uloží, neplatné datum odmítne', () => {
    assert.ok(SeasonThemeDto.safeParse({ seasonTheme: { ...defaultSeasonConfig(), mode: 'auto' } }).success);
    const bad = defaultSeasonConfig(); bad.themes.vanoce.from = '31-12';
    assert.equal(SeasonThemeDto.safeParse({ seasonTheme: bad }).success, false);
    const longText = defaultSeasonConfig(); longText.themes.leto.greeting = 'x'.repeat(141);
    assert.equal(SeasonThemeDto.safeParse({ seasonTheme: longText }).success, false);
    assert.equal(SeasonThemeDto.safeParse({ seasonTheme: { ...defaultSeasonConfig(), mode: 'vzdy' } }).success, false);
  });
  it('Systémová nastavení sváteční vzhled nepřepíší', () => {
    assert.equal('seasonTheme' in SystemSettingsDto.parse({ seasonTheme: defaultSeasonConfig(), listingDays: 30 }), false);
  });
});
