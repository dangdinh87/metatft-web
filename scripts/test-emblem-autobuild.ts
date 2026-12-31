/**
 * "Tự xếp đội" › "Máy ráp" (src/lib/emblem-lab/emblem-autobuild.ts): legality and the benchmark.
 *
 * Every single emblem, every pair (a repeat included) and a seeded sample of triples, on the frozen VN2 and GLOBAL
 * payloads (scripts/fixtures/emblem-autobuild-*.json, scripts/build-autobuild-fixture.ts). Each generated comp is
 * checked by an independent reading of the raw set data (not emblem-rules.ts): 8 units until level 9 and at most nine
 * team slots after, no unit twice, no level-9+ unit before level 9, ≤ 3 items, every copy on a legal holder and doing
 * something (its trait drops a tier without it, its own bonus sits on an item holder, or players do wear it on that
 * comp), the lifted tiers recomputed on the board the page draws. The benchmark part prints how often the same comp comes
 * out first (the removed solver put Rock Gnar first for 10 of 20 picks) and how often the first comp shares its core
 * with Emblem Lab tab 1's first data row for the same emblem.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emblemLabPool } from '../src/components/comps/emblem-pool';
import { LIVE_SET_NUMBER } from '../src/data/set-registry';
import { loadedSetBundle } from '../src/data/set-datasets';
import { STAR_LEVEL_COUNTED_TRAITS } from '../src/data/gameData';
import { AUTOBUILD, autoBuildComps, seedLineups, type AutoBuildComp } from '../src/lib/emblem-lab/emblem-autobuild';
import { findEmblemComps } from '../src/lib/emblem-lab/emblem-finder';
import { isDamageEmblem } from '../src/lib/emblem-lab/emblem-holder-fit';
import { getEmblemRules } from '../src/lib/emblem-lab/emblem-rules';
import { unlockNeedOf } from '../src/lib/emblem-lab/emblem-unlock';
import type { MetaComp } from '../src/types/tft';
import vn2 from './fixtures/emblem-autobuild-VN2.json';
import global from './fixtures/emblem-autobuild-GLOBAL.json';
import { seededRandom } from './emblem-lab-fixtures';

const rules = getEmblemRules(LIVE_SET_NUMBER)!;
const data = loadedSetBundle(LIVE_SET_NUMBER)!.data;
const FIXTURES = [vn2, global].map((file) => ({ region: String(file.source.region), pool: emblemLabPool(file.comps as unknown as MetaComp[]) }));

// ---- independent reading of the set data ----
const traitIdByName = new Map<string, string>();
for (const trait of data.traits) {
  traitIdByName.set(trait.name, trait.apiName);
  if (trait.nameEn) traitIdByName.set(trait.nameEn, trait.apiName);
}
const champ = new Map(data.champions.filter((c) => !c.isSummon).map((c) => [c.apiName, c]));
const traitsOf = (id: string) => [...new Set((champ.get(id)?.traits ?? []).map((name) => traitIdByName.get(name)!).filter(Boolean))];
const emblemItem = new Map(data.items.filter((item) => item.category === 'emblem').map((item) => [item.apiName, item]));
const emblemTrait = (id: string) => {
  const item = emblemItem.get(id)!;
  return traitIdByName.get(item.emblemTraitName ?? '') ?? traitIdByName.get(item.emblemTraitNameEn ?? '')!;
};
const tiers = (traitId: string) => {
  const trait = data.traits.find((t) => t.apiName === traitId)!;
  return [...new Set(trait.effects.filter((e) => !e.questOnly && !(trait.prismaticQuest && e.style === 6)).map((e) => e.minUnits))].sort((a, b) => a - b);
};
const tierAt = (traitId: string, n: number) => tiers(traitId).filter((bp) => bp <= n).at(-1) ?? 0;
const unlockLevel = (id: string) => Number(/(?:Req\.?\s*Lvl|Level)\s*(\d+)/i.exec(champ.get(id)?.unlockConditionEn ?? '')?.[1] ?? 0);

function counts(board: AutoBuildComp['board'], skip?: { unit: string; emblem: string }): Map<string, number> {
  const out = new Map<string, number>();
  for (const unit of board) {
    const own = traitsOf(unit.champId);
    const granted = unit.emblemIds.filter((id, i) => !(skip && unit.champId === skip.unit && id === skip.emblem && unit.emblemIds.indexOf(id) === i))
      .map(emblemTrait).filter((t) => !own.includes(t));
    for (const traitId of [...own, ...new Set(granted)]) {
      out.set(traitId, (out.get(traitId) ?? 0) + (STAR_LEVEL_COUNTED_TRAITS.has(traitId) ? unit.stars : 1));
    }
  }
  return out;
}

function failures(comp: AutoBuildComp, picked: readonly string[]): string[] {
  const out: string[] = [];
  const { board, full } = comp;
  if (board.length !== AUTOBUILD.level) out.push(`${board.length} units`);
  const added = full.filter((unit) => !board.includes(unit)).map((unit) => unit.champId);
  if (added.join() !== (comp.addAt9?.champId ?? '')) out.push(`level 9 adds ${added.join()}, said ${comp.addAt9?.champId}`);
  const slots = full.reduce((sum, unit) => sum + (/occupies 2 team slots/i.test(JSON.stringify(champ.get(unit.champId)?.ability ?? '')) ? 2 : 1), 0);
  if (slots > AUTOBUILD.level + 1) out.push(`${slots} team slots`);
  if (new Set(full.map((unit) => `${unit.row}:${unit.col}`)).size !== full.length) out.push('two units on one hex');
  const names = full.map((unit) => champ.get(unit.champId)?.nameEn ?? champ.get(unit.champId)?.name ?? unit.champId);
  if (new Set(names).size !== names.length) out.push('a unit twice');
  for (const unit of full) {
    const c = champ.get(unit.champId);
    if (!c) out.push(`unknown ${unit.champId}`);
    else if (board.includes(unit) && (c.cost >= 7 || unlockLevel(unit.champId) >= 9)) out.push(`late unit ${unit.champId}`);
    if (unit.items.length > 3) out.push(`${unit.champId} wears ${unit.items.length} items`);
    for (const id of unit.emblemIds) if (!unit.items.includes(id)) out.push(`${unit.champId} holds ${id} without wearing it`);
    const emblemTraits = unit.emblemIds.map(emblemTrait);
    if (new Set(emblemTraits).size !== emblemTraits.length) out.push(`${unit.champId} holds one trait twice`);
    if (emblemTraits.some((t) => traitsOf(unit.champId).includes(t))) out.push(`${unit.champId} already has an emblem's trait`);
  }
  const worn = full.flatMap((unit) => unit.emblemIds).sort();
  if (worn.join() !== [...picked].sort().join()) out.push(`copies worn ${worn.join()} ≠ picked ${[...picked].sort().join()}`);
  const all = counts(full);
  comp.copies.forEach((copy) => {
    const traitId = emblemTrait(copy.emblemId);
    const without = counts(full, { unit: copy.holderId!, emblem: copy.emblemId });
    const lifts = tierAt(traitId, all.get(traitId) ?? 0) > tierAt(traitId, without.get(traitId) ?? 0);
    const holder = full.find((unit) => unit.champId === copy.holderId);
    // Own bonus: an emblem with one, on a unit built with items (it keeps at least one item of its own)
    const own = copy.effect === 'own' && rules.emblemById.get(copy.emblemId)!.ownEffect && Boolean(holder)
      && holder!.items.length >= 2 && holder!.items.some((id) => !emblemItem.has(id));
    // Players do wear it on this comp, on 8% of its boards or more: the row says so
    const used = (copy.share ?? 0) >= 0.08;
    if (!lifts && !own && !used) out.push(`${copy.emblemId} on ${copy.holderId} does nothing`);
    if (copy.effect === 'breakpoint' && !lifts) out.push(`${copy.emblemId} said to lift a tier and does not`);
  });
  // The lifted tiers say what the board says: without the copies against with them
  const bare = counts(full.map((unit) => ({ ...unit, emblemIds: [] })));
  for (const step of comp.steps) {
    if (tierAt(step.traitId, bare.get(step.traitId) ?? 0) !== step.from || tierAt(step.traitId, all.get(step.traitId) ?? 0) !== step.to) {
      out.push(`step ${step.traitId} ${step.from}→${step.to} is wrong`);
    }
  }
  return out;
}

// ---- the picks ----
const emblems = rules.emblems.map((emblem) => emblem.id);
const singles = emblems.map((id) => [id]);
const pairs = emblems.flatMap((a, i) => emblems.slice(i).map((b) => [a, b]));
const random = seededRandom(20261222);
const triples = Array.from({ length: 40 }, () => [0, 1, 2].map(() => emblems[Math.floor(random() * emblems.length)]));

interface Run {
  picks: string[];
  comps: AutoBuildComp[];
  ms: number;
}
const runs = new Map<string, { singles: Run[]; pairs: Run[]; triples: Run[] }>();
for (const { region, pool } of FIXTURES) {
  const run = (picks: string[]): Run => {
    const t0 = performance.now();
    const { comps } = autoBuildComps(pool, rules, picks);
    return { picks, comps, ms: performance.now() - t0 };
  };
  runs.set(region, { singles: singles.map(run), pairs: pairs.map(run), triples: triples.map(run) });
}

const name = (comp: MetaComp) => comp.nameEn || comp.name;
function distribution(list: readonly Run[]): Array<[string, number]> {
  const top = new Map<string, number>();
  for (const run of list) if (run.comps[0]) top.set(name(run.comps[0].seed), (top.get(name(run.comps[0].seed)) ?? 0) + 1);
  return [...top].sort((a, b) => b[1] - a[1]);
}

test('every generated comp is legal and every picked copy does something', () => {
  for (const [region, sets] of runs) {
    for (const run of [...sets.singles, ...sets.pairs, ...sets.triples]) {
      for (const comp of run.comps) {
        assert.deepEqual(failures(comp, run.picks), [], `${region} ${run.picks.join('+')} → ${name(comp.seed)}`);
      }
      const seeds = run.comps.map((comp) => comp.seed.id);
      assert.equal(new Set(seeds).size, seeds.length, `${region} ${run.picks.join('+')}: one frame twice`);
      assert.ok(run.comps.length <= AUTOBUILD.maxComps);
    }
  }
});

test('every single emblem gets an answer, nearly every pair too', () => {
  for (const [region, sets] of runs) {
    const missing = sets.singles.filter((run) => !run.comps.length).map((run) => run.picks[0]);
    assert.deepEqual(missing, [], `${region}: no comp for ${missing.join(', ')}`);
    const pairsAnswered = sets.pairs.filter((run) => run.comps.length).length / sets.pairs.length;
    assert.ok(pairsAnswered >= 0.9, `${region}: ${Math.round(pairsAnswered * 100)}% of pairs answered`);
  }
});

/** The real lineup a suggestion started from: its level-8 board with the swaps undone */
function seedOf(comp: AutoBuildComp): ReturnType<typeof counts> | undefined {
  const ins = new Set(comp.swaps.map((swap) => swap.inId));
  const start = [...comp.board.map((unit) => unit.champId).filter((id) => !ins.has(id)), ...comp.swaps.map((swap) => swap.outId)].sort().join();
  const seed = seedLineups(rules, comp.seed).find((slots) => slots.map((slot) => slot.champId).sort().join() === start);
  return seed && counts(seed.map((slot) => ({ champId: slot.champId, row: slot.row, col: slot.col, stars: slot.stars, items: [], emblemIds: [] })));
}
const everyRun = function* () {
  for (const [region, sets] of runs) for (const run of [...sets.singles, ...sets.pairs, ...sets.triples]) for (const [index, comp] of run.comps.entries()) {
    yield { region, run, comp, index, label: `${region} ${run.picks.join('+')} → ${name(comp.seed)}` };
  }
};

