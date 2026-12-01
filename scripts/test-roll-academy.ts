import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyAction, createSession, getOwnedCopies, getPoolSnapshot, getRemainingMs } from '../src/lib/roll-academy/engine';
import { buildReport } from '../src/lib/roll-academy/report';
import { starUpPreview } from '../src/lib/roll-academy/inventory';
import { SET19_ACADEMY_RULES, interestFor, streakGoldFor } from '../src/lib/roll-academy/rules';
import { TACTICIANS, assignTacticians } from '../src/lib/roll-academy/tacticians';
import { sellValue } from '../src/lib/roll-academy/transactions';
import { buildDailyScenario } from '../src/lib/roll-academy/scenarios';
import { academyFeedback } from '../src/components/roll-academy/academy-audio';
import type { AcademyAction, AcademyChampion, AcademyCost, AcademyRules, ScenarioDraft, Session } from '../src/lib/roll-academy/types';

const rules = SET19_ACADEMY_RULES;
const costs = [1, 2, 3, 4, 5] as const;
const roster: AcademyChampion[] = costs.flatMap(cost => Array.from({ length: 8 }, (_, index) => ({
  id: `unit-${cost}-${index}`,
  setNumber: 19,
  cost,
})));
const alpha: AcademyChampion = { id: 'alpha', setNumber: 19, cost: 1 };
const beta: AcademyChampion = { id: 'beta', setNumber: 19, cost: 1 };
const target = 'unit-4-0';
const poolEntry = (state: Session, id: string) => getPoolSnapshot(state).find(entry => entry.championId === id)!;

function fixture(draft: Partial<ScenarioDraft> = {}, config = rules, champions = [alpha]) {
  return createSession(config, champions, {
    lobby: 'free', level: 3, seed: 'practice-test', targetIds: [alpha.id], ...draft,
  });
}

function checkConservation(state: Session): void {
  for (const row of getPoolSnapshot(state)) {
    const counts = [row.playerCopies, row.opponentCopies, row.availableCopies, row.reservedCopies, row.removedCopies];
    assert.ok(counts.every(count => Number.isInteger(count) && count >= 0), row.championId);
    assert.equal(counts.reduce((left, right) => left + right, 0), row.totalCopies, row.championId);
  }
  for (const actor of [state.player, ...state.opponents]) {
    assert.ok(actor.gold >= 0, actor.id);
    assert.ok(actor.board.filter(Boolean).length <= actor.level, actor.id);
    assert.equal(actor.bench.length, state.rules.benchSlots, actor.id);
    for (const offer of actor.shop) {
      if (offer) assert.equal(state.champions[offer.championId].setNumber, state.rules.setNumber);
    }
  }
}

test('validates same-set roster, unique IDs, target membership and copies', () => {
  assert.throws(() => fixture({}, rules, [{ ...alpha, setNumber: 18 }]), /invalid for Set 19/);
  assert.throws(() => fixture({}, rules, [alpha, { ...alpha }]), /duplicated/);
  assert.throws(() => fixture({ targetIds: ['other'] }), /Unknown practice target/);
  assert.throws(() => fixture({ removedCopies: { alpha: 31 } }), /Invalid removed copies/);
  assert.throws(() => fixture({ ownedCopies: { alpha: 20 }, removedCopies: { alpha: 11 } }), /Invalid starting ownership/);
  const compatibleRules = { ...rules, setNumber: 20, patch: '20.1', version: 'test-fixture' };
  const state = fixture({}, compatibleRules, [{ ...alpha, setNumber: 20 }]);
  assert.equal(poolEntry(state, 'alpha').patch, '20.1');
  assert.equal(poolEntry(state, 'alpha').setNumber, 20);
});

