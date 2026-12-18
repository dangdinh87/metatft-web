/** Every comp carries every section (owner 17/12/2026: "khi tạo ra 1 comp thì phải đầy đủ các thông tin").
 *  Run: npm run test:comp-completeness. Live data: scripts/audit-comp-completeness.ts */
import test from 'node:test';
import assert from 'node:assert/strict';
import comps from '../src/data/meta-comps-set19.json';
import { missingCompSections } from '../src/components/comps/comp-completeness';
import type { MetaComp } from '../src/types/tft';

const all = (comps as unknown as MetaComp[]).filter((c) => !c.offbeat);

test('every bundled comp has every section', () => {
  const gaps = all.map((c) => [c.id, missingCompSections(c)] as const).filter(([, m]) => m.length > 0);
  assert.deepEqual(gaps, []);
});

test('the checks do catch a missing section', () => {
  const base = all.find((c) => /^Slow Roll \d$/.test(c.playstyle))!;
  assert.ok(base, 'a reroll comp in the bundle');
  // Real boards only at 9 for a reroll comp whose units are all 4+ gold: no opener, no reroll board, no level 8+ gap
  const pricey = {
    ...base,
    units: base.units.map((u) => ({ ...u, champId: 'TFT_NoSuchUnit', stars: 1 as const })),
    earlyUnits: [],
  };
  const miss = missingCompSections(pricey);
  assert.ok(miss.includes('early-game'), miss.join(','));
  assert.ok(miss.includes('reroll-level'), miss.join(','));
  // Real levels that stop short of the level it aims for
  const short = { ...base, playstyle: 'Fast 9' as const, levelBoards: [{ level: 7, games: 50, share: 100, variants: [{ units: ['DA_Ahri19'], stars: [2], games: 50, avgPlace: 4, share: 100 }] }] };
  assert.ok(missingCompSections(short as unknown as MetaComp).includes('target-level'));
  // Two units on one hex
  const clash = { ...base, units: base.units.map((u) => ({ ...u, row: 0, col: 0 })) };
  assert.ok(missingCompSections(clash).includes('board'));
});
