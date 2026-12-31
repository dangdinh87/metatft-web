/**
 * Emblem Lab's answer to "I have (or am about to build) these 1-3 emblems: which comp, and who holds them?".
 *
 * Pure functions over the comps payload (`/api/tft/comps`, one region × rank) and the set's emblem rules. The
 * comps and their order are the tier list's own "Đồ đang có" answer for the same emblems (comp-item-signals.ts:
 * compItemUsage, rankCompItemFits, itemFitRank), so the two never recommend different comps, levels or wearers.
 * The holder of a copy is the chip's own wearer too, on the tier list row's own board (its emblems kept). This file
 * adds what the tier list does not: the copies placed on that board, one holder each where players have one, and the
 * breakpoints they add. A finder built on breakpoints alone picked the wrong comp for most emblems
 * (docs/emblem-lab.md); emblems no comp uses are answered by emblem-autobuild.ts, never by a second engine here.
 *
 * The tool page, the comp drawer's "Ấn hay ghép" block and the overview table all read these functions, so the
 * same payload always names the same comp and the same holder everywhere: the drawer names an emblem on a comp only
 * where picking that emblem alone here lists the comp (holderBlockForComp).
 */
import {
  compItemUsage,
  EMBLEM_COMMON_HOLDER_SHARE,
  itemShareBase,
  ITEM_HIT_SHARE,
  namedHolders,
  rankCompItemFits,
  sortedEmblemHolders,
  type CompItemFit,
  type ItemUse,
} from '../../components/comps/comp-item-signals';
import { compareItemFit } from '../../components/comps/comp-list-order';
import { namedUnitIds } from '../clustering/comp-named-carry';
import { rankCarries } from '../clustering/comp-real-carry';
import { HOLDER_MIN_GAMES } from '../clustering/item-holders';
import { hasObservedSample } from '../observed-stats';
import type { BoardUnit, EmblemUse, MetaComp } from '../../types/tft';
import {
  activeBreakpoint,
  canonicalEmblemId,
  emblemHolderIssue,
  freeItemSlots,
  isEmblemItem,
  isLateGameOnly,
  itemSlotsOf,
  ITEM_SLOTS,
  traitCounts,
  type EmblemRules,
} from './emblem-rules';
import { HOLDER_FIT, holderFitOf, type HolderFit } from './emblem-holder-fit';
import type {
  EmblemBoardUnit,
  EmblemCompRow,
  EmblemDefinition,
  EmblemFinderResult,
  EmblemFinderStatus,
  EmblemFit,
  EmblemOverviewRow,
  EmblemTraitStand,
  EmblemTraitStep,
  EmblemUseLine,
} from './types';

/**
 * The finder's own limits. Which comps use an emblem, and how well they fit, is the tier list's call
 * (ITEM_HIT_SHARE, rankCompItemFits), not a threshold of this file.
 */
export const EMBLEM_FINDER = {
  /** Emblems a player can enter: one per Lõi/Búa Rèn/carousel pick is the realistic mid-game haul */
  maxEmblems: 3,
  /** A unit the chip does not name takes a copy from this share of the emblem's copies (and HOLDER_MIN_GAMES of them):
   *  a repeat copy's holder, or the second of two emblems that would sit on one unit */
  otherHolderShare: EMBLEM_COMMON_HOLDER_SHARE,
  /** Who holds the emblem before a late-game holder arrives: a unit players give this share of the copies */
  earlyHolderShare: 0.1,
  /** What one more picked emblem on the same unit costs, in shares of copies: that unit loses an item for it, and each
   *  emblem was counted on its own, so nothing says players put both on it */
  stackCost: 0.5,
  /** What a holder off the shown lineup costs next to one on it (the chip's own wearer excepted) */
  offBoardCost: 0.6,
} as const;

/**
 * Comps for the selected emblems (≤ EMBLEM_FINDER.maxEmblems ids, a repeated id = a second copy; unknown ids
 * and aliases are resolved or dropped). `rows` = exactly the comps the tier list's "Đồ đang có" ranks for the same
 * emblems over the same comps (pass them in the tier list's order), in its order (compareItemFit), each carrying
 * that fit. The tier list's picker holds one copy of an item, so the fit is read for the distinct emblems; the
 * copies only decide the holders. Nothing selected: no rows (emblemOverview instead).
 */