test('reserves once, purchases once even for rapid duplicate clicks, and returns sold copies', () => {
  const state = fixture();
  assert.equal(state.opponents.length, 7);
  assert.equal(poolEntry(state, 'alpha').availableCopies, 25);
  assert.equal(poolEntry(state, 'alpha').reservedCopies, 5);

  const purchased = applyAction(state, { type: 'buy', slot: 0 }, 100);
  assert.equal(purchased.player.gold, state.player.gold - 1);
  assert.equal(poolEntry(purchased, 'alpha').availableCopies, 25);
  assert.equal(poolEntry(purchased, 'alpha').reservedCopies, 4);
  assert.equal(poolEntry(purchased, 'alpha').playerCopies, 1);
  assert.ok(state.player.shop[0], 'the earlier snapshot remains immutable');

  const duplicate = applyAction(purchased, { type: 'buy', slot: 0 }, 100);
  assert.deepEqual(duplicate.lastResult, { ok: false, reason: 'empty' });
  assert.equal(duplicate.player.gold, purchased.player.gold);
  const sold = applyAction(duplicate, { type: 'sell', at: { zone: 'bench', index: 0 } });
  assert.equal(sold.player.gold, state.player.gold);
  assert.equal(poolEntry(sold, 'alpha').availableCopies, 26);
  checkConservation(sold);

  const refreshed = applyAction(sold, { type: 'refresh' }, 150);
  assert.equal(poolEntry(refreshed, 'alpha').availableCopies, 25);
  assert.equal(poolEntry(refreshed, 'alpha').reservedCopies, 5);
  assert.equal(refreshed.player.gold, state.player.gold - rules.refreshCost);
  checkConservation(refreshed);
});

test('empty tiers are renormalized and exhausted stock never appears', () => {
  const state = fixture({ removedCopies: { alpha: 29 } }, rules, [alpha, { ...beta, cost: 2 }]);
  assert.equal(state.player.shop.filter(offer => offer?.championId === 'alpha').length, 1);
  assert.equal(state.player.shop.filter(Boolean).length, 5);
  checkConservation(state);

  const exhausted = fixture({ removedCopies: { alpha: 30 } }, rules, [alpha, { ...beta, cost: 5 }]);
  assert.ok(exhausted.player.shop.every(offer => offer === null), 'tier five has zero weight at level three');
  const refreshed = applyAction(exhausted, { type: 'refresh' });
  assert.ok(refreshed.player.shop.every(offer => offer === null));
  checkConservation(refreshed);
});

test('a click on an offer replaced by the timer or a same-time refresh is ignored', () => {
  const start = fixture({ mode: 'reaction', autoRefreshMs: 500, durationMs: 2000 });
  const expectedToken = start.player.shop[0]!.token;
  const buy = { type: 'buy', slot: 0, expectedToken } as const;
  const refreshed = applyAction(start, { type: 'refresh' }, 0);
  assert.equal(refreshed.player.shop[0]?.championId, start.player.shop[0]?.championId);
  assert.equal(refreshed.player.shop[0]?.shownAt, start.player.shop[0]?.shownAt);
  assert.notEqual(refreshed.player.shop[0]?.token, expectedToken);
  const staleSkip = applyAction(refreshed, { type: 'skip', slot: 0, expectedToken }, 0);
  assert.deepEqual(staleSkip.lastResult, { ok: false, reason: 'staleOffer' });
  assert.deepEqual(staleSkip.metrics, refreshed.metrics);
  assert.equal(staleSkip.player.shop[0]?.skipped, false);

  const tick = applyAction(start, { type: 'advance' }, 500);
  const staleBuy = applyAction(start, buy, 500);
  assert.deepEqual(staleBuy.lastResult, { ok: false, reason: 'staleOffer' });
  assert.deepEqual(staleBuy.metrics, tick.metrics);
  assert.deepEqual(staleBuy.player, tick.player);
  const validBuy = applyAction(tick, { ...buy, expectedToken: tick.player.shop[0]!.token }, 500);
  assert.deepEqual(validBuy.lastResult, { ok: true });
  checkConservation(validBuy);
});

