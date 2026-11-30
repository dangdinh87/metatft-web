import { copiesForStars, getOwnedCopies } from './inventory';
import { hashSeed } from './seed';
import { ACADEMY_COSTS, nextActorRandom, replaceShop } from './shop';
import { buyOffer, countBoard, moveUnit, sellUnit } from './transactions';
import type { AcademyArchetype, AcademyCost, AcademyRules, AcademyStars, Actor, Session } from './types';

const archetypes: readonly AcademyArchetype[] = ['reroll1', 'reroll2', 'reroll3', 'fast8', 'fast9', 'flex', 'flex'];
const targetCosts: Readonly<Record<AcademyArchetype, AcademyCost>> = {
  reroll1: 1, reroll2: 2, reroll3: 3, fast8: 4, fast9: 5, flex: 3, contester: 4,
};
const turnCounts = { easy: 8, standard: 15, hard: 24 };
const turnDelay = { easy: 5400, standard: 3500, hard: 2400 };

export function createActor(rules: AcademyRules, id: string, level: number, gold: number, seed: string): Actor {
  return {
    id, level, gold, xp: 0,
    shopVersion: 0,
    shop: Array.from({ length: rules.shopSlots }, () => null),
    bench: Array.from({ length: rules.benchSlots }, () => null),
    board: Array.from({ length: rules.boardSlots }, () => null),
    locked: false,
    targetIds: [],
    nextActionAt: null,
    turnsRemaining: 0,
    randomState: hashSeed(`${seed}:${id}`),
  };
}

export function placeStartingCopies(state: Session, actor: Actor, championId: string, copies: number): void {
  if (state.available[championId] < copies) throw new RangeError('Starting ownership exceeds champion availability');
  const boardEmpty = actor.board.slice(0, actor.level).filter(unit => unit === null).length;
  const benchEmpty = actor.bench.filter(unit => unit === null).length;
  const copiesAsUnits = Math.floor(copies / 9) + Math.floor((copies % 9) / 3) + (copies % 3);
  if (copiesAsUnits > boardEmpty + benchEmpty) throw new RangeError('Starting ownership exceeds inventory capacity');

  for (const stars of [3, 2, 1] as const) {
    const value = copiesForStars(stars);
    while (copies >= value) {
      const nextBoard = actor.board.indexOf(null);
      const onBoard = nextBoard >= 0 && nextBoard < actor.level;
      const zone = onBoard ? 'board' : 'bench';
      const index = onBoard ? nextBoard : actor.bench.indexOf(null);
      actor[zone][index] = { championId, stars };
      state.available[championId] -= value;
      copies -= value;
    }
  }
}

function chooseFrom(actor: Actor, choices: readonly string[]): string | undefined {
  if (choices.length === 0) return undefined;
  return choices[Math.floor(nextActorRandom(actor) * choices.length)];
}

function chooseTarget(actor: Actor, state: Session, preferredCost: AcademyCost): string | undefined {
  const odds = state.rules.oddsByLevel[actor.level];
  const costOrder = [...ACADEMY_COSTS].sort((a, b) => Math.abs(a - preferredCost) - Math.abs(b - preferredCost));
  for (const cost of costOrder) {
    if (odds[cost - 1] === 0) continue;
    const target = chooseFrom(actor, state.idsByCost[cost]);
    if (target) return target;
  }
  return undefined;
}

function populateBoard(state: Session, actor: Actor, contested: boolean): void {
  const { scenario } = state;
  if (scenario.lobby === 'free' && !contested) return;

  const difficultyCopies = { easy: 1, standard: 2, hard: 4 }[scenario.difficulty];
  for (const championId of actor.targetIds.slice(0, 3)) {
    const desired = contested ? difficultyCopies : 1;
    placeStartingCopies(state, actor, championId, Math.min(desired, state.available[championId]));
  }

  const odds = state.rules.oddsByLevel[actor.level];
  const candidates = Object.keys(state.champions).filter(id => odds[state.champions[id].cost - 1] > 0);
  for (let count = countBoard(actor); count < actor.level - 1; count++) {
    const championId = chooseFrom(actor, candidates.filter(id => state.available[id] > 0 && getOwnedCopies(actor, id) === 0));
    if (!championId) break;
    placeStartingCopies(state, actor, championId, 1);
  }
}

