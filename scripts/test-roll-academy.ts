import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { applyAction, createSession, getOwnedCopies, getPoolSnapshot, getRemainingMs } from '../src/lib/roll-academy/engine';
import { buildReport, coachingFindings, comparisonKey, gradeFor, INCOMPLETE_PENALTY, previousBest } from '../src/lib/roll-academy/report';
import { dailyStreak, emptyBadgeProgress, evaluateRun, isStandardRun, type RunFacts, type RunSetup } from '../src/lib/roll-academy/achievements';
import { isNewBadgeActive, navNewUntil } from '../src/lib/ui/new-badge';
import { starUpPreview } from '../src/lib/roll-academy/inventory';
import { SET19_ACADEMY_RULES, interestFor, streakGoldFor } from '../src/lib/roll-academy/rules';
import { TACTICIANS, assignTacticians } from '../src/lib/roll-academy/tacticians';
import { ARENAS, DEFAULT_ARENA_ART, DEFAULT_ARENA_ID, arenaById, isArenaId } from '../src/lib/roll-academy/arenas';
import { sellValue } from '../src/lib/roll-academy/transactions';
import { buildDailyScenario, dailyDate, dailyEndsAt } from '../src/lib/roll-academy/scenarios';
import { copiesForStars } from '../src/lib/roll-academy/inventory';
import { getAcademyRoster } from '../src/data/roll-academy';
import { academyFeedback } from '../src/components/roll-academy/academy-audio';
import { MUSIC_TRACK_IDS, isMusicTrackId, scheduleBar } from '../src/components/roll-academy/academy-music';
import {
  DEFAULT_SETTINGS, LEGACY_SETTINGS_KEY, SETTINGS_KEY, bestBeforeRun, foldAcademyRecord, parseAcademySettings, parseBadgeProgress, readAcademyBadges,
  readAcademyHistory, readAcademyRecords, readAcademySettings, recordAcademyBadges, recordAcademySession, writeAcademySettings,
} from '../src/components/roll-academy/academy-storage';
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

test('a purchase that completes a 2-star and then a 3-star is allowed with a full bench, across board and bench', () => {
  const gamma = { ...alpha, id: 'gamma' };
  const slotRules = { ...rules, benchSlots: 2 };
  let state: Session | undefined;
  for (let index = 0; index < 200 && !state; index++) {
    // 8 copies = two 2-stars and one 1-star on the board, one more 1-star on the bench
    const candidate = fixture({ ownedCopies: { alpha: 8 }, seed: `cascade-${index}`, gold: 50 }, slotRules, [alpha, gamma]);
    const ids = new Set(candidate.player.shop.map(offer => offer?.championId));
    if (ids.has('alpha') && ids.has('gamma')) state = candidate;
  }
  assert.ok(state);
  assert.deepEqual(state.player.board.slice(0, 3).map(unit => unit?.stars), [2, 2, 1]);
  assert.deepEqual(state.player.bench[0], { championId: 'alpha', stars: 1 });
  const gammaSlot = state.player.shop.findIndex(offer => offer?.championId === 'gamma');
  const alphaSlot = state.player.shop.findIndex(offer => offer?.championId === 'alpha');
  const filled = applyAction(state, { type: 'buy', slot: gammaSlot });
  assert.ok(filled.player.bench.every(Boolean), 'the bench is full');
  const merged = applyAction(filled, { type: 'buy', slot: alphaSlot });
  assert.ok(merged.lastResult.ok, 'completing a star-up needs no free bench slot');
  assert.equal(merged.player.gold, filled.player.gold - 1);
  assert.equal(getOwnedCopies(merged.player, 'alpha'), 9);
  const stars = [...merged.player.board, ...merged.player.bench].filter(unit => unit?.championId === 'alpha').map(unit => unit?.stars);
  assert.deepEqual(stars, [3], 'one 3-star and nothing left over');
  assert.deepEqual(merged.player.bench.filter(Boolean), [{ championId: 'gamma', stars: 1 }]);
  checkConservation(merged);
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
  assert.notDeepEqual(auto.player.shop, manual.player.shop, 'the timed refresh ran once unlocked');
  assert.equal(auto.metrics.rolls, 1, 'only the manual refresh counts as a roll');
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

test('random play never leaves three of a kind unmerged, gold below zero, or the board over its level cap', () => {
  // Real-game rules: three 1-star copies (bench and board alike) become a 2-star, three 2-stars a 3-star, at once on purchase
  let seed = 20261201;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const zoneAt = () => (random() < 0.5 ? 'bench' : 'board') as 'bench' | 'board';
  const slotIn = (zone: 'bench' | 'board') => ({ zone, index: Math.floor(random() * (zone === 'bench' ? 9 : 28)) });
  const modes = ['rolldown', 'reroll', 'contested', 'daily', 'reaction'] as const;
  const lobbies = ['free', 'realistic', 'contested', 'dynamic'] as const;
  let starUps = 0;
  for (let run = 0; run < 24; run++) {
    let state = createSession(rules, roster, {
      mode: modes[run % modes.length], lobby: lobbies[run % lobbies.length], level: 3 + (run % 8), gold: 300,
      seed: `merge-${run}`, targetIds: ['unit-1-0', 'unit-1-1', 'unit-2-0'], durationMs: 300_000, opponentCount: run % 3,
    });
    let clock = 0;
    for (let step = 0; step < 260 && state.status === 'active'; step++) {
      clock += Math.floor(random() * 600);
      const roll = random();
      let action: AcademyAction = { type: 'advance' };
      if (roll < 0.25) action = { type: 'refresh' };
      else if (roll < 0.55) action = { type: 'buy', slot: Math.floor(random() * 5) };
      else if (roll < 0.65) action = { type: 'sell', at: slotIn(zoneAt()) };
      else if (roll < 0.85) action = { type: 'move', from: slotIn(zoneAt()), to: slotIn(zoneAt()) };
      else if (roll < 0.92) action = { type: 'buyXp' };
      state = applyAction(state, action, clock);
      checkConservation(state);
      for (const actor of [state.player, ...state.opponents]) {
        const seen = new Map<string, number>();
        for (const unit of [...actor.board, ...actor.bench]) {
          if (!unit) continue;
          const key = `${unit.championId}#${unit.stars}`;
          seen.set(key, (seen.get(key) ?? 0) + 1);
          if (unit.stars > 1) starUps++;
        }
        for (const [key, count] of seen) assert.ok(count < 3, `${actor.id} holds ${count} x ${key} unmerged (run ${run}, step ${step})`);
      }
    }
  }
  assert.ok(starUps > 0, 'the random games exercised star-ups');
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

test('legend picks: every legend works for the player and no bot ever shares it', () => {
  for (const seed of ['seed-a', 'seed-b', 'daily:2026-11-30']) {
    for (const legend of TACTICIANS) {
      const { player, bots } = assignTacticians(seed, 7, legend.id);
      assert.equal(player.id, legend.id);
      assert.equal(new Set([player, ...bots].map(item => item.id)).size, 8, `${legend.name} / ${seed}: all eight rows differ`);
    }
  }
  // Changing your legend mid-round must not reshuffle the lobby: at most the one bot that held it is replaced
  const before = new Set(assignTacticians('seed-a', 7, TACTICIANS[0].id).bots.map(item => item.id));
  const after = new Set(assignTacticians('seed-a', 7, TACTICIANS[3].id).bots.map(item => item.id));
  assert.ok([...before].filter(id => !after.has(id)).length <= 1);
});

test('arenas: 12 official maps with unique ids, real files and a safe default', () => {
  assert.equal(ARENAS.length, 12);
  assert.equal(new Set(ARENAS.map(arena => arena.id)).size, 12);
  for (const arena of ARENAS) {
    assert.ok(existsSync(`public${arena.src}`), `${arena.id} image exists`);
    assert.equal(arenaById(arena.id)?.src, arena.src);
    assert.ok(isArenaId(arena.id));
  }
  assert.equal(DEFAULT_ARENA_ID, 'season', 'saved default ID remains valid');
  assert.equal(DEFAULT_ARENA_ART, '/art/roll-academy/basalt-foundry.webp');
  assert.ok(existsSync(`public${DEFAULT_ARENA_ART}`));
  assert.ok(isArenaId(DEFAULT_ARENA_ID));
  assert.equal(arenaById(DEFAULT_ARENA_ID), undefined, 'the original default remains separate from the 12 cosmetic maps');
  for (const bad of ['dusk', 'ember', 'glacier', '', '../x', 7, null, undefined]) assert.equal(isArenaId(bad), false);
});

/** Browser storage stand-in: a Map, or a store that throws like a blocked/private-mode one. */
function withStorage(initial: Record<string, string>, run: (store: Map<string, string>) => void, broken = false) {
  const store = new Map(Object.entries(initial));
  const stub = broken
    ? { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }
    : { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); } };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: stub, configurable: true });
  try { run(store); } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
}