test('buying three then nine copies upgrades to two then three stars', () => {
  let state = fixture({ mode: 'reroll' });
  for (let copies = 1; copies <= 9; copies++) {
    if (state.player.shop.every(offer => offer === null)) state = applyAction(state, { type: 'refresh' });
    const before = state;
    const action = { type: 'buy', slot: state.player.shop.findIndex(Boolean) } as const;
    state = applyAction(before, action, copies * 100);
    assert.equal(getOwnedCopies(state.player, 'alpha'), copies);
    checkConservation(state);
    if (copies === 3 || copies === 9) {
      assert.deepEqual(state.player.bench.filter(Boolean), [{ championId: 'alpha', stars: copies === 3 ? 2 : 3 }]);
      assert.equal(academyFeedback(before, state, action), copies === 3 ? 'star2' : 'star3');
    }
  }
  assert.equal(buildReport(state).completionPct, 100);
});

test('a stale lift cannot move or sell the replacement when the original unit combines', () => {
  const initial = fixture({ ownedCopies: { alpha: 2 } });
  const from = { zone: 'board', index: 0 } as const;
  const to = { zone: 'bench', index: 8 } as const;
  const expectedUnit = initial.player.board[0]!;
  const refreshed = applyAction(initial, { type: 'refresh' }, 25);
  assert.equal(refreshed.player.board[0], expectedUnit);
  const normalDrop = applyAction(refreshed, { type: 'move', from, to, expectedUnit }, 30);
  assert.equal(normalDrop.player.bench[8], expectedUnit);
  assert.deepEqual(getPoolSnapshot(normalDrop), getPoolSnapshot(refreshed));

  const upgraded = applyAction(refreshed, { type: 'buy', slot: 0 }, 32);
  assert.equal(upgraded.player.board[0]?.stars, 2);
  const staleMove = applyAction(upgraded, { type: 'move', from, to, expectedUnit }, 35);
  const staleSale = applyAction(staleMove, { type: 'sell', at: from, expectedUnit }, 36);
  for (const next of [staleMove, staleSale]) {
    assert.deepEqual(next.lastResult, { ok: false, reason: 'staleUnit' });
    assert.deepEqual(next.player, upgraded.player);
    assert.deepEqual(getPoolSnapshot(next), getPoolSnapshot(upgraded));
  }
  const sale = applyAction(staleSale, { type: 'sell', at: from, expectedUnit: upgraded.player.board[0]! }, 37);
  assert.equal(getOwnedCopies(sale.player, 'alpha'), 0);
  checkConservation(sale);
});

test('full bench blocks a normal buy but can merge into occupied board space', () => {
  const gamma = { ...alpha, id: 'gamma' };
  const slotRules = { ...rules, benchSlots: 1 };
  let state: Session | undefined;
  for (let index = 0; index < 100; index++) {
    const candidate = fixture({ ownedCopies: { alpha: 2, beta: 1 }, seed: `bench-${index}` }, slotRules, [alpha, beta, gamma]);
    if (new Set(candidate.player.shop.map(offer => offer?.championId)).size === 3) {
      state = candidate;
      break;
    }
  }
  assert.ok(state);
  const gammaSlot = state.player.shop.findIndex(offer => offer?.championId === 'gamma');
  const betaSlot = state.player.shop.findIndex(offer => offer?.championId === 'beta');
  const alphaSlot = state.player.shop.findIndex(offer => offer?.championId === 'alpha');
  const filled = applyAction(state, { type: 'buy', slot: gammaSlot });
  const failedMove = applyAction(filled, { type: 'move', from: { zone: 'bench', index: 0 }, to: { zone: 'board', index: 5 } });
  assert.deepEqual(failedMove.lastResult, { ok: false, reason: 'board' });
  const failedBuy = applyAction(failedMove, { type: 'buy', slot: betaSlot });
  assert.deepEqual(failedBuy.lastResult, { ok: false, reason: 'bench' });
  assert.equal(failedBuy.metrics.benchFullAttempts, 1);
  assert.equal(failedBuy.player.gold, filled.player.gold);
  const merged = applyAction(failedBuy, { type: 'buy', slot: alphaSlot });
  assert.ok(merged.lastResult.ok);
  assert.deepEqual(merged.player.board[0], { championId: 'alpha', stars: 2 });
  assert.deepEqual(merged.player.bench, filled.player.bench);
  const moved = applyAction(merged, { type: 'move', from: { zone: 'bench', index: 0 }, to: { zone: 'board', index: 3 } });
  assert.deepEqual(moved.player.board[3], { championId: 'gamma', stars: 1 });
  checkConservation(moved);
});

