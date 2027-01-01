import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  baseComponents,
  champById,
  itemById,
  lookupRecipe,
  resolveCanonicalItemId,
  tftData,
} from '../../data/gameData';
import { onActiveSetChange } from '../../data/set-registry';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { BoardUnit, Champion, MetaComp, TftItem } from '../../types/tft';
import { namedCarryId } from '../../lib/clustering/comp-named-carry';
import { ItemTooltipTrigger } from '../common/TftTooltip';
import { ChevronIcon, CloseIcon, PlusIcon } from '../common/ui-icons';

export const MAX_BAG_SLOTS = 8;

// One list of armour items, shared with the real-carry ranking
export { PURE_TANK_ITEM_IDS } from '../../lib/clustering/comp-real-carry';
import { isDamageItem, PURE_TANK_ITEM_IDS } from '../../lib/clustering/comp-real-carry';
import { isRangedHero } from '../../lib/ranged-hero-positioning';
import { carouselFromHolders } from '../../lib/comp-guide-facts';

export const AP_CORE_ITEM_IDS = new Set([
  'TFT_Item_JeweledGauntlet',
  'TFT_Item_RabadonsDeathcap',
  'TFT_Item_BlueBuff',
  'TFT_Item_ArchangelsStaff',
  'TFT_Item_Leviathan',
  'TFT_Item_Morellonomicon',
  'TFT_Item_AdaptiveHelm',
]);

const EXCLUDED_FLEX_CRAFTABLES = new Set([
  'TFT_Item_ForceOfNature',
  'TFT_Item_TacticiansRing',
  'TFT_Item_TacticiansScepter',
  'TFT_Item_ThiefsGloves',
]);

const MELEE_ALT_ITEMS = [
  'TFT_Item_UnstableConcoction',
  'TFT_Item_GuardianAngel',
  'TFT_Item_SteraksGage',
  'TFT_Item_Quicksilver',
  'TFT_Item_Bloodthirster',
  'TFT_Item_TitansResolve',
  'TFT_Item_Deathblade',
  'TFT_Item_HextechGunblade',
];

const AP_ALT_ITEMS = [
  'TFT_Item_ArchangelsStaff',
  'TFT_Item_Leviathan',
  'TFT_Item_HextechGunblade',
  'TFT_Item_AdaptiveHelm',
  'TFT_Item_PowerGauntlet',
  'TFT_Item_SpearOfShojin',
  'TFT_Item_BlueBuff',
  'TFT_Item_JeweledGauntlet',
  'TFT_Item_RabadonsDeathcap',
  'TFT_Item_StatikkShiv',
];

const AD_RANGED_ALT_ITEMS = [
  'TFT_Item_MadredsBloodrazor',
  'TFT_Item_Deathblade',
  'TFT_Item_PowerGauntlet',
  'TFT_Item_RapidFireCannon',
  'TFT_Item_RunaansHurricane',
  'TFT_Item_HextechGunblade',
  'TFT_Item_SpearOfShojin',
  'TFT_Item_GuinsoosRageblade',
  'TFT_Item_InfinityEdge',
  'TFT_Item_LastWhisper',
];

const TANK_FLEX_ITEMS = [
  'TFT_Item_WarmogsArmor',
  'TFT_Item_GargoyleStoneplate',
  'TFT_Item_BrambleVest',
  'TFT_Item_DragonsClaw',
  'TFT_Item_Redemption',
  'TFT_Item_SpectralGauntlet',
  'TFT_Item_Crownguard',
  'TFT_Item_FrozenHeart',
  'TFT_Item_AdaptiveHelm',
  'TFT_Item_IonicSpark',
];

const craftableItemIds = () =>
  new Set(
    tftData.items
      .filter((it) => it.category === 'craftable' && !EXCLUDED_FLEX_CRAFTABLES.has(it.apiName))
      .map((it) => it.apiName)
  );
let CRAFTABLE_ITEM_SET = craftableItemIds();
onActiveSetChange(() => {
  CRAFTABLE_ITEM_SET = craftableItemIds();
});

/** getCompCoreRoles for a whole comp: the champion in its name is the carry when on the board. */
/**
 * Carousel order for a comp: the components its item holders really build from (main carry ×3, main tank ×2,
 * other holders ×1), most needed first. The comp's hand-written list only when no unit holds items: that
 * list put B.F. Sword first for an AP comp like K/DA Neeko. A bài dị whose opening plan names the order wins.
 */
