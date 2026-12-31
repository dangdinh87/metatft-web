/**
 * Emblem Lab rules and finder invariants: what the game allows, checked on every set's own data, a seeded fuzz of
 * the finder over the frozen payloads (scripts/fixtures/), and the one-answer check: its data rows are the tier
 * list's "Đồ đang có" answer for the same emblems.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compItemUsage, itemFitRank, ITEM_HIT_SHARE, rankCompItemFits, type CompItemFit } from '../src/components/comps/comp-item-signals';
import { LIVE_SET_NUMBER } from '../src/data/set-registry';
import { loadedSetBundle } from '../src/data/set-datasets';
import { EMBLEM_FINDER, findEmblemComps } from '../src/lib/emblem-lab/emblem-finder';
import {
  activeBreakpoint,
  canonicalEmblemId,
  emblemHolderIssue,
  getEmblemRules,
  isLateGameOnly,
  itemSlotsOf,
  ITEM_SLOTS,
  traitCounts,
} from '../src/lib/emblem-lab/emblem-rules';
import { isRareComp } from '../src/lib/consensus/rare-comp';
import type { MetaComp, TierRank } from '../src/types/tft';
import { EMBLEM, FIXTURES, rowFailures, seededRandom } from './emblem-lab-fixtures';

const rules = getEmblemRules(LIVE_SET_NUMBER);
const data = loadedSetBundle(LIVE_SET_NUMBER)!.data;

test('the live set\'s emblems all come from its data, grouped by the component their recipes share', () => {
  assert.ok(rules, 'the live set has emblem items');
  const emblemItems = data.items.filter((item) => item.category === 'emblem');
  assert.equal(rules.emblems.length, emblemItems.length);
  assert.deepEqual(rules.groups.flatMap((group) => group.emblems), rules.emblems);
  const crafted = rules.groups.filter((group) => group.componentId);
  assert.equal(new Set(crafted.map((group) => group.componentId)).size, crafted.length);
  for (const group of rules.groups) {
    for (const emblem of group.emblems) {
      assert.ok(rules.traits.has(emblem.traitId), emblem.id);
      if (group.componentId) assert.ok(emblem.recipe.includes(group.componentId), emblem.id);
      else assert.deepEqual(emblem.recipe, [], emblem.id);
    }
  }
  assert.equal(rules.groups.at(-1)?.componentId, undefined, 'drop-only emblems come last');
  assert.equal(getEmblemRules(LIVE_SET_NUMBER), rules, 'built once per dataset');
  assert.equal(getEmblemRules(LIVE_SET_NUMBER + 50), null, 'no rules for a set whose data is not loaded');
});

test('aliases resolve to the canonical emblem; other items are not emblems', () => {
  assert.ok(rules);
  for (const [alias, canonical] of Object.entries(data.itemAliases ?? {})) {
    if (rules.emblemById.has(canonical)) assert.equal(canonicalEmblemId(rules, alias), canonical);
  }
  const notEmblem = data.items.find((item) => item.category === 'craftable')!;
  assert.equal(canonicalEmblemId(rules, notEmblem.apiName), undefined);
  assert.equal(canonicalEmblemId(rules, 'nope'), undefined);
});

test('breakpoints leave quest-only tiers out; star-counted traits count star levels, emblem holders included', () => {
  assert.ok(rules);
  for (const trait of data.traits) {
    const questOnly = trait.effects.filter((e) => e.questOnly || (trait.prismaticQuest && e.style === 6)).map((e) => e.minUnits);
    for (const count of questOnly) {
      assert.ok(!rules.traits.get(trait.apiName)!.breakpoints.includes(count), trait.apiName);
      assert.ok(activeBreakpoint(rules, trait.apiName, count + 5) < count, `${trait.apiName} never reaches ${count}`);
    }
  }
  const starTrait = [...rules.traits.values()].find((trait) => trait.countsStars);
  if (!starTrait) return;
  const natives = [...rules.units.values()].filter((unit) => unit.traitIds.includes(starTrait.id)).slice(0, 2);
  // Not the other form of a native (the Akali forms share a roster slot)
  const outsider = [...rules.units.values()].find((unit) => !unit.traitIds.includes(starTrait.id) && !unit.lateGame
    && natives.every((native) => native.rosterKey !== unit.rosterKey))!;
  const emblem = rules.emblems.find((entry) => entry.traitId === starTrait.id)!;
  const board = [
    { champId: natives[0].id, stars: 2 },
    { champId: natives[0].id, stars: 1 }, // a second copy adds nothing: the best star counts once
    { champId: natives[1].id, stars: 3 },
    { champId: outsider.id, stars: 2, emblemIds: [emblem.id, emblem.id] },
  ];
  assert.equal(traitCounts(rules, board).get(starTrait.id), 2 + 3 + 2);
});

test('two forms of one champion fill one roster slot', () => {
  assert.ok(rules);
  const units = [...rules.units.values()];
  const second = units.find((unit, index) => units.findIndex((other) => other.rosterKey === unit.rosterKey) !== index);
  if (!second) return;
  const first = units.find((unit) => unit.rosterKey === second.rosterKey)!;
  const counts = traitCounts(rules, [{ champId: first.id, stars: 1 }, { champId: second.id, stars: 1 }]);
  for (const traitId of second.traitIds.filter((id) => !first.traitIds.includes(id))) assert.equal(counts.get(traitId), undefined);
});

test('holders: never the emblem\'s own trait, never two of one trait, two different emblems fine, no free slot no emblem', () => {
  assert.ok(rules);
  const emblem = rules.emblems[0];
  const other = rules.emblems.find((entry) => entry.traitId !== emblem.traitId)!;
  const native = [...rules.units.values()].find((unit) => unit.traitIds.includes(emblem.traitId))!;
  const outsider = [...rules.units.values()].find((unit) => !unit.traitIds.includes(emblem.traitId) && !unit.traitIds.includes(other.traitId))!;
  assert.equal(emblemHolderIssue(rules, native.id, emblem.id, []), 'native-trait');
  assert.equal(emblemHolderIssue(rules, outsider.id, emblem.id, []), undefined);
  assert.equal(emblemHolderIssue(rules, outsider.id, emblem.id, [emblem.id]), 'same-trait');
  assert.equal(emblemHolderIssue(rules, outsider.id, other.id, [emblem.id]), undefined);
  const third = rules.emblems.filter((entry) => !outsider.traitIds.includes(entry.traitId)).map((entry) => entry.id);
  assert.equal(emblemHolderIssue(rules, outsider.id, third[3], third.slice(0, ITEM_SLOTS)), 'no-slot');
  const fullSlot = data.items.find((item) => itemSlotsOf(rules, item.apiName) >= ITEM_SLOTS);
  if (fullSlot) assert.equal(emblemHolderIssue(rules, outsider.id, emblem.id, [], [fullSlot.apiName, 'TFT_Item_InfinityEdge']), 'no-slot');
  assert.equal(emblemHolderIssue(rules, 'nobody', emblem.id, []), 'unknown-unit');
});

test('late-game holders: 7-cost units and units unlocked at level 9+, nobody else', () => {
  assert.ok(rules);
  for (const champion of data.champions.filter((c) => !c.isSummon)) {
    const level = Number(/(?:Req\.?\s*Lvl|Level)\s*(\d+)/i.exec(champion.unlockConditionEn ?? '')?.[1] ?? 0);
    assert.equal(isLateGameOnly(rules, champion.apiName), champion.cost >= 7 || level >= 9, champion.apiName);
  }
});

test('Set 19: emblem bonuses, groups and late-game units read from the data', { skip: !getEmblemRules(19) && 'Set 19 data not loaded' }, () => {
  const set19 = getEmblemRules(19)!;
  const own = (id: string) => set19.emblemById.get(id)!.ownEffect;
  assert.equal(own(EMBLEM.pentakill), false, 'trait only');
  assert.equal(own('DA_GlitterBomb19_Emblem'), false, '"cannot be crafted" is no bonus');
  assert.equal(own(EMBLEM.mosher), true);
  assert.equal(own('DA_Virtuosos19_Emblem'), true, 'bonus in the first paragraph');
  assert.equal(own('DA_Choreographer19_Emblem'), true, 'bonus inside the grant sentence');
  assert.deepEqual(set19.groups.map((group) => [group.componentId, group.emblems.length]),
    [['TFT_Item_Spatula', 8], ['TFT_Item_FryingPan', 8], [undefined, 6]]);
  assert.equal(canonicalEmblemId(set19, 'TFT_Emblem_CHANGEME'), EMBLEM.prodigy, 'Riot\'s placeholder Prodigy id');
  for (const id of ['DA_Smeech19', 'DA_Sona19', 'DA_Rakan19', 'DA_BaronNashor19']) assert.equal(isLateGameOnly(set19, id), true, id);
  for (const id of ['DA_Kayle19', 'DA_Vladimir19', 'DA_Jhin19']) assert.equal(isLateGameOnly(set19, id), false, id);
});

test('the independent check catches every broken row it is meant to catch', { skip: !getEmblemRules(FIXTURES[0].setNumber) && 'fixture set not loaded' }, () => {
  const fixture = FIXTURES[0];
  const selection = [EMBLEM.pentakill];
  const row = findEmblemComps(fixture.comps, getEmblemRules(fixture.setNumber)!, selection).rows[0];
  assert.deepEqual(rowFailures(row, fixture.setNumber, selection), []);
  const native = row.board.find((unit) => unit.champId === 'DA_Kayle19')!.champId;
  const broken = (change: (copy: typeof row) => void) => {
    const copy = structuredClone(row);
    change(copy);
    return rowFailures(copy, fixture.setNumber, selection);
  };
  assert.notDeepEqual(broken((copy) => { copy.fits[0].holderId = native; }), [], 'holder with the trait');
  assert.notDeepEqual(broken((copy) => { copy.fits[0].holderId = 'DA_Sona19'; }), [], 'holder off the board');
  assert.notDeepEqual(broken((copy) => { copy.board[0].items = Array(4).fill('TFT_Item_InfinityEdge'); }), [], '4 items');
  assert.notDeepEqual(broken((copy) => { copy.board[1].emblemIds.push(EMBLEM.pentakill); }), [], 'badge without a fit');
  assert.notDeepEqual(broken((copy) => { copy.steps = []; }), [], 'missing step');
  assert.notDeepEqual(broken((copy) => { copy.steps[0].to = 21; }), [], 'quest-only tier');
  assert.notDeepEqual(broken((copy) => { copy.fits[0].share = 0.01; }), [], 'share under the threshold');
  assert.notDeepEqual(broken((copy) => { copy.board.find((unit) => unit.emblemIds.length)!.items = ['TFT_Item_InfinityEdge']; }), [], 'emblem not in the items');
  assert.notDeepEqual(broken((copy) => { copy.itemFit = undefined as never; }), [], 'a row without the tier list fit');
  assert.notDeepEqual(broken((copy) => { copy.stands.push({ traitId: copy.steps[0].traitId, count: 7, tier: 7 }); }), [], 'a trait with a step and a stand');
  // A trait-only emblem kept by the rules without a new breakpoint (Ionic Spark 3 → 4 on Ionic Spark Jazz Jinx)
  assert.notDeepEqual(broken((copy) => { copy.fits[0] = { ...copy.fits[0], source: 'rule', share: undefined }; copy.steps = []; }), [], 'step-less rule fit');
});

test('fuzz: 3,000 seeded selections per fixture keep every rule, order and threshold', () => {
  for (const fixture of FIXTURES) {
    const fixtureRules = getEmblemRules(fixture.setNumber);
    if (!fixtureRules) continue;
    const random = seededRandom(0x19e1b1e + fixture.region.length);
    const ids = fixtureRules.emblems.map((emblem) => emblem.id);
    for (let run = 0; run < 3_000; run++) {
      const size = 1 + Math.floor(random() * EMBLEM_FINDER.maxEmblems);
      const selection = Array.from({ length: size }, () => ids[Math.floor(random() * ids.length)]);
      const result = findEmblemComps(fixture.comps, fixtureRules, selection);
      const label = `${fixture.region} #${run} ${selection.join(',')}`;
      assert.deepEqual(findEmblemComps(fixture.comps, fixtureRules, selection), result, `deterministic ${label}`);
      assert.equal(result.status, result.rows.length ? 'ok' : 'empty', label);
      for (const row of result.rows) {
        assert.deepEqual(rowFailures(row, fixture.setNumber, selection), [], `${label} ${row.comp.id}`);
      }
      assertOrder(result, label);
    }
  }
});

/** Best fit first (itemFitRank): comps using more of the picked emblems lead, and no row reads a better level than the
 *  one above it */