export function findEmblemComps(comps: readonly MetaComp[], rules: EmblemRules, selection: readonly string[]): EmblemFinderResult {
  const picked = selection.flatMap((id) => canonicalEmblemId(rules, id) ?? []).slice(0, EMBLEM_FINDER.maxEmblems);
  const listed = listedComps(comps);
  if (!picked.length) {
    return { rows: [], status: listed.every(notCounted) ? 'no-data-yet' : 'ok', notes: { noCompUsesAll: false, natives: [] } };
  }
  const usageById = new Map(listed.map((comp) => [comp.id, compItemUsage(comp)]));
  const { rows } = dataRows(rules, holderFitOf(rules, comps), listed, usageById, picked);
  const distinct = [...new Set(picked)];
  return {
    rows,
    status: finderStatus(listed, rows.length > 0),
    notes: {
      // A second copy is not another emblem: two Ấn Pentakill are one emblem the comp uses or not
      noCompUsesAll: distinct.length > 1 && !rows.some((row) => row.itemFit.emblemHits === distinct.length),
      natives: distinct.map((emblemId) => ({ emblemId, unitIds: nativesOf(rules, emblemId) })),
    },
  };
}

/** With nothing selected: every emblem of the set (picker order) with the first comp that has data for it. */
export function emblemOverview(
  comps: readonly MetaComp[],
  rules: EmblemRules,
): { rows: EmblemOverviewRow[]; status: EmblemFinderStatus } {
  const listed = listedComps(comps);
  const usageById = new Map(listed.map((comp) => [comp.id, compItemUsage(comp)]));
  const holderFit = holderFitOf(rules, comps);
  const rows = rules.emblems.map((emblem) => ({ emblem, top: dataRows(rules, holderFit, listed, usageById, [emblem.id]).rows[0] }));
  return { rows, status: finderStatus(listed, rows.some((row) => row.top)) };
}

/**
 * The comp drawer's "Ấn hay ghép": the emblems this comp's counted boards use (the tier list's hit, share ≥
 * ITEM_HIT_SHARE), most used first, kept only when Emblem Lab with that emblem picked alone (= the tier list's "Đồ
 * đang có" with only it) lists this comp as a data row over `pool`, the comps the page ranks (emblemLabPool, for the
 * drawer comp's server and rank). The holder is that row's (lateGame / earlyHolderId too), named only when players
 * use it (the block says what players do, so a holder picked by the rules is left out); the share is the comp's.
 * So the drawer never names an emblem on a comp the tool leaves out (owner 22/12/2026: "ví dụ ấn ngoại đạo ở ngoài rcm
 * 1 kiểu ở trong 1 kiểu z"). Empty when there is none, or when the comp has no counted boards (its
 * listed build is a guess, not what players do).
 */
export function holderBlockForComp(comp: MetaComp, rules: EmblemRules, pool: readonly MetaComp[]): EmblemUseLine[] {
  const usage = compItemUsage(comp);
  const used = [...usage]
    .flatMap(([itemId, use]) => {
      const emblemId = canonicalEmblemId(rules, itemId);
      return emblemId && use.games > 0 && use.share >= ITEM_HIT_SHARE ? [{ emblemId, use }] : [];
    })
    .sort((a, b) => b.use.share - a.use.share || a.emblemId.localeCompare(b.emblemId));
  const lines: EmblemUseLine[] = [];
  for (const { emblemId, use } of used) {
    const fit = soloEmblemFits(pool, rules, emblemId).get(comp.id);
    if (fit?.source !== 'data') continue;
    const holder = fit.holderSource === 'data' ? { holderId: fit.holderId, lateGame: fit.lateGame, earlyHolderId: fit.earlyHolderId } : {};
    lines.push({ emblemId, share: use.share, ...holder });
  }
  return lines;
}

interface PoolRows {
  listed: MetaComp[];
  usageById: Map<string, Map<string, ItemUse>>;
  /** Canonical emblem id → comp id → the fit of that comp's data row with the emblem picked alone */
  byEmblem: Map<string, ReadonlyMap<string, EmblemFit>>;
}

/** Per rules, per pool (the page's memoized comps array): a drawer asks again on every open, over the same pool */
const poolRowsCache = new WeakMap<EmblemRules, WeakMap<readonly MetaComp[], PoolRows>>();

/**
 * findEmblemComps(pool, rules, [emblemId]).rows (a canonical id: the same picks), keyed by comp id with each row's
 * fit, built by the function findEmblemComps builds them with.
 */
function soloEmblemFits(pool: readonly MetaComp[], rules: EmblemRules, emblemId: string): ReadonlyMap<string, EmblemFit> {
  let byPool = poolRowsCache.get(rules);
  if (!byPool) poolRowsCache.set(rules, (byPool = new WeakMap()));
  let cached = byPool.get(pool);
  if (!cached) {
    const listed = listedComps(pool);
    cached = { listed, usageById: new Map(listed.map((comp) => [comp.id, compItemUsage(comp)])), byEmblem: new Map() };
    byPool.set(pool, cached);
  }
  let fits = cached.byEmblem.get(emblemId);
  if (!fits) {
    fits = new Map(dataRows(rules, holderFitOf(rules, pool), cached.listed, cached.usageById, [emblemId]).rows.map((row) => [row.comp.id, row.fits[0]]));
    cached.byEmblem.set(emblemId, fits);
  }
  return fits;
}

