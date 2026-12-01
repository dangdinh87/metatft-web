import { getPoolSnapshot } from './engine';
import { copiesForStars } from './inventory';
import type { Session } from './types';

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const upperCenter = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[upperCenter] : (sorted[upperCenter - 1] + sorted[upperCenter]) / 2;
}

export function buildReport(state: Session) {
  const { metrics, scenario } = state;
  const pool = getPoolSnapshot(state);
  const goalCopies = copiesForStars(scenario.targetStars);
  const targets = scenario.targetIds.map(championId => {
    const entry = pool.find(value => value.championId === championId)!;
    return {
      championId, goalCopies,
      ownedCopies: entry.playerCopies,
      initialAvailableCopies: state.initialAvailable[championId],
      availableCopies: entry.availableCopies,
      opponentCopies: entry.opponentCopies,
      appeared: metrics.targets[championId].appeared,
      bought: metrics.targets[championId].bought,
    };
  });
  const achieved = targets.reduce((total, target) => total + Math.min(goalCopies, target.ownedCopies), 0);
  const actionable = metrics.scoredTargetsBought + metrics.targetsMissed;
  const resourceFailures = metrics.benchFullAttempts + metrics.insufficientGoldAttempts;
  const score = actionable + metrics.wrongPurchases + resourceFailures === 0 ? null : Math.max(0, Math.round(
    100
    - 50 * metrics.targetsMissed / Math.max(1, actionable)
    - Math.min(30, 10 * metrics.wrongPurchases)
    - Math.min(20, 5 * resourceFailures),
  ));
  const reactionTimes = metrics.reactionTimesMs;
  return {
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
    completionPct: Math.round(100 * achieved / (goalCopies * targets.length)),
    contestingOpponents: state.opponents.filter(opponent => opponent.archetype === 'contester').length,
    targets,
    finishReason: state.finishReason ?? 'manual' as const,
  };
}
