/**
 * Emblem Lab "Tự xếp đội": comps suggested for 1-3 emblems (owner 22/12/2026: "vì game có map chọn 3 ấn, cần cho user
 * biết chọn ấn thì chơi được team nào tốt hơn chứ, ko cần dựa vào số liệu hiện có. thêm 1 tab tự web sinh ra đội hình
 * phù hợp"). Tab 1 lists the comps players already run with the emblems; this one answers when none does (Cây Tộc/Hệ
 * hands three random emblems).
 *
 * It never builds from breakpoints alone: the solver removed on 21/12/2026 did, and put Rock Gnar first for 10 of
 * 20 emblem picks (docs/emblem-lab.md). Every answer starts from a real tier-list comp of the page's server and rank
 * (one of its real level-8 lineups, its items: emblem-autobuild-frames.ts) and changes as little as it can (≤ 2 swaps,
 * 3 for three emblems) so that every picked copy does something: lifts a trait past the tier the comp had without it,
 * or puts the emblem's own bonus on a unit built for it. The search is emblem-autobuild-search.ts; its score is in
 * "places better than an average board", from the same payload (docs/emblem-lab.md, "Tự xếp đội"):
 * - the comp's own avg place (shrunk toward 4.5 by its sample): how strong the frame is in real games;
 * - each trait tier's value, from the real lineups of every comp's levelBoards (emblem-autobuild-evidence.ts), only
 *   when a unit on the board uses it;
 * - bonuses where players already wear the emblem on this comp (emblemUse, tab 1's data) or its trait is one of the
 *   comp's own; costs for each swap, for stacking 5-costs at level 8, for losing the frontline, for tiers a swap takes
 *   from the comp (never from the trait it is named after), for a comp that loses on average, for a wrong holder.
 *
 * The answer is the board at level 9 (`full`): the level-8 plan and the unit the comp adds. Its numbers are read there,
 * so what the page says about the emblems is what the drawn board shows. Pure: the page runs it in the browser.
 */
import { ITEM_HIT_SHARE } from '../../components/comps/comp-item-signals';
import { keepLoneUnitsApart } from '../lone-unit-positioning';
import type { MetaComp } from '../../types/tft';
import { AUTOBUILD } from './emblem-autobuild-config';
import { autoBuildSeeds, buildEvidence, fastRules, tierOf } from './emblem-autobuild-evidence';
import { freeHex, holderItems, seedLineups, suitsRow, unitOfComp, type Slot } from './emblem-autobuild-frames';
import {
  candidatesIn,
  compContext,
  copyEffect,
  holderTables,
  placeCopiesOn,
  searchFrame,
  type AutoCopyEffect,
  type AutoSwap,
  type CompContext,
  type FoundBoard,
} from './emblem-autobuild-search';
import { holderFitOf, type HolderFit } from './emblem-holder-fit';
import { activeBreakpoint, canonicalEmblemId, traitCounts, type EmblemRules, type PlacedUnit } from './emblem-rules';
import { unlockNeedOf } from './emblem-unlock';
import type { EmblemBoardUnit, EmblemTraitStep } from './types';

export { AUTOBUILD, seedLineups };
export type { AutoCopyEffect, AutoSwap, Slot };

export interface AutoCopy {
  emblemId: string;
  holderId?: string;
  effect: AutoCopyEffect;
  /** Part of the comp's boards with the emblem (0..1), from ITEM_HIT_SHARE up: players do this too */
  share?: number;
}

export interface AutoBuildComp {
  /** Stable for the same seed and lineup: `auto-<seed id>-<lineup hash>` */
  id: string;
  seed: MetaComp;
  /** The board to play for: the level-8 plan plus `addAt9`, the copies on their holders */
  full: EmblemBoardUnit[];
  /** The eight units of `full` fielded until level 9 */
  board: EmblemBoardUnit[];
  copies: AutoCopy[];
  /** Emblem traits the copies lift on `full`: that board without the copies against with them */
  steps: EmblemTraitStep[];
  /** Those of `steps` that need the level-9 unit: the level-8 board stands on a lower tier */
  stepsAt9: string[];
  swaps: AutoSwap[];
  /** The unit to add at level 9, and the other tiers it opens (empty: a body only) */
  addAt9?: { champId: string; steps: EmblemTraitStep[] };
  /** Item holders, carry first */
  carries: string[];
  score: number;
}

