import { getPoolSnapshot } from './engine';
import { academyLootRestAt } from './arena-loot';
import { copiesForStars } from './inventory';
import { interestFor, SET19_ECONOMY } from './rules';
import { hashSeed } from './seed';
import type { Session, TrainingScenario } from './types';

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const upperCenter = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[upperCenter] : (sorted[upperCenter - 1] + sorted[upperCenter]) / 2;
}

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';

/** Letter grade floors on the 0-100 skill score: S 90+, A 80+, B 65+, C 50+, otherwise D. No score, no grade. */
export const GRADE_FLOORS: readonly (readonly [Grade, number])[] = [['S', 90], ['A', 80], ['B', 65], ['C', 50]];

export function gradeFor(score: number | null): Grade | null {
  if (score === null) return null;
  return GRADE_FLOORS.find(([, floor]) => score >= floor)?.[0] ?? 'D';
}

/** Runs of the same challenge share this key; it must match what `recordAcademySession` stores as `comparison`. */
export function comparisonKey(scenario: TrainingScenario): string {
  if (!scenario.itemSetup) return JSON.stringify({ ...scenario, seed: undefined });
  const { catalog, reforgePools, ...itemSetup } = scenario.itemSetup;
  // Catalog descriptions and icons do not change scenario identity or belong in the history store.
  const rules = reforgePools || itemSetup.armories?.length || itemSetup.goldenRemoverConvertsTo ? 'items-v2' : 'items-v1';
  const poolSignature = reforgePools && hashSeed(JSON.stringify(Object.entries(reforgePools).sort(([left], [right]) => left.localeCompare(right))));
  return JSON.stringify({ ...scenario, seed: undefined, itemSetup: { ...itemSetup, rules, patch: catalog[0]?.patch, poolSignature } });
}

/** Best score among earlier runs of the same challenge under the same rules, or null for a first attempt. */
export function previousBest(
  older: readonly { score: number | null; comparison?: string; version: string }[],
  key: string,
  version: string,
): number | null {
  let best: number | null = null;
  for (const entry of older) {
    if (entry.comparison !== key || entry.version !== version || entry.score === null) continue;
    if (best === null || entry.score > best) best = entry.score;
  }
  return best;
}

/** Slowest first purchase of a target worth coaching, in ms. */
export const SLOW_FIRST_BUY_MS = 1_500;

/**
 * Score points a roll-down loses for the part of the goal left unmet (all of it at 0% completion).
 * Small on purpose: a clean roll-down that spends everything and still misses is bad luck, not bad play.
 */
export const INCOMPLETE_PENALTY = 15;
/** Score points lost for ending short of the goal with all the starting gold unspent (scaled by the share left). */
export const WASTED_GOLD_PENALTY = 30;

/**
 * Gold a round may keep without it counting as unspent: the interest line it started above, in a reroll
 * (slow roll) round only. That is the line the "interest" coaching tells the player to hold ("Shop xấu thì
 * dừng roll ở mốc lãi"), so following the advice must not cost score. Roll-down rounds (rolldown, fast 9,
 * contested, daily) are about spending the gold: no line, and no interest advice (coachingFindings).
 * Starting on or under the line (50 gold) leaves nothing to roll above it, so nothing is reserved either:
 * buying one unit and stopping is never "holding interest".
 */
export function interestReserve(state: Session): number {
  if (state.scenario.mode !== 'reroll') return 0;
  const step = (state.rules.economy ?? SET19_ECONOMY).interestStepGold;
  const line = interestFor(state.scenario.gold, state.rules) * step;
  return state.scenario.gold - line >= state.rules.refreshCost ? line : 0;
}

/**
 * Gold left unspent above the interest reserve when the round ended short of the goal, with enough for
 * another roll. Reaction rounds never spend gold on rolls.
 */
function goldLeftOnTable(state: Session, completed: boolean): number {
  if (state.scenario.mode === 'reaction' || completed) return 0;
  const spare = state.player.gold - interestReserve(state);
  return spare >= state.rules.refreshCost ? spare : 0;
}