test('sale of upgraded higher-cost unit returns all copies and modeled refund', () => {
  const goldUnit = { ...alpha, cost: 4 as const };
  const state = fixture({ level: 8, ownedCopies: { alpha: 9 } }, rules, [goldUnit]);
  const sold = applyAction(state, { type: 'sell', at: { zone: 'board', index: 0 } });
  assert.equal(sold.player.gold - state.player.gold, 35);
  assert.equal(poolEntry(sold, 'alpha').availableCopies - poolEntry(state, 'alpha').availableCopies, 9);
  checkConservation(sold);
});

test('blocks unaffordable buys, refresh and XP without spending or changing reservations', () => {
  const start = fixture({ gold: 0 });
  const buy = applyAction(start, { type: 'buy', slot: 0 });
  const roll = applyAction(buy, { type: 'refresh' });
  const xp = applyAction(roll, { type: 'buyXp' });
  assert.deepEqual(xp.lastResult, { ok: false, reason: 'gold' });
  assert.deepEqual(xp.player, start.player);
  assert.deepEqual(xp.available, start.available);
  assert.equal(xp.metrics.insufficientGoldAttempts, 1);
  assert.equal(xp.metrics.goldSpent, 0);
  checkConservation(xp);
});

test('XP carries across thresholds, and entering maximum level rejects subsequent buys', () => {
  const start = fixture({ level: 3 });
  const first = applyAction(start, { type: 'buyXp' });
  const second = applyAction(first, { type: 'buyXp' });
  assert.equal(first.player.xp, 4);
  assert.equal(second.player.level, 4);
  assert.equal(second.player.xp, 2);
  assert.equal(second.player.gold, start.player.gold - 8);
  assert.equal(second.metrics.goldSpent, 8);
  const max = fixture({ level: 10 });
  assert.deepEqual(applyAction(max, { type: 'buyXp' }).lastResult, { ok: false, reason: 'maxLevel' });
});

test('clock is monotonic, timed rolls honor shop lock, and exact deadline rejects actions', () => {
  const start = fixture({ mode: 'reaction', autoRefreshMs: 500, durationMs: 2000 });
  const locked = applyAction(start, { type: 'toggleLock' }, 100);
  const afterTick = applyAction(locked, { type: 'advance' }, 600);
  assert.deepEqual(afterTick.player.shop, start.player.shop);
  assert.equal(afterTick.metrics.rolls, 0);
  assert.equal(getRemainingMs(afterTick), 1400);
  assert.strictEqual(applyAction(afterTick, { type: 'advance' }, 70), afterTick);

  const manual = applyAction(afterTick, { type: 'refresh' }, 700);
  assert.equal(manual.player.locked, false);
  assert.notDeepEqual(manual.player.shop, start.player.shop);
  const auto = applyAction(manual, { type: 'advance' }, 1300);
  assert.equal(auto.metrics.rolls, 2);
  assert.equal(auto.player.gold, manual.player.gold);
  const finished = applyAction(auto, { type: 'buy', slot: 0 }, 2000);
  assert.equal(finished.finishReason, 'timer');
  assert.equal(finished.status, 'finished');
  assert.deepEqual(finished.lastResult, { ok: false, reason: 'finished' });
  assert.equal(getRemainingMs(finished), 0);
  assert.strictEqual(applyAction(finished, { type: 'refresh' }, 3000), finished);
});