export type AutoBuildStatus = 'ok' | 'none' | 'no-data';

export interface AutoBuildResult {
  comps: AutoBuildComp[];
  /** 'none': no frame lets every picked copy do something; 'no-data': no live comp to start from */
  status: AutoBuildStatus;
}

/**
 * Comps for the picked emblems (≤ 3 ids, a repeat = a second copy; aliases resolved, unknown ids dropped), best
 * first, at most AUTOBUILD.maxComps, each from a different real comp and with a different lineup. Every copy of
 * every comp does something (copy.effect ≠ 'none'); no such board at all = status 'none'.
 */
export function autoBuildComps(pool: readonly MetaComp[], rules: EmblemRules, selection: readonly string[]): AutoBuildResult {
  const chosenOrder = selection.flatMap((id) => canonicalEmblemId(rules, id) ?? []).slice(0, 3);
  // Searched in one fixed order, so the order of the taps never changes the answer; the copies come back as picked
  const picked = [...chosenOrder].sort();
  const seeds = autoBuildSeeds(pool);
  if (!seeds.length) return { comps: [], status: 'no-data' };
  if (!picked.length) return { comps: [], status: 'ok' };
  const evidence = buildEvidence(pool, rules);
  const fit = holderFitOf(rules, pool);
  const contexts = seeds.map((comp) => compContext(rules, evidence, fit, comp, picked));

  interface Entry {
    ctx: CompContext;
    lineup: Slot[];
    found: FoundBoard;
  }
  const better = (a: FoundBoard, b: FoundBoard) => Number(b.lifts) - Number(a.lifts) || b.score - a.score;
  const search = (allowEven: boolean) => contexts.flatMap((ctx) => {
    let best: Entry | undefined;
    for (const lineup of seedLineups(rules, ctx.comp)) {
      const found = searchFrame(ctx, lineup, allowEven);
      if (found && (!best || better(found, best.found) < 0)) best = { ctx, lineup, found };
    }
    return best ?? [];
  });
  let entries = search(false);
  if (!entries.length) entries = search(true);
  entries.sort((a, b) => better(a.found, b.found) || a.ctx.comp.id.localeCompare(b.ctx.comp.id));

  const chosen: Entry[] = [];
  for (const entry of entries) {
    if (chosen.length >= AUTOBUILD.maxComps) break;
    if (chosen.length && chosen[0].found.score - entry.found.score > AUTOBUILD.maxGap) continue;
    const ids = new Set(entry.found.units.map((unit) => unit.champId));
    // Two frames ending on (almost) the same lineup are one answer
    if (chosen.some((other) => other.found.units.filter((unit) => ids.has(unit.champId)).length >= AUTOBUILD.sameLineup)) continue;
    chosen.push(entry);
  }
  const comps = chosen.map(({ ctx, lineup, found }) => {
    const comp = toComp(ctx, lineup, found);
    const left = [...comp.copies];
    return { ...comp, copies: chosenOrder.flatMap((id) => left.splice(left.findIndex((copy) => copy.emblemId === id), 1)) };
  });
  return { comps, status: comps.length ? 'ok' : 'none' };
}

export interface PlacedCopies {
  copies: AutoCopy[];
  /** unit id → emblems it wears (selection order) */
  held: Map<string, string[]>;
}

/** Who wears each copy on one given board, and what it does there (the search's own placement, for a single board) */
export function placeCopies(
  rules: EmblemRules,
  slots: readonly Slot[],
  picked: readonly string[],
  carries: readonly string[] = [],
  wearers: ReadonlyMap<string, readonly string[]> = new Map(),
  fit: HolderFit = holderFitOf(rules),
): PlacedCopies {
  const fast = fastRules(rules);
  const tables = holderTables(rules, slots, picked, carries, wearers, fit);
  const holders = picked.map(() => -1);
  placeCopiesOn(rules, picked, tables, slots.map((_, l) => l), fast.starCounted, holders);
  const adds = (l: number, t: number) => (fast.starCounted[t] ? slots[l].stars : 1);
  const counts = new Int16Array(fast.traitIds.length);
  slots.forEach((slot, l) => {
    for (const t of fast.unitTraits.get(slot.champId) ?? []) counts[t] += adds(l, t);
  });
  holders.forEach((l, i) => {
    if (l >= 0) counts[tables.trait[i]] += adds(l, tables.trait[i]);
  });
  const held = new Map<string, string[]>();
  const copies = picked.map((emblemId, i): AutoCopy => {
    const l = holders[i];
    if (l < 0) return { emblemId, effect: 'none' };
    const holderId = slots[l].champId;
    held.set(holderId, [...(held.get(holderId) ?? []), emblemId]);
    const t = tables.trait[i];
    const ownUse = Boolean(tables.ownUse[i * tables.size + l]);
    return { emblemId, holderId, effect: copyEffect(fast, rules.emblemById.get(emblemId)!, t, counts[t], adds(l, t), ownUse) };
  });
  return { copies, held };
}

