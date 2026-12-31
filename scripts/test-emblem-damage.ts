/** Who wears an emblem (emblem-holder-fit.ts): the damage its bonus feeds, never a tank for a damage dealer's emblem. Run: npm run test:emblem-damage */
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIVE_SET_NUMBER } from '../src/data/set-registry';
import { emblemLabPool } from '../src/components/comps/emblem-pool';
import { champById } from '../src/data/gameData';
import { autoBuildComps, placeCopies, type Slot } from '../src/lib/emblem-lab/emblem-autobuild';
import { findEmblemComps } from '../src/lib/emblem-lab/emblem-finder';
import { HOLDER_FIT, holderFitOf, isDamageEmblem } from '../src/lib/emblem-lab/emblem-holder-fit';
import { getEmblemRules, suitsEmblemDamage } from '../src/lib/emblem-lab/emblem-rules';
import type { MetaComp } from '../src/types/tft';
import vn2 from './fixtures/emblem-autobuild-VN2.json';
import global from './fixtures/emblem-autobuild-GLOBAL.json';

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

/** Owner 31/12/2026, "tank mà đeo ấn dame": Ấn Hitmaker on Lillia (the cheapest free unit), Ấn Ngoại Đạo on Kennen */
const RENEGADE = 'DA_Renegade19_Emblem';
const BODYGUARD = 'DA_Bodyguard19_Emblem';
const pools = [vn2, global].map((file) => emblemLabPool(file.comps as unknown as MetaComp[]));
const isTank = (id: string) => champById.get(id)?.role === 'Tank';

test('a damage emblem is one no tank has by trait', () => {
  const damage = rules.emblems.filter((emblem) => isDamageEmblem(rules, emblem.id)).map((emblem) => emblem.id);
  for (const id of [HITMAKER, RENEGADE, 'DA_Mosher19_Emblem', 'DA_Swiftstriker19_Emblem']) assert.ok(damage.includes(id), id);
  for (const id of [BODYGUARD, 'DA_Frontman19_Emblem', 'DA_Juggernaut19_Emblem']) assert.ok(!damage.includes(id), id);
});

test('bonuses that need the trait on: Big Shot, Spotlight, Captivated, Heartsteel; nobody else', () => {
  const needs = rules.emblems.filter((emblem) => emblem.ownNeedsTrait).map((emblem) => emblem.id).sort();
  assert.deepEqual(needs, ['DA_Heartsteel19_Emblem', HITMAKER, 'DA_Manager19_Emblem', 'DA_Virtuosos19_Emblem']);
});

test('no suggestion puts an emblem on a unit it is wasted on; a damage emblem on a tank only where players do it', () => {
  const E = rules.emblems.map((emblem) => emblem.id);
  const picks = [...E.map((id) => [id]), ...E.flatMap((a, i) => E.slice(i).map((b) => [a, b])), [HITMAKER, RENEGADE, BODYGUARD]];
  for (const pool of pools) {
    const fit = holderFitOf(rules, pool);
    const check = (emblemId: string, holderId: string, label: string, playersDo = false) => {
      assert.ok(playersDo || fit(emblemId, holderId) >= HOLDER_FIT.wrong, `${label}: ${emblemId} on ${holderId}`);
      if (!isDamageEmblem(rules, emblemId) || !isTank(holderId)) return;
      const worn = pool.reduce((sum, comp) => sum + (comp.emblemUse ?? []).filter((use) => use.itemId === emblemId)
        .flatMap((use) => use.holders).filter((holder) => holder.unitId === holderId).reduce((n, holder) => n + holder.copies, 0), 0);
      assert.ok(worn >= HOLDER_FIT.minUnitCopies, `${label}: ${emblemId} on the tank ${holderId}, worn ${worn} times`);
    };
    for (const picked of picks) {
      for (const comp of autoBuildComps(pool, rules, picked).comps) for (const copy of comp.copies) {
        // `share`: the comp's players wear it on 8% of its boards or more, this unit among their holders
        const own = copy.share !== undefined && comp.seed.emblemUse?.some((use) => use.itemId === copy.emblemId && use.holders.some((holder) => holder.unitId === copy.holderId));
        check(copy.emblemId, copy.holderId!, `builder ${picked.join('+')}`, own);
      }
    }
    for (const id of E) {
      for (const row of findEmblemComps(pool, rules, [id]).rows) for (const f of row.fits) {
        if (f.holderId && f.holderSource !== 'data') check(id, f.holderId, 'tab 1');
        if (f.earlyHolderId && f.earlyHolderSource !== 'data') check(id, f.earlyHolderId, 'tab 1 before level 9');
      }
    }
  }
});
