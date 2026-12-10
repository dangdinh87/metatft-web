import { copiesForStars, getOwnedCopies, planPurchase } from './inventory';
import { applyAcademyItemAction, createAcademyItems, placeAcademyItemStarters, planAcademyItemPurchase } from './item-system';
import { createActor, createOpponents, placeStartingCopies, playOpponentTurn } from './opponents';
import { buildScenario } from './scenarios';
import { ACADEMY_COSTS, replaceShop } from './shop';
import { actionSubject, timelineEvent } from './timeline';
import { buyOffer, buyXp, moveUnit, sellUnit } from './transactions';
import type {
  AcademyAction, AcademyChampion, AcademyCost, AcademyRules, ActionResult, Actor,
  PoolEntry, ScenarioDraft, Session, SessionMetrics,
} from './types';

export { getOwnedCopies } from './inventory';

const OK: ActionResult = { ok: true };

function validateRules(rules: AcademyRules): void {
  const positiveIntegers = [
    rules.setNumber, rules.minLevel, rules.maxLevel, rules.shopSlots, rules.benchSlots,
    rules.boardSlots, rules.refreshCost, rules.xpCost, rules.xpPerPurchase,
  ];
  if (!rules.version || !rules.patch || positiveIntegers.some(value => !Number.isInteger(value) || value < 1)
    || rules.minLevel > rules.maxLevel || rules.maxLevel > rules.boardSlots) {
    throw new RangeError('Invalid practice rules');
  }
  const { economy } = rules;
  if (economy && (!Number.isInteger(economy.interestStepGold) || economy.interestStepGold < 1
    || !Number.isInteger(economy.interestMax) || economy.interestMax < 0
    || economy.streak.some(tier => !Number.isInteger(tier.minStreak) || tier.minStreak < 1 || !Number.isInteger(tier.gold) || tier.gold < 0))) {
    throw new RangeError('Invalid round income');
  }
  for (const cost of ACADEMY_COSTS) {
    if (!Number.isInteger(rules.poolByCost[cost]) || rules.poolByCost[cost] < 1) {
      throw new RangeError('Invalid number of champion copies');
    }
  }
  for (let level = rules.minLevel; level <= rules.maxLevel; level++) {
    const odds = rules.oddsByLevel[level];
    if (odds?.length !== 5 || odds.some(value => !Number.isFinite(value) || value < 0)
      || Math.abs(odds.reduce((total, value) => total + value, 0) - 100) > 1e-6) {
      throw new RangeError(`Invalid shop odds at level ${level}`);
    }
    const xp = rules.xpToNextLevel[level];
    if (level < rules.maxLevel && (xp === undefined || !Number.isInteger(xp) || xp < 1)) {
      throw new RangeError(`Invalid XP threshold at level ${level}`);
    }
  }
}

function createMetrics(targetIds: readonly string[]): SessionMetrics {
  return {
    rolls: 0, goldSpent: 0, targetsSeen: 0, targetsBought: 0, scoredTargetsBought: 0, targetsMissed: 0, wrongPurchases: 0,
    benchFullAttempts: 0, insufficientGoldAttempts: 0, refreshesWithBuyableTarget: 0,
    deliberateSkips: 0, surplusTargetOffers: 0, unavailableTargetOffers: 0, reactionTimesMs: [],
    targets: Object.fromEntries(targetIds.map(id => [id, { appeared: 0, bought: 0, missed: 0 }])),
  };
}

