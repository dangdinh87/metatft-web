/**
 * Who wears an item on a comp's analysed boards ("Chảo → Ấn Đồ Tể · Lucian" on the "Đồ đang có" chip).
 * bisDeltas keeps only each unit's 4 most common full builds, so emblems and other rare items barely show
 * there (5 of 210 Ấn Đồ Tể boards on VN2 Cổ Điển Jhin, 11/12/2026): count every unit carrying the item.
 */
import type { ItemHolder } from '../../types/tft';

/** A holder needs at least this share of the item's boards (and HOLDER_MIN_GAMES): below that it is noise
 * (VN2 08/12 Pentakill Ahri: Garen and Mel on 4 of 24 Ấn Đồ Tể boards each, Garen not even in the lineup). */
export const HOLDER_MIN_SHARE = 0.25;
export const HOLDER_MIN_GAMES = 5;
export const HOLDER_MAX = 2;

/**
 * Units wearing `itemId`, most boards first. `unitBoards` maps a unit to its item → placements map (one
 * placement per board the unit carried the item on), as the meta engine collects it.
 */
export function itemHolders(
  unitBoards: ReadonlyMap<string, { singleItemsMap: ReadonlyMap<string, readonly number[]> }>,
  itemId: string,
  itemGames: number
): ItemHolder[] {
  const floor = Math.max(HOLDER_MIN_GAMES, itemGames * HOLDER_MIN_SHARE);
  return [...unitBoards]
    .map(([champId, rec]) => ({ champId, games: rec.singleItemsMap.get(itemId)?.length ?? 0 }))
    .filter((h) => h.games >= floor)
    .sort((a, b) => b.games - a.games || a.champId.localeCompare(b.champId))
    .slice(0, HOLDER_MAX);
}
