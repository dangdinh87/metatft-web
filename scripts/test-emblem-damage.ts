/** An AP-only / AD-only emblem goes to a carry of that damage (emblem-rules suitsEmblemDamage). Run: npm run test:emblem-damage */
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIVE_SET_NUMBER } from '../src/data/set-registry';
import { placeCopies, type Slot } from '../src/lib/emblem-lab/emblem-autobuild';
import { getEmblemRules, suitsEmblemDamage } from '../src/lib/emblem-lab/emblem-rules';

const rules = getEmblemRules(LIVE_SET_NUMBER)!;
const ARCANIST = 'DA_Arcanist19_Emblem';
const HITMAKER = 'DA_Hitmaker19_Emblem';

test("the trait's bonus text says which damage an emblem feeds", () => {
  assert.equal(rules.emblemById.get(ARCANIST)?.damage, 'ap', 'Pháp Sư: (AP) only');
  assert.equal(rules.emblemById.get(HITMAKER)?.damage, 'ad', 'Hitmaker: (AD) only');
  assert.equal(rules.emblemById.get('DA_Heartsteel19_Emblem')?.damage, undefined);
  assert.equal(suitsEmblemDamage(rules, 'DA_Aphelios19', ARCANIST), false);
  assert.equal(suitsEmblemDamage(rules, 'DA_Alune19', ARCANIST), true);
  assert.equal(suitsEmblemDamage(rules, 'DA_Aphelios19', 'DA_Heartsteel19_Emblem'), true);
});

/** Heartsteel Aphelios, 24/12/2026: Ấn Pháp Sư went to Aphelios (3 AD items) because he leads the carries */
const s = (champId: string, col: number, items: string[] = []): Slot => ({ champId, stars: 2, row: 3, col, items });
const heartsteel: Slot[] = [
  s('DA_Aphelios19', 0, ['TFT_Item_GuinsoosRageblade', 'TFT_Item_InfinityEdge', 'TFT_Item_LastWhisper']),
  s('DA_Alune19', 1, ['TFT_Item_JeweledGauntlet', 'TFT_Item_BlueBuff', 'TFT_Item_SpearOfShojin']),
  s('DA_Yone19', 2, ['TFT_Item_Bloodthirster', 'TFT_Item_TitansResolve', 'TFT_Item_SteraksGage']),
  s('DA_KSante19', 3), s('DA_Leona19', 4), s('DA_Sett19', 5), s('DA_Kayn19', 6), s('DA_Ezreal19', 6),
];

test('Ấn Pháp Sư: the AP carry, not the AD one listed first', () => {
  const { copies } = placeCopies(rules, heartsteel, [ARCANIST], ['DA_Aphelios19', 'DA_Alune19', 'DA_Yone19']);
  assert.equal(copies[0].holderId, 'DA_Alune19');
});

test('players\' own holder (data) still wins', () => {
  const { copies } = placeCopies(rules, heartsteel, [ARCANIST], ['DA_Aphelios19'], new Map([[ARCANIST, ['DA_Aphelios19']]]));
  assert.equal(copies[0].holderId, 'DA_Aphelios19');
});