function buildItemReport(state: Session) {
  const items = state.items;
  if (!items) return undefined;
  const board = state.player.board;
  const goals = (state.scenario.itemSetup?.equipmentTargets ?? []).map(goal => {
    const counts = [...state.player.board, ...state.player.bench].flatMap(unit => {
      if (!unit?.instanceId || unit.championId !== goal.championId || unit.stars < (goal.minStars ?? 1)) return [];
      const available = items.equipped[unit.instanceId]?.map(item => item.itemId) ?? [];
      return [goal.itemIds.filter(itemId => {
        const found = available.indexOf(itemId);
        if (found < 0) return false;
        available.splice(found, 1);
        return true;
      }).length];
    });
    return { championId: goal.championId, equipped: Math.max(0, ...counts), required: goal.itemIds.length };
  });
  const boardTargets = state.scenario.targetIds.filter(id => board.some(unit => unit?.championId === id
    && unit.stars >= state.scenario.targetStars)).length;
  const lootDelays = items.pickups.map(({ id, elapsedMs }) =>
    Math.max(0, elapsedMs - academyLootRestAt(state.scenario.itemSetup?.arenaLoot?.[id] ?? 0)));
  return {
    ...items.metrics, goals, boardTargets, targetCount: state.scenario.targetIds.length, deliberateSkips: state.metrics.deliberateSkips,
    remainingMs: Math.max(0, (state.scenario.durationMs ?? state.elapsedMs) - state.elapsedMs),
    inventory: items.inventory.map(item => item.itemId),
    unresolvedRewards: items.orbs.filter(orb => !orb.collected).length + items.armories.filter(armory => armory.status !== 'resolved').length,
    groundDropsLeft: items.orbs.filter(orb => !orb.collected).length + items.armories.filter(armory => armory.status === 'ready').length,
    medianPickupDelayMs: median(lootDelays), lastPickupAtMs: items.pickups.at(-1)?.elapsedMs ?? null,
    selectedItems: items.armories.flatMap(armory => armory.chosenItemId ? [armory.chosenItemId] : []),
  };
}

export function buildReport(state: Session) {
  const { metrics, scenario } = state;
  const pool = getPoolSnapshot(state);
  const goalCopies = copiesForStars(scenario.targetStars);
  const targets = scenario.targetIds.map(championId => {
    const entry = pool.find(value => value.championId === championId)!;
    const reactions = state.timeline.flatMap(event => (
      event.kind === 'buy' && event.target && event.championId === championId && event.reactionMs !== undefined ? [event.reactionMs] : []
    ));
    return {
      championId, goalCopies,
      ownedCopies: entry.playerCopies,
      initialAvailableCopies: state.initialAvailable[championId],
      availableCopies: entry.availableCopies,
      opponentCopies: entry.opponentCopies,
      appeared: metrics.targets[championId].appeared,
      bought: metrics.targets[championId].bought,
      missed: metrics.targets[championId].missed,
      /** Quickest purchase of this champion, and the very first one (the "did you spot it" time). */
      fastestReactionMs: reactions.length > 0 ? Math.min(...reactions) : null,
      firstBuyMs: reactions.length > 0 ? reactions[0] : null,
    };
  });
  const achieved = targets.reduce((total, target) => total + Math.min(goalCopies, target.ownedCopies), 0);
  const completion = achieved / (goalCopies * targets.length);
  const completed = targets.every(target => target.ownedCopies >= goalCopies);
  const actionable = metrics.scoredTargetsBought + metrics.targetsMissed;
  const resourceFailures = metrics.benchFullAttempts + metrics.insufficientGoldAttempts;
  const wastedGold = goldLeftOnTable(state, completed);
  const rollsForGoal = scenario.mode !== 'reaction';
  const score = actionable + metrics.wrongPurchases + resourceFailures === 0 ? null : Math.max(0, Math.round(
    100
    - 50 * metrics.targetsMissed / Math.max(1, actionable)
    - Math.min(30, 10 * metrics.wrongPurchases)
    - Math.min(20, 5 * resourceFailures)
    - (rollsForGoal ? INCOMPLETE_PENALTY * (1 - completion) : 0)
    - Math.min(WASTED_GOLD_PENALTY, WASTED_GOLD_PENALTY * wastedGold / Math.max(1, scenario.gold - interestReserve(state))),
  ));
  const reactionTimes = metrics.reactionTimesMs;
  const items = buildItemReport(state);
  return {
    ...(items && { items }),
    durationMs: state.elapsedMs,
    rolls: metrics.rolls,
    goldSpent: metrics.goldSpent,
    goldRemaining: state.player.gold,
    targetsSeen: metrics.targetsSeen,
    targetsBought: metrics.targetsBought,
    targetsMissed: metrics.targetsMissed,
    wrongPurchases: metrics.wrongPurchases,
    meanReactionMs: reactionTimes.length > 0 ? reactionTimes.reduce((sum, time) => sum + time, 0) / reactionTimes.length : null,
    medianReactionMs: median(reactionTimes),
    benchFullAttempts: metrics.benchFullAttempts,
    insufficientGoldAttempts: metrics.insufficientGoldAttempts,
    refreshesWithBuyableTarget: metrics.refreshesWithBuyableTarget,
    deliberateSkips: metrics.deliberateSkips,
    surplusTargetOffers: metrics.surplusTargetOffers,
    unavailableTargetOffers: metrics.unavailableTargetOffers,
    score,
    grade: gradeFor(score),
    /** Of the target offers that could be bought, the share that was; null when none could. */
    hitRatePct: actionable === 0 ? null : Math.round(100 * metrics.scoredTargetsBought / actionable),
    /** Round income given up: interest on the starting gold minus interest on what is left. */
    interestLost: Math.max(0, interestFor(scenario.gold, state.rules) - interestFor(state.player.gold, state.rules)),
    completionPct: Math.round(100 * completion),
    completed,
    /** Gold still unspent above the interest reserve when the round ended short of the goal (0 when the goal was met). */
    wastedGold,
    contestingOpponents: state.opponents.filter(opponent => opponent.archetype === 'contester').length,
    targets,
    timeline: state.timeline,
    finishReason: state.finishReason ?? 'manual' as const,
  };
}