test('optional Reaction speed ramp uses elapsed time and reaches the same tick from different update intervals', () => {
  const start = fixture({ mode: 'reaction', autoRefreshMs: 1000, durationMs: 10000, progressive: true });
  const first = applyAction(start, { type: 'advance' }, 1000);
  assert.equal(first.nextAutoRefreshAt, 1960);
  assert.deepEqual(applyAction(first, { type: 'advance' }, 4000), applyAction(start, { type: 'advance' }, 4000));
});

test('same seed and action times yield identical replay despite timer batching and roster order', () => {
  const draft = { seed: 'repeat', mode: 'contested', lobby: 'dynamic', opponentCount: 2, targetIds: [target] } as const;
  const one = createSession(rules, roster, draft);
  const two = createSession(rules, [...roster].reverse(), draft);
  const before = JSON.stringify(one);
  const trace: [number, AcademyAction][] = [
    [100, { type: 'refresh' }], [809, { type: 'buy', slot: 2 }], [1730, { type: 'toggleLock' }],
    [6000, { type: 'refresh' }], [12600, { type: 'buyXp' }], [21000, { type: 'finish' }],
  ];
  let replayA = one;
  let replayB = two;
  for (const [time, action] of trace) {
    replayB = applyAction(replayB, { type: 'advance' }, time - 50);
    replayA = applyAction(replayA, action, time);
    replayB = applyAction(replayB, action, time);
    checkConservation(replayA);
  }
  assert.deepEqual(replayA, replayB);
  assert.equal(JSON.stringify(one), before);
});

test('configured contesting bots buy and sell against the same pool', () => {
  let observedBuy = false;
  let observedSell = false;
  for (let index = 0; index < 40 && !(observedBuy && observedSell); index++) {
    const start = createSession(rules, roster, {
      lobby: 'dynamic', seed: `bots-${index}`, opponentCount: 2, targetIds: [target],
      gold: index % 2 === 0 ? 50 : 0,
    });
    assert.equal(start.opponents.filter(opponent => opponent.archetype === 'contester').length, 2);
    const testedBot = start.opponents[0];
    const next = applyAction(start, { type: 'advance' }, 20_000);
    const playedBot = next.opponents[0];
    observedBuy ||= getOwnedCopies(playedBot, target) > getOwnedCopies(testedBot, target);
    observedSell ||= roster.some(unit => unit.id !== target && getOwnedCopies(playedBot, unit.id) < getOwnedCopies(testedBot, unit.id));
    assert.equal(playedBot.gold < testedBot.gold || index % 2 === 1 || playedBot.turnsRemaining < testedBot.turnsRemaining, true);
    checkConservation(next);
  }
  assert.ok(observedBuy, 'a contester should acquire additional finite copies');
  assert.ok(observedSell, 'a contester can sell other units to fund the plan');
});

test('daily challenge fixes seeds, targets and state for a rule and date regardless of roster order', () => {
  const day = '2026-11-30';
  const first = buildDailyScenario(rules, roster, day);
  const second = buildDailyScenario(rules, [...roster].reverse(), day);
  assert.deepEqual(first, second);
  assert.equal(first.targetIds.length, 3);
  assert.equal(first.durationMs, 45000);
  assert.notEqual(first.seed, buildDailyScenario(rules, roster, '2026-12-01').seed);
  assert.deepEqual(createSession(rules, roster, first), createSession(rules, [...roster].reverse(), second));
});

