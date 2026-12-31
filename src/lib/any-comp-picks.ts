/**
 * What every comp can use the same: augments that give random rewards or flat stats (augment-fit.ts) and the items that
 * make the team one bigger. No board says anything about them, so a search answers with the tier list itself.
 */
import { tftData } from '../data/gameData';
import { suitsAnyComp } from './augment-fit';

/** Items that raise the team size are not held to fight with: no champion table can exist for them */
export const TEAM_SIZE_ITEMS = new Set(['TFT_Item_TacticiansRing', 'TFT_Item_ForceOfNature', 'TFT_Item_TacticiansScepter']);

/** Search keys ("augment:…", "item:…") any comp answers */
export const ANY_COMP_KEYS: readonly string[] = [
  ...tftData.augments.filter((a) => suitsAnyComp(a.apiName)).map((a) => `augment:${a.apiName}`),
  ...tftData.items.filter((i) => TEAM_SIZE_ITEMS.has(i.apiName)).map((i) => `item:${i.apiName}`),
];
const ANY = new Set(ANY_COMP_KEYS);

export const suitsEveryComp = (key: string): boolean => ANY.has(key);