export function compCarouselPriority(comp: MetaComp, limit = 4): string[] {
  const planned = comp.offbeat?.opening?.carousel;
  if (planned?.length) return planned.slice(0, limit);
  const { primaryCarry, primaryTank } = compCoreRoles(comp);
  const holders = comp.units
    .filter((u) => u.items.length > 0)
    .map((u) => ({
      weight: u.champId === primaryCarry?.champId ? 3 : u.champId === primaryTank?.champId ? 2 : 1,
      items: u.items.map(resolveCanonicalItemId),
    }));
  const derived = carouselFromHolders(
    holders,
    (id) => (itemById.get(id)?.composition ?? []).map(resolveCanonicalItemId).filter((c) => itemById.has(c)),
    limit
  );
  return derived.length > 0 ? derived : comp.carouselPriority.slice(0, limit);
}

export function compCoreRoles(comp: MetaComp): ReturnType<typeof getCompCoreRoles> {
  return getCompCoreRoles(comp.units, namedCarryId(comp));
}

/**
 * Carry and tank of a lineup. `namedCarry` (namedCarryId: the champion the comp is named after) wins the
 * carry slot when it is on the board, so the portrait never shows a champion the name doesn't mention;
 * otherwise the carry is scored on items held, role and cost.
 */
export function getCompCoreRoles(units: BoardUnit[], namedCarry?: string): {
  primaryCarry: BoardUnit;
  carryChamp: Champion | undefined;
  primaryTank: BoardUnit;
  tankChamp: Champion | undefined;
} {
  const scoredCarry = [...units].sort((a, b) => {
    const ca = champById.get(a.champId);
    const cb = champById.get(b.champId);
    const scoreUnit = (u: BoardUnit, ch?: Champion) => {
      const canonicalItems = u.items.map(resolveCanonicalItemId);
      const nonEmblemCount = canonicalItems.filter((id) => !id.includes('Emblem')).length;
      const tankItemCount = canonicalItems.filter((id) => PURE_TANK_ITEM_IDS.has(id)).length;
      let s = nonEmblemCount * 10 + (ch?.cost ?? 1) * 2;
      if (ch?.role === 'ADCarry' || ch?.role === 'APCaster') s += 26;
      else if (ch?.role === 'ADFighter' || ch?.role === 'APFighter') s += 18;
      if (u.stars === 3) s += 12;
      if (ch?.role === 'Tank' && tankItemCount >= 2) s -= 32;
      else if (tankItemCount >= 2) s -= 18;
      return s;
    };
    return scoreUnit(b, cb) - scoreUnit(a, ca);
  });

  const primaryCarry = (namedCarry && units.find((u) => u.champId === namedCarry)) || scoredCarry[0] || units[0];

  const tankCandidates = units.filter((u) => u.champId !== primaryCarry?.champId);
  const scoredTank = (tankCandidates.length > 0 ? tankCandidates : units).sort((a, b) => {
    const ca = champById.get(a.champId);
    const cb = champById.get(b.champId);
    const scoreTank = (u: BoardUnit, ch?: Champion) => {
      const canonicalItems = u.items.map(resolveCanonicalItemId);
      const tankItemCount = canonicalItems.filter((id) => PURE_TANK_ITEM_IDS.has(id)).length;
      let s = tankItemCount * 9 + canonicalItems.length * 4 + (ch?.cost ?? 1);
      if (ch?.role === 'Tank') s += 24;
      if (u.row === 0) s += 14;
      if (u.stars === 3) s += 8;
      return s;
    };
    return scoreTank(b, cb) - scoreTank(a, ca);
  });

  const primaryTank = scoredTank[0] ?? primaryCarry;

  return {
    primaryCarry,
    carryChamp: primaryCarry ? champById.get(primaryCarry.champId) : undefined,
    primaryTank,
    tankChamp: primaryTank ? champById.get(primaryTank.champId) : undefined,
  };
}