function assertOrder({ rows }: ReturnType<typeof findEmblemComps>, label: string): void {
  const level = { core: 0, good: 1, ok: 2 };
  rows.forEach((row, index) => {
    if (!index) return;
    const above = rows[index - 1].itemFit;
    assert.ok(itemFitRank(above) >= itemFitRank(row.itemFit), label);
    assert.ok(above.emblemHits >= row.itemFit.emblemHits, `${label}: more of the picks first`);
    assert.ok(level[above.level] <= level[row.itemFit.level], `${label}: levels go down the list`);
  });
}

test('no comp that uses a picked emblem is hidden, and the "no comp uses all" note is true (all singles and pairs)', () => {
  // VN2 31/12/2026: Ấn K/DA + Ấn Ngoại Đạo said "Chưa đội nào dùng cả 2 ấn" over a D comp while the S+ comp used both
  for (const fixture of FIXTURES) {
    const fixtureRules = getEmblemRules(fixture.setNumber);
    if (!fixtureRules) continue;
    const ids = fixtureRules.emblems.map((emblem) => emblem.id);
    const uses = new Map(fixture.comps.map((comp) => [comp.id, new Set([...compItemUsage(comp)].flatMap(([id, use]) => (use.share >= ITEM_HIT_SHARE ? [canonicalEmblemId(fixtureRules, id) ?? ''] : [])))]));
    for (const [i, a] of ids.entries()) {
      for (const b of ids.slice(i)) {
        const picks = [...new Set([a, b])];
        const { rows, notes } = findEmblemComps(fixture.comps, fixtureRules, picks);
        const label = `${fixture.region} ${picks.join(',')}`;
        const listed = new Set(rows.map((row) => row.comp.id));
        const using = fixture.comps.filter((comp) => !comp.offbeat && comp.units.length && picks.some((id) => uses.get(comp.id)!.has(id)));
        assert.deepEqual(using.filter((comp) => !listed.has(comp.id)).map((comp) => comp.id), [], `${label}: hidden`);
        const all = using.some((comp) => picks.every((id) => uses.get(comp.id)!.has(id)));
        assert.equal(notes.noCompUsesAll, picks.length > 1 && !all, `${label}: note`);
        if (all) assert.ok(picks.every((id) => uses.get(rows[0].comp.id)!.has(id)), `${label}: a comp using every pick leads`);
      }
    }
  }
});

