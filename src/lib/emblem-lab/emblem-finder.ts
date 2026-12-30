/**
 * Emblem Lab's answer to "I have (or am about to build) these 1-3 emblems: which comp, and who holds them?".
 *
 * Pure functions over the comps payload (`/api/tft/comps`, one region × rank) and the set's emblem rules. The
 * comps and their order are the tier list's own "Đồ đang có" answer for the same emblems (comp-item-signals.ts:
 * compItemUsage, rankCompItemFits, itemFitRank), so the two never recommend different comps, levels or wearers.
 * The holder of a copy is the chip's own wearer too, on the tier list row's own board (its emblems kept). This file
 * adds what the tier list does not: the copy placed on that board, the breakpoints it adds, and the "Gợi ý" rows
 * from the trait breakpoints for comps with no numbers, kept apart from the data rows (`suggestions`). A finder
 * built on breakpoints alone picked the wrong comp for most emblems (docs/emblem-lab.md).
 *
 * The tool page, the comp drawer's "Ấn hay ghép" block and the overview table all read these functions, so the
 * same payload always names the same comp and the same holder everywhere: the drawer names an emblem on a comp only
 * where picking that emblem alone here lists the comp (holderBlockForComp).
 */
import {
  compItemUsage,
  EMBLEM_COMMON_HOLDER_SHARE,
  emblemHolderFloor,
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
import { RARE_TIER_RULES } from '../consensus/rare-comp';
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
  /** A repeat copy (the tier list holds one) goes to another unit holding this share of the emblem's copies (and
   *  HOLDER_MIN_GAMES of them): the common holders compItemUsage names when nobody holds a quarter */
  repeatHolderShare: EMBLEM_COMMON_HOLDER_SHARE,
  /** "Gợi ý" rows (trait match, no data), listed apart from the data rows, at most this many */
  maxSuggestions: 3,
} as const;

/**
 * Comps for the selected emblems (≤ EMBLEM_FINDER.maxEmblems ids, a repeated id = a second copy; unknown ids
 * and aliases are resolved or dropped). `rows` = exactly the comps the tier list's "Đồ đang có" ranks for the same
 * emblems over the same comps (pass them in the tier list's order), in its order (compareItemFit), each carrying
 * that fit. The tier list's picker holds one copy of an item, so the fit is read for the distinct emblems; the
 * copies only decide the holders. `suggestions` = at most maxSuggestions "Gợi ý" rows for played comps with no data
 * row, those reaching a new breakpoint first, then by avg place. Nothing selected: no rows (emblemOverview instead).
 */
export function findEmblemComps(comps: readonly MetaComp[], rules: EmblemRules, selection: readonly string[]): EmblemFinderResult {
  const picked = selection.flatMap((id) => canonicalEmblemId(rules, id) ?? []).slice(0, EMBLEM_FINDER.maxEmblems);
  const listed = listedComps(comps);
  if (!picked.length) {
    return { rows: [], suggestions: [], status: listed.every(notCounted) ? 'no-data-yet' : 'ok', notes: { noCompUsesAll: false, natives: [] } };
  }

  const usageById = new Map(listed.map((comp) => [comp.id, compItemUsage(comp)]));
  const holderFit = holderFitOf(rules, comps);
  const { rows, fits } = dataRows(rules, holderFit, listed, usageById, picked);
  // A comp using a pick without a tier-list level is no answer (the tier list hides it too), never a "Gợi ý"; nor is
  // a comp few players play (a hero comp on 0.1% of boards at 5.27 is no advice, even listed)
  const suggestions = listed
    .filter((comp) => !fits.has(comp.id) && !picked.some((emblemId) => usedBy(usageById.get(comp.id)!, emblemId)) && !rarelyPlayed(comp))
    .map((comp) => planRow(rules, holderFit, comp, picked, usageById.get(comp.id)!))
    .filter((row) => row.fits.some((fit) => fit.source === 'rule'))
    // `usable` puts the suggestions that reach a new breakpoint before those kept only for the emblem's own bonus
    .sort((a, b) => b.usable - a.usable || a.comp.avgPlace - b.comp.avgPlace || b.comp.pickRate - a.comp.pickRate || a.comp.id.localeCompare(b.comp.id))
    .slice(0, EMBLEM_FINDER.maxSuggestions);

  const distinct = [...new Set(picked)];
  return {
    rows,
    suggestions,
    status: finderStatus(listed, rows.length > 0, rows.length + suggestions.length > 0),
    notes: {
      // Every distinct emblem in the comp's data (a "Gợi ý" copy is no sign that players run the comp with every pick;
      // a second copy is not another emblem: two Ấn Pentakill are one emblem the comp uses or not)
      noCompUsesAll: distinct.length > 1
        && !rows.some((row) => distinct.every((emblemId) => row.fits.some((fit) => fit.emblemId === emblemId && fit.source === 'data'))),
      natives: distinct.map((emblemId) => ({ emblemId, unitIds: nativesOnBoards(rules, [...rows, ...suggestions], emblemId) })),
    },
  };
}

