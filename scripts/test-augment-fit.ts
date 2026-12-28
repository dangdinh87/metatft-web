import assert from 'node:assert/strict';
import { test } from 'node:test';
import gives from '../src/data/augment-gives-set19.json';
import { champById, itemById, tftData } from '../src/data/gameData';
import { META_COMPS } from '../src/data/metaComps';
import { augmentFit, augmentsSuiting, compsForAugment, generalAugmentComps, isGeneralAugment, suitsAnyComp } from '../src/lib/augment-fit';
import { augmentOwnerId } from '../src/lib/comp-guide-facts';
import type { MetaComp } from '../src/types/tft';

const traitOf = (id: string) => tftData.traits.find((t) => t.apiName.toLowerCase() === id.toLowerCase())?.apiName;
const unitOf = (id: string) => champById.get(id)?.apiName;
const template = META_COMPS[0];
const unit = (champId: string, over: Partial<MetaComp['units'][number]> = {}) => ({ champId, row: 3, col: 0, stars: 2 as const, items: [] as string[], ...over });
const comp = (over: Partial<MetaComp>): MetaComp => ({ ...template, id: 'x', lowSample: false, offbeat: undefined, avgPlace: 4.4, emblemUse: [], artifactUse: [], units: [], ...over }) as MetaComp;

test('every augment of the set is either general (sorted by what it gives) or owned by a trait or champion', () => {
  const missing = tftData.augments.filter((a) => !isGeneralAugment(a.apiName) && !augmentOwnerId(a.apiName, traitOf, unitOf)).map((a) => a.apiName);
  assert.deepEqual(missing, [], 'add these to src/data/augment-gives-set19.json');
  const known = new Set(tftData.augments.map((a) => a.apiName));
  assert.deepEqual(Object.keys(gives).filter((id) => !known.has(id)), [], 'no longer in the set');
});

test('what an augment gives names real items and champions', () => {
  for (const [id, g] of Object.entries(gives) as Array<[string, { gives: string; ids?: string[]; costs?: number[] }]>) {
    if (g.gives === 'components' || g.gives === 'items') for (const i of g.ids!) assert.ok(itemById.has(i), `${id}: ${i}`);
    if (g.gives === 'champions') for (const c of g.ids!) assert.ok(champById.has(c), `${id}: ${c}`);
    if (g.gives === 'copies') assert.ok(g.costs?.length, id);
  }
});

test('a component augment names the unit whose items are made from it', () => {
  const c = comp({ units: [unit('DA_Kayle19', { items: ['TFT_Item_JeweledGauntlet', 'TFT_Item_GuinsoosRageblade', 'TFT_Item_RabadonsDeathcap'] })] });
  const fit = augmentFit('DA_Staffsmith', c)!;
  assert.deepEqual([fit.why, fit.units, fit.from], ['builds', ['DA_Kayle19'], ['TFT_Item_NeedlesslyLargeRod']]);
  assert.equal(augmentFit('DA_BeltSmith2', c), null);
});

test('rolls go to three-star comps, gold and XP to the ones that level', () => {
  const items = ['TFT_Item_InfinityEdge'];
  const reroll = comp({ playstyle: 'Slow Roll 7', units: [unit('DA_Draven19', { stars: 3, items }), unit('DA_Braum19', { stars: 3, items })] });
  const fast = comp({ playstyle: 'Fast 8', units: [unit('DA_Kayle19', { items })] });
  assert.equal(augmentFit('DA_PrismaticTicket', reroll)?.why, 'rolls');
  assert.equal(augmentFit('DA_KnowledgeDownload', reroll), null);
  assert.equal(augmentFit('DA_PrismaticTicket', fast), null);
  assert.equal(augmentFit('DA_KnowledgeDownload', fast)?.n, 8);
  assert.equal(augmentFit('DA_AdvancedLoan', fast)?.why, 'level8');
});

test('a comp that finishes far lower does not lead for matching more closely', () => {
  const rods = (n: number) => [unit('DA_Kayle19', { items: Array(n).fill('TFT_Item_RabadonsDeathcap').map((x, i) => (i ? ['TFT_Item_JeweledGauntlet', 'TFT_Item_GuinsoosRageblade'][i - 1] : x)) })];
  const strong = comp({ id: 'strong', avgPlace: 4.2, units: rods(3) });
  const weak = comp({ id: 'weak', avgPlace: 5.6, units: [...rods(3), unit('DA_Mel19', { items: ['TFT_Item_RabadonsDeathcap', 'TFT_Item_JeweledGauntlet'] })] });
  assert.equal(compsForAugment('DA_Staffsmith', [weak, strong], 2)[0].comp.id, 'strong');
});

test('an any-comp augment lists the strongest comps and claims no reason', () => {
  assert.ok(suitsAnyComp('DA_TonsOfStatsI'));
  const list = compsForAugment('DA_TonsOfStatsI', [comp({ id: 'b', avgPlace: 4.6 }), comp({ id: 'a', avgPlace: 4.1 }), comp({ id: 'thin', avgPlace: 3, lowSample: true })], 4);
  assert.deepEqual(list.map((x) => [x.comp.id, x.fit]), [['a', null], ['b', null]]);
  assert.ok(!augmentsSuiting(comp({})).includes('DA_TonsOfStatsI'));
});

test('the hand-kept comps come first on a general augment, without repeats', () => {
  const kept = comp({ id: 's19-pentakill19-demonvision19-kayle19', avgPlace: 4.9, units: [unit('DA_Kayle19', { items: ['TFT_Item_JeweledGauntlet', 'TFT_Item_GuinsoosRageblade', 'TFT_Item_RabadonsDeathcap'] })] });
  const other = comp({ ...kept, id: 'other', avgPlace: 4.1 });
  assert.deepEqual(generalAugmentComps('DA_Staffsmith', [other, kept]).map((c) => c.id), [kept.id, 'other']);
});