export function createSession(rules: AcademyRules, roster: readonly AcademyChampion[], draft: ScenarioDraft): Session {
  validateRules(rules);
  const scenario = buildScenario(rules, draft);
  const idsByCost: Record<AcademyCost, string[]> = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  const rosterById = new Map<string, AcademyChampion>();
  for (const champion of roster) {
    if (champion.setNumber !== rules.setNumber || !champion.id || !ACADEMY_COSTS.includes(champion.cost)
      || rosterById.has(champion.id)) {
      throw new RangeError(`Champion is duplicated or invalid for Set ${rules.setNumber}: ${champion.id}`);
    }
    rosterById.set(champion.id, champion);
    idsByCost[champion.cost].push(champion.id);
  }
  for (const cost of ACADEMY_COSTS) idsByCost[cost].sort();

  const ids = Array.from(rosterById.keys()).sort();
  const champions = Object.fromEntries(ids.map(id => [id, rosterById.get(id)!]));
  const available = Object.fromEntries(ids.map(id => [id, rules.poolByCost[champions[id].cost]]));
  const state: Session = {
    rules, champions, idsByCost, available, scenario,
    initialAvailable: {},
    player: createActor(rules, 'player', scenario.level, scenario.gold, scenario.seed),
    opponents: [],
    elapsedMs: 0,
    nextAutoRefreshAt: scenario.autoRefreshMs ?? null,
    status: 'active',
    lastResult: OK,
    metrics: createMetrics(scenario.targetIds),
    timeline: [],
  };

  for (const id of scenario.targetIds) {
    if (!Object.prototype.hasOwnProperty.call(champions, id)) throw new RangeError(`Unknown practice target: ${id}`);
  }
  for (const [id, copies] of Object.entries(scenario.removedCopies).sort()) {
    if (!Object.prototype.hasOwnProperty.call(available, id) || !Number.isInteger(copies) || copies < 0 || copies > available[id]) {
      throw new RangeError(`Invalid removed copies: ${id}`);
    }
    available[id] -= copies;
  }
  if (scenario.itemSetup) placeAcademyItemStarters(state);
  for (const [id, copies] of Object.entries(scenario.ownedCopies).sort()) {
    if (!Object.prototype.hasOwnProperty.call(available, id) || !Number.isInteger(copies) || copies < 0 || copies > available[id]) {
      throw new RangeError(`Invalid starting ownership: ${id}`);
    }
    placeStartingCopies(state, state.player, id, copies);
  }
  const items = createAcademyItems(state);
  if (items) state.items = items;

  state.opponents = createOpponents(state);
  state.initialAvailable = { ...available };
  replacePlayerShop(state);
  return state;
}

function targetCounter(state: Session, id: string) {
  return Object.prototype.hasOwnProperty.call(state.metrics.targets, id) ? state.metrics.targets[id] : undefined;
}

function replacePlayerShop(state: Session): void {
  replaceShop(state.player, state);
  for (const offer of state.player.shop) {
    const target = offer && targetCounter(state, offer.championId);
    if (!target) continue;
    target.appeared++;
    state.metrics.targetsSeen++;
  }
}

function accountForDepartingOffers(state: Session, isManualRefresh: boolean): void {
  const candidates = state.player.shop.filter(offer => offer && targetCounter(state, offer.championId));
  if (candidates.length === 0) return;
  // Only offers the player still needed count: skipped offers and units already at the star goal
  // are not "a buyable target left behind"
  const refreshGoal = copiesForStars(state.scenario.targetStars);
  if (isManualRefresh && candidates.some(offer => {
    if (!offer || offer.skipped || state.player.gold < state.champions[offer.championId].cost
      || (state.scenario.mode !== 'reaction' && getOwnedCopies(state.player, offer.championId) >= refreshGoal)) return false;
    const placement = planPurchase(state.player, offer.championId);
    return placement !== null && (!state.items || planAcademyItemPurchase(state, state.items, offer.championId, placement).ok);
  })) {
    state.metrics.refreshesWithBuyableTarget++;
  }
  const hypothetical = cloneActor(state.player);
  const hypotheticalState = { ...state, player: hypothetical };
  const goal = copiesForStars(state.scenario.targetStars);
  for (let slot = 0; slot < state.player.shop.length; slot++) {
    const offer = state.player.shop[slot];
    const counter = offer && targetCounter(state, offer.championId);
    if (!offer || !counter) continue;
    if (offer.skipped) state.metrics.deliberateSkips++;
    else if (state.scenario.mode !== 'reaction' && getOwnedCopies(hypothetical, offer.championId) >= goal) {
      state.metrics.surplusTargetOffers++;
    } else if (buyOffer(hypotheticalState, hypothetical, slot).ok) {
      state.metrics.targetsMissed++;
      counter.missed++;
    } else state.metrics.unavailableTargetOffers++;
  }
}

function refreshPlayerShop(state: Session, paid: boolean): ActionResult {
  const price = paid ? state.rules.refreshCost : 0;
  if (state.player.gold < price) return { ok: false, reason: 'gold' };
  accountForDepartingOffers(state, paid);
  state.player.gold -= price;
  state.metrics.goldSpent += price;
  // "Rolls" are the player's own refreshes; a Reaction round's timed shop turnover is not a roll
  if (paid) state.metrics.rolls++;
  replacePlayerShop(state);
  return OK;
}