/** A row's board for "Mở Xếp bài": the board the row shows, every holder already wearing its planned emblems. */
export function builderBoard(row: EmblemCompRow): BoardUnit[] {
  return row.board.map(({ emblemIds: _placed, ...unit }) => unit);
}

// ---- one comp ----

/**
 * Emblem Lab's data rows for the picks: exactly the comps the tier list's "Đồ đang có" levels for the distinct picks
 * over `listed` (rankCompItemFits), in its order (compareItemFit), each planned with that fit. findEmblemComps and the
 * drawer's block (soloEmblemFits) both build them here, so the two cannot drift apart.
 */
function dataRows(
  rules: EmblemRules,
  holderFit: HolderFit,
  listed: readonly MetaComp[],
  usageById: ReadonlyMap<string, Map<string, ItemUse>>,
  picked: readonly string[],
): { rows: EmblemCompRow[]; fits: Map<string, CompItemFit> } {
  const fits = rankCompItemFits(usageById, [...new Set(picked)]);
  const rows = listed
    .filter((comp) => fits.has(comp.id))
    .sort((a, b) => compareItemFit(a, b, fits))
    .map((comp) => planRow(rules, holderFit, comp, picked, usageById.get(comp.id)!, fits.get(comp.id)!));
  return { rows, fits };
}

/** Bài dị have placeholder rates, so they are never ranked against tier-list comps */
function listedComps(comps: readonly MetaComp[]): MetaComp[] {
  return comps.filter((comp) => !comp.offbeat && comp.units.length > 0);
}

/** The comp's items were counted: observed item rows or an emblem count. Neither = built before the server
 *  counted them, or the count failed (compItemUsage then falls back to the listed build) */
export function compItemsCounted(comp: MetaComp): boolean {
  return (Boolean(comp.itemDeltas?.length) && itemShareBase(comp) > 0) || comp.emblemUse !== undefined;
}

const notCounted = (comp: MetaComp) => !compItemsCounted(comp);

/**
 * 'no-data-yet' when the items were not counted: on no comp (a bracket built before the server counted them),
 * or, with no data row to show, on some comp with ranked boards behind it (a comp borrowing a GLOBAL row stored
 * before the count) that might be the answer. Seeded comps (no boards) have nothing to count and never block.
 */
function finderStatus(listed: readonly MetaComp[], hasData: boolean): EmblemFinderStatus {
  if (listed.every(notCounted)) return 'no-data-yet';
  if (!hasData && listed.some((comp) => notCounted(comp) && hasObservedSample(comp))) return 'no-data-yet';
  return hasData ? 'ok' : 'empty';
}

/** The comp's usage of the emblem when it is a tier-list hit (share ≥ ITEM_HIT_SHARE) */
function usedBy(usage: ReadonlyMap<string, ItemUse>, emblemId: string): ItemUse | undefined {
  const use = usage.get(emblemId);
  return use && use.share >= ITEM_HIT_SHARE ? use : undefined;
}

interface CompContext {
  rules: EmblemRules;
  /** Who each emblem belongs on, from the whole pool (emblem-holder-fit.ts) */
  holderFit: HolderFit;
  /** The representative board as the tier list row shows it, its own emblems on (Ấn Beach Pop on Pyke and Yuumi):
   *  the row's crests, items and order stay the tier list's */
  board: BoardUnit[];
  /** First board entry of each unit (a board can list one champion twice) */
  byId: Map<string, BoardUnit>;
  mainTraits: Set<string>;
  /** Units built as damage dealers, best first: the ones named in the comp's title, then the tier list's carry
   *  ranking (rankCarries: carry builds, damage items). A unit wearing three tank items is no carry */
  carries: string[];
}

function compContext(rules: EmblemRules, holderFit: HolderFit, comp: MetaComp): CompContext {
  const board = comp.units;
  const byId = new Map<string, BoardUnit>();
  for (const unit of board) if (!byId.has(unit.champId)) byId.set(unit.champId, unit);
  const ranked = rankCarries(comp).map((unit) => unit.champId);
  return {
    rules,
    holderFit,
    board,
    byId,
    mainTraits: new Set(comp.tags.flatMap((tag) => rules.traitByName.get(tag)?.apiName ?? [])),
    carries: [...new Set([...namedUnitIds(comp).filter((id) => ranked.includes(id)), ...ranked])],
  };
}

/** Emblems a board unit wears (canonical ids) */
function boardEmblems(rules: EmblemRules, unit: BoardUnit): string[] {
  return unit.items.flatMap((id) => canonicalEmblemId(rules, id) ?? []);
}

