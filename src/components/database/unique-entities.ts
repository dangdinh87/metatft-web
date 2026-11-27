import { tftData } from '../../data/gameData';
import { onActiveSetChange } from '../../data/set-registry';

/**
 * CommunityDragon lists many augments and wisps two or three times: the current `TFT_*` id, a
 * legacy set id (`TFT9_*`, `TFT6_*`) reused this set, and `DA_*` match aliases. They share the
 * same name, rarity and text, so the database shows one row per name + rarity.
 */
type Listable = { apiName: string; name: string; nameEn?: string; tierLevel?: number };

/** Lower is preferred: plain TFT_ ids first, then legacy set ids, then DA_ match aliases. */
function idRank(apiName: string): number {
  if (apiName.startsWith('DA_')) return 2;
  if (/^TFT\d+_/.test(apiName)) return 1;
  return 0;
}

export function uniqueByName<T extends Listable>(list: readonly T[]): T[] {
  const best = new Map<string, T>();
  for (const entry of list) {
    const key = `${(entry.nameEn || entry.name).trim().toLowerCase()}|${entry.tierLevel ?? ''}`;
    const current = best.get(key);
    if (!current || idRank(entry.apiName) < idRank(current.apiName)) best.set(key, entry);
  }
  const keep = new Set(best.values());
  // Keep the dataset's original order
  return list.filter((entry) => keep.has(entry));
}

// Live bindings, rebuilt when the active set switches in place
export let UNIQUE_AUGMENTS = uniqueByName(tftData.augments);
export let UNIQUE_WISPS = uniqueByName(tftData.wisps ?? []);
onActiveSetChange(() => {
  UNIQUE_AUGMENTS = uniqueByName(tftData.augments);
  UNIQUE_WISPS = uniqueByName(tftData.wisps ?? []);
});