type Report = ReturnType<typeof buildReport>;

export type Finding =
  | { kind: 'missed'; championId: string; count: number; weight: number }
  | { kind: 'slow'; championId: string; ms: number; weight: number }
  | { kind: 'offTarget'; count: number; gold: number; weight: number }
  | { kind: 'bench'; count: number; weight: number }
  | { kind: 'broke'; count: number; weight: number }
  | { kind: 'interest'; gold: number; belowGold: number; atMs: number; weight: number }
  | { kind: 'idle'; gold: number; weight: number };

/** The few concrete things the data says to fix, worst first. Wording lives in the UI. */
export function coachingFindings(state: Session, report: Report, limit = 3): Finding[] {
  const out: Finding[] = [];
  for (const target of report.targets) {
    if (target.missed > 0) out.push({ kind: 'missed', championId: target.championId, count: target.missed, weight: 30 + 10 * target.missed });
  }
  const slowest = report.targets.reduce<Report['targets'][number] | null>((worst, target) => (
    target.firstBuyMs !== null && target.firstBuyMs >= SLOW_FIRST_BUY_MS && (!worst || target.firstBuyMs > worst.firstBuyMs!) ? target : worst
  ), null);
  if (slowest) {
    out.push({ kind: 'slow', championId: slowest.championId, ms: slowest.firstBuyMs!, weight: 20 + Math.min(20, (slowest.firstBuyMs! - SLOW_FIRST_BUY_MS) / 100) });
  }
  if (report.wrongPurchases > 0) {
    const gold = state.timeline.reduce((sum, event) => (
      event.kind === 'buy' && !event.target && event.championId ? sum + (state.champions[event.championId]?.cost ?? 0) : sum
    ), 0);
    out.push({ kind: 'offTarget', count: report.wrongPurchases, gold, weight: 20 + 5 * report.wrongPurchases });
  }
  if (report.benchFullAttempts > 0) out.push({ kind: 'bench', count: report.benchFullAttempts, weight: 25 + 5 * report.benchFullAttempts });
  if (report.insufficientGoldAttempts > 0) out.push({ kind: 'broke', count: report.insufficientGoldAttempts, weight: 15 + 5 * report.insufficientGoldAttempts });
  if (state.scenario.mode !== 'reaction' && !report.completed) {
    // "Keep rolling, you had gold" and "stop rolling at the interest mark" contradict each other: when the
    // round ran out with gold unspent, only the first one is true advice. Both agree with the score: idle
    // gold is the gold the score counts as wasted, and the interest line is only advised where the score
    // lets the player keep it (interestReserve: reroll rounds started above the line).
    const idle = report.finishReason === 'timer' && report.wastedGold > 0;
    if (idle) out.push({ kind: 'idle', gold: report.wastedGold, weight: 28 });
    const startInterest = interestFor(state.scenario.gold, state.rules);
    const drop = state.timeline.find(event => interestFor(event.gold, state.rules) < startInterest);
    if (!idle && interestReserve(state) > 0 && drop && report.interestLost > 0) {
      const step = (state.rules.economy ?? SET19_ECONOMY).interestStepGold;
      out.push({ kind: 'interest', gold: report.interestLost, belowGold: startInterest * step, atMs: drop.t, weight: 22 });
    }
  }
  return out.sort((a, b) => b.weight - a.weight).slice(0, limit);
}