/**
 * Where the selected copies go, unit by unit (a unit's first board entry). The board's own emblems are the player's
 * copies first (the tier list's board is the board with them on): a copy takes the one its holder wears there
 * (`matched`), else it is added to the holder and takes the board's copy of that emblem off another unit (`moved`),
 * so one copy never reads as two (Ấn Hitmaker: Jhin, the chip's wearer, rather than Smeech on Cổ Điển Jhin's board).
 */
interface Plan {
  /** Selected copies on each unit: matched or added (the portrait's ring, the framed item) */
  held: Map<string, string[]>;
  /** Selected copies placed on a unit that did not wear them on the board */
  added: Map<string, string[]>;
  /** Selected copies matched to an emblem the board shows on the unit */
  matched: Map<string, string[]>;
  /** The board's emblems no selected copy claimed yet */
  unclaimed: Map<string, string[]>;
  /** The board's emblems an added copy took off the unit (moved to the copy's holder) */
  moved: Map<string, string[]>;
  /** Holders named by the data that the representative board does not field */
  offBoard: Map<string, string[]>;
}

function newPlan(ctx: CompContext): Plan {
  const unclaimed = new Map<string, string[]>();
  for (const [unitId, unit] of ctx.byId) {
    const own = boardEmblems(ctx.rules, unit);
    if (own.length) unclaimed.set(unitId, own);
  }
  return { held: new Map(), added: new Map(), matched: new Map(), unclaimed, moved: new Map(), offBoard: new Map() };
}

const push = (map: Map<string, string[]>, key: string, value: string) => map.set(key, [...(map.get(key) ?? []), value]);
const pull = (map: Map<string, string[]>, key: string, value: string) => {
  const list = map.get(key) ?? [];
  const i = list.indexOf(value);
  if (i >= 0) map.set(key, [...list.slice(0, i), ...list.slice(i + 1)]);
};

/** Puts a copy on a unit: on the emblem the board shows there when one is left, else as a new item that takes the
 *  board's copy of it off another unit when there is one */
function place(plan: Plan, unitId: string, emblemId: string): void {
  push(plan.held, unitId, emblemId);
  if (plan.unclaimed.get(unitId)?.includes(emblemId)) {
    pull(plan.unclaimed, unitId, emblemId);
    push(plan.matched, unitId, emblemId);
    return;
  }
  push(plan.added, unitId, emblemId);
  const from = [...plan.unclaimed].find(([, ids]) => ids.includes(emblemId))?.[0];
  if (from) {
    pull(plan.unclaimed, from, emblemId);
    push(plan.moved, from, emblemId);
  }
}

function unplace(plan: Plan, unitId: string, emblemId: string): void {
  pull(plan.held, unitId, emblemId);
  if (plan.matched.get(unitId)?.includes(emblemId)) {
    pull(plan.matched, unitId, emblemId);
    push(plan.unclaimed, unitId, emblemId);
    return;
  }
  pull(plan.added, unitId, emblemId);
  const from = [...plan.moved].find(([, ids]) => ids.includes(emblemId))?.[0];
  if (from) {
    pull(plan.moved, from, emblemId);
    push(plan.unclaimed, from, emblemId);
  }
}

/** Emblems a unit wears in the plan: its board emblems (less those moved off it) and the copies added to it */
function wornEmblems(ctx: CompContext, plan: Plan, unit: BoardUnit): string[] {
  const worn = boardEmblems(ctx.rules, unit);
  for (const id of plan.moved.get(unit.champId) ?? []) worn.splice(worn.indexOf(id), 1);
  return [...worn, ...(plan.added.get(unit.champId) ?? [])];
}

/**
 * Places each selected copy and builds the row. The copies the comp uses go where players put them (assignHolders);
 * a copy it rarely uses may still have a place when its trait is one of the comp's own (a rule fit), and stays only with
 * a reason the row can show once every copy is placed: its trait reaches a new breakpoint, or the emblem's own bonus
 * sits on a damage dealer. Otherwise it is dropped, never shown as advice.
 */
