/**
 * Who holds items on a comp, and with which builds: ONE source for the comp drawer's "Trang bị" tab and the
 * comp page's "Trang bị" tab (they used to build this twice, with different roles, thresholds and swaps).
 *
 * A holder is a unit that holds items on the comp's lineup (the lineup's items come from real boards).
 * Order: main carry, main tank, then the others by item count and cost.
 */
import { champById, itemById, resolveCanonicalItemId } from '../../data/gameData';
import { tx } from '../../lib/i18n/tx';
import { hasObservedSample } from '../../lib/observed-stats';
import type { BoardUnit, Champion, ItemComboStat, MetaComp, TftItem } from '../../types/tft';
import {
  compCarouselPriority,
  compCoreRoles,
  PURE_TANK_ITEM_IDS,
  suggestCarryAltItems,
  suggestTankAltItems,
} from './ItemBagOptimizer';
import { isDamageItem } from '../../lib/clustering/comp-real-carry';
import { isFullBuild, THREE_SLOT_ITEM_IDS } from '../../lib/three-slot-items';

export type CompHolderRole = 'carry' | 'tank' | 'secondCarry' | 'secondTank';

export interface CompItemHolder {
  unit: BoardUnit;
  champ: Champion;
  role: CompHolderRole;
  /** Observed builds (≥ MIN_BUILD_GAMES each), full 3-item builds first, most played first. */
  combos: ItemComboStat[];
  /** The lineup's own items, shown without numbers when no build has enough games. */
  guideItems: string[];
  /** Items that can stand in for a missing one (suggestions, not stats). More than a cell shows: the panel drops
   *  the ones it already shows as builds (swapsNotShown) and keeps 4. */
  flexItems: TftItem[];
}

/** Builds kept per holder (the big sites show 2–3). */
export const BUILDS_PER_HOLDER = 3;
/** A build needs this many games to be listed: a handful of games gives 1.00 avg places that mean nothing. */
export const MIN_BUILD_GAMES = 10;
/** 4 shown + up to 9 the cell may already show (two builds and the most held items) */
const SWAP_CANDIDATES = 13;

export function holderRoleLabel(role: CompHolderRole): string {
  switch (role) {
    case 'carry':
      return tx('Main carry', 'Chủ lực chính');
    case 'tank':
      return tx('Main tank', 'Đỡ đòn chính');
    case 'secondTank':
      return tx('Second tank', 'Đỡ đòn phụ');
    default:
      return tx('Second carry', 'Chủ lực phụ');
  }
}

const knownItems = (ids: string[]) => ids.map(resolveCanonicalItemId).filter((id) => itemById.has(id));

/** Observed builds for a unit: full builds first (a 2-item entry is a build caught half-way), enough games each. */
function observedBuilds(comp: MetaComp, unit: BoardUnit): ItemComboStat[] {
  const sampled = hasObservedSample(comp) ? comp.bisDeltas?.[unit.champId] ?? [] : [];
  const ordered = [...sampled].sort(
    (a, b) => Number(isFullBuild(b.items)) - Number(isFullBuild(a.items)) || b.games - a.games
  );
  const out: ItemComboStat[] = [];
  for (const entry of ordered) {
    if (entry.games < MIN_BUILD_GAMES) continue;
    const items = knownItems(entry.items);
    if (items.length === 0) continue;
    // One icon for "most played" under a row that shows three items (Smeech, 4% of games on Thief's Gloves): the
    // gloves are listed when they are what the lineup shows
    if (items.length < 3 && isFullBuild(items) && !isFullBuild(unit.items.slice(0, 1))) continue;
    out.push({ ...entry, items });
    if (out.length >= BUILDS_PER_HOLDER) break;
  }
  return out;
}

/**
 * A holder played for damage, whatever its class says: Olaf, Renekton and Kennen are tanks turned carries by their
 * Hero Augment, and a missing Infinity Edge was to be replaced with Warmog's (31/12/2026).
 */
const holdsDamage = (unit: BoardUnit) =>
  unit.items.filter((id) => isDamageItem(id) && !THREE_SLOT_ITEM_IDS.has(resolveCanonicalItemId(id))).length >= 2;

export function buildCompItemHolders(comp: MetaComp): CompItemHolder[] {
  const { primaryCarry, primaryTank } = compCoreRoles(comp);
  const carryId = primaryCarry?.champId;
  const tankId = primaryTank?.champId;
  const rank = (u: BoardUnit) => (u.champId === carryId ? 0 : u.champId === tankId ? 1 : 2);
  const units = comp.units
    .filter((u) => u.items.length > 0 && champById.has(u.champId))
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        b.items.length - a.items.length ||
        (champById.get(b.champId)?.cost ?? 0) - (champById.get(a.champId)?.cost ?? 0)
    );

  const out: CompItemHolder[] = [];
  for (const unit of units) {
    const champ = champById.get(unit.champId)!;
    const combos = observedBuilds(comp, unit);
    const guideItems = combos.length === 0 ? knownItems(unit.items) : [];
    if (combos.length === 0 && guideItems.length === 0) continue;
    const tanky =
      unit.champId === tankId ||
      (champ.role === 'Tank' && !holdsDamage(unit)) ||
      unit.items.every((id) => PURE_TANK_ITEM_IDS.has(resolveCanonicalItemId(id)));
    const role: CompHolderRole =
      unit.champId === carryId ? 'carry' : unit.champId === tankId ? 'tank' : tanky ? 'secondTank' : 'secondCarry';
    out.push({
      unit,
      champ,
      role,
      combos,
      guideItems,
      flexItems: tanky && !holdsDamage(unit) ? suggestTankAltItems(unit, SWAP_CANDIDATES) : suggestCarryAltItems(unit, champ, SWAP_CANDIDATES),
    });
  }
  return out;
}

export interface CarouselPick {
  /** Component to take from the carousel. */
  itemId: string;
  /** This comp's finished items it goes into (≤ 3). */
  buildsInto: string[];
}

/**
 * Carousel order: the components the holders' real items are built from (main carry first), each with the
 * finished items of this comp it goes into.
 */
export function buildCarouselPlan(comp: MetaComp): CarouselPick[] {
  const plan: CarouselPick[] = [];
  for (const rawId of compCarouselPriority(comp)) {
    const normId = resolveCanonicalItemId(rawId);
    const item = itemById.get(normId);
    if (!item) continue;
    const buildsInto: string[] = [];
    for (const u of comp.units) {
      for (const eqRaw of u.items) {
        const eq = itemById.get(resolveCanonicalItemId(eqRaw));
        if (eq && eq.composition.map(resolveCanonicalItemId).includes(normId) && !buildsInto.includes(eq.apiName)) {
          buildsInto.push(eq.apiName);
        }
      }
    }
    plan.push({ itemId: item.apiName, buildsInto: buildsInto.slice(0, 3) });
  }
  return plan;
}
