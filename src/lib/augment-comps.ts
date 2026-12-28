/**
 * Augment → comps, kept by hand (src/data/augment-comps-set19.json): Riot's match data carries no augments, so no
 * number can say which comp an augment suits. Each pick names a comp and one reason that can be checked on its
 * board. getClusteredMetaComps adds the picks to the comps' `bestAugments`, so the augment page, the comp search,
 * the comp page, the server render and Choncc all read one list.
 */
import picks from '../data/augment-comps-set19.json';
import type { MetaComp } from '../types/tft';

export type AugmentPickReason =
  | 'builds' | 'stars' | 'copies' | 'level8' | 'roll8' | 'fourCosts' | 'threeCosts' | 'front' | 'frontRows' | 'back'
  | 'alone' | 'attack' | 'long' | 'needItems' | 'holds' | 'fits'
  // Read off the board by src/lib/augment-fit.ts only
  | 'rolls' | 'levels' | 'fiveCosts' | 'unlocks' | 'firstRow' | 'magic' | 'marksmen' | 'fighters' | 'withEmblem' | 'withArtifact'
  | 'traits' | 'bronze' | 'oneTrait';

export interface AugmentPick {
  comp: string;
  why: AugmentPickReason;
  units: string[];
  items?: string[];
  /** builds: the component every item is made from (or one of these) */
  from?: string | string[];
  /** front: who gets the time to hit */
  carry?: string;
  /** levels: the level; traits, bronze, oneTrait: how many */
  n?: number;
  /** oneTrait */
  trait?: string;
}

type CompIds = Pick<MetaComp, 'id' | 'mergedIds'>;
const LISTED = picks as Record<string, AugmentPick[]>;

/** Same effect in another amount (I / II / +): the listed version's comps and reasons hold for these too */
const SAME_AS: Record<string, string> = {
  DA_StaffSmith1: 'DA_Staffsmith',
  DA_SwordSmith1: 'DA_Swordsmith',
  'DA_AllThatShimmers+': 'DA_AllThatShimmers',
  DA_GlassCannon_Silver: 'DA_GlassCannon_Gold',
  DA_HeroicGrabBag: 'DA_HeroicGrabBagPlusPlus',
  DA_HeroicGrabBagPlus: 'DA_HeroicGrabBagPlusPlus',
};

export const augmentPicks: Readonly<Record<string, AugmentPick[]>> = {
  ...LISTED,
  ...Object.fromEntries(Object.entries(SAME_AS).map(([id, of]) => [id, LISTED[of]])),
};

const names = (comp: CompIds, id: string) => comp.id === id || Boolean(comp.mergedIds?.includes(id));

/** The comp's augments with the hand-kept picks added (its own first, no repeats) */
export function withAugmentPicks(comp: CompIds & Partial<Pick<MetaComp, 'bestAugments'>>): string[] {
  const own = comp.bestAugments ?? [];
  const added = Object.keys(augmentPicks).filter((aug) => !own.includes(aug) && augmentPicks[aug].some((p) => names(comp, p.comp)));
  return [...own, ...added];
}

/** One line per augment family: on a comp's own page the I / + versions would only repeat the listed one */
export const withoutRepeatedVersions = (ids: readonly string[]): string[] =>
  ids.filter((id) => !SAME_AS[id] || !ids.includes(SAME_AS[id]));

/**
 * The reason the comp suits the augment, only while its board still bears it out: boards and items follow the
 * ranked games, so a named unit may leave or change items after the list was written.
 */
export function augmentPickReason(augmentId: string, comp: CompIds & Pick<MetaComp, 'units'>): AugmentPick | undefined {
  const pick = augmentPicks[augmentId]?.find((p) => names(comp, p.comp));
  if (!pick) return undefined;
  const onBoard = new Map(comp.units.map((u) => [u.champId, u]));
  if (![...pick.units, ...(pick.carry ? [pick.carry] : [])].every((id) => onBoard.has(id))) return undefined;
  if (pick.why === 'builds' || pick.why === 'alone' || pick.why === 'long') {
    if (!pick.units.every((id) => pick.items!.every((item) => onBoard.get(id)!.items.includes(item)))) return undefined;
  }
  if ((pick.why === 'stars' || pick.why === 'copies') && !pick.units.every((id) => onBoard.get(id)!.stars === 3)) return undefined;
  return pick;
}