/**
 * The tier list's answer for the same picks over the same comps, written out from MetaCompsPage instead of shared
 * code: compItemUsage of each comp the list shows, rankCompItemFits of the distinct picks (its picker toggles an
 * item off on a second tap, so it never holds two copies), sorted by itemFitRank, then lowSample, rare comps, tier,
 * avg place, then list order.
 */
function tierListAnswer(comps: readonly MetaComp[], picks: readonly string[]) {
  const listed = comps.filter((comp) => !comp.offbeat && comp.units.length > 0);
  const fits = rankCompItemFits(new Map(listed.map((comp) => [comp.id, compItemUsage(comp)])), [...new Set(picks)]);
  const tier: Record<TierRank, number> = { 'S+': -1, S: 0, A: 1, B: 2, C: 3, D: 4 };
  return [...listed]
    .sort((a, b) =>
      itemFitRank(fits.get(b.id)) - itemFitRank(fits.get(a.id))
      || Number(Boolean(a.lowSample)) - Number(Boolean(b.lowSample))
      || Number(isRareComp(a)) - Number(isRareComp(b))
      || tier[a.tier] - tier[b.tier]
      || a.avgPlace - b.avgPlace)
    .filter((comp) => fits.has(comp.id))
    .map((comp) => ({ id: comp.id, fit: fits.get(comp.id)! }));
}