// Owner 31/12/2026: "gợi ý còn tệ quá … hãy cải thiện thủ công đã"
test('a suggestion still plays the comp it is named after', () => {
  for (const { comp, label } of everyRun()) {
    const before = seedOf(comp);
    assert.ok(before, `${label}: not one of its real lineups`);
    const after = counts(comp.board);
    const main = comp.seed.tags.map((tag) => traitIdByName.get(tag)).find((id) => id && tiers(id).some((bp) => bp > 1) && tierAt(id, before.get(id) ?? 0) > 0);
    if (!main) continue;
    assert.ok(tierAt(main, after.get(main) ?? 0) >= tierAt(main, before.get(main) ?? 0), `${label} loses ${main}`);
  }
});

test('the first suggestion is no losing comp', () => {
  for (const { comp, index, run, label } of everyRun()) if (!index && run.picks.length < 3) assert.ok(comp.seed.avgPlace <= 4.9, `${label} at ${comp.seed.avgPlace}`);
});

test('a damage emblem goes on a tank only where players put it on that very tank', () => {
  for (const { comp, label } of everyRun()) {
    for (const copy of comp.copies) {
      if (champ.get(copy.holderId!)?.role !== 'Tank' || !isDamageEmblem(rules, copy.emblemId)) continue;
      const holder = comp.seed.emblemUse?.find((use) => use.itemId === copy.emblemId)?.holders.find((entry) => entry.unitId === copy.holderId);
      assert.ok(copy.share !== undefined && holder && holder.copies >= 8, `${label}: ${copy.emblemId} on ${copy.holderId}`);
    }
  }
});