test('settings defaults: nothing stored, junk stored, or storage blocked all give the defaults without throwing', () => {
  assert.deepEqual(parseAcademySettings(null, null), DEFAULT_SETTINGS);
  assert.equal(DEFAULT_SETTINGS.layout, 'training');
  assert.equal(DEFAULT_SETTINGS.arena, DEFAULT_ARENA_ID);
  assert.equal(DEFAULT_SETTINGS.sound, false, 'sound stays opt-in');
  for (const junk of ['{oops', 'null', '42', '"text"', '[]', '[1,2]', '{"shortcuts":5,"masterVolume":"loud","arena":{},"quality":9}']) {
    withStorage({ [SETTINGS_KEY]: junk, [LEGACY_SETTINGS_KEY]: junk }, () => {
      assert.deepEqual(readAcademySettings(), DEFAULT_SETTINGS, `junk ${junk}`);
    });
  }
  withStorage({}, () => {
    assert.deepEqual(readAcademySettings(), DEFAULT_SETTINGS);
    assert.doesNotThrow(() => writeAcademySettings(DEFAULT_SETTINGS));
  }, true);
});

test('settings v2: every field is validated on its own', () => {
  const good = { ...DEFAULT_SETTINGS, arena: ARENAS[3].id, tacticianId: TACTICIANS[6].id, musicTrack: 'lofi' as const,
    layout: 'immersive' as const, sound: true, music: false, showOdds: false };
  assert.deepEqual(parseAcademySettings(good), good, 'a valid record survives untouched');
  const mixed = parseAcademySettings({
    ...good, arena: 'deleted-map', tacticianId: 'nobody', musicTrack: 'metal', masterVolume: 7, sfxVolume: -3, musicVolume: Number.NaN,
    quality: 'ultra', layout: 'unknown', effects: 'yes', showSellValue: null, shortcuts: { refresh: 'KeyD', sell: 'KeyD', buyXp: 'KeyF', assign: 'KeyW' },
  });
  assert.equal(mixed.arena, DEFAULT_ARENA_ID);
  assert.equal(mixed.tacticianId, DEFAULT_SETTINGS.tacticianId);
  assert.equal(mixed.musicTrack, DEFAULT_SETTINGS.musicTrack);
  assert.equal(mixed.masterVolume, 1);
  assert.equal(mixed.sfxVolume, 0);
  assert.equal(mixed.musicVolume, DEFAULT_SETTINGS.musicVolume);
  assert.equal(mixed.quality, 'medium');
  assert.equal(mixed.layout, 'training');
  assert.equal(mixed.effects, true);
  assert.equal(mixed.showSellValue, true);
  assert.deepEqual(mixed.shortcuts, DEFAULT_SETTINGS.shortcuts, 'duplicate keys fall back as a set');
  assert.equal(mixed.sound, true, 'valid fields next to bad ones are kept');
  assert.equal(mixed.music, false);
  assert.equal(mixed.showOdds, false);
});