/** With nothing selected: every emblem of the set (picker order) with the first comp that has data for it. */
export function emblemOverview(
  comps: readonly MetaComp[],
  rules: EmblemRules,
): { rows: EmblemOverviewRow[]; status: EmblemFinderStatus } {
  const rows = rules.emblems.map((emblem) => ({ emblem, top: findEmblemComps(comps, rules, [emblem.id]).rows[0] }));
  const found = rows.some((row) => row.top);
  return { rows, status: finderStatus(listedComps(comps), found, found) };
}

/**
 * The comp drawer's "Ấn hay ghép": the emblems this comp's counted boards use (the tier list's hit, share ≥
 * ITEM_HIT_SHARE), most used first, kept only when Emblem Lab with that emblem picked alone (= the tier list's "Đồ
 * đang có" with only it) lists this comp as a data row over `pool`, the comps the page ranks (emblemLabPool, for the
 * drawer comp's server and rank). The holder is that row's (lateGame / earlyHolderId too), named only when players
 * use it (the block says what players do, so a holder picked by the rules is left out); the share is the comp's.
 * An emblem at 8%+ of a comp's boards that ranks under the tier list's floor for it (0.3 × the best comp's score,
 * rankCompItemFits) is left out: the drawer named it where neither the tool nor the tier list sends a player with it
 * (owner 22/12/2026: "ví dụ ấn ngoại đạo ở ngoài rcm 1 kiểu ở trong 1 kiểu z"; VN2 Ấn Hitmaker on 14% of True Damage Senna's
 * boards while both list only Cổ Điển Jhin). Empty when there is none, or when the comp has no counted boards (its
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
 * fit. Only the data rows are built (the drawer never shows a "Gợi ý"), by the function findEmblemComps builds them with.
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
    .map((comp) => planRow(rules, holderFit, comp, picked, usageById.get(comp.id)!, fits.get(comp.id)));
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

/** Few ranked boards, or played on under the tier list's listing bar (hero and owner-picked comps included) */
function rarelyPlayed(comp: MetaComp): boolean {
  return comp.lowSample === true || ((comp.gamesSampled ?? 0) > 0 && comp.pickRate < RARE_TIER_RULES.minPick);
}

/**
 * 'no-data-yet' when the items were not counted: on no comp (a bracket built before the server counted them),
 * or, with no data row to show, on some comp with ranked boards behind it (a comp borrowing a GLOBAL row stored
 * before the count) that might be the answer. Seeded comps (no boards) have nothing to count and never block.
 */