/** Who the tier list names for an emblem on a comp's row: its chip's wearer, else the unit its board shows wearing it */
function tierListWearer(comp: MetaComp, fit: CompItemFit, emblemId: string, fixtureRules: NonNullable<typeof rules>): string | undefined {
  const native = (unitId: string) => emblemHolderIssue(fixtureRules, unitId, emblemId, []) === 'native-trait';
  return fit.wearers[emblemId]?.find((unitId) => !native(unitId))
    ?? comp.units.find((unit) => unit.items.some((id) => canonicalEmblemId(fixtureRules, id) === emblemId))?.champId;
}

test('one answer: every emblem, its second copy and 300 seeded 2-3 emblem picks give the tier list\'s comps, order, level and wearer', () => {
  for (const fixture of FIXTURES) {
    const fixtureRules = getEmblemRules(fixture.setNumber);
    if (!fixtureRules) continue;
    const ids = fixtureRules.emblems.map((emblem) => emblem.id);
    const random = seededRandom(0xe4b1e3 + fixture.region.length);
    const selections = [
      ...ids.map((id) => [id]),
      ...ids.map((id) => [id, id, ids[(ids.indexOf(id) + 5) % ids.length]]),
      ...Array.from({ length: 300 }, () => Array.from({ length: 2 + Math.floor(random() * 2) }, () => ids[Math.floor(random() * ids.length)])),
    ];
    let wearersChecked = 0;
    for (const selection of selections) {
      const label = `${fixture.region} ${selection.join(',')}`;
      const result = findEmblemComps(fixture.comps, fixtureRules, selection);
      const expected = tierListAnswer(fixture.comps, selection);
      assert.deepEqual(result.rows.map((row) => row.comp.id), expected.map((entry) => entry.id), `${label}: comps and order`);
      result.rows.forEach((row, index) => {
        const { fit } = expected[index];
        assert.deepEqual(row.itemFit, fit, `${label} ${row.comp.id}: the same fit (level, score, hits, wearers)`);
        // The first copy of each emblem the comp uses goes to the unit the tier list names, on this board or not;
        // none named on the chip or the board: no holder either. Two different picks named on one unit: each may go to
        // another unit players give it to instead, so nobody has to wear both
        const names = [...new Set(fit.hits)].map((id) => tierListWearer(row.comp, fit, id, fixtureRules));
        for (const emblemId of fit.hits) {
          const first = row.fits.find((entry) => entry.emblemId === emblemId)!;
          const named = tierListWearer(row.comp, fit, emblemId, fixtureRules);
          if (named && first.holderId !== named && names.filter((name) => name === named).length > 1) {
            const counted = row.comp.emblemUse?.find((use) => canonicalEmblemId(fixtureRules, use.itemId) === emblemId);
            const holder = counted?.holders.find((entry) => entry.unitId === first.holderId);
            assert.ok(fit.wearers[emblemId]?.includes(first.holderId!) || (holder && holder.copies >= counted!.copies * 0.15)
              || row.comp.units.some((unit) => unit.champId === first.holderId && unit.items.some((id) => canonicalEmblemId(fixtureRules, id) === emblemId)), `${label} ${row.comp.id}: ${emblemId} moved to a unit players use`);
            continue;
          }
          const wearer = tierListWearer(row.comp, fit, emblemId, fixtureRules);
          wearersChecked++;
          assert.equal(first.holderId, wearer, `${label} ${row.comp.id}: wearer of ${emblemId}`);
          if (wearer) assert.equal(first.holderSource, 'data', `${label} ${row.comp.id}: a holder players use`);
          assert.equal(Boolean(first.offBoard), Boolean(wearer) && !row.comp.units.some((unit) => unit.champId === wearer), `${label}: off board`);
        }
      });
    }
    assert.ok(wearersChecked > 200, `${fixture.region}: wearers checked ${wearersChecked}`);
  }
});

