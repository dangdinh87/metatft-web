import { itemById, resolveCanonicalItemId } from '../data/gameData';
import type { Champion } from '../types/tft';

/**
 * Tactician's Crown/Cape/Shield add a unit or a slot: players drop them on whichever unit is free, so they are never
 * an item "for" a champion (Gnar's 1.3% of boards made Tactician's Crown his #2 "core" item, 14/12/2026).
 */
export const UTILITY_ITEM_IDS: ReadonlySet<string> = new Set([
  'TFT_Item_ForceOfNature',
  'TFT_Item_TacticiansRing',
  'TFT_Item_TacticiansScepter',
]);

/**
 * The game's own item suggestion for a champion: Riot's list for its role (Attack Fighter, Magic Tank…), in the
 * client's order, as the role card in game shows it. Set data carries it in `recommendedItems`
 * (scripts/sync-riot-role-items.mjs). Kept free of heavy imports: the champion tooltip renders it everywhere.
 */
export function gameItemSuggestions(champ: Champion, limit = 8): string[] {
  const ids = (champ.recommendedItems ?? []).map(resolveCanonicalItemId).filter((id) => itemById.has(id));
  return [...new Set(ids)].slice(0, limit);
}