test('settings v1 -> v2: old choices carry over, old abstract arenas reset, music starts off', () => {
  const v1 = {
    shortcuts: { refresh: 'KeyQ', sell: 'KeyE', buyXp: 'KeyF', assign: 'KeyZ' },
    sound: true, masterVolume: 0.3, sfxVolume: 0.9, effects: false, quality: 'high', arena: 'ember',
  };
  const moved = parseAcademySettings(null, v1);
  assert.deepEqual(moved.shortcuts, v1.shortcuts);
  assert.equal(moved.sound, true);
  assert.equal(moved.masterVolume, 0.3);
  assert.equal(moved.sfxVolume, 0.9);
  assert.equal(moved.effects, false);
  assert.equal(moved.quality, 'high');
  assert.equal(moved.arena, DEFAULT_ARENA_ID, 'dusk/ember/glacier were palettes, not maps');
  assert.equal(moved.music, false, 'a returning player did not opt in to music');
  assert.equal(moved.musicTrack, DEFAULT_SETTINGS.musicTrack);
  assert.equal(moved.tacticianId, DEFAULT_SETTINGS.tacticianId);
  assert.equal(moved.showOdds && moved.showSellValue && moved.highlightTargets, true, 'new display options default on');
  // v1 only ever reserved three keys: a profile without `assign` keeps them and gets a free fourth
  const threeKeys = parseAcademySettings(null, { shortcuts: { refresh: 'KeyW', sell: 'KeyE', buyXp: 'KeyF' } });
  assert.deepEqual(threeKeys.shortcuts, { refresh: 'KeyW', sell: 'KeyE', buyXp: 'KeyF', assign: 'KeyR' });
  // a v2 record always wins over a leftover v1 one
  assert.equal(parseAcademySettings({ ...DEFAULT_SETTINGS, quality: 'low' }, v1).quality, 'low');
});

test('settings storage: read migrates v1 in place, write only touches v2 and round-trips', () => {
  const v1 = { sound: true, masterVolume: 0.2, arena: 'glacier', quality: 'low' };
  withStorage({ [LEGACY_SETTINGS_KEY]: JSON.stringify(v1) }, store => {
    const migrated = readAcademySettings();
    assert.equal(migrated.masterVolume, 0.2);
    assert.equal(migrated.arena, DEFAULT_ARENA_ID);
    assert.equal(store.has(SETTINGS_KEY), false, 'reading never writes');
    const next = { ...migrated, arena: ARENAS[0].id, tacticianId: TACTICIANS[2].id, musicTrack: 'synth' as const };
    writeAcademySettings(next);
    assert.deepEqual(JSON.parse(store.get(SETTINGS_KEY)!), next);
    assert.equal(store.get(LEGACY_SETTINGS_KEY), JSON.stringify(v1), 'the v1 record is left alone');
    assert.deepEqual(readAcademySettings(), next);
  });
});

test('switching layout and reloading preserves target highlights and other saved preferences', () => {
  for (const key of [SETTINGS_KEY, LEGACY_SETTINGS_KEY]) {
    for (const layout of ['training', 'immersive'] as const) {
      for (const highlightTargets of [false, true]) {
        const saved = { layout, highlightTargets, showOdds: false, quality: 'high', masterVolume: 0.4 };
        withStorage({ [key]: JSON.stringify(saved) }, store => {
          const loaded = readAcademySettings();
          assert.deepEqual(loaded, { ...loaded, ...saved });
          const next: typeof loaded = { ...loaded, layout: layout === 'training' ? 'immersive' : 'training' };
          writeAcademySettings(next);
          assert.deepEqual(readAcademySettings(), next);
          if (key === LEGACY_SETTINGS_KEY) assert.deepEqual(JSON.parse(store.get(key)!), saved);
        });
      }
    }
  }
});

/** Minimal AudioContext stand-in that records every scheduled note so the music generator can run in Node. */
function fakeAudio() {
  const starts: number[] = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const node = (record = false) => {
    const self: Record<string, unknown> = {
      frequency: param(), gain: param(), detune: param(), Q: param(), type: '', onended: null,
      connect: (next: unknown) => next, disconnect() {}, stop() {},
      start: (at: number) => { if (record) starts.push(at); },
    };
    return self;
  };
  const ctx = {
    createOscillator: () => node(true), createGain: () => node(), createBiquadFilter: () => node(), createBufferSource: () => node(true),
  } as unknown as BaseAudioContext;
  return { ctx, starts, noise: { duration: 1 } as unknown as AudioBuffer };
}

test('music: three original loops schedule a bounded, deterministic bar of notes', () => {
  assert.deepEqual([...MUSIC_TRACK_IDS], ['chill', 'lofi', 'synth']);
  assert.equal(isMusicTrackId('lofi'), true);
  for (const bad of ['', 'metal', 3, null]) assert.equal(isMusicTrackId(bad), false);
  const bpm = { chill: 68, lofi: 76, synth: 100 };
  for (const id of MUSIC_TRACK_IDS) {
    for (let bar = 0; bar < 8; bar++) {
      const a = fakeAudio();
      const length = scheduleBar(id, a.ctx, {} as AudioNode, a.noise, 10, bar);
      assert.ok(Math.abs(length - 240 / bpm[id]) < 1e-9, `${id} bar length`);
      assert.ok(a.starts.length > 4 && a.starts.length <= 70, `${id} bar ${bar}: ${a.starts.length} voices keeps CPU low`);
      assert.ok(a.starts.every(time => time >= 10 - 1e-9 && time < 10 + length), `${id} bar ${bar}: every note starts inside its bar`);
      const again = fakeAudio();
      scheduleBar(id, again.ctx, {} as AudioNode, again.noise, 10, bar);
      assert.deepEqual(again.starts, a.starts, `${id} bar ${bar} is deterministic`);
    }
  }
});