export function suggestCarryAltItems(
  carryUnit: BoardUnit,
  carryChamp?: Champion,
  limit = 4
): TftItem[] {
  const equipped = new Set(carryUnit.items.map(resolveCanonicalItemId));
  const isMelee = (carryChamp?.stats.range ?? 1) <= 2 && !isRangedHero(carryUnit, isDamageItem);
  const hasApEquipped = carryUnit.items.some((id) =>
    AP_CORE_ITEM_IDS.has(resolveCanonicalItemId(id))
  );
  const isAp =
    hasApEquipped || carryChamp?.role === 'APCaster' || carryChamp?.role === 'APFighter';

  const rolePool = isMelee && !hasApEquipped
    ? MELEE_ALT_ITEMS
    : isAp
      ? AP_ALT_ITEMS
      : AD_RANGED_ALT_ITEMS;

  const candidates = [
    // A tank turned carry by its Hero Augment: the game's own list for it is armour
    ...(carryChamp?.role === 'Tank' ? [] : carryChamp?.recommendedItems ?? [])
      .map(resolveCanonicalItemId)
      .filter((id) => !PURE_TANK_ITEM_IDS.has(id)),
    ...rolePool,
  ];

  const picked: TftItem[] = [];
  const seen = new Set<string>();

  for (const id of candidates) {
    if (equipped.has(id) || seen.has(id) || !CRAFTABLE_ITEM_SET.has(id)) continue;
    const item = itemById.get(id);
    if (!item || item.composition.length !== 2) continue;
    seen.add(id);
    picked.push(item);
    if (picked.length >= limit) break;
  }

  return picked;
}

export function suggestTankAltItems(tankUnit: BoardUnit, limit = 4): TftItem[] {
  const equipped = new Set(tankUnit.items.map(resolveCanonicalItemId));
  const tankChamp = champById.get(tankUnit.champId);
  const candidates = [
    ...(tankChamp?.recommendedItems ?? []).map(resolveCanonicalItemId),
    ...TANK_FLEX_ITEMS,
  ];

  const picked: TftItem[] = [];
  const seen = new Set<string>();

  for (const id of candidates) {
    if (equipped.has(id) || seen.has(id) || !CRAFTABLE_ITEM_SET.has(id)) continue;
    const item = itemById.get(id);
    if (!item || item.composition.length !== 2) continue;
    seen.add(id);
    picked.push(item);
    if (picked.length >= limit) break;
  }

  return picked;
}

export interface CraftableMatch {
  item: TftItem;
  isBis: boolean;
  holderChampId?: string;
  componentsUsed: [string, string];
}

export interface CompBagFit {
  compId: string;
  craftableItems: TftItem[];
  matches: CraftableMatch[];
  bisHits: number;
  flexHits: number;
  fitScore: number;
}

interface CandidateTarget {
  item: TftItem;
  compA: string;
  compB: string;
  isBis: boolean;
  weight: number;
  priority: number;
  holderChampId?: string;
}

/**
 * Real Greedy Component Pairing Algorithm:
 * Pairs available components in the user's Item Bag against a MetaComp's
 * equipped unit items (BiS weight 1.0) and core carry/tank flex slam items (weight 0.65).
 */
