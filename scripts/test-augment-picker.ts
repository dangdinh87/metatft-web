/** /tools augment picker: it recommends one augment instead of calling almost every offer a tie. Run: npm run test:augment-picker */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { augmentById, champById, tftData } from '../src/data/gameData';
import { META_COMPS } from '../src/data/metaComps';
import { UNIQUE_AUGMENTS } from '../src/components/database/unique-entities';
import {
  BASE_SCORE, compPlan, matchingTraits, pickBestSlot, scoreAugment, tieBreakKeys,
  type AugStage, type CompTrait, type TieBreakContext,
} from '../src/components/tools/augment-pick-rank';
import type { Augment, MetaComp } from '../src/types/tft';

const counts = new Map<string, number>();
for (const comp of META_COMPS) for (const id of new Set(comp.bestAugments)) counts.set(id, (counts.get(id) ?? 0) + 1);

/** The comp's traits and champion names, as the picker builds them */
function traitsOf(comp: MetaComp): CompTrait[] {
  const seen = new Map<string, CompTrait>();
  for (const unit of comp.units) {
    const champ = champById.get(unit.champId);
    if (!champ) continue;
    seen.set(champ.name, { name: champ.name, nameEn: champ.nameEn });
    champ.traits.forEach((name, i) => { if (!seen.has(name)) seen.set(name, { name, nameEn: champ.traitsEn?.[i] }); });
  }
  return [...seen.values()];
}
const setNames: CompTrait[] = [
  ...tftData.traits.map((t) => ({ name: t.name, nameEn: t.nameEn })),
  ...tftData.champions.map((c) => ({ name: c.name, nameEn: c.nameEn })),
];

const augment = (over: Partial<Augment>): Augment => ({
  apiName: 'X', name: 'X', desc: '', icon: '', tierLevel: 2, tierRank: 'B', avgPlace: 4.5, top4Rate: 0, winRate: 0, pickRate: 0, ...over,
});

test('score keeps its rules: core augment, stage fit, late economy, combat at 4-2', () => {
  const econ = augment({ apiName: 'E', category: 'Kinh tế', stages: ['2-1'] });
  assert.equal(scoreAugment(econ, '2-1', []).score, BASE_SCORE + 8);
  assert.equal(scoreAugment(econ, '4-2', []).score, BASE_SCORE - 14);
  assert.equal(scoreAugment(econ, '4-2', []).shouldReroll, true);
  assert.equal(scoreAugment(econ, '2-1', ['E']).score, BASE_SCORE + 26);
  assert.equal(scoreAugment(augment({ category: 'Giao tranh', stages: ['4-2'] }), '4-2', []).score, BASE_SCORE + 15);
});

test('a tie is broken by the comp\'s traits first, then breadth, stage, category', () => {
  const ctx: TieBreakContext = { stage: '3-2', compTraits: [{ name: 'Đồ Tể', nameEn: 'Slayer' }], bestAugmentCounts: new Map([['P', 4]]) };
  const plain = augment({ apiName: 'A', category: 'Trang bị', stages: ['3-2', '4-2'] });
  const trait = augment({ apiName: 'T', category: 'Giao tranh', stages: ['3-2', '4-2'], descEn: 'Your Slayers gain 10% Omnivamp.' });
  const popular = augment({ apiName: 'P', category: 'Kinh tế', stages: ['3-2', '4-2'] });
  const slot = (idx: number, aug: Augment) => ({ idx, aug, ...scoreAugment(aug, '3-2', []) });
  assert.deepEqual(pickBestSlot([slot(0, plain), slot(1, trait), slot(2, popular)], ctx).idx, 1);
  assert.equal(pickBestSlot([slot(0, plain), slot(1, trait)], ctx).decidedBy?.kind, 'trait');
  assert.equal(pickBestSlot([slot(0, plain), slot(1, popular)], ctx).idx, 1);
  assert.equal(pickBestSlot([slot(0, plain), slot(1, popular)], ctx).decidedBy?.kind, 'popular');
  const only = augment({ apiName: 'O', category: 'Kinh tế', stages: ['3-2'] });
  assert.equal(pickBestSlot([slot(0, plain), slot(1, only)], ctx).decidedBy?.kind, 'stageOnly');
  // Same everything but category: items beat combat at 3-2
  const combat = augment({ apiName: 'C', category: 'Giao tranh', stages: ['3-2', '4-2'] });
  assert.deepEqual(pickBestSlot([slot(0, combat), slot(1, plain)], ctx), { idx: 1, decidedBy: { kind: 'category' } });
  // An augment built around a trait the comp does not play loses the tie to a generic one
  const foreign = augment({ apiName: 'F', category: 'Trang bị', stages: ['3-2', '4-2'], descEn: 'Your Pentakill units gain 20% AD.' });
  const withSet = { ...ctx, setNames: [{ name: 'Pentakill', nameEn: 'Pentakill' }, { name: 'Đồ Tể', nameEn: 'Slayer' }] };
  assert.deepEqual(pickBestSlot([slot(0, foreign), slot(1, plain)], withSet), { idx: 1, decidedBy: { kind: 'generic' } });
  // The comp's plan: an AP comp prefers the AP augment, a Fast 9 comp the XP one
  const adAug = augment({ apiName: 'AD', category: 'Trang bị', stages: ['3-2', '4-2'], descEn: 'Gain 15% Attack Damage.' });
  const apAug = augment({ apiName: 'APX', category: 'Trang bị', stages: ['3-2', '4-2'], descEn: 'Gain 15 Ability Power.' });
  assert.deepEqual(compPlan(['APCaster', 'APCaster', 'Tank'], 'Fast 9'), { damage: 'ap', tempo: 'fast' });
  assert.deepEqual(compPlan(['ADCarry'], 'Slow Roll 6'), { damage: 'ad', tempo: 'reroll' });
  const apPlan = { ...ctx, plan: compPlan(['APCaster'], 'Fast 9') };
  assert.deepEqual(pickBestSlot([slot(0, adAug), slot(1, apAug)], apPlan), { idx: 1, decidedBy: { kind: 'plan' } });
  const xp = augment({ apiName: 'XP', category: 'Kinh tế', stages: ['3-2', '4-2'], descEn: 'Gain 20 XP.' });
  const gold = augment({ apiName: 'G', category: 'Kinh tế', stages: ['3-2', '4-2'], descEn: 'Gain 10 gold.' });
  assert.equal(pickBestSlot([slot(0, gold), slot(1, xp)], apPlan).idx, 1);
  // Truly identical leaders crown nobody; a higher score never needs the tie-break
  assert.equal(pickBestSlot([slot(0, plain), slot(1, { ...plain, apiName: 'A2' })], ctx).idx, -1);
  const core = { idx: 2, aug: plain, ...scoreAugment(plain, '3-2', ['A']) };
  assert.deepEqual(pickBestSlot([slot(0, trait), core], ctx), { idx: 2, decidedBy: null });
  // A reroll is never the pick
  const late = augment({ apiName: 'L', category: 'Kinh tế', stages: ['2-1'] });
  assert.equal(pickBestSlot([{ idx: 0, aug: late, ...scoreAugment(late, '4-2', []) }], { ...ctx, stage: '4-2' }).idx, -1);
});