test('both tabs name the same holder for a comp, a Thief\'s Gloves wearer included', () => {
  // Ấn Ngoại Đạo in Đồng Quê Aurora: Locke in tab 1 (54 copies, Bard 23), Bard in tab 2, because Locke's usual build is
  // Thief's Gloves (31/12/2026). Two reasons to differ remain: tab 1's holder is not on the eight, or is the tank a
  // damage emblem only falls back to
  let compared = 0;
  for (const { region, pool } of FIXTURES) {
    for (const run of runs.get(region)!.singles) {
      const rows = findEmblemComps(pool, rules, run.picks).rows;
      for (const comp of run.comps) {
        const fit = rows.find((row) => row.comp.id === comp.seed.id)?.fits[0];
        if (fit?.source !== 'data' || !fit.holderId || !comp.board.some((unit) => unit.champId === fit.holderId)) continue;
        if (champ.get(fit.holderId)?.role === 'Tank' && isDamageEmblem(rules, fit.emblemId)) continue;
        compared += 1;
        assert.equal(comp.copies[0].holderId, fit.holderId, `${region} ${fit.emblemId} in ${comp.seed.name}`);
      }
    }
  }
  assert.ok(compared >= 20, `only ${compared} comps compared`);
});

test('an emblem takes the comp past the tier it had without it, unless players wear it there for its own bonus', () => {
  // Ngoại Đạo Qiyana −Aurora (a native) +Kai'Sa wearing Ấn Ngoại Đạo stood on the same 4: a wasted emblem, in half of
  // the comps until 31/12/2026. Read on the board the page draws, against the lineup it started from plus the same
  // level-9 unit
  const wasted: string[] = [];
  let copies = 0;
  for (const { comp, label } of everyRun()) {
    const before = new Map(seedOf(comp)!);
    const nine = comp.full.find((unit) => unit.champId === comp.addAt9?.champId);
    for (const traitId of nine ? traitsOf(nine.champId) : []) before.set(traitId, (before.get(traitId) ?? 0) + (STAR_LEVEL_COUNTED_TRAITS.has(traitId) ? nine!.stars : 1));
    const after = counts(comp.full);
    for (const copy of comp.copies) {
      copies++;
      const traitId = emblemTrait(copy.emblemId);
      if (tierAt(traitId, after.get(traitId) ?? 0) > tierAt(traitId, before.get(traitId) ?? 0) || copy.share !== undefined) continue;
      wasted.push(`${label}: ${copy.emblemId} (${copy.effect})`);
    }
  }
  console.log(`emblems adding no tier over the starting lineup: ${wasted.length}/${copies}${wasted.length ? `, e.g. ${wasted.slice(0, 3).join(' | ')}` : ''}`);
  assert.ok(wasted.length <= 0.03 * copies, wasted.slice(0, 12).join('\n'));
});

