import { strict as assert } from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { MODERATION_REASONS, moderationReasonsFor, REASON_HINTS, reasonFromHints } from '@dej/shared';
import { ModerateDto, moderationReason } from './admin-dto';

/** Kořen repozitáře (kvůli kontrole, že značky v REASON_HINTS opravdu existují ve zdrojácích). */
function repoRoot(): string {
  let d = __dirname;
  while (!existsSync(join(d, 'pnpm-workspace.yaml'))) { const up = dirname(d); if (up === d) throw new Error('kořen repozitáře nenalezen'); d = up; }
  return d;
}

describe('hotové důvody zamítnutí / smazání inzerátu', () => {
  it('každý důvod má unikátní id, název a text, který API přijme a pošle autorovi beze změny', () => {
    const ids = new Set<string>();
    for (const r of MODERATION_REASONS) {
      assert.ok(!ids.has(r.id), `duplicitní id ${r.id}`); ids.add(r.id);
      assert.ok(r.label.trim().length >= 3, r.id);
      assert.ok(r.text.length >= 20 && r.text.length <= 500, `${r.id}: délka textu ${r.text.length}`);
      for (const action of ['reject', 'delete'] as const) {
        const dto = ModerateDto.parse({ action, reason: r.text });
        assert.equal(moderationReason(action, dto.reason), r.text);
      }
    }
  });

  it('nabídka pokrývá běžné důvody (spam, duplicita, kategorie, zakázané zboží, cena, fotky, kontakt, urážky, podvod, autorská práva)', () => {
    const ids = moderationReasonsFor('reject').map((r) => r.id);
    for (const id of ['spam', 'duplicate', 'category', 'prohibited', 'price', 'photos', 'contact', 'offensive', 'scam', 'copyright']) assert.ok(ids.includes(id), id);
  });

  it('„jen pro smazání“ se u zamítnutí nenabízí, u smazání ano', () => {
    const reject = moderationReasonsFor('reject').map((r) => r.id), del = moderationReasonsFor('delete').map((r) => r.id);
    assert.ok(!reject.includes('owner-request') && !reject.includes('outdated'));
    assert.ok(del.includes('owner-request') && del.includes('outdated'));
    assert.equal(del.length, MODERATION_REASONS.length);
  });

  it('podle značky automatické kontroly nebo nahlášení se předvybere správný důvod', () => {
    assert.equal(reasonFromHints(['Možný zakázaný obsah'])?.id, 'prohibited');
    assert.equal(reasonFromHints(['Neznámá značka', 'Podezřele nízká cena'])?.id, 'price');
    assert.equal(reasonFromHints(['Duplicitní inzerát'])?.id, 'duplicate');
    assert.equal(reasonFromHints(['Jiný důvod', null, undefined]), undefined);
    assert.equal(reasonFromHints([]), undefined);
  });

  it('každá značka v REASON_HINTS odkazuje na existující důvod a doslova existuje ve zdrojovém kódu', () => {
    const root = repoRoot();
    const sources = [
      'apps/api/src/listings/moderation.ts', 'apps/api/src/listings/listings.service.ts', 'apps/api/src/listings/price-anomaly.ts',
      'apps/web/src/components/report-button.tsx',
    ].map((f) => readFileSync(join(root, f), 'utf8')).join('\n');
    for (const [hint, id] of Object.entries(REASON_HINTS)) {
      assert.ok(MODERATION_REASONS.some((r) => r.id === id), `${hint} → neznámé id ${id}`);
      assert.ok(sources.includes(`'${hint}'`), `značka „${hint}“ se ve zdrojácích nenašla – změnil se text?`);
    }
  });
});