function planRow(
  rules: EmblemRules,
  holderFit: HolderFit,
  comp: MetaComp,
  picked: readonly string[],
  usage: ReadonlyMap<string, ItemUse>,
  itemFit: CompItemFit,
): EmblemCompRow {
  const ctx = compContext(rules, holderFit, comp);
  const plan = newPlan(ctx);
  const noFit = (emblemId: string): EmblemFit => ({ emblemId, source: 'none', reason: notCounted(comp) ? 'not-measured' : 'rare' });
  const holders = assignHolders(ctx, plan, picked.map((emblemId) => usedBy(usage, emblemId) && holderOptions(ctx, comp, emblemId, usage.get(emblemId)!)), picked);
  /** Holders whose shown build comes from emblemUse (their most common build with the emblem) */
  const builds = new Map<string, string[]>();
  holders.forEach((option) => {
    if (option && !option.offBoard && option.items && !builds.has(option.unitId)) builds.set(option.unitId, option.items);
  });
  const fits = picked.map((emblemId, i): EmblemFit => {
    const emblem = rules.emblemById.get(emblemId)!;
    const use = usedBy(usage, emblemId);
    if (use) {
      const option = holders[i];
      // A listed build counted at LISTED_BUILD_SHARE is a guess, not a share of boards
      const share = use.games > 0 ? { share: use.share } : {};
      if (option) {
        const late = !option.offBoard && isLateGameOnly(rules, option.unitId);
        return {
          emblemId,
          source: 'data',
          holderId: option.unitId,
          holderSource: 'data',
          ...(option.offBoard ? { offBoard: true } : {}),
          ...(late ? { lateGame: true, earlyHolderId: standIn(ctx, plan, comp, emblem, option.unitId) } : {}),
          ...share,
        };
      }
      if (picked.indexOf(emblemId) < i) return { emblemId, source: 'none', reason: 'no-extra-holder' };
      // Nobody named, as on the tier list's chip without a face: the copy counts for the comp, on no unit in particular
      return namesNobody(ctx, use, emblemId) ? { emblemId, source: 'data', ...share } : { emblemId, source: 'none', reason: 'no-holder' };
    }
    if (!ctx.mainTraits.has(emblem.traitId)) return noFit(emblemId);
    const holderId = standIn(ctx, plan, comp, emblem);
    if (!holderId) return { emblemId, source: 'none', reason: 'no-holder' };
    place(plan, holderId, emblemId);
    return { emblemId, source: 'rule', holderId, holderSource: 'rule' };
  });

  let steps = planSteps(ctx, plan, picked);
  // Removing copies of a trait that reached no new breakpoint cannot create one, nor change another trait's
  const stepped = (emblemId: string) => steps.some((step) => step.traitId === rules.emblemById.get(emblemId)!.traitId);
  let dropped = false;
  fits.forEach((fit, i) => {
    if (fit.source !== 'rule' || stepped(fit.emblemId)) return;
    if (rules.emblemById.get(fit.emblemId)!.ownEffect && ctx.carries.includes(fit.holderId!)) return;
    unplace(plan, fit.holderId!, fit.emblemId);
    fits[i] = noFit(fit.emblemId);
    dropped = true;
  });
  if (dropped) steps = planSteps(ctx, plan, picked);

  const board = placeOnBoard(ctx, plan, builds);
  return {
    comp,
    itemFit,
    fits,
    steps,
    stands: planStands(ctx, plan, picked, steps, board),
    board,
    globalData: comp.detailScope === 'GLOBAL',
  };
}

/**
 * The breakpoints the selected copies reach on their own: the board with no emblem against it with just those copies
 * on their holders. The row still shows the board's other emblems (the tier list's board), but a copy the player does
 * not have never counts: one Ấn Pentakill takes Pentakill Mordekaiser from 5 to 7 even though its board carries two.
 */
function planSteps(ctx: CompContext, plan: Plan, picked: readonly string[]): EmblemTraitStep[] {
  return traitSteps(ctx.rules, planCounts(ctx, plan, false), planCounts(ctx, plan, true), picked);
}

/** Trait counts of the board with no emblem but the placed copies (`withPicks`), or none at all */
function planCounts(ctx: CompContext, plan: Plan, withPicks: boolean): Map<string, number> {
  return traitCounts(
    ctx.rules,
    ctx.board.map((unit) => ({
      ...unit,
      emblemIds: withPicks && ctx.byId.get(unit.champId) === unit ? plan.held.get(unit.champId) ?? [] : [],
    })),
  );
}

/**
 * Where a placed copy leaves its trait when it reaches no new breakpoint, so the row can say what it is for (31/12/2026:
 * 53 of 151 rows said nothing: Ấn Ionic Spark on a board already at the top tier). Left out when the shown board's
 * crest counts more (the comp's own boards carry another copy the player did not pick): two numbers for one trait.
 */
function planStands(ctx: CompContext, plan: Plan, picked: readonly string[], steps: readonly EmblemTraitStep[], board: readonly EmblemBoardUnit[]): EmblemTraitStand[] {
  const { rules } = ctx;
  const placed = new Set([...plan.held.values()].flat().map((id) => rules.emblemById.get(id)!.traitId));
  const counts = planCounts(ctx, plan, true);
  const shown = traitCounts(rules, board.map((unit) => ({ ...unit, emblemIds: boardEmblems(rules, unit) })));
  return [...new Set(picked.map((id) => rules.emblemById.get(id)!.traitId))].flatMap((traitId) => {
    if (!placed.has(traitId) || steps.some((step) => step.traitId === traitId)) return [];
    const count = counts.get(traitId) ?? 0;
    if (count !== (shown.get(traitId) ?? 0)) return [];
    const tier = activeBreakpoint(rules, traitId, count);
    const next = rules.traits.get(traitId)!.breakpoints.find((at) => at > count);
    return [{ traitId, count, tier, ...(next ? { next } : {}) }];
  });
}