test('report timeline: every successful roll, buy, sale and XP buy is logged with the gold left after it', () => {
  let state = fixture({ gold: 10, level: 5 });
  assert.deepEqual(state.timeline, []);
  state = applyAction(state, { type: 'buy', slot: 0 }, 400);
  state = applyAction(state, { type: 'refresh' }, 900);
  state = applyAction(state, { type: 'buyXp' }, 1200);
  state = applyAction(state, { type: 'sell', at: { zone: 'bench', index: 0 } }, 1500);
  state = applyAction(state, { type: 'buy', slot: 99 }, 1600);
  state = applyAction(state, { type: 'advance' }, 1700);
  assert.deepEqual(state.timeline.map(event => [event.kind, event.t, event.gold]), [['buy', 400, 9], ['roll', 900, 7], ['xp', 1200, 3], ['sell', 1500, 4]]);
  assert.deepEqual([state.timeline[0].championId, state.timeline[0].target, state.timeline[0].reactionMs], ['alpha', true, 400]);
  assert.equal(state.timeline[3].championId, 'alpha');
  assert.equal(buildReport(state).timeline, state.timeline);
});

test('report: per-target misses add up, rolls log what they left behind, fastest reaction comes from target buys', () => {
  let state = fixture({ gold: 20, level: 5 });
  state = applyAction(state, { type: 'refresh' }, 300);
  state = applyAction(state, { type: 'buy', slot: 0 }, 900);
  state = applyAction(state, { type: 'buy', slot: 1 }, 1500);
  state = applyAction(state, { type: 'finish' }, 2000);
  const report = buildReport(state);
  assert.equal(report.targets[0].missed, report.targetsMissed);
  assert.ok(report.targetsMissed > 0);
  assert.equal(state.timeline[0].missed, 3, 'rolling past the opening shop leaves the three copies a 2-star needs');
  const reactions = state.timeline.flatMap(event => event.reactionMs === undefined ? [] : [event.reactionMs]);
  assert.equal(report.targets[0].fastestReactionMs, Math.min(...reactions));
  assert.equal(report.targets[0].firstBuyMs, reactions[0]);
  const rolled = applyAction(applyAction(fixture({ gold: 20, level: 5 }), { type: 'refresh' }, 300), { type: 'refresh' }, 700);
  assert.equal(rolled.timeline[1].missed, 3, 'each roll over a buyable shop logs what it left');
  assert.equal(rolled.metrics.targetsMissed, 6);
});

test('report: letter grade floors are S 90, A 80, B 65, C 50 and a missing score has no grade', () => {
  assert.equal(gradeFor(null), null);
  const expected: [number, string][] = [[100, 'S'], [90, 'S'], [89, 'A'], [80, 'A'], [79, 'B'], [65, 'B'], [64, 'C'], [50, 'C'], [49, 'D'], [0, 'D']];
  for (const [score, grade] of expected) assert.equal(gradeFor(score), grade, `score ${score}`);
});

test('report: interest given up is interest on the starting gold minus interest on what is left', () => {
  let state = fixture({ gold: 50, level: 5 });
  assert.equal(buildReport(applyAction(state, { type: 'finish' }, 100)).interestLost, 0);
  for (let roll = 1; roll <= 6; roll++) state = applyAction(state, { type: 'refresh' }, roll * 100);
  assert.equal(state.player.gold, 38);
  assert.equal(buildReport(applyAction(state, { type: 'finish' }, 900)).interestLost, 2);
});

test('report: previous best only counts earlier scored runs of the same challenge under the same rules', () => {
  const key = comparisonKey(fixture().scenario);
  const run = (score: number | null, comparison = key, version = 'v1') => ({ score, comparison, version });
  assert.equal(previousBest([], key, 'v1'), null);
  assert.equal(previousBest([run(null), run(40, 'other'), run(90, key, 'v0')], key, 'v1'), null);
  assert.equal(previousBest([run(40), run(72), run(55), run(100, 'other')], key, 'v1'), 72);
  assert.equal(comparisonKey(fixture({ seed: 'one' }).scenario), comparisonKey(fixture({ seed: 'two' }).scenario), 'the seed is not part of the challenge');
  const state = applyAction(fixture(), { type: 'finish' }, 100);
  withStorage({}, () => {
    assert.equal(recordAcademySession('run-1', state, buildReport(state))[0].comparison, comparisonKey(state.scenario), 'matches what history stores');
  });
});

test('report coaching: worst findings first, at most three, each tied to the data', () => {
  let state = fixture({ gold: 20, level: 5 });
  state = applyAction(state, { type: 'refresh' }, 300);
  state = applyAction(state, { type: 'refresh' }, 700);
  state = applyAction(state, { type: 'finish' }, 1000);
  const report = buildReport(state);
  const findings = coachingFindings(state, report);
  assert.ok(findings.length >= 1 && findings.length <= 3);
  assert.deepEqual(findings[0], { kind: 'missed', championId: 'alpha', count: report.targetsMissed, weight: 30 + 10 * report.targetsMissed });
  assert.deepEqual([...findings].sort((a, b) => b.weight - a.weight), findings);

  let clean = fixture({ gold: 20, level: 5, targetStars: 1 });
  clean = applyAction(clean, { type: 'buy', slot: 0 }, 200);
  clean = applyAction(clean, { type: 'finish' }, 300);
  assert.deepEqual(coachingFindings(clean, buildReport(clean)), [], 'a clean run has nothing to fix');

  let slow = fixture({ gold: 20, level: 5, targetStars: 1 });
  slow = applyAction(slow, { type: 'buy', slot: 0 }, 2100);
  slow = applyAction(slow, { type: 'finish' }, 2200);
  assert.deepEqual(coachingFindings(slow, buildReport(slow)).map(finding => finding.kind), ['slow']);
});