export function evaluateCompItemBagFit(
  comp: MetaComp,
  bagComponentIds: string[]
): CompBagFit {
  if (bagComponentIds.length < 2 || comp.units.length === 0) {
    return {
      compId: comp.id,
      craftableItems: [],
      matches: [],
      bisHits: 0,
      flexHits: 0,
      fitScore: 0,
    };
  }

  const { primaryCarry, carryChamp, primaryTank } = compCoreRoles(comp);

  const targets: CandidateTarget[] = [];
  const bisSeenIds = new Set<string>();

  // 1. Collect all equipped BiS items on comp units (preserving duplicates like 2x Emblem)
  for (const unit of comp.units) {
    const isCarry = unit.champId === primaryCarry?.champId;
    const isTank = unit.champId === primaryTank?.champId;

    for (const rawId of unit.items) {
      const canonicalId = resolveCanonicalItemId(rawId);
      const item = itemById.get(canonicalId) ?? itemById.get(rawId);
      if (!item || item.composition.length !== 2) continue;

      const compA = resolveCanonicalItemId(item.composition[0]);
      const compB = resolveCanonicalItemId(item.composition[1]);
      const isEmblem = item.category === 'emblem';

      const priority = isEmblem ? 120 : isCarry ? 110 : isTank ? 104 : 96;
      bisSeenIds.add(item.apiName);

      targets.push({
        item,
        compA,
        compB,
        isBis: true,
        weight: 1.0,
        priority,
        holderChampId: unit.champId,
      });
    }
  }

  // 2. Collect Flex Slam items (weight 0.65) for Primary Carry & Primary Tank
  if (primaryCarry) {
    const carryFlex = suggestCarryAltItems(primaryCarry, carryChamp, 5);
    for (const item of carryFlex) {
      if (bisSeenIds.has(item.apiName) || item.composition.length !== 2) continue;
      targets.push({
        item,
        compA: resolveCanonicalItemId(item.composition[0]),
        compB: resolveCanonicalItemId(item.composition[1]),
        isBis: false,
        weight: 0.65,
        priority: 68,
        holderChampId: primaryCarry.champId,
      });
    }
  }

  if (primaryTank) {
    const tankFlex = suggestTankAltItems(primaryTank, 4);
    const flexSeen = new Set(targets.map((t) => t.item.apiName));
    for (const item of tankFlex) {
      if (flexSeen.has(item.apiName) || item.composition.length !== 2) continue;
      targets.push({
        item,
        compA: resolveCanonicalItemId(item.composition[0]),
        compB: resolveCanonicalItemId(item.composition[1]),
        isBis: false,
        weight: 0.65,
        priority: 62,
        holderChampId: primaryTank.champId,
      });
    }
  }

  // Sort targets greedily by priority desc, then item tier/avgPlace
  targets.sort((a, b) => b.priority - a.priority || a.item.avgPlace - b.item.avgPlace);

  // Build multiset of available components in user's bag
  const pool = new Map<string, number>();
  for (const rawComp of bagComponentIds) {
    const cid = resolveCanonicalItemId(rawComp);
    pool.set(cid, (pool.get(cid) ?? 0) + 1);
  }

  const matches: CraftableMatch[] = [];
  let bisHits = 0;
  let flexHits = 0;
  let rawScore = 0;

  for (const target of targets) {
    const { compA, compB } = target;
    if (compA === compB) {
      const have = pool.get(compA) ?? 0;
      if (have < 2) continue;
      pool.set(compA, have - 2);
    } else {
      const haveA = pool.get(compA) ?? 0;
      const haveB = pool.get(compB) ?? 0;
      if (haveA < 1 || haveB < 1) continue;
      pool.set(compA, haveA - 1);
      pool.set(compB, haveB - 1);
    }

    const recipeResolved = lookupRecipe(compA, compB) ?? target.item;
    matches.push({
      item: recipeResolved,
      isBis: target.isBis,
      holderChampId: target.holderChampId,
      componentsUsed: [compA, compB],
    });

    if (target.isBis) {
      bisHits += 1;
      rawScore += 1.0 + (target.priority >= 110 ? 0.04 : 0);
    } else {
      flexHits += 1;
      rawScore += 0.65;
    }
  }

  // Subtle tie-breaker for leftover odd component matching carousel priority
  if (matches.length > 0) {
    const carouselSet = new Set(compCarouselPriority(comp));
    for (const [compId, leftCount] of pool.entries()) {
      if (leftCount > 0 && carouselSet.has(compId)) {
        rawScore += 0.05;
        break;
      }
    }
  }

  const fitScore = Math.round(rawScore * 100) / 100;

  return {
    compId: comp.id,
    craftableItems: matches.map((m) => m.item),
    matches,
    bisHits,
    flexHits,
    fitScore,
  };
}

export function getAllCraftablesFromBag(bagComponentIds: string[]): TftItem[] {
  if (bagComponentIds.length < 2) return [];
  const seen = new Set<string>();
  const out: TftItem[] = [];
  for (let i = 0; i < bagComponentIds.length; i++) {
    for (let j = i + 1; j < bagComponentIds.length; j++) {
      const crafted = lookupRecipe(bagComponentIds[i], bagComponentIds[j]);
      if (crafted && !seen.has(crafted.apiName)) {
        seen.add(crafted.apiName);
        out.push(crafted);
      }
    }
  }
  return out;
}

