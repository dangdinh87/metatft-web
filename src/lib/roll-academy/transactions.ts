import { copiesForStars, placePurchase, planPurchase } from './inventory';
import { planAcademyItemPurchase, planAcademyItemSale } from './item-system';
import type { AcademyRules, ActionResult, Actor, AcademyUnit, Session, UnitLocation } from './types';

function validLocation(actor: Actor, location: UnitLocation): boolean {
  const line = actor[location.zone];
  return Array.isArray(line) && Number.isInteger(location.index) && location.index >= 0 && location.index < line.length;
}

export function buyOffer(state: Session, actor: Actor, index: number): ActionResult {
  const offer = actor.shop[index];
  if (!offer) return { ok: false, reason: 'empty' };
  const cost = state.champions[offer.championId].cost;
  if (actor.gold < cost) return { ok: false, reason: 'gold' };
  const placement = planPurchase(actor, offer.championId);
  if (!placement) return { ok: false, reason: 'bench' };
  const itemPlan = state.items && actor === state.player ? planAcademyItemPurchase(state, state.items, offer.championId, placement) : undefined;
  if (itemPlan && !itemPlan.ok) return itemPlan;

  actor.gold -= cost;
  actor.shop[index] = null;
  placePurchase(actor, offer.championId, placement, itemPlan?.instanceId);
  if (itemPlan) state.items = itemPlan.items;
  return { ok: true };
}

/** Gold a sale returns: every copy at full cost, minus 1 once a 2+ cost unit is starred up. */
export function sellValue(state: Pick<Session, 'champions'>, unit: AcademyUnit): number {
  const cost = state.champions[unit.championId].cost;
  return copiesForStars(unit.stars) * cost - (cost > 1 && unit.stars > 1 ? 1 : 0);
}

export function sellUnit(state: Session, actor: Actor, at: UnitLocation): ActionResult {
  if (!validLocation(actor, at)) return { ok: false, reason: 'invalid' };
  const unit = actor[at.zone][at.index];
  if (!unit) return { ok: false, reason: 'empty' };
  const itemPlan = state.items && actor === state.player && unit.instanceId ? planAcademyItemSale(state.items, unit.instanceId) : undefined;
  if (itemPlan && !itemPlan.ok) return itemPlan;

  actor[at.zone][at.index] = null;
  state.available[unit.championId] += copiesForStars(unit.stars);
  actor.gold += sellValue(state, unit);
  if (itemPlan) state.items = itemPlan.items;
  return { ok: true };
}

export function canMoveUnit(actor: Actor, from: UnitLocation, to: UnitLocation): ActionResult {
  if (!validLocation(actor, from) || !validLocation(actor, to)) return { ok: false, reason: 'invalid' };
  if (!actor[from.zone][from.index]) return { ok: false, reason: 'empty' };
  const destination = actor[to.zone][to.index];
  if (from.zone === 'bench' && to.zone === 'board' && !destination && countBoard(actor) >= actor.level) {
    return { ok: false, reason: 'board' };
  }
  return { ok: true };
}

export function moveUnit(actor: Actor, from: UnitLocation, to: UnitLocation): ActionResult {
  const result = canMoveUnit(actor, from, to);
  if (!result.ok) return result;
  const source = actor[from.zone][from.index];
  actor[from.zone][from.index] = actor[to.zone][to.index];
  actor[to.zone][to.index] = source;
  return result;
}

export function countBoard(actor: Actor): number {
  return actor.board.reduce((count, unit) => count + (unit ? 1 : 0), 0);
}

export function buyXp(rules: AcademyRules, actor: Actor): ActionResult {
  if (actor.level >= rules.maxLevel) return { ok: false, reason: 'maxLevel' };
  if (actor.gold < rules.xpCost) return { ok: false, reason: 'gold' };
  actor.gold -= rules.xpCost;
  actor.xp += rules.xpPerPurchase;
  while (actor.level < rules.maxLevel) {
    const threshold = rules.xpToNextLevel[actor.level]!;
    if (actor.xp < threshold) break;
    actor.xp -= threshold;
    actor.level++;
  }
  if (actor.level === rules.maxLevel) actor.xp = 0;
  return { ok: true };
}
