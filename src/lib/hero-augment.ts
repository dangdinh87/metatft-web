/**
 * Which Hero Augment ("Lõi Anh Hùng") a comp is built on, read off its lineup.
 *
 * Riot's match data has no augments (every stored board has an empty list), so a comp cannot be split by the augment
 * players took. What the boards do show is the item build: a Hero Augment turns its unit (a tank in its base kit:
 * Olaf, Renekton, Sett, Lillia, Kennen, Annie, Elise) into a damage dealer, and players then build damage items on it.
 * A hero unit holding two or more damage items (Thief's Gloves aside: it hands out random items) is played off the
 * augment.
 *
 * Checked 16/12/2026 against MetaTFT's public clusters (their desktop app reads augments; used for checking only):
 * our "Hát Chính Renekton" (Renekton 3★ with Infinity Edge, Sterak, Hand of Justice) is their "Renekton Hero Augment +
 * Frontman" cluster. The Hát Chính trait only adds HP, so the damage build comes from the augment.
 */
import { augmentById } from '../data/gameData';
import type { Augment, BoardUnit } from '../types/tft';

/** Item ids without the `TFT_Item_` / `DA_` prefix and the `Radiant` suffix: damage items (AP, AD, crit, attack speed) */
const DAMAGE_ITEMS = new Set([
  'JeweledGauntlet',
  'RabadonsDeathcap',
  'ArchangelsStaff',
  'GuinsoosRageblade',
  'SpearOfShojin',
  'BlueBuff',
  'Morellonomicon',
  'HextechGunblade',
  'StatikkShiv',
  'UnstableConcoction',
  'Leviathan',
  'InfinityEdge',
  'MadredsBloodrazor',
  'Deathblade',
  'Bloodthirster',
  'LastWhisper',
  'RunaansHurricane',
  'PowerGauntlet',
  'GuardianAngel',
  'RapidFireCannon',
  'TitansResolve',
  'NightHarvester',
]);

const itemKey = (id: string) => id.replace(/^(TFT_Item_|DA_)/, '').replace(/Radiant$/, '');

export function isDamageItem(id: string): boolean {
  return DAMAGE_ITEMS.has(itemKey(id));
}

export interface CompHeroAugment {
  champId: string;
  augment: Augment;
  /** The damage items the unit holds in the lineup (why the augment is read off the board) */
  damageItems: string[];
}

/** The Hero Augment behind the lineup, or null. One per comp: the hero unit with the most damage items. */
export function compHeroAugment(units: ReadonlyArray<Pick<BoardUnit, 'champId' | 'items'>>): CompHeroAugment | null {
  let best: CompHeroAugment | null = null;
  for (const u of units) {
    const augment = augmentById?.get(`${u.champId}_HeroAugment`);
    if (!augment) continue;
    const items = u.items ?? [];
    if (items.some((id) => itemKey(id) === 'ThiefsGloves')) continue;
    const damageItems = items.filter(isDamageItem);
    if (damageItems.length < 2) continue;
    if (!best || damageItems.length > best.damageItems.length) best = { champId: u.champId, augment, damageItems };
  }
  return best;
}