test('report separates recognition, deliberate skips, missed buys, resource limits and no target offers', () => {
  let state = fixture({ mode: 'reaction', gold: 2 });
  state = applyAction(state, { type: 'skip', slot: 0 }, 20);
  state = applyAction(state, { type: 'buy', slot: 1 }, 70);
  state = applyAction(state, { type: 'finish' }, 100);
  const measured = buildReport(state);
  assert.equal(measured.targetsSeen, 5);
  assert.equal(measured.targetsBought, 1);
  assert.equal(measured.deliberateSkips, 1);
  assert.equal(measured.targetsMissed, 1, 'only one further target was affordable');
  assert.equal(measured.unavailableTargetOffers, 2);
  assert.equal(measured.meanReactionMs, 70);
  assert.equal(measured.medianReactionMs, 70);
  assert.equal(measured.score, 75);

  const fullGoal = fixture({ targetStars: 1, ownedCopies: { alpha: 1 } });
  const completed = buildReport(applyAction(fullGoal, { type: 'finish' }));
  assert.equal(completed.surplusTargetOffers, 5);
  assert.equal(completed.targetsMissed, 0);
  assert.equal(completed.completionPct, 100);
  assert.equal(completed.score, null);
  const boughtSurplus = applyAction(fullGoal, { type: 'buy', slot: 0 });
  assert.equal(buildReport(boughtSurplus).targetsBought, 1);
  assert.equal(buildReport(boughtSurplus).score, null);

  const rng = fixture({ removedCopies: { alpha: 30 } });
  const absent = buildReport(applyAction(rng, { type: 'finish' }));
  assert.equal(absent.targets[0].appeared, 0);
  assert.equal(absent.targetsMissed, 0);
  assert.equal(absent.score, null);
});

test('manual rollover metrics and median cover different offer clocks', () => {
  const start = fixture({ mode: 'reaction', gold: 50 });
  let state = applyAction(start, { type: 'buy', slot: 0 }, 100);
  state = applyAction(state, { type: 'refresh' }, 300);
  state = applyAction(state, { type: 'buy', slot: 1 }, 900);
  state = applyAction(state, { type: 'finish' }, 1100);
  const report = buildReport(state);
  assert.equal(report.refreshesWithBuyableTarget, 1);
  assert.equal(report.rolls, 1);
  assert.equal(report.targetsBought, 2);
  assert.equal(report.meanReactionMs, 350);
  assert.equal(report.medianReactionMs, 350);
});

test('Monte Carlo observes tier and within-tier copy-weight frequencies across five pool states', t => {
  const scenarios: { label: string; draft: Partial<ScenarioDraft> }[] = [
    { label: 'full', draft: { lobby: 'free' } },
    { label: 'depleted', draft: { lobby: 'free', removedCopies: { [target]: 7 } } },
    { label: 'one contester', draft: { lobby: 'contested', opponentCount: 1 } },
    { label: 'two contesters', draft: { lobby: 'contested', opponentCount: 2 } },
    { label: 'exhausted target', draft: { lobby: 'free', removedCopies: { [target]: 10 } } },
  ];
  const samples = 8000;
  const measured = scenarios.map(({ label, draft }) => {
    let tierFour = 0;
    let targetCount = 0;
    let expectedConditionalSum = 0;
    const tierCounts = new Map<AcademyCost, number>();
    const unitCounts = new Map<string, number>();
    const unitWeights = new Map(roster.map(unit => [unit.id, { mean: 0, variance: 0 }]));
    for (let sample = 0; sample < samples; sample++) {
      const state = createSession(rules, roster, {
        seed: `monte-carlo-${sample}`, targetIds: [target], level: 8, ...draft,
      });
      const first = state.player.shop[0];
      assert.ok(first);
      const cost = state.champions[first.championId].cost;
      tierCounts.set(cost, (tierCounts.get(cost) ?? 0) + 1);
      unitCounts.set(first.championId, (unitCounts.get(first.championId) ?? 0) + 1);
      const availableTier = state.idsByCost[cost].reduce((sum, id) => sum + state.initialAvailable[id], 0);
      for (const id of state.idsByCost[cost]) {
        const probability = state.initialAvailable[id] / availableTier;
        const weights = unitWeights.get(id)!;
        weights.mean += probability;
        weights.variance += probability * (1 - probability);
      }
      if (cost === 4) {
        tierFour++;
        if (first.championId === target) targetCount++;
        expectedConditionalSum += state.initialAvailable[target] / availableTier;
      }
      if (sample % 199 === 0) checkConservation(state);
    }
    for (const cost of costs) {
      const expected = rules.oddsByLevel[8][cost - 1] / 100;
      const actual = (tierCounts.get(cost) ?? 0) / samples;
      assert.ok(Math.abs(expected - actual) < 0.025, `${label}, tier ${cost}, ${actual}, expected ${expected}`);
    }
    for (const [id, count] of unitWeights) {
      const actual = unitCounts.get(id) ?? 0;
      const tolerance = count.mean === 0 ? 0 : 5 * Math.sqrt(count.variance) + 2;
      assert.ok(Math.abs(count.mean - actual) <= tolerance, `${label}, ${id}: observed ${actual}, weighted mean ${count.mean}`);
    }
    const conditional = targetCount / tierFour;
    const expected = expectedConditionalSum / tierFour;
    assert.ok(Math.abs(conditional - expected) < 0.025, `${label} target frequency: ${conditional} vs ${expected}`);
    t.diagnostic(`${label}: ${samples} first slots, tier 4 ${(tierFour / samples * 100).toFixed(2)}%, target given tier 4 ${(conditional * 100).toFixed(2)}% (weight predicts ${(expected * 100).toFixed(2)}%)`);
    return conditional;
  });
  assert.ok(measured[0] > measured[1]);
  assert.ok(measured[0] > measured[2]);
  assert.ok(measured[2] > measured[3]);
  assert.equal(measured[4], 0);
});