/** A unit that can take a copy of an emblem, and how much players put it there */
interface HolderOption {
  unitId: string;
  /** Share of the emblem's copies the unit wears; the chip's own wearer always leads */
  weight: number;
  /** Not on the representative board: named, not placed */
  offBoard?: boolean;
  /** The chip's own wearer: no charge for being off the board */
  lead?: boolean;
  /** Under otherHolderShare of all copies, over it once the first holder's are set aside: for a repeat copy only */
  repeatOnly?: boolean;
  /** Its most common build with the emblem (emblemUse) */
  items?: string[];
}

function countedUse(rules: EmblemRules, comp: MetaComp, emblemId: string): EmblemUse | undefined {
  return comp.emblemUse?.find((entry) => canonicalEmblemId(rules, entry?.itemId) === emblemId);
}

/** Neither the tier list's chip nor the board names a unit for the emblem */
function namesNobody(ctx: CompContext, use: ItemUse, emblemId: string): boolean {
  return !namedHolders(use).length && ![...ctx.byId.values()].some((unit) => boardEmblems(ctx.rules, unit).includes(emblemId));
}

/**
 * Who takes a copy of an emblem this comp uses, most used first, so Emblem Lab names who the tier list names: the
 * chip's wearers (its face leads), even when the representative board leaves the unit out (`offBoard`: named, not
 * placed) or gives it three items (players give one up, Thief's Gloves too); the unit the tier list's board shows
 * wearing it; then the other holders players give a fair share of the copies. Only the emblem rules bind a holder
 * players use (never a unit with the trait).
 */
function holderOptions(ctx: CompContext, comp: MetaComp, emblemId: string, use: ItemUse): HolderOption[] {
  const { rules } = ctx;
  const counted = countedUse(rules, comp, emblemId);
  const holders = counted ? sortedEmblemHolders(counted) : [];
  const copies = Math.max(1, counted && Number.isFinite(counted.copies) ? counted.copies : 0, holders.reduce((sum, holder) => sum + holder.copies, 0));
  const shareOf = (unitId: string) => (holders.find((holder) => holder.unitId === unitId)?.copies ?? 0) / copies;
  const named = namedHolders(use);
  const wearers = [...ctx.byId.values()].filter((unit) => boardEmblems(rules, unit).includes(emblemId)).map((unit) => unit.champId);
  const known = [...new Set([...named, ...wearers])].filter((unitId) => emblemHolderIssue(rules, unitId, emblemId, []) === undefined);
  const lead = known[0];
  const restCopies = copies * (1 - (lead ? shareOf(lead) : 0));
  const others = holders.filter((holder) => !known.includes(holder.unitId) && holder.copies >= HOLDER_MIN_GAMES
    && holder.copies >= restCopies * EMBLEM_FINDER.otherHolderShare && emblemHolderIssue(rules, holder.unitId, emblemId, []) === undefined);
  const top = Math.max(0, ...[...known, ...others.map((holder) => holder.unitId)].map(shareOf));
  const option = (unitId: string, extra: Partial<HolderOption>): HolderOption => {
    const items = holders.find((holder) => holder.unitId === unitId)?.items;
    return {
      unitId,
      weight: shareOf(unitId),
      ...(ctx.byId.has(unitId) ? {} : { offBoard: true }),
      ...(Array.isArray(items) && items.includes(emblemId) ? { items } : {}),
      ...extra,
    };
  };
  return [
    ...known.map((unitId, i) => option(unitId, i === 0 ? { lead: true, weight: top + 0.01 } : {})),
    ...others.map((holder) => option(holder.unitId, holder.copies >= copies * EMBLEM_FINDER.otherHolderShare ? {} : { repeatOnly: true })),
  ];
}

/**
 * One holder per copy, all copies weighed together so the answer does not depend on the order they were picked in: as
 * many copies placed as can be, on the units players use most, two different emblems on one unit only when nobody else
 * takes one (stackCost). The chosen copies are placed in the plan. `options[i]` undefined: the comp does not use it.
 */
