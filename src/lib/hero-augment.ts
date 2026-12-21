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
import type { Augment, BoardUnit, MetaComp } from '../types/tft';
import { boardMainTrait, HERO_BRANCH_SEPARATOR, heroCompIdOf, traitKeyOf } from './hero-comp-id';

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
  // Not Steadfast Heart (NightHarvester): a durability item. 21/12/2026, 14.4k VN2 boards: 12 "hero" boards reached two
  // damage items only through it, all tank builds (Annie with two Steadfast Hearts and a Gargoyle Stoneplate)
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

/**
 * The Hero Augment comp a board belongs to (`live-hero-<unit>`, with its branch when traits are given), or null. Same read as compHeroAugment, on one
 * board: the hero unit at 2★ or more holding two damage items. A 1★ hero is a placeholder carrying items for
 * someone else. Used when a match is stored (cluster id) and when stored boards are read back for a rebuild, so
 * boards from before this rule are counted in the right comp too.
 */
export function heroBoardClusterId(
  units: ReadonlyArray<Pick<BoardUnit, 'champId' | 'items'> & { stars?: number; isSummon?: boolean }>,
  /** The board's traits: the id then names its branch, `<base>--<main trait>` (hero-comp-id.ts) */
  traits?: ReadonlyArray<{ apiName: string; style: number; numUnits: number }>
): string | null {
  const hero = compHeroAugment(units.filter((u) => !u.isSummon && (u.stars ?? 1) >= 2));
  if (!hero) return null;
  const base = heroCompIdOf(hero.champId);
  const main = traits ? boardMainTrait(traits) : '';
  return main ? `${base}${HERO_BRANCH_SEPARATOR}${traitKeyOf(main)}` : base;
}

/**
 * Rough share of the comp's boards played with the Hero Augment, 0–1, or null without item data: the hero unit's
 * damage items over the comp's analysed boards, halved (the augment build holds about two of them). A comp groups
 * boards by lineup, so the same units without the augment (the hero built as a tank) land in it too (owner 16/12/2026,
 * "research đúng ko": "Hát Chính Renekton" is ~43% augment boards — 45% counted board by board the day before).
 */
export function heroAugmentShare(
  comp: Pick<MetaComp, 'itemDeltas' | 'analysedBoards'>,
  champId: string
): { share: number; boards: number } | null {
  const boards = comp.analysedBoards ?? 0;
  if (boards <= 0 || !comp.itemDeltas?.length) return null;
  let held = 0;
  for (const d of comp.itemDeltas) {
    if (!isDamageItem(d.itemId)) continue;
    held += d.holders?.find((h) => h.champId === champId)?.games ?? 0;
  }
  if (held === 0) return null;
  return { share: Math.min(1, held / (2 * boards)), boards };
}
