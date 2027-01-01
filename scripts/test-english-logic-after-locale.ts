// A localized page overwrites the dataset's English names and texts (entity-locale.ts). Everything the site works out
// from that English (which emblem needs its trait, which item is one per champion, the Gu Feng numbers) must not change.
// Run: npm run test:english-logic-after-locale
import test from 'node:test';
import assert from 'node:assert/strict';
import { tftData } from '../src/data/gameData';
import { COMP_COACHING_EN, META_COMPS, OFFBEAT_COMPS } from '../src/data/metaComps';
import { englishDesc, englishName } from '../src/data/english-text';
import { getAcademyItemCatalog } from '../src/data/roll-academy-items';
import reviewedArt from '../src/data/roll-academy-item-art.json';
import { compPlan, tieBreakKeys } from '../src/components/tools/augment-pick-rank';
import { buildStageBoards } from '../src/components/comps/comp-stage-boards';
import { unlockNeedOf } from '../src/lib/emblem-lab/emblem-unlock';
import { smeechRule } from '../src/lib/smeech/smeech-unlock';
import { radiantBases } from '../src/lib/radiant-base';
import { getEmblemRules } from '../src/lib/emblem-lab/emblem-rules';
import { buildGuFeng, buildKda } from '../src/lib/set19/set19-tools';
import { buildPrismaticTraits } from '../src/lib/set19/set19-data';
import { patchDatasetWithLocale } from '../src/lib/i18n/entity-locale';
import { getEntityLocaleTable } from '../src/lib/i18n/entity-locale-tables';

const SET = tftData.setNumber;
/** What the site derives from the texts, without the texts themselves */
function derived() {
  const rules = getEmblemRules(SET)!;
  const traitNames = tftData.traits.map((t) => ({ name: t.name, nameEn: englishName(t) }));
  const plan = compPlan(['ADCarry'], 'Fast 9');
  const fresh = buildGuFeng(tftData, true)!;
  return {
    emblems: rules.emblems.map((e) => [e.id, e.ownEffect, e.ownNeedsTrait, e.damage]),
    traits: [...rules.traits.values()].map((t) => [t.id, t.use, t.damage]),
    slots: [...rules.itemSlots],
    oneEach: getAcademyItemCatalog({ setNumber: reviewedArt.setNumber, patch: reviewedArt.patch } as never).map((i) => [i.id, i.unique]),
    guFeng: fresh.tiers.map((t) => [t.units, t.adds, t.terms.map((x) => [x.amount, x.percent, x.icons])]),
    songs: buildKda(tftData, true)!.songs.map((s) => [s.stars, s.name, s.questOnly]),
    unlocks: tftData.champions.map((c) => [c.apiName, unlockNeedOf(rules, c.apiName)]),
    smeech: smeechRule(),
    lateGame: [...rules.units.values()].map((u) => [u.id, u.lateGame, u.rosterKey]),
    openers: META_COMPS.slice(0, 20).map((c) => [c.id, buildStageBoards(c).map((b) => [b.level, b.units.map((u) => u.champId)])]),
    augments: tftData.augments.map((a) => tieBreakKeys(a, { compTraits: traitNames.slice(0, 3), setNames: traitNames, plan, bestAugmentCounts: new Map(), stage: '2-1' } as never).keys),
  };
}

const before = structuredClone(derived());
const radiantsBefore = radiantBases().size;
const arcanist = tftData.traits.find((t) => t.apiName === 'DA_Arcanist19')!;
const english = { name: arcanist.nameEn, desc: arcanist.descEn };
const nunu = OFFBEAT_COMPS.find((c) => c.id === 'baidi-nunu-lan-cau')!;
const hook = nunu.offbeat!.hookEn;
const table = getEntityLocaleTable('ko', SET)!;
patchDatasetWithLocale(table);

test('the page shows Korean, the English stays within reach', () => {
  assert.notEqual(arcanist.nameEn, english.name);
  assert.notEqual(arcanist.descEn, english.desc);
  assert.equal(englishName(arcanist), english.name);
  assert.equal(englishDesc(arcanist), english.desc);
});

test('what the site works out from the English is the same', () => {
  const after = derived();
  for (const key of Object.keys(before) as Array<keyof typeof before>) assert.deepEqual(structuredClone(after[key]), before[key], key);
});

test('radiant items still find the item they upgrade', () => {
  assert.ok(radiantsBefore > 30);
  assert.equal(radiantBases().size, radiantsBefore);
});

test('Gu Feng and the Prismatic quests read in Korean', () => {
  const guFeng = buildGuFeng(tftData, true)!;
  assert.match(guFeng.tiers[0].terms[0].label, /공격력/);
  for (const t of buildPrismaticTraits(tftData)) {
    assert.ok(t.giftEn && t.questEn, `${t.apiName}: gift "${t.giftEn}" quest "${t.questEn}"`);
    assert.match(t.questEn, /[가-힣]/);
    if (t.prismatic) assert.doesNotMatch(t.prismatic.textEn, /프리즘 단계/);
  }
});

test('hand-written comps: hook, steps and coaching come in the page language when translated', () => {
  assert.ok(table.comps?.[hook], 'the Nunu hook is translated');
  assert.equal(nunu.offbeat!.hookEn, table.comps![hook]);
  assert.match(nunu.offbeat!.opening!.steps[0].en, /[가-힣]/);
  assert.match(COMP_COACHING_EN[nunu.id].guide[1], /[가-힣]/);
});