test('score: one target bought then idling is never S; a clean completed run keeps 100', () => {
  // Level 8 roster of 40 units: find a seed whose first target offer is alone in its shop, buy it, then stand still
  let idle: Session | null = null;
  for (let attempt = 0; attempt < 200 && !idle; attempt++) {
    let state = createSession(rules, roster, { lobby: 'free', level: 8, gold: 50, seed: `idle-${attempt}`, targetIds: [target], targetStars: 2, durationMs: 45_000 });
    for (let t = 100; state.player.gold >= rules.refreshCost; t += 100) {
      const slots = state.player.shop.flatMap((offer, slot) => offer?.championId === target ? [slot] : []);
      if (slots.length > 1) break;
      if (slots.length === 1) {
        state = applyAction(state, { type: 'buy', slot: slots[0] }, t);
        idle = applyAction(state, { type: 'advance' }, 45_000);
        break;
      }
      state = applyAction(state, { type: 'refresh' }, t);
    }
  }
  assert.ok(idle, 'found a run with a lone first target offer');
  const report = buildReport(idle);
  assert.equal(report.targetsMissed, 0);
  assert.equal(report.completionPct, 33);
  assert.ok(report.wastedGold >= rules.refreshCost, 'gold was left on the table');
  assert.ok(report.score !== null && report.score < 90, `score ${report.score}`);
  assert.notEqual(report.grade, 'S');

  let clean = fixture({ gold: 20, level: 5, targetStars: 1 });
  clean = applyAction(clean, { type: 'buy', slot: 0 }, 200);
  clean = applyAction(clean, { type: 'finish' }, 300);
  const done = buildReport(clean);
  assert.equal(done.completed, true);
  assert.equal(done.wastedGold, 0, 'gold left after the goal is met is not wasted');
  assert.equal(done.score, 100);
});

test('score: spending every gold without completing loses only the small completion share', () => {
  // Level 3 never offers a 4-cost: a disciplined roll-down that finds nothing is bad luck, not bad play
  let state = createSession(rules, roster, { lobby: 'free', level: 3, gold: 10, seed: 'dry', targetIds: [target, 'unit-1-0'], targetStars: 1, durationMs: 45_000 });
  for (let t = 100; state.player.gold >= rules.refreshCost; t += 100) {
    const slot = state.player.shop.findIndex(offer => offer?.championId === 'unit-1-0');
    state = slot >= 0 && getOwnedCopies(state.player, 'unit-1-0') === 0
      ? applyAction(state, { type: 'buy', slot }, t)
      : applyAction(state, { type: 'refresh' }, t);
  }
  const report = buildReport(applyAction(state, { type: 'advance' }, 45_000));
  assert.equal(report.targetsBought, 1);
  assert.equal(report.targetsMissed, 0);
  assert.equal(report.completionPct, 50);
  assert.equal(report.goldRemaining, 1, 'less than one roll left');
  assert.equal(report.wastedGold, 0);
  assert.equal(report.score, Math.round(100 - INCOMPLETE_PENALTY * 0.5));
  assert.equal(report.grade, 'S', 'S stays reachable for a clean roll-down that ran out of luck');
});

test('coaching never says "keep rolling" and "stop at the interest line" for the same run', () => {
  // Level 3: the 4-cost target never shows, so the run stays incomplete whatever happens
  const start = createSession(rules, roster, { lobby: 'free', level: 3, gold: 50, seed: 'cold', targetIds: [target], durationMs: 45_000 });
  let state = start;
  for (let roll = 1; roll <= 6; roll++) state = applyAction(state, { type: 'refresh' }, roll * 200);
  assert.ok(interestFor(state.player.gold, rules) < interestFor(50, rules), 'dropped under the interest line');

  const timedOut = applyAction(state, { type: 'advance' }, 45_000);
  const kinds = coachingFindings(timedOut, buildReport(timedOut), 7).map(finding => finding.kind);
  assert.ok(kinds.includes('idle'), 'time ran out with gold left');
  assert.ok(!kinds.includes('interest'), 'contradicts "keep rolling"');

  // A roll-down round is about spending: "hold at the interest line" is never its advice
  const stopped = applyAction(state, { type: 'finish' }, 1_500);
  const stoppedKinds = coachingFindings(stopped, buildReport(stopped), 7).map(finding => finding.kind);
  assert.ok(!stoppedKinds.includes('interest') && !stoppedKinds.includes('idle'), 'roll-down: no interest advice');

  // Reroll round started above the line: a manual stop under it gets the interest advice alone
  let reroll = createSession(rules, roster, { mode: 'reroll', lobby: 'free', level: 3, gold: 60, seed: 'cold', targetIds: [target], durationMs: 45_000 });
  for (let roll = 1; roll <= 6; roll++) reroll = applyAction(reroll, { type: 'refresh' }, roll * 200);
  assert.ok(reroll.player.gold < 50);
  const rerollStopped = applyAction(reroll, { type: 'finish' }, 1_500);
  const rerollKinds = coachingFindings(rerollStopped, buildReport(rerollStopped), 7).map(finding => finding.kind);
  assert.ok(rerollKinds.includes('interest') && !rerollKinds.includes('idle'), 'reroll: a manual stop below the line gets the interest advice alone');
});