export function createOpponents(state: Session): Actor[] {
  const { rules, scenario } = state;
  const active = scenario.lobby === 'dynamic' || scenario.lobby === 'contested'
    || (scenario.lobby === 'custom' && scenario.opponentCount > 0);
  return archetypes.map((archetype, index) => {
    const contests = index < scenario.opponentCount;
    const role = contests ? 'contester' : archetype;
    const levelOffset = role === 'fast9' ? 1 : role.startsWith('reroll') ? -1 : 0;
    const level = Math.min(rules.maxLevel, Math.max(rules.minLevel, scenario.level + levelOffset));
    const gold = scenario.lobby === 'free' ? 0 : Math.max(0, Math.round(scenario.gold * 0.6) + (index - 3) * 2);
    const actor = createActor(rules, `bot-${index + 1}`, level, gold, scenario.seed);
    actor.archetype = role;
    const personalTarget = chooseTarget(actor, state, targetCosts[role]);
    actor.targetIds = contests ? scenario.targetIds.slice(0, 3) : personalTarget ? [personalTarget] : [];
    populateBoard(state, actor, contests);
    if (scenario.lobby !== 'free') replaceShop(actor, state);
    if (active) {
      actor.turnsRemaining = turnCounts[scenario.difficulty];
      actor.nextActionAt = 1300 + index * 250 + Math.floor(nextActorRandom(actor) * 2600);
    }
    return actor;
  });
}

function buyTargets(state: Session, actor: Actor): boolean {
  let bought = false;
  for (let index = 0; index < actor.shop.length; index++) {
    const offer = actor.shop[index];
    if (!offer || !actor.targetIds.includes(offer.championId) ||
      getOwnedCopies(actor, offer.championId) >= goalCopies(state, actor, offer.championId)) continue;
    bought = buyOffer(state, actor, index).ok || bought;
  }
  return bought;
}

function goalCopies(state: Session, actor: Actor, championId: string): number {
  const rerolling = actor.archetype?.startsWith('reroll')
    || (actor.archetype === 'contester' && state.champions[championId].cost <= 3);
  const stars: AcademyStars = rerolling ? 3 : 2;
  return copiesForStars(stars);
}

function fieldBench(actor: Actor): void {
  let space = actor.level - countBoard(actor);
  for (let index = 0; index < actor.bench.length && space > 0; index++) {
    if (!actor.bench[index]) continue;
    if (moveUnit(actor, { zone: 'bench', index }, { zone: 'board', index: actor.board.indexOf(null) }).ok) space--;
  }
}

export function playOpponentTurn(state: Session, actor: Actor): void {
  const { refreshCost } = state.rules;
  const wanted = actor.targetIds.some(id => getOwnedCopies(actor, id) < goalCopies(state, actor, id));
  if (wanted && (actor.gold < refreshCost + 2 || actor.bench.every(Boolean))) {
    for (const zone of ['bench', 'board'] as const) {
      const seller = actor[zone].findIndex(unit => unit !== null && !actor.targetIds.includes(unit.championId));
      if (seller >= 0 && sellUnit(state, actor, { zone, index: seller }).ok) break;
    }
  }

  if (wanted && !buyTargets(state, actor) && actor.gold >= refreshCost) {
    actor.gold -= refreshCost;
    replaceShop(actor, state);
    buyTargets(state, actor);
  }
  fieldBench(actor);

  actor.turnsRemaining--;
  actor.nextActionAt = wanted && actor.turnsRemaining > 0
    ? state.elapsedMs + turnDelay[state.scenario.difficulty] + Math.floor(nextActorRandom(actor) * 1650)
    : null;
}
