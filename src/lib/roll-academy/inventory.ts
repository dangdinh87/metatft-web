import type { AcademyStars, Actor, UnitLocation } from './types';

export function copiesForStars(stars: AcademyStars): number {
  return 3 ** (stars - 1);
}

export function getOwnedCopies(actor: Actor, championId: string): number {
  let copies = 0;
  for (const line of [actor.board, actor.bench]) {
    for (const unit of line) {
      if (unit?.championId === championId) copies += copiesForStars(unit.stars);
    }
  }
  return copies;
}

export function sortLocation(left: UnitLocation, right: UnitLocation): number {
  if (left.zone === right.zone) return left.index - right.index;
  return left.zone === 'board' ? -1 : 1;
}

function matchingLocations(actor: Actor, championId: string, stars: AcademyStars): UnitLocation[] {
  const found: UnitLocation[] = [];
  for (const zone of ['board', 'bench'] as const) {
    for (let index = 0; index < actor[zone].length; index++) {
      const unit = actor[zone][index];
      if (unit?.championId === championId && unit.stars === stars) found.push({ zone, index });
    }
  }
  return found;
}

export interface PurchasePlacement {
  to: UnitLocation;
  removed: UnitLocation[];
  stars: AcademyStars;
}

export function planPurchase(actor: Actor, championId: string): PurchasePlacement | null {
  const singles = matchingLocations(actor, championId, 1);
  if (singles.length >= 2) {
    const pairs = matchingLocations(actor, championId, 2);
    const removed = pairs.length >= 2 ? [...singles.slice(0, 2), ...pairs.slice(0, 2)] : singles.slice(0, 2);
    removed.sort(sortLocation);
    return { to: removed[0], removed, stars: pairs.length >= 2 ? 3 : 2 };
  }

  const index = actor.bench.indexOf(null);
  return index < 0 ? null : { to: { zone: 'bench', index }, removed: [], stars: 1 };
}

export function placePurchase(actor: Actor, championId: string, placement: PurchasePlacement, instanceId?: string): void {
  for (const { zone, index } of placement.removed) actor[zone][index] = null;
  actor[placement.to.zone][placement.to.index] = { championId, stars: placement.stars, ...(instanceId ? { instanceId } : {}) };
}

export interface StarUpPreview {
  /** 1★ copies already held, before this purchase. */
  held: number;
  /** True when buying one more 1★ copy merges into a 2★ (or 3★) unit. */
  completes: boolean;
  /** Star level of the unit the purchase produces (1 when it only joins the bench). */
  stars: AcademyStars;
}

/** What buying a 1★ copy of `championId` does for star-ups, or null when no 1★ copy is held. */
export function starUpPreview(actor: Actor, championId: string): StarUpPreview | null {
  const held = matchingLocations(actor, championId, 1).length;
  if (held === 0) return null;
  const plan = planPurchase(actor, championId);
  return { held, completes: held >= 2, stars: plan?.stars ?? 1 };
}