test('following the interest advice never scores below the run the advice criticises (reroll, same completion)', () => {
  // Level 3 never offers the 4-cost, so both runs stay at 50% (the 1-cost bought, the 4-cost missing)
  const draft = { mode: 'reroll', lobby: 'free', level: 3, gold: 70, targetIds: [target, 'unit-1-0'], targetStars: 1, durationMs: 45_000 } as const;
  const play = (seed: string, holdAt: number): Session => {
    let state = createSession(rules, roster, { ...draft, seed });
    for (let t = 100; ; t += 100) {
      const slot = state.player.shop.findIndex(offer => offer?.championId === 'unit-1-0');
      if (slot >= 0 && getOwnedCopies(state.player, 'unit-1-0') === 0) { state = applyAction(state, { type: 'buy', slot }, t); continue; }
      if (state.player.gold - rules.refreshCost < holdAt) return applyAction(state, { type: 'finish' }, t);
      state = applyAction(state, { type: 'refresh' }, t);
    }
  };
  let compared = 0;
  for (let i = 0; i < 40; i++) {
    const allIn = play(`hold-${i}`, 0);
    const held = play(`hold-${i}`, 50);
    const [a, b] = [buildReport(allIn), buildReport(held)];
    if (a.completionPct !== 50 || b.completionPct !== 50) continue;
    compared++;
    assert.ok(coachingFindings(allIn, a, 7).some(finding => finding.kind === 'interest'), 'the all-in run is told to hold at 50');
    assert.equal(b.wastedGold, 0, 'gold held at the interest line is not wasted');
    assert.ok(b.score! >= a.score!, `held ${b.score} < all-in ${a.score}`);
    assert.ok(!coachingFindings(held, b, 7).some(finding => finding.kind === 'idle'), 'the held run is not told to keep rolling');
  }
  assert.ok(compared >= 5, `compared ${compared} seeds`);

  // Buying one unit and stopping at once still loses the unspent gold above the line (P2-20)
  // A first shop holding the unit, bought, then stop: no roll at all
  const buyOneAndStop = (scenario: ScenarioDraft) => {
    for (let i = 0; i < 200; i++) {
      const state = createSession(rules, roster, { ...scenario, seed: `lazy-${i}` });
      const slot = state.player.shop.findIndex(offer => offer?.championId === 'unit-1-0');
      if (slot >= 0) return buildReport(applyAction(applyAction(state, { type: 'buy', slot }, 300), { type: 'finish' }, 600));
    }
    throw new Error('no first shop with the unit');
  };
  const lazy = buyOneAndStop({ ...draft, targetIds: ['unit-1-0'], targetStars: 2 });
  assert.equal(lazy.wastedGold, 70 - 1 - 50, 'only the gold above the line is excused');
  assert.notEqual(lazy.grade, 'S');

  // A roll-down round reserves nothing: the 50-gold start has no line to hold
  const rolldown = buyOneAndStop({ lobby: 'free', level: 3, gold: 50, targetIds: ['unit-1-0'], targetStars: 2, durationMs: 45_000 });
  assert.equal(rolldown.wastedGold, 49);
  assert.notEqual(rolldown.grade, 'S');
});

/** Buys every needed target offer it can afford, otherwise rolls; one action every `stepMs` (a fast, flawless player). */
function playPerfectly(state: Session, stepMs = 300): Session {
  const goal = copiesForStars(state.scenario.targetStars);
  const needs = (id: string) => getOwnedCopies(state.player, id) < goal;
  for (let t = stepMs; state.status === 'active'; t += stepMs) {
    if (state.scenario.targetIds.every(id => !needs(id))) return applyAction(state, { type: 'finish' }, t);
    const slot = state.player.shop.findIndex(offer => offer && state.scenario.targetIds.includes(offer.championId)
      && needs(offer.championId) && state.player.gold >= state.champions[offer.championId].cost);
    if (slot >= 0) state = applyAction(state, { type: 'buy', slot }, t);
    else if (state.player.gold >= state.rules.refreshCost) state = applyAction(state, { type: 'refresh' }, t);
    else return applyAction(state, { type: 'finish' }, t);
  }
  return state;
}

test('a perfect player clears the daily challenge on at least half of the days (Set 19 roster, two years)', () => {
  const live = getAcademyRoster();
  assert.equal(live.length, 62);
  let cleared = 0;
  const days = 730;
  for (let day = 0; day < days; day++) {
    const iso = new Date(Date.UTC(2026, 11, 1) + day * 86_400_000).toISOString().slice(0, 10);
    const daily = buildDailyScenario(rules, live, iso);
    assert.equal(daily.targetIds.length, 3);
    const report = buildReport(playPerfectly(createSession(rules, live, { ...daily })));
    if (report.completed) cleared++;
  }
  // 2★ on all three (the old daily) was cleared on 0 of 730 days
  assert.ok(cleared / days >= 0.5, `cleared ${cleared}/${days}`);
  assert.ok(cleared / days <= 0.9, `still a challenge: ${cleared}/${days}`);
});

test('daily challenge turns over at midnight Vietnam time', () => {
  assert.equal(dailyDate(Date.parse('2026-12-09T16:59:59Z')), '2026-12-09');
  assert.equal(dailyDate(Date.parse('2026-12-09T17:00:00Z')), '2026-12-10', '00:00 in Vietnam');
  assert.equal(dailyDate(Date.parse('2026-12-10T06:59:00Z')), '2026-12-10', '13:59 in Vietnam, still the same day (UTC would agree)');
  assert.equal(dailyDate(Date.parse('2026-12-31T20:00:00Z')), '2027-01-01');
  assert.equal(dailyEndsAt('2026-12-10'), Date.parse('2026-12-10T17:00:00Z'));
  assert.equal(dailyDate(dailyEndsAt('2026-12-10') - 1), '2026-12-10');
  assert.equal(dailyDate(dailyEndsAt('2026-12-10')), '2026-12-11');
});

test('personal records are kept apart from the 20-run history', () => {
  let won = fixture({ gold: 20, level: 5, targetStars: 1 });
  won = applyAction(won, { type: 'buy', slot: 0 }, 200);
  won = applyAction(won, { type: 'finish' }, 300);
  const other = applyAction(fixture({ gold: 20, level: 5, targetStars: 2 }), { type: 'finish' }, 100);
  const wonKey = comparisonKey(won.scenario);
  withStorage({}, () => {
    recordAcademySession('record-run', won, buildReport(won));
    for (let run = 0; run < 25; run++) recordAcademySession(`other-${run}`, other, buildReport(other));
    assert.equal(readAcademyHistory().length, 20);
    assert.ok(!readAcademyHistory().some(entry => entry.comparison === wonKey), 'the history forgot the record run');
    assert.equal(bestBeforeRun(readAcademyRecords(), wonKey, rules.version), 100, 'the record did not');
    assert.equal(bestBeforeRun(readAcademyRecords(), wonKey, 'older-rules'), null, 'records are per rule version');
    assert.ok(readAcademyRecords().length < 5, 'one record per challenge, not per run');
  });

  // "before" lets the report of the run that set a record compare against the previous best
  const run = (score: number | null, runId: string, date = 1) => ({ comparison: 'c', version: 'v', score, runId, date });
  let records = foldAcademyRecord([], run(70, 'a'));
  assert.equal(bestBeforeRun(records, 'c', 'v', 'a'), null, 'first attempt');
  records = foldAcademyRecord(records, run(85, 'b', 2));
  assert.equal(bestBeforeRun(records, 'c', 'v', 'b'), 70);
  assert.equal(bestBeforeRun(records, 'c', 'v'), 85);
  assert.deepEqual(foldAcademyRecord(records, run(85, 'b', 2)), records, 'storing the same run twice changes nothing');
  records = foldAcademyRecord(records, run(60, 'c', 3));
  assert.equal(records[0].best, 85);
  assert.equal(records[0].date, 2, 'the date is when the best was set');
  assert.deepEqual(foldAcademyRecord(records, run(null, 'd')), records, 'unscored runs never touch records');
});