function assignHolders(ctx: CompContext, plan: Plan, options: ReadonlyArray<HolderOption[] | undefined>, picked: readonly string[]): Array<HolderOption | undefined> {
  const { rules } = ctx;
  const chosen: Array<HolderOption | undefined> = options.map(() => undefined);
  let best = { score: -1, chosen: [...chosen] };
  const plannedOn = (unitId: string) => [...(plan.held.get(unitId) ?? []), ...(plan.offBoard.get(unitId) ?? [])];
  const legal = (unitId: string, emblemId: string, offBoard: boolean | undefined) => {
    const planned = plannedOn(unitId);
    if (planned.length >= ITEM_SLOTS) return false;
    const traitId = rules.emblemById.get(emblemId)!.traitId;
    if (planned.some((id) => rules.emblemById.get(id)!.traitId === traitId)) return false;
    return offBoard || plan.unclaimed.get(unitId)?.includes(emblemId) || canTake(ctx, plan, unitId, emblemId, true);
  };
  const search = (i: number, score: number) => {
    if (i === picked.length) {
      if (score > best.score + 1e-9) best = { score, chosen: [...chosen] };
      return;
    }
    const emblemId = picked[i];
    const repeat = picked.indexOf(emblemId) < i;
    for (const option of options[i] ?? []) {
      if ((option.repeatOnly && !repeat) || !legal(option.unitId, emblemId, option.offBoard)) continue;
      const cost = (plannedOn(option.unitId).length ? EMBLEM_FINDER.stackCost : 0) + (option.offBoard && !option.lead ? EMBLEM_FINDER.offBoardCost : 0);
      chosen[i] = option;
      if (option.offBoard) push(plan.offBoard, option.unitId, emblemId);
      else place(plan, option.unitId, emblemId);
      // 2 = more than any cost: a copy with a place always beats one without
      search(i + 1, score + 2 + option.weight - cost);
      if (option.offBoard) pull(plan.offBoard, option.unitId, emblemId);
      else unplace(plan, option.unitId, emblemId);
      chosen[i] = undefined;
    }
    search(i + 1, score);
  };
  search(0, 0);
  // Copies of one emblem: the first names the holder players use most
  picked.forEach((emblemId, i) => {
    const same = picked.flatMap((id, j) => (id === emblemId && j >= i ? [j] : []));
    const sorted = same.map((j) => best.chosen[j]).sort((a, b) => (b?.weight ?? -1) - (a?.weight ?? -1));
    same.forEach((j, k) => { best.chosen[j] = sorted[k]; });
  });
  best.chosen.forEach((option, i) => {
    if (!option) return;
    if (option.offBoard) push(plan.offBoard, option.unitId, picked[i]);
    else place(plan, option.unitId, picked[i]);
  });
  return best.chosen;
}

/**
 * Who holds an emblem when the comp's own holder is not there yet (before level 9), or for a copy the comp rarely
 * uses: the lineup unit players give it to most, else the rules' pick (rulePick). Ấn Dũng Sĩ on EDM Vladimir: Thresh
 * (17% of the copies) and Nunu before Smeech, never Vladimir, whom nobody gives it to (31/12/2026).
 */
function standIn(ctx: CompContext, plan: Plan, comp: MetaComp, emblem: EmblemDefinition, exclude?: string): string | undefined {
  const { rules } = ctx;
  const counted = countedUse(rules, comp, emblem.id);
  const floor = Math.max(HOLDER_MIN_GAMES, (counted && Number.isFinite(counted.copies) ? counted.copies : 0) * EMBLEM_FINDER.earlyHolderShare);
  const used = counted && sortedEmblemHolders(counted).find(({ unitId, copies }) =>
    copies >= floor && unitId !== exclude && ctx.byId.has(unitId) && !isLateGameOnly(rules, unitId) && canTake(ctx, plan, unitId, emblem.id, true));
  return used?.unitId ?? rulePick(ctx, plan, emblem, exclude);
}

/** The board with each holder wearing its copies (only a unit's first board entry); every other unit as the tier
 *  list shows it, less a board emblem that moved to a copy's holder */
function placeOnBoard(ctx: CompContext, plan: Plan, builds: ReadonlyMap<string, string[]>): EmblemBoardUnit[] {
  return ctx.board.map((unit): EmblemBoardUnit => {
    const own = ctx.byId.get(unit.champId) === unit;
    const emblemIds = own ? plan.held.get(unit.champId) ?? [] : [];
    const moved = own ? [...(plan.moved.get(unit.champId) ?? [])] : [];
    const worn = unit.items.filter((id) => {
      const i = moved.indexOf(canonicalEmblemId(ctx.rules, id) ?? '');
      return i < 0 || !moved.splice(i, 1);
    });
    if (!emblemIds.length) return { ...unit, emblemIds, items: worn };
    const added = plan.added.get(unit.champId) ?? [];
    const items = holderItems(ctx.rules, worn, added, added.length ? builds.get(unit.champId) : undefined);
    // The worn copy under its canonical id (an alias on the board, TFT_Emblem_CHANGEME), so the row frames it
    return { ...unit, emblemIds, items: items.map((id) => canonicalEmblemId(ctx.rules, id) ?? id) };
  });
}

