/**
 * A radiant item is its base item with bigger numbers, and players put it on the same unit: on 32k VN2 boards
 * (26/12/2026) the unit wearing the radiant was the comp's usual holder of the base item 73 times out of 76. Radiants
 * themselves sit on 1–5% of a comp's boards, too few to pick comps by, so "which comps want it" is read off the base.
 */
import { englishName } from '../data/english-text';
import { tftData } from '../data/gameData';

let basesOf: typeof tftData | null = null;
let bases = new Map<string, string>();

/** Radiant id → the craftable item it upgrades, for the active set (rebuilt when the set is switched) */
export function radiantBases(): ReadonlyMap<string, string> {
  if (basesOf === tftData) return bases;
  // "Hand Of Justice" / "Radiant Hand of Justice": the game's own names differ in case
  const nameKey = (name = '') => name.toLowerCase().replace(/^radiant\s+/, '');
  const craftable = new Map(tftData.items.filter((i) => i.category === 'craftable').map((i) => [nameKey(englishName(i)), i.apiName]));
  bases = new Map();
  for (const item of tftData.items) {
    if (item.category !== 'radiant') continue;
    const base = craftable.get(nameKey(englishName(item)));
    if (base) bases.set(item.apiName, base);
  }
  basesOf = tftData;
  return bases;
}

/** The craftable item a radiant upgrades; undefined for anything else (and for the Radiant Lucky Item Chest) */
export const radiantBaseId = (itemId: string): string | undefined => radiantBases().get(itemId);