// ---- output ----

type Held = ReadonlyMap<string, readonly string[]>;

const countsOf = (rules: EmblemRules, units: readonly PlacedUnit[], held?: Held) =>
  traitCounts(rules, units.map((unit) => ({ champId: unit.champId, stars: unit.stars, emblemIds: held?.get(unit.champId) ?? [] })));

/** Tiers `after` has over `before`, for the given traits */
function stepsBetween(rules: EmblemRules, before: ReadonlyMap<string, number>, after: ReadonlyMap<string, number>, traitIds: Iterable<string>): EmblemTraitStep[] {
  return [...traitIds].flatMap((traitId) => {
    const from = activeBreakpoint(rules, traitId, before.get(traitId) ?? 0);
    const to = activeBreakpoint(rules, traitId, after.get(traitId) ?? 0);
    return to > from ? [{ traitId, from, to }] : [];
  });
}

function toComp(ctx: CompContext, lineup: readonly Slot[], found: FoundBoard): AutoBuildComp {
  const { rules, picked } = ctx;
  const held = new Map<string, string[]>();
  for (const { holderId, emblemId } of found.copies) held.set(holderId, [...(held.get(holderId) ?? []), emblemId]);
  const eight = standOn(found, lineup);
  const addAt9 = levelNineUnit(ctx, eight, held, found);
  const taken = new Set(eight.map((slot) => `${slot.row}:${slot.col}`));
  const nine = addAt9 ? [...eight, { champId: addAt9, ...unitOfComp(rules, ctx.comp, addAt9), ...freeHex(addAt9, taken) }] : eight;
  const full = keepLoneUnitsApart(nine.map(({ champId, row, col, stars, items }): EmblemBoardUnit => {
    const emblemIds = held.get(champId) ?? [];
    return { champId, row, col, stars, items: emblemIds.length ? holderItems(rules, ctx.comp, champId, items, emblemIds) : [...items], emblemIds };
  }));

  const emblemTraits = new Set(picked.map((id) => rules.emblemById.get(id)!.traitId));
  const with9 = countsOf(rules, nine, held);
  const with8 = countsOf(rules, eight, held);
  const steps = stepsBetween(rules, countsOf(rules, nine), with9, emblemTraits);
  const stepsAt9 = steps.filter((step) => activeBreakpoint(rules, step.traitId, with8.get(step.traitId) ?? 0) < step.to).map((step) => step.traitId);
  const opened = [...with9.keys()].filter((id) => !steps.some((step) => step.traitId === id) && (rules.traits.get(id)?.breakpoints.length ?? 0) > 1);
  const ids = new Set(eight.map((slot) => slot.champId));
  const built = eight.filter((slot) => slot.items.length >= 2).map((slot) => slot.champId);
  return {
    id: `auto-${ctx.comp.id}-${hash([...ids].sort().join(','))}`,
    seed: ctx.comp,
    full,
    board: full.filter((unit) => ids.has(unit.champId)),
    copies: found.copies.map((copy): AutoCopy => {
      const share = ctx.usedShare.get(copy.emblemId) ?? 0;
      // A copy that waited for the level-9 unit lifts its tier here
      const lifted = copy.effect === 'none' && stepsAt9.includes(rules.emblemById.get(copy.emblemId)!.traitId);
      return { ...copy, ...(lifted && { effect: 'breakpoint' }), ...(share >= ITEM_HIT_SHARE && { share }) };
    }),
    steps,
    stepsAt9,
    swaps: found.swaps,
    ...(addAt9 && { addAt9: { champId: addAt9, steps: stepsBetween(rules, with8, with9, opened) } }),
    carries: [...ctx.carries.filter((id) => built.includes(id)), ...built.filter((id) => !ctx.carries.includes(id))],
    score: Math.round(found.score * 1000) / 1000,
  };
}