test('the tier list reads emblemUse for an emblem its top items left out, never over an itemDeltas row', () => {
  const fixture = FIXTURES[0];
  const comp = fixture.comps.find((entry) => entry.emblemUse?.length && entry.itemDeltas?.length)!;
  const [use] = comp.emblemUse!;
  const missing = { ...comp, itemDeltas: comp.itemDeltas!.filter((row) => row.itemId !== use.itemId) };
  const usage = compItemUsage(missing).get(use.itemId);
  assert.ok(usage, 'filled in from emblemUse');
  assert.equal(usage.games, use.boards);
  assert.equal(usage.share, Math.min(1, use.boards / Math.max(comp.analysedBoards!, 20)));
  assert.equal(usage.placeDelta, 0);
  const kept = compItemUsage({ ...comp, emblemUse: [{ ...use, boards: 1, copies: 1, holders: [] }] }).get(use.itemId);
  const row = comp.itemDeltas!.find((entry) => entry.itemId === use.itemId)!;
  assert.equal(kept?.games, row.games, 'the itemDeltas row wins');
  // A comp with no counted boards keeps its listed build: emblemUse alone adds nothing
  const guide = { ...comp, itemDeltas: undefined };
  assert.ok([...compItemUsage(guide).values()].every((entry) => entry.games === 0));
});