test('rapid refresh plus dynamic catch-up keeps stock nonnegative and state bounded', t => {
  let state = createSession(rules, roster, {
    seed: 'stress', lobby: 'dynamic', opponentCount: 2, targetIds: [target], gold: 999, durationMs: null,
  });
  const start = performance.now();
  for (let step = 1; step <= 495; step++) {
    state = applyAction(state, { type: 'refresh' }, step * 65);
    if (step % 33 === 0) checkConservation(state);
  }
  const durationMs = performance.now() - start;
  assert.equal(state.metrics.rolls, 495);
  assert.equal(state.player.gold, 9);
  assert.equal(state.metrics.reactionTimesMs.length, 0);
  const paused = applyAction(state, { type: 'advance' }, 600_000);
  assert.ok(paused.opponents.every(opponent => opponent.nextActionAt === null));
  checkConservation(paused);
  t.diagnostic(`495 consecutive actions with timed bots in ${durationMs.toFixed(1)} ms; browser/device performance is separate`);
});

test('idle time updates reuse inventory, pool and metrics instead of keeping snapshots', () => {
  const start = fixture();
  let state = start;
  for (let index = 1; index <= 10000; index++) state = applyAction(state, { type: 'advance' }, index * 100);
  assert.equal(state.elapsedMs, 1000000);
  assert.strictEqual(state.player, start.player);
  assert.strictEqual(state.opponents, start.opponents);
  assert.strictEqual(state.available, start.available);
  assert.strictEqual(state.metrics, start.metrics);
});

test('a refresh only counts as "left a buyable target" when that target was still needed', () => {
  // Fixture shop is all alpha (the target). Skipping every offer, then refreshing: nothing was left behind
  let skipped = fixture({ gold: 50 });
  for (let slot = 0; slot < skipped.player.shop.length; slot++) skipped = applyAction(skipped, { type: 'skip', slot }, 10 + slot);
  skipped = applyAction(skipped, { type: 'refresh' }, 200);
  assert.equal(buildReport(applyAction(skipped, { type: 'finish' }, 300)).refreshesWithBuyableTarget, 0);

  // Goal already reached (1-star goal, one copy owned): refreshing past more copies is not a miss
  const atGoal = applyAction(fixture({ gold: 50, targetStars: 1, ownedCopies: { alpha: 1 } }), { type: 'refresh' }, 200);
  assert.equal(buildReport(applyAction(atGoal, { type: 'finish' }, 300)).refreshesWithBuyableTarget, 0);

  // Still needed and affordable: counted
  const needed = applyAction(fixture({ gold: 50 }), { type: 'refresh' }, 200);
  assert.equal(buildReport(applyAction(needed, { type: 'finish' }, 300)).refreshesWithBuyableTarget, 1);
});