// ---- Player badges ----
const facts = (over: Partial<RunFacts> = {}): RunFacts => ({
  challenge: 'rolldown', standard: true, grade: 'B', score: 70, completed: false, targetStars: 2, targetsBought: 3,
  medianReactionMs: 900, interestLost: 2, startInterest: 5, day: '2026-12-01', ...over,
});
const NOW = 1_000;

test('badges: the first S grade unlocks once, and only the badge it earns', () => {
  const first = evaluateRun(emptyBadgeProgress(), facts({ grade: 'S', score: 92 }), NOW);
  assert.deepEqual(first.unlocked, ['firstS']);
  assert.equal(first.progress.earned.firstS, NOW);
  assert.deepEqual(evaluateRun(first.progress, facts({ grade: 'S', score: 95 }), NOW + 1).unlocked, [], 'not unlocked twice');
  assert.equal(evaluateRun(first.progress, facts({ grade: 'S', score: 95 }), NOW + 1).progress.earned.firstS, NOW, 'keeps the first date');
  assert.deepEqual(evaluateRun(emptyBadgeProgress(), facts({ grade: 'A', score: 85 }), NOW).unlocked, []);
  assert.deepEqual(evaluateRun(emptyBadgeProgress(), facts({ grade: null, score: null }), NOW).unlocked, []);
});

test('badges: a run played easier than the challenge counts for nothing', () => {
  const progress = emptyBadgeProgress();
  const easy = evaluateRun(progress, facts({ standard: false, grade: 'S', score: 100, targetsBought: 9, completed: true, interestLost: 0 }), NOW);
  assert.equal(easy.progress, progress, 'progress is untouched');
  assert.deepEqual(easy.unlocked, []);
});

test('badges: perfect needs 100 points over at least four target buys', () => {
  assert.deepEqual(evaluateRun(emptyBadgeProgress(), facts({ grade: 'S', score: 100, targetsBought: 4 }), NOW).unlocked, ['firstS', 'perfect']);
  assert.deepEqual(evaluateRun(emptyBadgeProgress(), facts({ grade: 'S', score: 100, targetsBought: 3 }), NOW).unlocked, ['firstS']);
  assert.deepEqual(evaluateRun(emptyBadgeProgress(), facts({ grade: 'S', score: 99, targetsBought: 8 }), NOW).unlocked, ['firstS']);
});

test('badges: 3 stars in Reroll needs the Reroll tile, a 3-star goal and a finished goal', () => {
  const reroll = { challenge: 'reroll', targetStars: 3, completed: true } as const;
  assert.deepEqual(evaluateRun(emptyBadgeProgress(), facts(reroll), NOW).unlocked, ['rerollStar3']);
  assert.deepEqual(evaluateRun(emptyBadgeProgress(), facts({ ...reroll, completed: false }), NOW).unlocked, []);
  assert.deepEqual(evaluateRun(emptyBadgeProgress(), facts({ ...reroll, targetStars: 2 }), NOW).unlocked, []);
  assert.deepEqual(evaluateRun(emptyBadgeProgress(), facts({ ...reroll, challenge: 'rolldown' }), NOW).unlocked, []);
});

test('badges: all five challenges need a B or better in each, remembered across runs', () => {
  let progress = emptyBadgeProgress();
  const keys = ['rolldown', 'reroll', 'fast9', 'contested', 'reaction'] as const;
  for (const key of keys.slice(0, 4)) {
    const result = evaluateRun(progress, facts({ challenge: key, grade: 'B', score: 66 }), NOW);
    assert.deepEqual(result.unlocked, []);
    progress = result.progress;
  }
  assert.deepEqual(progress.cleared, ['rolldown', 'reroll', 'fast9', 'contested']);
  const weak = evaluateRun(progress, facts({ challenge: 'reaction', grade: 'C', score: 55 }), NOW);
  assert.deepEqual(weak.unlocked, [], 'C is not a clear');
  assert.ok(!weak.progress.cleared.includes('reaction'));
  const last = evaluateRun(progress, facts({ challenge: 'reaction', grade: 'A', score: 82 }), NOW);
  assert.deepEqual(last.unlocked, ['allFive']);
  const daily = evaluateRun(emptyBadgeProgress(), facts({ challenge: 'daily', grade: 'S', score: 95 }), NOW);
  assert.deepEqual(daily.progress.cleared, [], 'the daily is not one of the five');
});

