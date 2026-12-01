import { nextRandomState } from './seed';
import type { AcademyCost, Actor, Session, ShopOffer } from './types';

export const ACADEMY_COSTS = [1, 2, 3, 4, 5] as const;

export function nextActorRandom(actor: Actor): number {
  actor.randomState = nextRandomState(actor.randomState);
  return actor.randomState / 0x100000000;
}

function eligibleTierTotals(state: Session): Record<AcademyCost, number> {
  const totals = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const cost of ACADEMY_COSTS) {
    for (const championId of state.idsByCost[cost]) totals[cost] += state.available[championId];
  }
  return totals;
}

function chooseTier(actor: Actor, state: Session, totals: Readonly<Record<AcademyCost, number>>): AcademyCost | null {
  const odds = state.rules.oddsByLevel[actor.level];
  let weight = 0;
  for (const cost of ACADEMY_COSTS) {
    if (totals[cost] > 0) weight += odds[cost - 1];
  }
  if (weight <= 0) return null;

  let remaining = nextActorRandom(actor) * weight;
  for (const cost of ACADEMY_COSTS) {
    if (totals[cost] === 0) continue;
    remaining -= odds[cost - 1];
    if (remaining < 0) return cost;
  }
  return null;
}

function reserveOffer(
  actor: Actor,
  state: Session,
  totals: Record<AcademyCost, number>,
): ShopOffer | null {
  const cost = chooseTier(actor, state, totals);
  if (cost === null) return null;

  let remaining = nextActorRandom(actor) * totals[cost];
  for (const championId of state.idsByCost[cost]) {
    remaining -= state.available[championId];
    if (remaining >= 0) continue;
    state.available[championId]--;
    totals[cost]--;
    return { championId, token: actor.shopVersion, shownAt: state.elapsedMs, skipped: false };
  }
  return null;
}

export function replaceShop(actor: Actor, state: Session): void {
  for (const item of actor.shop) {
    if (item) state.available[item.championId]++;
  }
  const totals = eligibleTierTotals(state);
  actor.shopVersion++;
  for (let index = 0; index < actor.shop.length; index++) actor.shop[index] = reserveOffer(actor, state, totals);
  actor.locked = false;
}