test('interest is 1 gold per 10 saved, capped at 5, and never negative', () => {
  for (const [gold, expected] of [[0, 0], [9, 0], [10, 1], [19, 1], [20, 2], [49, 4], [50, 5], [51, 5], [999, 5], [-10, 0], [Number.NaN, 0]] as const) {
    assert.equal(interestFor(gold, rules), expected, `gold ${gold}`);
  }
  assert.equal(interestFor(80, { economy: { interestStepGold: 5, interestMax: 7, streak: [] } }), 7);
  assert.equal(interestFor(30), 3, 'falls back to the Set 19 defaults');
});

test('streak gold follows the 2-4 / 5 / 6+ tiers', () => {
  for (const [streak, expected] of [[0, 0], [1, 0], [2, 1], [4, 1], [5, 2], [6, 3], [12, 3]] as const) {
    assert.equal(streakGoldFor(streak, rules), expected, `streak ${streak}`);
  }
});

test('star-up preview counts held 1-star copies and says when a buy merges', () => {
  const none = fixture({ level: 8 });
  assert.equal(starUpPreview(none.player, 'alpha'), null);
  const one = fixture({ level: 8, ownedCopies: { alpha: 1 } });
  assert.deepEqual(starUpPreview(one.player, 'alpha'), { held: 1, completes: false, stars: 1 });
  const two = fixture({ level: 8, ownedCopies: { alpha: 2 } });
  assert.deepEqual(starUpPreview(two.player, 'alpha'), { held: 2, completes: true, stars: 2 });
  const upgraded = fixture({ level: 8, ownedCopies: { alpha: 3 } });
  assert.equal(starUpPreview(upgraded.player, 'alpha'), null, 'a 2-star alone is not 1-star progress');
  const nearThird = fixture({ level: 8, ownedCopies: { alpha: 8 } });
  assert.deepEqual(starUpPreview(nearThird.player, 'alpha'), { held: 2, completes: true, stars: 3 });
});

test('sell value preview equals the gold a sale really pays', () => {
  const gold = { ...alpha, cost: 4 as const };
  for (const owned of [1, 3, 9]) {
    const state = fixture({ level: 8, ownedCopies: { alpha: owned } }, rules, [gold]);
    const unit = state.player.board.find(Boolean)!;
    const sold = applyAction(state, { type: 'sell', at: { zone: 'board', index: state.player.board.indexOf(unit) } });
    assert.equal(sellValue(state, unit), sold.player.gold - state.player.gold);
  }
  assert.equal(sellValue({ champions: { alpha } }, { championId: 'alpha', stars: 2 }), 3, '1-cost 2-star keeps full copy value');
});

test('lobby legends: the player keeps one, bots get distinct ones, and the same seed repeats', () => {
  const first = assignTacticians('seed-a', 7);
  const again = assignTacticians('seed-a', 7);
  assert.deepEqual(first, again);
  assert.equal(first.player.id, TACTICIANS[0].id, 'default player legend is stable');
  const ids = [first.player, ...first.bots].map(item => item.id);
  assert.equal(new Set(ids).size, 8, 'no two lobby rows share a legend');
  assert.notDeepEqual(assignTacticians('seed-b', 7).bots, first.bots, 'another seed reshuffles the bots');
  const chosen = TACTICIANS[5];
  const custom = assignTacticians('seed-a', 7, chosen.id);
  assert.equal(custom.player.id, chosen.id);
  assert.ok(!custom.bots.some(bot => bot.id === chosen.id), 'the player legend is never reused by a bot');
  assert.equal(assignTacticians('seed-a', 7, 'unknown').player.id, TACTICIANS[0].id);
});
