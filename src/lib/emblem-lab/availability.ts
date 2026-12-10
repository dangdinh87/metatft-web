import { SHOP_ODDS_BY_LEVEL } from '../tft-shop';
import type { EmblemLevel, EmblemRequest, EmblemUnit } from './types';

export function emblemUnitAvailability(unit: EmblemUnit, request: EmblemRequest, level: EmblemLevel) {
  if (unit.slots > level) return 'board-space';
  if ((unit.requiredLevel ?? 0) > level) return 'minimum-level';
  if (request.excludedUnitIds?.includes(unit.id)) return 'excluded';
  if (unit.unlockCondition && !request.unlockedUnitIds?.includes(unit.id)) return 'locked';
  // Set 19's unlocked 7-gold units have the Legendary shop tier. Do not assume a quest roll or an outside reward.
  const shopTier = unit.cost === 7 && unit.unlockCondition ? 5 : unit.cost;
  if (!request.ownedUnitIds?.includes(unit.id) && !(SHOP_ODDS_BY_LEVEL[level]?.[shopTier - 1] > 0)) return 'shop';
  return undefined;
}

export function eligibleUnit(unit: EmblemUnit, request: EmblemRequest, level: EmblemLevel): boolean {
  return emblemUnitAvailability(unit, request, level) === undefined;
}