export interface ItemBagOptimizerProps {
  bag: string[];
  onAddComponent: (componentId: string) => void;
  onRemoveAt: (index: number) => void;
  onClearBag: () => void;
  topMatchCount?: number;
}

export const ItemBagOptimizer: React.FC<ItemBagOptimizerProps> = ({
  bag,
  onAddComponent,
  onRemoveAt,
  onClearBag,
  topMatchCount = 0,
}) => {
  const { locName } = useLanguage();
  const hasItems = bag.length >= 1;
  const [manualToggle, setManualToggle] = useState<{ hasItems: boolean; open: boolean } | null>(
    null
  );

  const isTrayOpen =
    manualToggle && manualToggle.hasItems === hasItems ? manualToggle.open : hasItems;

  const handleToggleTray = () => {
    setManualToggle({ hasItems, open: !isTrayOpen });
  };

  const bagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const id of bag) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  }, [bag]);

  const possibleCraftables = useMemo(() => getAllCraftablesFromBag(bag), [bag]);
  const isBagFull = bag.length >= MAX_BAG_SLOTS;

  return (
    <div className="bg-[#181B22] rounded-[10px] overflow-hidden">
      {/* Sleek Single-Row ~44px Primary Bar: [Title 0/8] + [10 Inline Base Components] + [Hint / Fit / Clear] */}
      <div className="min-h-[42px] px-3 py-1.5 flex flex-wrap lg:flex-nowrap items-center gap-2">
        {/* Left: Bag Label + Counter */}
        <button
          type="button"
          onClick={handleToggleTray}
          className="inline-flex items-center gap-1.5 text-left cursor-pointer group whitespace-nowrap shrink-0"
        >
          <span className="text-xs font-bold text-[#E4E7EC] group-hover:text-white whitespace-nowrap shrink-0">
            {tx('Your components', 'Mảnh đồ đang có')}
          </span>
          <span
            className={`text-[11px] font-mono-num whitespace-nowrap shrink-0 ${
              bag.length > 0 ? 'text-[#E5E7EB]' : 'text-[#8B919C]'
            }`}
          >
            {bag.length}/{MAX_BAG_SLOTS}
          </span>
        </button>

        {/* Center Inline: All 10 Clickable Base Component Icons (w-7 h-7) */}
        <div className="order-last w-full sm:order-none sm:w-auto flex flex-wrap sm:flex-nowrap items-center gap-1 sm:pl-2">
          {baseComponents.map((compItem) => {
            const inBagCount = bagCounts.get(compItem.apiName) ?? 0;
            return (
              <ItemTooltipTrigger key={compItem.apiName} itemId={compItem.apiName}>
                <button
                  type="button"
                  disabled={isBagFull}
                  onClick={() => onAddComponent(compItem.apiName)}
                  className={`group relative w-7 h-7 rounded-[5px] overflow-hidden transition-[filter,box-shadow] cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                    inBagCount > 0 ? 'ring-1 ring-[#D4A853]' : 'hover:brightness-125'
                  }`}
                >
                  <img
                    src={compItem.icon}
                    alt={locName(compItem)}
                    className="w-full h-full object-cover"
                  />
                  {inBagCount > 0 ? (
                    <span className="absolute bottom-0 right-0 px-0.5 bg-[#D4A853] text-[#111318] text-[9px] font-mono-num font-bold leading-none">
                      ×{inBagCount}
                    </span>
                  ) : (
                    <span className="opacity-0 group-hover:opacity-100 absolute inset-0 bg-[#111318]/55 flex items-center justify-center text-[#D4A853] transition-opacity">
                      <PlusIcon className="w-3 h-3" />
                    </span>
                  )}
                </button>
              </ItemTooltipTrigger>
            );
          })}
        </div>

        {/* Right: Hint / Fit Telemetry / Clear / Tray Toggle */}
        <div className="flex items-center gap-1.5 ml-auto shrink-0">
          {bag.length === 0 && (
            <span className="hidden xl:inline text-[11px] text-[#848B98] truncate max-w-[300px]">
              {tx('Pick the components you hold to find comps that fit', 'Bấm mảnh đồ bạn đang cầm để tìm đội hình hợp đồ')}
            </span>
          )}

          {bag.length === 1 && (
            <span className="hidden md:inline text-[11px] text-[#9CA3AF] whitespace-nowrap shrink-0">
              {tx('Pick 1 more to match comps', 'Chọn thêm 1 mảnh để gợi ý đội hình')}
            </span>
          )}

          {bag.length >= 2 && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#10B981] whitespace-nowrap shrink-0">
              {tx('{n} comps use these items', '{n} đội hình dùng được đồ này', { n: topMatchCount })}
            </span>
          )}

          {bag.length > 0 && (
            <button
              type="button"
              onClick={onClearBag}
              className="h-6 px-2 rounded-[5px] bg-[#F43F5E]/[0.12] hover:bg-[#F43F5E]/25 text-[11px] font-semibold leading-none text-[#FDA4AF] hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <CloseIcon className="block w-2.5 h-2.5 shrink-0" />
              <span>{tx('Clear all', 'Bỏ hết mảnh')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleTray}
            className="h-7 w-7 rounded-[6px] hover:bg-white/[0.06] inline-flex items-center justify-center text-[#8B93A5] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            title={
              isTrayOpen
                ? tx('Collapse bag tray', 'Thu gọn khay túi đồ')
                : tx('Expand bag tray', 'Mở khay túi đồ')
            }
            aria-label={
              isTrayOpen
                ? tx('Collapse item bag', 'Thu gọn túi đồ')
                : tx('Expand item bag', 'Mở rộng túi đồ')
            }
          >
            <ChevronIcon direction={isTrayOpen ? 'up' : 'down'} className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Expandable Second Tray: 8 Active Bag Slots + Craftable Slams (expands when bag.length >= 1 or toggled) */}
      <AnimatePresence initial={false}>
        {isTrayOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.13, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="px-3 pt-1 pb-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
              {/* 8 Active Bag Slots */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-[#848B98] mr-0.5">
                  {tx('Selected (tap to remove):', 'Đã chọn (bấm để bỏ):')}
                </span>
                {Array.from({ length: MAX_BAG_SLOTS }).map((_, slotIdx) => {
                  const compId = bag[slotIdx];
                  const item = compId ? itemById.get(compId) : undefined;

                  if (!item) {
                    return (
                      <div
                        key={`empty-${slotIdx}`}
                        className="w-7 h-7 rounded-[6px] bg-white/[0.04] flex items-center justify-center text-[10px] font-mono-num text-[#353A46] select-none"
                      >
                        {slotIdx + 1}
                      </div>
                    );
                  }

                  return (
                    <ItemTooltipTrigger key={`${compId}-${slotIdx}`} itemId={item.apiName}>
                      <button
                        type="button"
                        onClick={() => onRemoveAt(slotIdx)}
                        className="group relative w-7 h-7 rounded-[6px] bg-[#111318] overflow-hidden cursor-pointer transition-colors"
                      >
                        <img
                          src={item.icon}
                          alt={locName(item)}
                          className="w-full h-full object-cover"
                        />
                        <span className="opacity-0 group-hover:opacity-100 absolute inset-0 bg-[#111318]/75 flex items-center justify-center text-[#F43F5E] transition-opacity">
                          <CloseIcon className="w-3 h-3" />
                        </span>
                      </button>
                    </ItemTooltipTrigger>
                  );
                })}
              </div>

              {/* Craftable Slams */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-[#8B93A5] mr-0.5">
                  {tx('Can craft:', 'Ghép được:')}
                </span>
                {possibleCraftables.length > 0 ? (
                  possibleCraftables.slice(0, 10).map((it) => (
                    <ItemTooltipTrigger key={it.apiName} itemId={it.apiName}>
                      <img
                        src={it.icon}
                        alt={locName(it)}
                        className="w-7 h-7 rounded-[6px] bg-[#111318] object-cover"
                      />
                    </ItemTooltipTrigger>
                  ))
                ) : (
                  <span className="text-[11px] text-[#848B98]">
                    {bag.length === 1
                      ? tx('Pick 1 more component to preview slams', 'Chọn thêm 1 mảnh để xem trang bị ghép được')
                      : tx('Click components above to add them', 'Nhấn các mảnh trang bị phía trên để thêm vào túi')}
                  </span>
                )}
                {possibleCraftables.length > 10 && (
                  <span className="text-[10px] font-mono-num text-[#8B93A5]">
                    +{possibleCraftables.length - 10}
                  </span>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