function buyPlayerOffer(state: Session, index: number): ActionResult {
  const offer = state.player.shop[index];
  const counter = offer && targetCounter(state, offer.championId);
  const countsForScore = offer && counter && (state.scenario.mode === 'reaction'
    || getOwnedCopies(state.player, offer.championId) < copiesForStars(state.scenario.targetStars));
  const result = buyOffer(state, state.player, index);
  if (!result.ok || !offer) return result;

  state.metrics.goldSpent += state.champions[offer.championId].cost;
  if (counter) {
    counter.bought++;
    state.metrics.targetsBought++;
    if (countsForScore) state.metrics.scoredTargetsBought++;
    state.metrics.reactionTimesMs.push(state.elapsedMs - offer.shownAt);
  } else state.metrics.wrongPurchases++;
  return OK;
}

function complete(state: Session, reason: 'manual' | 'timer'): void {
  accountForDepartingOffers(state, false);
  state.status = 'finished';
  state.finishReason = reason;
}

function applyPlayerAction(state: Session, action: AcademyAction): ActionResult {
  if ((action.type === 'buy' || action.type === 'skip') && action.expectedToken !== undefined
    && state.player.shop[action.slot]?.token !== action.expectedToken) {
    return { ok: false, reason: 'staleOffer' };
  }
  if ((action.type === 'move' || action.type === 'sell') && action.expectedUnit) {
    const { zone, index } = action.type === 'move' ? action.from : action.at;
    if (state.player[zone]?.[index] !== action.expectedUnit) return { ok: false, reason: 'staleUnit' };
  }

  switch (action.type) {
    case 'advance':
      return OK;
    case 'refresh':
      return refreshPlayerShop(state, true);
    case 'buy':
      return buyPlayerOffer(state, action.slot);
    case 'sell':
      return sellUnit(state, state.player, action.at);
    case 'move':
      return moveUnit(state.player, action.from, action.to);
    case 'equipItem':
    case 'useItem':
    case 'combineItems':
    case 'collectLoot':
    case 'openArmory':
    case 'chooseArmoryItem':
      return applyAcademyItemAction(state, action);
    case 'toggleLock':
      state.player.locked = !state.player.locked;
      return OK;
    case 'buyXp': {
      const result = buyXp(state.rules, state.player);
      if (result.ok) state.metrics.goldSpent += state.rules.xpCost;
      return result;
    }
    case 'skip': {
      const offer = state.player.shop[action.slot];
      if (!offer) return { ok: false, reason: 'empty' };
      state.player.shop[action.slot] = { ...offer, skipped: !offer.skipped };
      return OK;
    }
    case 'finish':
      complete(state, 'manual');
      return OK;
  }
}

function cloneActor(actor: Actor): Actor {
  return { ...actor, board: [...actor.board], bench: [...actor.bench], shop: [...actor.shop] };
}

function nextScheduledTime(state: Session): number {
  let time = state.nextAutoRefreshAt ?? Infinity;
  for (const opponent of state.opponents) time = Math.min(time, opponent.nextActionAt ?? Infinity);
  return time;
}

function runScheduledTurns(state: Session, untilMs: number): void {
  const deadline = state.scenario.durationMs ?? Infinity;
  for (let time = nextScheduledTime(state); time <= untilMs && time < deadline; time = nextScheduledTime(state)) {
    state.elapsedMs = time;
    for (const opponent of state.opponents) {
      if (opponent.nextActionAt === time) playOpponentTurn(state, opponent);
    }
    if (state.nextAutoRefreshAt === time) {
      const interval = state.scenario.autoRefreshMs!;
      const nextInterval = state.scenario.progressive
        ? Math.max(400, Math.round(interval * (1 - 0.4 * time / deadline)))
        : interval;
      state.nextAutoRefreshAt = time + nextInterval;
      if (!state.player.locked) refreshPlayerShop(state, false);
    }
  }
  state.elapsedMs = Math.min(untilMs, deadline);
  if (untilMs >= deadline) complete(state, 'timer');
}