/**
 * Whether a board unit can take one more copy: the emblem rules (emblemHolderIssue) against the emblems it wears in
 * the plan (the board's own and the copies added) and, unless `freeItems` (a holder players use gives an item up
 * for it), its other items: Thief's Gloves fill every slot.
 */
function canTake(ctx: CompContext, plan: Plan, unitId: string, emblemId: string, freeItems = false): boolean {
  const unit = ctx.byId.get(unitId);
  if (!unit) return false;
  const worn = freeItems ? [] : unit.items.filter((id) => !isEmblemItem(ctx.rules, id));
  return !emblemHolderIssue(ctx.rules, unitId, emblemId, wornEmblems(ctx, plan, unit), worn);
}

/**
 * The rules' holder where players name none (standIn), never a late-game unit: an
 * emblem with a bonus of its own goes to the carry; a trait-only emblem to a unit with a free slot first (no item
 * given up: the representative boards' own emblem holders are mostly such units), then one that is not a carry
 * (its three slots are spoken for), then the unit it fits best, then the strongest. A unit the emblem is wasted on
 * (HOLDER_FIT.wrong: Ấn Hitmaker on a tank) is never picked: no holder is a better answer.
 */
function rulePick(ctx: CompContext, plan: Plan, emblem: EmblemDefinition, exclude?: string): string | undefined {
  const { rules } = ctx;
  const legal = [...ctx.byId.values()].filter((unit) => unit.champId !== exclude && !isLateGameOnly(rules, unit.champId)
    && ctx.holderFit(emblem.id, unit.champId) >= HOLDER_FIT.wrong && canTake(ctx, plan, unit.champId, emblem.id));
  if (emblem.ownEffect) {
    // The first carry its bonus helps: an AP emblem (Pháp Sư) skips an AD carry (Aphelios) for an AP one (Alune)
    const carry = ctx.carries.find((id) => legal.some((unit) => unit.champId === id));
    if (carry) return carry;
  }
  const isCarry = (unit: BoardUnit) => Number(ctx.carries.includes(unit.champId));
  const full = (unit: BoardUnit) =>
    Number(freeItemSlots(rules, [...unit.items.filter((id) => !isEmblemItem(rules, id)), ...wornEmblems(ctx, plan, unit)]) === 0);
  const cost = (unit: BoardUnit) => rules.units.get(unit.champId)?.cost ?? 0;
  const suits = (unit: BoardUnit) => ctx.holderFit(emblem.id, unit.champId);
  return [...legal].sort((a, b) => full(a) - full(b) || isCarry(a) - isCarry(b) || suits(b) - suits(a) || cost(b) - cost(a) || a.items.length - b.items.length)[0]
    ?.champId;
}

/**
 * Items of a unit as the row shows them and "Mở Xếp bài" opens them, never more than three. With no copy added it
 * wears its board items (a matched copy is one of them). Otherwise: the holder's observed build with the emblem
 * when the data has one, else its board items, without emblems and without an item that fills every slot (Thief's
 * Gloves), up to the slots left once its board emblems and the added copies are on (a unit wearing three items gives
 * the last one up for the emblem, as players do).
 */
function holderItems(rules: EmblemRules, worn: readonly string[], added: readonly string[], observed?: readonly string[]): string[] {
  if (!added.length) return [...worn];
  const emblems = worn.filter((id) => isEmblemItem(rules, id));
  const others = (observed ?? worn).filter((id) => !isEmblemItem(rules, id) && itemSlotsOf(rules, id) < ITEM_SLOTS);
  return [...others.slice(0, Math.max(0, ITEM_SLOTS - emblems.length - added.length)), ...emblems, ...added];
}

/** Traits of the selected emblems that reach a new breakpoint once the copies are placed */
function traitSteps(
  rules: EmblemRules,
  before: ReadonlyMap<string, number>,
  after: ReadonlyMap<string, number>,
  picked: readonly string[],
): EmblemTraitStep[] {
  const traitIds = [...new Set(picked.map((id) => rules.emblemById.get(id)!.traitId))];
  return traitIds.flatMap((traitId) => {
    const from = activeBreakpoint(rules, traitId, before.get(traitId) ?? 0);
    const to = activeBreakpoint(rules, traitId, after.get(traitId) ?? 0);
    return to > from ? [{ traitId, from, to }] : [];
  });
}

/** Units of the set that already have the emblem's trait, so cannot take it, dearest first */
function nativesOf(rules: EmblemRules, emblemId: string): string[] {
  const traitId = rules.emblemById.get(emblemId)!.traitId;
  return [...rules.units.values()]
    .filter((unit) => unit.traitIds.includes(traitId))
    .sort((a, b) => b.cost - a.cost || a.id.localeCompare(b.id))
    .map((unit) => unit.id);
}
