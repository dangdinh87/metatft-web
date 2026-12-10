import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  boardCarryIds,
  buildArchetypeSignatures,
  CARRY_MISMATCH_FACTOR,
  MAIN_CARRY_MISMATCH_FACTOR,
  matchArchetype,
  type MatchUnit,
} from '../src/lib/clustering/archetype-signature-match';
import type { MetaComp } from '../src/types/tft';

const DMG = ['TFT_Item_Deathblade', 'TFT_Item_InfinityEdge', 'TFT_Item_LastWhisper'];
const TANK = ['TFT_Item_WarmogsArmor', 'TFT_Item_BrambleVest', 'TFT_Item_DragonsClaw'];
const FRONT = ['DA_Galio19', 'DA_Taric19', 'DA_Zac19', 'DA_Illaoi19'];

/** Template: the frontline plus `carry` holding damage items */
function template(id: string, carry: string, extra: string[] = []): MetaComp {
  const units = [...FRONT, ...extra, carry].map((champId, i) => ({
    champId,
    row: 0,
    col: i % 7,
    stars: 2,
    items: champId === carry ? DMG : [],
  }));
  return { id, name: id, tags: [], units } as unknown as MetaComp;
}

const board = (carry: string, items = DMG, extra: string[] = []): MatchUnit[] =>
  [...FRONT, ...extra, carry].map((champId) => ({ champId, stars: champId === carry ? 3 : 2, items: champId === carry ? items : [] }));

test('a board carry holds three items, at least two of them damage items; main carry first', () => {
  assert.deepEqual(boardCarryIds(board('DA_Renekton19')), ['DA_Renekton19']);
  assert.deepEqual(boardCarryIds(board('DA_Renekton19', TANK)), [], 'three tank items: a tank, not a carry');
  const two = board('DA_Renekton19');
  two.push({ champId: 'DA_Ashe19', stars: 2, items: ['TFT_Item_LastWhisper', 'TFT_Item_GuinsoosRageblade', 'TFT_Item_WarmogsArmor'] });
  assert.deepEqual(boardCarryIds(two), ['DA_Renekton19', 'DA_Ashe19'], 'three damage items beat two');
});

test('the board joins the template built around its carry, not the one sharing its frontline', () => {
  const sigs = buildArchetypeSignatures([template('ashe-comp', 'DA_Ashe19'), template('renekton-comp', 'DA_Renekton19')]);
  // Renekton carrying next to an itemless Ashe: same units for both templates
  const b = [...board('DA_Renekton19'), { champId: 'DA_Ashe19', stars: 2, items: [] }];
  const traits = new Map<string, number>();
  const withRule = matchArchetype(b, traits, sigs);
  assert.equal(withRule.sig?.comp.id, 'renekton-comp');
  const ashe = matchArchetype(b, traits, [sigs[0]]);
  const asheOld = matchArchetype(b, traits, [sigs[0]], { carryRule: false });
  assert.ok(Math.abs(ashe.sim - asheOld.sim * CARRY_MISMATCH_FACTOR) < 1e-9, 'no shared carry: × CARRY_MISMATCH_FACTOR');
});

test('a second carry the template knows softens the penalty; boards without a carry are scored as before', () => {
  const sigs = buildArchetypeSignatures([template('ashe-comp', 'DA_Ashe19')]);
  const b = board('DA_Renekton19');
  b.push({ champId: 'DA_Ashe19', stars: 2, items: ['TFT_Item_LastWhisper', 'TFT_Item_GuinsoosRageblade', 'TFT_Item_WarmogsArmor'] });
  const traits = new Map<string, number>();
  const now = matchArchetype(b, traits, sigs).sim;
  const old = matchArchetype(b, traits, sigs, { carryRule: false }).sim;
  assert.ok(Math.abs(now - old * MAIN_CARRY_MISMATCH_FACTOR) < 1e-9);
  const plain = board('DA_Ashe19', []);
  assert.equal(matchArchetype(plain, traits, sigs).sim, matchArchetype(plain, traits, sigs, { carryRule: false }).sim);
});
