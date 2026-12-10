import { SHOP_ODDS_BY_LEVEL, shopTier } from '../tft-shop';
import type { EmblemLevel, EmblemRequest, EmblemUnit } from './types';

export function emblemUnitAvailability(unit: EmblemUnit, request: EmblemRequest, level: EmblemLevel) {
  if (unit.slots > level) return 'board-space';
  if ((unit.requiredLevel ?? 0) > level) return 'minimum-level';
  if (request.excludedUnitIds?.includes(unit.id)) return 'excluded';
  if (unit.unlockCondition && !request.unlockedUnitIds?.includes(unit.id)) return 'locked';
  if (!request.ownedUnitIds?.includes(unit.id) && !(SHOP_ODDS_BY_LEVEL[level]?.[shopTier(unit.cost) - 1] > 0)) return 'shop';
  return undefined;
}

export function eligibleUnit(unit: EmblemUnit, request: EmblemRequest, level: EmblemLevel): boolean {
  return emblemUnitAvailability(unit, request, level) === undefined;
}