function finderStatus(listed: readonly MetaComp[], hasData: boolean, hasRows: boolean): EmblemFinderStatus {
  if (listed.every(notCounted)) return 'no-data-yet';
  if (!hasData && listed.some((comp) => notCounted(comp) && hasObservedSample(comp))) return 'no-data-yet';
  return hasRows ? 'ok' : 'empty';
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
 * Places each selected copy and builds the row. A data copy goes to the tier list chip's wearer (dataHolder); a
 * rule fit ("Gợi ý") to the rules' pick, and stays only with a reason the row can show once every copy is placed:
 * its trait reaches a new breakpoint, or the emblem's own bonus sits on a damage dealer. Otherwise it is dropped,
 * never shown as advice. `itemFit` is set for the comps the tier list ranks (data rows).
 */
function planRow(
  rules: EmblemRules,
  holderFit: HolderFit,
  comp: MetaComp,
  picked: readonly string[],
  usage: ReadonlyMap<string, ItemUse>,
  itemFit?: CompItemFit,
): EmblemCompRow {
  const ctx = compContext(rules, holderFit, comp);
  const plan = newPlan(ctx);
  /** Holders whose shown build comes from emblemUse (their most common build with the emblem) */
  const builds = new Map<string, string[]>();
  const noFit = (emblemId: string): EmblemFit => ({ emblemId, source: 'none', reason: notCounted(comp) ? 'not-measured' : 'rare' });
  const fits: EmblemFit[] = [];

  for (const emblemId of picked) {
    const emblem = rules.emblemById.get(emblemId)!;
    const use = usedBy(usage, emblemId);
    let fit = noFit(emblemId);
    if (use) {
      const found = dataHolder(ctx, plan, comp, emblemId, use);
      if (found === 'unnamed') {
        // Nobody named, as on the tier list's chip without a face: the copy counts for the comp, on no unit in particular
        fit = { emblemId, source: 'data' };
      } else if (found === 'taken') {
        fit = { emblemId, source: 'none', reason: 'no-holder' };
      } else if (found === 'no-extra') {
        fit = { emblemId, source: 'none', reason: 'no-extra-holder' };
      } else {
        fit = { emblemId, source: 'data', holderId: found.unitId, holderSource: 'data' };
        if (found.offBoard) {
          fit.offBoard = true;
          push(plan.offBoard, found.unitId, emblemId);
        } else {
          place(plan, found.unitId, emblemId);
          if (found.items && !builds.has(found.unitId)) builds.set(found.unitId, found.items);
          if (isLateGameOnly(rules, found.unitId)) {
            fit.lateGame = true;
            fit.earlyHolderId = rulePick(ctx, plan, emblem, found.unitId);
          }
        }
      }
      // A listed build counted at LISTED_BUILD_SHARE is a guess, not a share of boards
      if (fit.source === 'data' && use.games > 0) fit.share = use.share;
    } else if (ctx.mainTraits.has(emblem.traitId)) {
      const holderId = rulePick(ctx, plan, emblem);
      if (holderId) {
        fit = { emblemId, source: 'rule', holderId, holderSource: 'rule' };
        place(plan, holderId, emblemId);
      } else {
        fit = { emblemId, source: 'none', reason: 'no-holder' };
      }
    }
    fits.push(fit);
  }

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

  return {
    comp,
    kind: itemFit ? 'data' : 'suggestion',
    ...(itemFit ? { itemFit } : {}),
    fits,
    usable: fits.filter((fit) => fit.source === 'data' || (fit.source === 'rule' && stepped(fit.emblemId))).length,
    steps,
    board: placeOnBoard(ctx, plan, builds),
    globalData: comp.detailScope === 'GLOBAL',
  };
}

/**
 * The breakpoints the selected copies reach on their own: the board with no emblem against it with just those copies
 * on their holders. The row still shows the board's other emblems (the tier list's board), but a copy the player does
 * not have never counts: one Ấn Pentakill takes Pentakill Mordekaiser from 5 to 7 even though its board carries two.
 */
function planSteps(ctx: CompContext, plan: Plan, picked: readonly string[]): EmblemTraitStep[] {
  const counted = (withPicks: boolean) =>
    ctx.board.map((unit) => ({
      ...unit,
      emblemIds: withPicks && ctx.byId.get(unit.champId) === unit ? plan.held.get(unit.champId) ?? [] : [],
    }));
  return traitSteps(ctx.rules, traitCounts(ctx.rules, counted(false)), traitCounts(ctx.rules, counted(true)), picked);
}

/**
 * The holder of a data copy, so Emblem Lab names who the tier list names. First the chip's wearers (its face is the
 * first), even when the representative board leaves the unit out (`offBoard`: named, not placed) or gives it three
 * items (players give one up, Thief's Gloves too): only the emblem rules bind a holder players use (not a unit with
 * the trait, one copy of a trait a unit, three emblems at most). Then a unit the tier list's board shows wearing it.
 * A repeat copy (the tier list holds one) may also go to another common holder emblemUse counts
 * (EMBLEM_FINDER.repeatHolderShare). Their observed build with the emblem comes along when emblemUse has one.
 * 'unnamed': nobody is named, as on a chip without a face; 'taken': no unit the data names can take it; 'no-extra': a
 * repeat copy the data names no further holder for (units may well take it: the numbers just do not say who).
 */
function dataHolder(
  ctx: CompContext,
  plan: Plan,
  comp: MetaComp,
  emblemId: string,
  use: ItemUse,
): { unitId: string; items?: string[]; offBoard?: boolean } | 'unnamed' | 'taken' | 'no-extra' {
  const { rules } = ctx;
  const traitId = rules.emblemById.get(emblemId)!.traitId;
  const planned = (unitId: string) => [...(plan.held.get(unitId) ?? []), ...(plan.offBoard.get(unitId) ?? [])];
  const holdsTrait = (unitId: string) => planned(unitId).some((id) => rules.emblemById.get(id)?.traitId === traitId);
  const repeat = [...plan.held.values(), ...plan.offBoard.values()].some((ids) => ids.includes(emblemId));
  const counted: EmblemUse | undefined = comp.emblemUse?.find((entry) => canonicalEmblemId(rules, entry?.itemId) === emblemId);
  const countedHolders = counted ? sortedEmblemHolders(counted) : [];
  const build = (unitId: string) => {
    const items = countedHolders.find((holder) => holder.unitId === unitId)?.items;
    return Array.isArray(items) && items.includes(emblemId) ? items : undefined;
  };
  const holders = namedHolders(use);
  for (const unitId of holders) {
    if (holdsTrait(unitId)) continue;
    if (!ctx.byId.has(unitId)) return { unitId, offBoard: true };
    if (plan.unclaimed.get(unitId)?.includes(emblemId) || canTake(ctx, plan, unitId, emblemId, true)) return { unitId, items: build(unitId) };
  }
  const wearer = [...plan.unclaimed].find(([, ids]) => ids.includes(emblemId))?.[0];
  if (wearer) return { unitId: wearer };
  const floor = counted ? emblemHolderFloor(counted, EMBLEM_FINDER.repeatHolderShare) : Infinity;
  const others = repeat ? countedHolders.filter((holder) => holder.copies >= floor && !holders.includes(holder.unitId)) : [];
  for (const { unitId } of others) {
    if (!holdsTrait(unitId) && canTake(ctx, plan, unitId, emblemId, true)) return { unitId, items: build(unitId) };
  }
  if (repeat) return 'no-extra';
  const named = holders.length > 0 || [...ctx.byId.values()].some((unit) => boardEmblems(rules, unit).includes(emblemId));
  return named ? 'taken' : 'unnamed';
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
 * The rules' holder (a "Gợi ý" copy, or a late-game holder's stand-in before level 9), never a late-game unit: an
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

/** Units on the listed boards that already have the emblem's trait (they cannot take it), most listed first */
function nativesOnBoards(rules: EmblemRules, rows: readonly EmblemCompRow[], emblemId: string): string[] {
  const traitId = rules.emblemById.get(emblemId)!.traitId;
  const seen = new Map<string, number>();
  for (const row of rows) {
    for (const id of new Set(row.board.map((unit) => unit.champId))) {
      if (rules.units.get(id)?.traitIds.includes(traitId)) seen.set(id, (seen.get(id) ?? 0) + 1);
    }
  }
  const cost = (id: string) => rules.units.get(id)?.cost ?? 0;
  return [...seen].sort(([a, n], [b, m]) => m - n || cost(b) - cost(a) || a.localeCompare(b)).map(([id]) => id);
}