test('badges: daily streaks count consecutive UTC days, not replays or gaps', () => {
  assert.equal(dailyStreak([]), 0);
  assert.equal(dailyStreak(['2026-12-01', '2026-12-01']), 1);
  assert.equal(dailyStreak(['2026-12-01', '2026-12-03', '2026-12-04']), 2);
  assert.equal(dailyStreak(['2026-11-30', '2026-12-01', '2026-12-02']), 3, 'across a month end');
  assert.equal(dailyStreak(['bad', '2026-12-02', '2026-12-01']), 2, 'unsorted input and junk are tolerated');

  let progress = emptyBadgeProgress();
  const play = (day: string) => {
    const result = evaluateRun(progress, facts({ challenge: 'daily', day }), NOW);
    progress = result.progress;
    return result.unlocked;
  };
  assert.deepEqual(play('2026-11-30'), []);
  assert.deepEqual(play('2026-12-01'), []);
  assert.deepEqual(play('2026-12-01'), [], 'a replay the same day adds nothing');
  assert.deepEqual(play('2026-12-02'), ['daily3']);
  assert.deepEqual(play('2026-12-03'), []);
  assert.deepEqual(play('2026-12-04'), []);
  assert.deepEqual(play('2026-12-05'), []);
  assert.deepEqual(play('2026-12-06'), ['daily7']);
  assert.deepEqual(progress.dailyDays, ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  const other = evaluateRun(emptyBadgeProgress(), facts({ challenge: 'rolldown', day: '2026-12-01' }), NOW);
  assert.deepEqual(other.progress.dailyDays, [], 'only the daily counts');
});

test('badges: quick hands need a median reaction under 0.5 s over five target buys', () => {
  const swift = (over: Partial<RunFacts>) => evaluateRun(emptyBadgeProgress(), facts({ challenge: 'reaction', ...over }), NOW).unlocked;
  assert.deepEqual(swift({ medianReactionMs: 499, targetsBought: 5 }), ['swift']);
  assert.deepEqual(swift({ medianReactionMs: 500, targetsBought: 5 }), []);
  assert.deepEqual(swift({ medianReactionMs: 300, targetsBought: 4 }), [], 'one lucky buy is not a median');
  assert.deepEqual(swift({ medianReactionMs: null, targetsBought: 6 }), []);
});

test('badges: full interest needs every target and no interest lost, in a mode with interest', () => {
  const kept = (over: Partial<RunFacts>) => evaluateRun(emptyBadgeProgress(), facts({ challenge: 'reroll', targetStars: 3, completed: true, interestLost: 0, ...over }), NOW).unlocked;
  assert.ok(kept({}).includes('keepInterest'));
  assert.ok(!kept({ interestLost: 1 }).includes('keepInterest'));
  assert.ok(!kept({ completed: false }).includes('keepInterest'));
  assert.ok(!kept({ startInterest: 0 }).includes('keepInterest'), 'nothing to lose is not a skill');
  assert.ok(!kept({ challenge: 'reaction' }).includes('keepInterest'), 'the reaction drill has no interest');
});

test('badges: a run only counts at the challenge setup or harder', () => {
  const preset: RunSetup = { level: 8, gold: 50, seconds: 45, difficulty: 'standard', stars: 2, targets: 2, owned: 0 };
  assert.ok(isStandardRun(preset, preset));
  assert.ok(isStandardRun(preset, { ...preset, gold: 40, seconds: 30, difficulty: 'hard', stars: 3, targets: 3 }), 'harder is fine');
  assert.ok(!isStandardRun(preset, { ...preset, level: 9 }), 'another level changes the odds');
  assert.ok(!isStandardRun(preset, { ...preset, gold: 60 }));
  assert.ok(!isStandardRun(preset, { ...preset, difficulty: 'easy' }));
  assert.ok(!isStandardRun(preset, { ...preset, stars: 1 }));
  assert.ok(!isStandardRun(preset, { ...preset, targets: 1 }));
  assert.ok(!isStandardRun(preset, { ...preset, owned: 3 }), 'a head start is easier');
  assert.ok(!isStandardRun(preset, { ...preset, seconds: 60 }));
  assert.ok(!isStandardRun(preset, { ...preset, seconds: 0 }), 'no limit is easier than 45 s');
  assert.ok(isStandardRun({ ...preset, seconds: 0 }, { ...preset, seconds: 30 }), 'any limit is at least as hard as none');
});

test('badges: progress survives a reload, and junk or blocked storage means nothing earned', () => {
  assert.deepEqual(parseBadgeProgress(null), emptyBadgeProgress());
  for (const junk of ['{oops', 'null', '42', '[]', '{"earned":5,"dailyDays":"x","cleared":7}']) {
    withStorage({ 'metatft:roll-academy:badges:v1': junk }, () => assert.deepEqual(readAcademyBadges(), emptyBadgeProgress(), `junk ${junk}`));
  }
  const mixed = parseBadgeProgress({
    earned: { firstS: 123, daily3: 'yesterday', nope: 5, swift: Number.NaN },
    dailyDays: ['2026-12-02', 'soon', '2026-12-01', '2026-12-02', 7],
    cleared: ['fast9', 'daily', 'rolldown', 'fast9'],
  });
  assert.deepEqual(mixed, { earned: { firstS: 123 }, dailyDays: ['2026-12-01', '2026-12-02'], cleared: ['rolldown', 'fast9'] });

  withStorage({}, (store) => {
    const result = recordAcademyBadges(facts({ grade: 'S', score: 93 }), NOW);
    assert.deepEqual(result.unlocked, ['firstS']);
    assert.deepEqual(readAcademyBadges().earned, { firstS: NOW });
    assert.equal(recordAcademyBadges(facts({ grade: 'S', score: 93 }), NOW + 5).unlocked.length, 0);
    const before = store.get('metatft:roll-academy:badges:v1');
    recordAcademyBadges(facts({ standard: false, grade: 'S' }), NOW + 9);
    assert.equal(store.get('metatft:roll-academy:badges:v1'), before, 'a run that does not count writes nothing');
  });
  withStorage({}, () => {
    assert.deepEqual(recordAcademyBadges(facts({ grade: 'S', score: 93 }), NOW).unlocked, ['firstS'], 'blocked storage still reports the unlock');
    assert.deepEqual(readAcademyBadges(), emptyBadgeProgress());
  }, true);
});

test('the New badge hides itself after its last day', () => {
  assert.ok(isNewBadgeActive('2026-12-31', Date.parse('2026-12-01T00:00:00Z')));
  assert.ok(isNewBadgeActive('2026-12-31', Date.parse('2026-12-31T23:59:59Z')));
  assert.ok(!isNewBadgeActive('2026-12-31', Date.parse('2027-01-01T00:00:00Z')));
  assert.ok(!isNewBadgeActive('2026-12-31', Date.parse('2027-06-01T12:00:00Z')));
  assert.equal(navNewUntil('2026-12-01'), '2026-12-15'); // 14 days, across a year end too
  assert.equal(navNewUntil('2026-12-28'), '2027-01-11');
});