test('trait names match in either language and ignore case; tiny names cannot match by accident', () => {
  const aug = augment({ name: 'Vương Miện HEARTSTEEL', desc: 'Nhận 1 Ấn Heartsteel.', nameEn: 'Heartsteel Crown' });
  assert.deepEqual(matchingTraits(aug, [{ name: 'Heartsteel', nameEn: 'Heartsteel' }, { name: 'Đồ Tể', nameEn: 'Slayer' }]).map((t) => t.name), ['Heartsteel']);
  assert.deepEqual(matchingTraits(augment({ descEn: 'a b' }), [{ name: 'a', nameEn: 'b' }]), []);
});

test('random three-augment offers: a pick is made in most of them (the score alone tied in most)', () => {
  let seed = 20261210;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 0x100000000);
  const stages: AugStage[] = ['2-1', '3-2', '4-2'];
  let offers = 0;
  let picked = 0;
  let scoreOnlyTies = 0;
  for (let n = 0; n < 6000; n++) {
    const stage = stages[n % 3];
    const rarity = (1 + Math.floor(rand() * 3)) as 1 | 2 | 3;
    const pool = UNIQUE_AUGMENTS.filter((a) => a.tierLevel === rarity && (!a.stages?.length || a.stages.includes(stage)));
    if (pool.length < 3) continue;
    const ids = new Set<string>();
    while (ids.size < 3) ids.add(pool[Math.floor(rand() * pool.length)].apiName);
    const comp = META_COMPS[Math.floor(rand() * META_COMPS.length)];
    const slots = [...ids].map((id, idx) => {
      const aug = augmentById.get(id)!;
      return { idx, aug, ...scoreAugment(aug, stage, comp.bestAugments) };
    });
    const ok = slots.filter((s) => !s.shouldReroll).sort((a, b) => b.score - a.score);
    if (ok.length === 0) continue;
    offers++;
    if (ok.length > 1 && ok[0].score === ok[1].score) scoreOnlyTies++;
    const plan = compPlan(comp.units.filter((u) => u.items.length > 0).map((u) => champById.get(u.champId)?.role ?? ''), comp.playstyle);
    if (pickBestSlot(slots, { stage, compTraits: traitsOf(comp), setNames, bestAugmentCounts: counts, plan }).idx >= 0) picked++;
  }
  assert.ok(offers > 1000);
  assert.ok(scoreOnlyTies / offers > 0.5, `the score alone tied in ${scoreOnlyTies}/${offers}`);
  // 10/12/2026: 81% picked. The rest are leaders with nothing to tell them apart for this comp (two generic
  // combat augments at 4-2, say): those stay "Viable" instead of a coin flip dressed up as advice.
  assert.ok(picked / offers >= 0.78, `picked ${picked}/${offers} (score-only ties ${scoreOnlyTies})`);
});

test('every Set 19 augment the picker shows has a category the tie-break knows', () => {
  assert.equal(tftData.setNumber, 19);
  for (const a of UNIQUE_AUGMENTS) {
    const { keys } = tieBreakKeys(a, { stage: '2-1', compTraits: [], bestAugmentCounts: counts });
    assert.ok(keys[5] > 0, `${a.apiName} category ${a.category}`);
  }
});