/** Pure transition; elapsed milliseconds are injected by the client or replay driver. */
export function applyAction(state: Session, action: AcademyAction, elapsedMs = state.elapsedMs): Session {
  if (state.status === 'finished') return state;
  const time = Number.isFinite(elapsedMs) ? Math.max(state.elapsedMs, Math.floor(elapsedMs)) : state.elapsedMs;
  const scheduled = nextScheduledTime(state);
  const deadline = state.scenario.durationMs ?? Infinity;
  if (action.type === 'advance' && time < scheduled && time < deadline) {
    return time === state.elapsedMs ? state : { ...state, elapsedMs: time };
  }

  const next: Session = {
    ...state,
    available: { ...state.available },
    player: cloneActor(state.player),
    opponents: time >= scheduled
      ? state.opponents.map(opponent => opponent.nextActionAt !== null && opponent.nextActionAt <= time ? cloneActor(opponent) : opponent)
      : state.opponents,
    metrics: {
      ...state.metrics,
      reactionTimesMs: [...state.metrics.reactionTimesMs],
      targets: Object.fromEntries(Object.entries(state.metrics.targets).map(([id, value]) => [id, { ...value }])),
    },
  };
  runScheduledTurns(next, time);
  if (action.type === 'advance') return next;
  const before = { subject: actionSubject(next, action), bought: next.metrics.targetsBought, missed: next.metrics.targetsMissed, gold: next.player.gold };
  const result = next.status === 'finished' ? { ok: false, reason: 'finished' } as const : applyPlayerAction(next, action);
  if (!result.ok) {
    if (result.reason === 'bench') next.metrics.benchFullAttempts++;
    if (result.reason === 'gold' && action.type === 'buy') next.metrics.insufficientGoldAttempts++;
    if (next.items && next.status === 'active') {
      const metrics = next.items.metrics;
      const resourceRefusal = result.reason === 'gold' || result.reason === 'bench' || result.reason === 'board' || result.reason === 'itemCapacity';
      next.items = { ...next.items, metrics: {
        ...metrics,
        invalidActions: metrics.invalidActions + 1,
        invalidEquips: metrics.invalidEquips + (action.type === 'equipItem' ? 1 : 0),
        resourceRefusals: metrics.resourceRefusals + (resourceRefusal ? 1 : 0),
      } };
    }
  } else if (next.items && action.type === 'move' && (action.from.zone !== action.to.zone || action.from.index !== action.to.index)) {
    const metrics = next.items.metrics;
    next.items = { ...next.items, metrics: { ...metrics, unitMoves: metrics.unitMoves + 1 } };
  }
  next.lastResult = result;
  const event = result.ok ? timelineEvent(next, action, before) : null;
  if (event) next.timeline = [...next.timeline, event];
  return next;
}

export function getRemainingMs(state: Session): number | null {
  return state.scenario.durationMs === null ? null : Math.max(0, state.scenario.durationMs - state.elapsedMs);
}

function summarizeInventory(actors: readonly Actor[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const actor of actors) {
    for (const unit of [...actor.board, ...actor.bench]) {
      if (unit) counts.set(unit.championId, (counts.get(unit.championId) ?? 0) + copiesForStars(unit.stars));
    }
  }
  return counts;
}

export function getPoolSnapshot(state: Session): PoolEntry[] {
  const player = summarizeInventory([state.player]);
  const opponents = summarizeInventory(state.opponents);
  const reserved = new Map<string, number>();
  for (const actor of [state.player, ...state.opponents]) {
    for (const offer of actor.shop) {
      if (offer) reserved.set(offer.championId, (reserved.get(offer.championId) ?? 0) + 1);
    }
  }
  return Object.values(state.champions).map(champion => ({
    championId: champion.id,
    setNumber: state.rules.setNumber,
    patch: state.rules.patch,
    cost: champion.cost,
    totalCopies: state.rules.poolByCost[champion.cost],
    availableCopies: state.available[champion.id],
    playerCopies: player.get(champion.id) ?? 0,
    opponentCopies: opponents.get(champion.id) ?? 0,
    reservedCopies: reserved.get(champion.id) ?? 0,
    removedCopies: Object.prototype.hasOwnProperty.call(state.scenario.removedCopies, champion.id) ? state.scenario.removedCopies[champion.id] : 0,
  }));
}