test('a unit nobody can unlock on that board is never swapped in (Lulu and Tristana without Hyperpop, Evelynn without K/DA)', () => {
  const need = (nameEn: string) => unlockNeedOf(rules, [...champ.values()].find((c) => c.nameEn === nameEn || c.name === nameEn)!.apiName);
  assert.equal(need('Lulu')?.kind !== undefined && need('Tristana')?.kind !== undefined && need('Evelynn')?.kind !== undefined, true);
  for (const { comp, label } of everyRun()) {
    const fielded = new Set([...comp.seed.units, ...(comp.seed.flexUnits ?? []), ...(comp.seed.optionUnits ?? [])].map((unit) => unit.champId));
    for (const level of comp.seed.levelBoards ?? []) for (const variant of level.variants ?? []) for (const id of variant.units) fielded.add(id);
    const all = counts(comp.board);
    const has = new Set(comp.board.map((unit) => unit.champId));
    for (const { inId } of comp.swaps) {
      const wants = unlockNeedOf(rules, inId);
      if (!wants || fielded.has(inId)) continue;
      const own = traitsOf(inId);
      const without = (traitId: string) => (all.get(traitId) ?? 0) - (own.includes(traitId) ? 1 : 0);
      const met = wants.kind === 'units' ? wants.ids.some((id) => has.has(id))
        : wants.kind === 'active' ? wants.traitIds.some((id) => tierAt(id, without(id)) > 0)
          : wants.kind === 'never' ? false : wants.traitIds.some((id) => (all.get(id) ?? 0) > 0);
      assert.ok(met, `${label}: ${inId} cannot be unlocked there`);
    }
  }
});