/** The eight units on their hexes: a newcomer takes the hex of the unit it replaces when it belongs in that row */
function standOn(found: FoundBoard, lineup: readonly Slot[]): Slot[] {
  const at = new Map(lineup.map((slot) => [slot.champId, { row: slot.row, col: slot.col }]));
  const taken = new Set(found.units.flatMap((unit) => at.get(unit.champId) ?? []).map((pos) => `${pos.row}:${pos.col}`));
  // The freed hexes that suit their newcomer first, so nobody else is seated there
  for (const { inId, outId } of found.swaps) {
    const old = at.get(outId);
    if (!old || at.has(inId) || !suitsRow(inId, old.row)) continue;
    at.set(inId, old);
    taken.add(`${old.row}:${old.col}`);
  }
  return found.units.map((unit) => {
    const pos = at.get(unit.champId) ?? freeHex(unit.champId, taken);
    taken.add(`${pos.row}:${pos.col}`);
    return { ...unit, ...pos };
  });
}

/**
 * The unit to add at level 9: the one most of the comp's real level-9 boards have beside these eight, then its
 * flex/option units, then any unit sharing a trait. It fits in nine team slots (Baron takes two: never beside eight
 * units), can be unlocked, and takes no copy's tier away (a native that gets there alone wastes the emblem). A copy
 * that waits for level 9 gets the unit it waits for. Undefined when nobody qualifies: the board stays at eight.
 */
function levelNineUnit(ctx: CompContext, eight: readonly Slot[], held: Held, found: FoundBoard): string | undefined {
  const { rules, comp, evidence, fast } = ctx;
  const onBoard = new Set(eight.map((slot) => rules.units.get(slot.champId)?.rosterKey));
  const slots = eight.reduce((sum, slot) => sum + (rules.units.get(slot.champId)?.slots ?? 1), 0);
  const before = countsOf(rules, eight, held);
  const worth = (counts: ReadonlyMap<string, number>) => {
    let sum = 0;
    for (const [traitId, n] of counts) sum += evidence.valueAt[fast.traitIndex.get(traitId)!]?.[Math.min(n, 24)] ?? 0;
    return sum;
  };
  const lifting = found.copies.filter((copy) => copy.effect === 'breakpoint');
  const keepsCopies = (nine: readonly PlacedUnit[]) => {
    const all = countsOf(rules, nine, held);
    return lifting.every(({ emblemId, holderId }) => {
      const t = fast.emblemTrait.get(emblemId)!;
      const n = all.get(fast.traitIds[t]) ?? 0;
      const own = fast.starCounted[t] ? nine.find((unit) => unit.champId === holderId)!.stars : 1;
      return tierOf(fast, t, n) > tierOf(fast, t, n - own);
    });
  };
  const allowed = (champId: string) => {
    const unit = rules.units.get(champId);
    return Boolean(unit) && !onBoard.has(unit!.rosterKey) && slots + unit!.slots <= AUTOBUILD.level + 1
      && (ctx.fielded.has(champId) || !unlockNeedOf(rules, champId));
  };
  const pick = (ids: readonly string[], value: (id: string) => number): string | undefined => {
    let best: { id: string; value: number } | undefined;
    for (const id of ids) {
      if (!allowed(id)) continue;
      const nine = [...eight, { champId: id, stars: unitOfComp(rules, comp, id).stars }];
      if (!keepsCopies(nine)) continue;
      const score = value(id) + 0.5 * (worth(countsOf(rules, nine, held)) - worth(before));
      if (!best || score > best.value || (score === best.value && id < best.id)) best = { id, value: score };
    }
    return best?.id;
  };
  const real = (id: string) => ctx.atNine.get(id) ?? 0;
  return (found.needsAt9.length ? pick(found.needsAt9, real) : undefined)
    ?? pick([...ctx.atNine.keys()].filter((id) => real(id) >= AUTOBUILD.nineSeen), real)
    ?? pick([...(comp.flexUnits ?? []), ...(comp.optionUnits ?? [])].map((unit) => unit.champId), (id) => ctx.presence.get(id) ?? 0)
    ?? pick(candidatesIn(ctx, eight), () => 0);
}

function hash(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}