test('what the row says about level 9 holds: the added unit, the tiers that wait for it', () => {
  for (const { comp, label } of everyRun()) {
    const eight = counts(comp.board);
    const nine = counts(comp.full);
    for (const step of comp.steps) assert.equal(comp.stepsAt9.includes(step.traitId), tierAt(step.traitId, eight.get(step.traitId) ?? 0) < step.to, `${label} ${step.traitId}`);
    for (const step of comp.addAt9?.steps ?? []) {
      assert.equal(tierAt(step.traitId, eight.get(step.traitId) ?? 0), step.from, `${label} ${step.traitId}`);
      assert.equal(tierAt(step.traitId, nine.get(step.traitId) ?? 0), step.to, `${label} ${step.traitId}`);
    }
    for (const { outId, inId } of comp.swaps) {
      assert.ok(!comp.board.some((unit) => unit.champId === outId), `${label}: ${outId} swapped out and still there`);
      assert.ok(comp.board.some((unit) => unit.champId === inId), `${label}: ${inId} swapped in and missing`);
    }
  }
});

test('the picks may come in any order: same comps, same holders', () => {
  for (const { region, pool } of FIXTURES) {
    for (const [a, b] of pairs.filter((_, i) => i % 9 === 0)) {
      const read = (picks: string[]) => autoBuildComps(pool, rules, picks).comps.map((comp) => `${comp.id}:${comp.copies.map((copy) => `${copy.emblemId}>${copy.holderId}`).sort().join()}`);
      assert.deepEqual(read([a, b]), read([b, a]), `${region} ${a}+${b}`);
    }
  }
});

test('a comp that loses on average drops off the first place, however few games hide it', () => {
  for (const { region, pool } of FIXTURES) {
    for (const run of runs.get(region)!.singles) {
      const first = run.comps[0].seed;
      // The same comp at 5.5 over 20 games: shrunk toward 4.5 it would still pass for an average one
      const losing = pool.map((comp) => (comp.id === first.id ? { ...comp, avgPlace: 5.5, gamesSampled: 20 } : comp));
      assert.notEqual(autoBuildComps(losing, rules, run.picks).comps[0]?.seed.id, first.id, `${region} ${run.picks[0]} → ${name(first)}`);
    }
  }
});

test('a malformed emblemUse entry is skipped, not a crash of the whole answer', () => {
  const pool = FIXTURES[0].pool.map((comp) => ({
    ...comp,
    emblemUse: [null, { itemId: 7 }, { itemId: 'DA_KDA19_Emblem', boards: 9, copies: 9 }] as unknown as MetaComp['emblemUse'],
  }));
  assert.equal(autoBuildComps(pool, rules, ['DA_KDA19_Emblem']).status, 'ok');
});

test('benchmark: no comp comes out first for most picks (the removed solver: Rock Gnar for 10 of 20)', () => {
  for (const [region, sets] of runs) {
    for (const [label, list, cap] of [['singles', sets.singles, 1 / 3], ['pairs', sets.pairs, 0.3], ['triples', sets.triples, 0.35]] as const) {
      const dist = distribution(list);
      const answered = list.filter((run) => run.comps.length).length;
      const share = (dist[0]?.[1] ?? 0) / Math.max(1, answered);
      const mean = list.reduce((sum, run) => sum + run.ms, 0) / list.length;
      console.log(`${region} ${label}: ${answered}/${list.length} answered, ${dist.length} different #1, mean ${mean.toFixed(1)} ms; #1: ${dist.slice(0, 6).map(([n, k]) => `${n} ${k}`).join(' · ')}`);
      assert.ok(share <= cap, `${region} ${label}: ${dist[0]?.[0]} first for ${Math.round(share * 100)}% of picks`);
      // The page works it out on the visitor's phone (~5× slower than here) after each tap
      assert.ok(mean < 150, `${region} ${label}: ${mean.toFixed(0)} ms a pick`);
    }
  }
});

test('benchmark: a single emblem\'s first comp often shares its core with tab 1\'s first data row', () => {
  for (const { region, pool } of FIXTURES) {
    let compared = 0;
    let same = 0;
    let core = 0;
    for (const run of runs.get(region)!.singles) {
      const top = findEmblemComps(pool, rules, run.picks).rows[0];
      if (!top || !run.comps[0]) continue;
      compared += 1;
      const gen = run.comps[0];
      if (gen.seed.id === top.comp.id) same += 1;
      const ids = new Set(top.board.map((unit) => unit.champId));
      if (gen.board.filter((unit) => ids.has(unit.champId)).length >= 5) core += 1;
    }
    console.log(`${region}: tab 1 has a data row for ${compared} single emblems; generator #1 = same comp ${same}, shares ≥ 5 units ${core}`);
    assert.ok(compared === 0 || core / compared >= 0.5, `${region}: ${core}/${compared} share the core`);
  }
});
