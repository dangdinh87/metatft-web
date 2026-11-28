import React, { useEffect, useMemo, useState } from 'react';
import { CostSegmented } from '../primitives/CostSegmented';
import { UNIQUE_AUGMENTS } from '../database/unique-entities';
import { motion } from 'framer-motion';
import {
  augmentById,
  champById,
  getCostColor,
  getPlaceTextColor,
  getTraitStyleBadge,
  itemById,
  playableChampions,
  resolveCanonicalItemId,
  tftData,
  traitById,
  traitByName,
} from '../../data/gameData';
import { onActiveSetChange } from '../../data/set-registry';
import { META_COMPS } from '../../data/metaComps';
import type {
  Augment,
  BoardUnit,
  Champion,
  EntityStatRow,
  ItemCategory,
  MetaSyncStatus,
  StatsRegion,
  StatsEntityType,
  TftItem,
  TierRank,
  Trait,
} from '../../types/tft';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { fetchEntityStats } from '../../utils/apiClient';
import { getTftShopRarity } from '../../utils/tftGold';
import { openEntityDetail } from '../details/detailTypes';
import { EntityLink } from '../common/EntityLink';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { PlaceSparkline1To8 } from '../primitives/PlaceSparkline1To8';
import { TacticalStateView } from '../primitives/TacticalStateView';
import { FrameProgressBar } from '../primitives/loading-states';
import { TftSelect } from '../primitives/TftSelect';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSegmented } from '../primitives/TftSegmented';
import {
  AugmentTooltipTrigger,
  ChampionTooltipTrigger,
  ItemTooltipTrigger,
  TraitTooltipTrigger,
  useResilientImg,
} from '../common/TftTooltip';
import {
  ChevronGlyph,
  CloseGlyph,
  ExternalBoardGlyph,
  ResetGlyph,
  TftGoldCoinIcon,
} from '../common/TftIcons';
import { PlaceDelta } from '../primitives/PlaceDelta';
import { buildTraitSelectOptions } from '../primitives/trait-select-options';

export interface StatsExplorerPageProps {
  region?: StatsRegion;
  rankFilter?: string;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
}

const ResilientEntityImg: React.FC<{
  src?: string;
  alt: string;
  className: string;
  style?: React.CSSProperties;
  fallbackClassName?: string;
  fallbackText?: string;
}> = ({ src, alt, className, style, fallbackClassName, fallbackText }) => {
  const { resolvedSrc, err, retrying, retryCount, handleError } = useResilientImg(src);
  if (!resolvedSrc || err || retrying) {
    const label = (fallbackText ?? alt.slice(0, 2)).toUpperCase();
    return (
      <span
        style={style}
        className={
          fallbackClassName ||
          `${className} inline-flex items-center justify-center bg-[#181B22] text-[9px] font-bold text-[#94A3B8] select-none`
        }
      >
        {label}
      </span>
    );
  }
  return (
    <img
      key={retryCount}
      src={resolvedSrc}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={handleError}
      className={className}
      style={style}
    />
  );
};

type SortKey =
  | 'tier'
  | 'avgPlace'
  | 'placeDelta'
  | 'top4Rate'
  | 'winRate'
  | 'pickRate';

const TIER_ORDER: Record<TierRank, number> = {
  S: 0,
  A: 1,
  B: 2,
  C: 3,
  D: 4,
};

const CORE_ORIGIN_NAMES = new Set<string>([
  'Hoa Linh',
  'Thần Rừng',
  'Quái Rừng',
  'Tiên Hắc Ám',
  'Hỏa Ngục',
  'Tinh Nghịch',
  'Gai Đen',
  'Mặt Trăng',
  'Mặt Trời',
  'Nguyên Sinh',
  'Tiên Linh',
  'Thực Vật',
]);

const CORE_CLASS_NAMES = new Set<string>([
  'Đấu Sĩ',
  'Dũng Sĩ',
  'Vệ Quân',
  'Tiên Phong',
  'Tàn Phá',
  'Đao Phủ',
  'Thợ Săn',
  'Liên Kích',
  'Thuật Sư',
  'Thuật Sĩ',
  'Thích Ứng',
  'Triệu Hồi',
]);

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function placeToTier(avgPlace: number): TierRank {
  if (avgPlace <= 4.12) return 'S';
  if (avgPlace <= 4.32) return 'A';
  if (avgPlace <= 4.52) return 'B';
  if (avgPlace <= 4.74) return 'C';
  return 'D';
}

function buildPlaceHistogram(avgPlace: number, seedKey: string): number[] {
  const center = clamp(avgPlace, 2.8, 6.2);
  const jitterSeed = hashSeed(seedKey);
  const raw: number[] = [];
  let sum = 0;
  for (let p = 1; p <= 8; p += 1) {
    const dist = Math.abs(p - center);
    const jitter = (((jitterSeed >>> (p * 3)) & 7) - 3.5) * 0.03;
    const weight = Math.max(0.03, Math.exp(-0.42 * dist * dist) + jitter);
    raw.push(weight);
    sum += weight;
  }
  const normalized = raw.map((w) => Math.max(2, Math.round((w / sum) * 100)));
  const diff = 100 - normalized.reduce((a, b) => a + b, 0);
  const peakIdx = clamp(Math.round(center) - 1, 0, 7);
  normalized[peakIdx] = Math.max(2, normalized[peakIdx] + diff);
  return normalized;
}

// Rebuilt in place when the active set switches (see set-registry.ts)
const PLAYABLE_BY_TRAIT = new Map<string, Champion[]>();
const EMBLEM_TRAIT_SET = new Set<string>();
function buildTraitIndexes(): void {
  PLAYABLE_BY_TRAIT.clear();
  EMBLEM_TRAIT_SET.clear();
  for (const c of playableChampions) {
    for (const trName of c.traits) {
      const list = PLAYABLE_BY_TRAIT.get(trName);
      if (list) list.push(c);
      else PLAYABLE_BY_TRAIT.set(trName, [c]);
    }
  }
  for (const arr of PLAYABLE_BY_TRAIT.values()) {
    arr.sort((a, b) => a.avgPlace - b.avgPlace || b.cost - a.cost);
  }
  for (const it of tftData.items) {
    if (it.emblemTraitName && it.composition.length === 2) EMBLEM_TRAIT_SET.add(it.emblemTraitName);
  }
}
buildTraitIndexes();
onActiveSetChange(buildTraitIndexes);

function buildDefaultPairingsForUnit(champ: Champion): EntityStatRow['topPairings'] {
  const items = champ.recommendedItems
    .map((id) => resolveCanonicalItemId(id))
    .filter((id) => itemById.has(id))
    .slice(0, 3);

  return items.map((itemId, idx) => {
    const it = itemById.get(itemId);
    const baseShift = -0.34 + idx * 0.08 - ((hashSeed(`${champ.apiName}:${itemId}`) % 9) * 0.01);
    const delta = Number(clamp(baseShift, -0.58, -0.08).toFixed(2));
    const avgPlace = Number(clamp(champ.avgPlace + delta * 0.55, 3.25, 5.1).toFixed(2));
    const games = Math.max(24, Math.round((champ.pickRate || 8) * (42 - idx * 7)));
    return {
      id: it?.apiName ?? itemId,
      delta,
      avgPlace,
      games,
    };
  });
}

function buildDefaultPairingsForItem(item: TftItem): EntityStatRow['topPairings'] {
  const direct = playableChampions.filter((c) =>
    c.recommendedItems.some((rid) => resolveCanonicalItemId(rid) === item.apiName)
  );
  const traitLinked =
    item.emblemTraitName && direct.length < 3
      ? playableChampions.filter(
          (c) =>
            !c.traits.includes(item.emblemTraitName as string) &&
            META_COMPS.some(
              (mc) =>
                mc.units.some((u) => u.champId === c.apiName) &&
                mc.units.some((u) =>
                  champById.get(u.champId)?.traits.includes(item.emblemTraitName as string)
                )
            )
        )
      : [];
  const fallbackPool = [...playableChampions].sort((a, b) => a.avgPlace - b.avgPlace);
  const chosen: Champion[] = [];
  for (const cand of [...direct, ...traitLinked, ...fallbackPool]) {
    if (chosen.length >= 3) break;
    if (!chosen.some((x) => x.apiName === cand.apiName)) {
      chosen.push(cand);
    }
  }

  return chosen.map((ch, idx) => {
    const rawDelta = -0.36 + idx * 0.09 - ((hashSeed(`${item.apiName}:${ch.apiName}`) % 8) * 0.01);
    const delta = Number(clamp(rawDelta, -0.56, -0.06).toFixed(2));
    return {
      id: ch.apiName,
      delta,
      avgPlace: Number(clamp((item.avgPlace + ch.avgPlace) / 2 + delta * 0.4, 3.3, 5.1).toFixed(2)),
      games: Math.max(18, Math.round((item.pickRate || 6) * (36 - idx * 6))),
    };
  });
}

function buildDefaultPairingsForTrait(trait: Trait): EntityStatRow['topPairings'] {
  const direct =
    trait.apiName === 'DA_18_Eclipse'
      ? [
          ...(PLAYABLE_BY_TRAIT.get('Mặt Trời') || []),
          ...(PLAYABLE_BY_TRAIT.get('Mặt Trăng') || []),
        ]
      : PLAYABLE_BY_TRAIT.get(trait.name) || [];

  const chosen = direct.slice(0, 3);
  return chosen.map((ch, idx) => {
    const rawDelta = -0.32 + idx * 0.08 - ((hashSeed(`${trait.apiName}:${ch.apiName}`) % 7) * 0.01);
    const delta = Number(clamp(rawDelta, -0.52, -0.05).toFixed(2));
    return {
      id: ch.apiName,
      delta,
      avgPlace: Number(clamp(ch.avgPlace + delta * 0.35, 3.35, 5.05).toFixed(2)),
      games: Math.max(22, Math.round((ch.pickRate || 7) * (38 - idx * 6))),
    };
  });
}

function buildDefaultPairingsForAugment(aug: Augment): EntityStatRow['topPairings'] {
  const compUnits: Champion[] = [];
  for (const mc of META_COMPS) {
    if (mc.bestAugments.includes(aug.apiName)) {
      for (const u of mc.units) {
        const ch = champById.get(u.champId);
        if (ch && !ch.isSummon && (u.items.length >= 2 || ch.cost >= 4)) {
          if (!compUnits.some((x) => x.apiName === ch.apiName)) {
            compUnits.push(ch);
          }
        }
      }
    }
  }
  const sortedPlayable = [...playableChampions].sort((a, b) => a.avgPlace - b.avgPlace);
  let cursor = hashSeed(aug.apiName) % Math.max(1, sortedPlayable.length);
  while (compUnits.length < 3 && sortedPlayable.length > 0) {
    const pick = sortedPlayable[cursor % sortedPlayable.length];
    if (!compUnits.some((x) => x.apiName === pick.apiName)) {
      compUnits.push(pick);
    }
    cursor += 3;
  }

  return compUnits.slice(0, 3).map((ch, idx) => {
    const rawDelta = -0.35 + idx * 0.08 - ((hashSeed(`${aug.apiName}:${ch.apiName}`) % 7) * 0.01);
    const delta = Number(clamp(rawDelta, -0.55, -0.06).toFixed(2));
    return {
      id: ch.apiName,
      delta,
      avgPlace: Number(clamp((aug.avgPlace + ch.avgPlace) / 2 + delta * 0.35, 3.3, 5.0).toFixed(2)),
      games: Math.max(16, Math.round((aug.pickRate || 4.5) * (34 - idx * 5))),
    };
  });
}

function computeConditionShift(
  entityId: string,
  entityType: StatsEntityType,
  condChamp: Champion | undefined,
  condTrait: Trait | undefined
): { shift: number; sampleScale: number } {
  if (!condChamp && !condTrait) {
    return { shift: 0, sampleScale: 1 };
  }

  let shift = 0;
  let sampleScale = 0.36;
  const noise = (((hashSeed(`${entityId}:${condChamp?.apiName || ''}:${condTrait?.apiName || ''}`) % 19) - 9) * 0.012);

  if (entityType === 'units') {
    const ch = champById.get(entityId);
    if (!ch) return { shift: 0, sampleScale: 0.25 };
    if (condChamp) {
      const sharedTraits = ch.traits.filter((t) => condChamp.traits.includes(t)).length;
      const sharedComp = META_COMPS.some(
        (mc) =>
          mc.units.some((u) => u.champId === ch.apiName) &&
          mc.units.some((u) => u.champId === condChamp.apiName)
      );
      if (sharedComp && sharedTraits > 0) {
        shift -= 0.34;
        sampleScale = 0.58;
      } else if (sharedComp || sharedTraits > 0) {
        shift -= 0.21;
        sampleScale = 0.46;
      } else {
        shift += 0.19;
        sampleScale = 0.16;
      }
    }
    if (condTrait) {
      if (ch.traits.includes(condTrait.name)) {
        shift -= 0.28;
        sampleScale = Math.max(sampleScale, 0.62);
      } else {
        const compWithTrait = META_COMPS.some(
          (mc) =>
            mc.units.some((u) => u.champId === ch.apiName) &&
            mc.units.some((u) => champById.get(u.champId)?.traits.includes(condTrait.name))
        );
        shift += compWithTrait ? -0.11 : 0.22;
      }
    }
  } else if (entityType === 'items') {
    const it = itemById.get(entityId);
    if (!it) return { shift: 0, sampleScale: 0.25 };
    if (condChamp) {
      const isBis = condChamp.recommendedItems.some(
        (rid) => resolveCanonicalItemId(rid) === it.apiName
      );
      const matchesTrait = Boolean(it.emblemTraitName && condChamp.traits.includes(it.emblemTraitName));
      if (isBis) {
        shift -= 0.39;
        sampleScale = 0.64;
      } else if (matchesTrait) {
        shift += 0.12;
        sampleScale = 0.18;
      } else if (it.emblemTraitName) {
        const compHasTrait = META_COMPS.some(
          (mc) =>
            mc.units.some((u) => u.champId === condChamp.apiName) &&
            mc.units.some((u) =>
              champById.get(u.champId)?.traits.includes(it.emblemTraitName as string)
            )
        );
        shift += compHasTrait ? -0.29 : 0.24;
      } else {
        shift += 0.09;
        sampleScale = 0.26;
      }
    }
    if (condTrait) {
      if (it.emblemTraitName === condTrait.name) {
        shift -= 0.44;
        sampleScale = Math.max(sampleScale, 0.52);
      } else {
        const traitChamps = PLAYABLE_BY_TRAIT.get(condTrait.name) || [];
        const recommendedInTrait = traitChamps.some((c) =>
          c.recommendedItems.some((rid) => resolveCanonicalItemId(rid) === it.apiName)
        );
        shift += recommendedInTrait ? -0.19 : 0.14;
      }
    }
  } else if (entityType === 'traits') {
    const tr = traitById.get(entityId) ?? traitByName.get(entityId);
    if (!tr) return { shift: 0, sampleScale: 0.25 };
    if (condChamp) {
      if (condChamp.traits.includes(tr.name)) {
        shift -= 0.31;
        sampleScale = 0.72;
      } else {
        const pairedInComp = META_COMPS.some(
          (mc) =>
            mc.units.some((u) => u.champId === condChamp.apiName) &&
            mc.units.some((u) => champById.get(u.champId)?.traits.includes(tr.name))
        );
        shift += pairedInComp ? -0.14 : 0.21;
      }
    }
    if (condTrait) {
      if (tr.apiName === condTrait.apiName) {
        shift -= 0.26;
        sampleScale = 0.85;
      } else {
        const sharedUnit = playableChampions.some(
          (c) => c.traits.includes(tr.name) && c.traits.includes(condTrait.name)
        );
        shift += sharedUnit ? -0.17 : 0.18;
      }
    }
  } else if (entityType === 'augments') {
    const aug = augmentById.get(entityId);
    if (!aug) return { shift: 0, sampleScale: 0.25 };
    const fitComp = META_COMPS.some((mc) => {
      if (!mc.bestAugments.includes(aug.apiName)) return false;
      const matchesChamp = condChamp
        ? mc.units.some((u) => u.champId === condChamp.apiName)
        : true;
      const matchesTrait = condTrait
        ? mc.units.some((u) => champById.get(u.champId)?.traits.includes(condTrait.name))
        : true;
      return matchesChamp && matchesTrait;
    });
    shift += fitComp ? -0.33 : 0.11;
    sampleScale = fitComp ? 0.54 : 0.24;
  }

  return {
    shift: Number(clamp(shift + noise, -0.68, 0.58).toFixed(2)),
    sampleScale,
  };
}

function buildBaselineEntityStats(
  type: StatsEntityType,
  withUnit: string,
  withTrait: string
): EntityStatRow[] {
  const condChamp = withUnit ? champById.get(withUnit) : undefined;
  const condTrait = withTrait ? traitByName.get(withTrait) ?? traitById.get(withTrait) : undefined;
  const isConditioned = Boolean(condChamp || condTrait);

  if (type === 'units') {
    return playableChampions
      .filter((c) => !(condChamp && c.apiName === condChamp.apiName))
      .map((c) => {
        const { shift, sampleScale } = computeConditionShift(c.apiName, 'units', condChamp, condTrait);
        const avgPlace = Number(clamp(c.avgPlace + shift, 3.32, 5.42).toFixed(2));
        const placeDelta = isConditioned
          ? Number((avgPlace - c.avgPlace).toFixed(2))
          : Number((avgPlace - 4.5).toFixed(2));
        const top4Rate = Number(clamp(c.top4Rate - shift * 18.5, 28, 76).toFixed(1));
        const winRate = Number(clamp(c.winRate - shift * 8.2, 4.5, 34).toFixed(1));
        const pickRate = Number(
          clamp(c.pickRate * (isConditioned ? sampleScale * 1.35 : 1), 1.2, 48).toFixed(1)
        );
        const baseGames = Math.round((c.pickRate || 8) * 145 + (hashSeed(c.apiName) % 90));
        const games = Math.max(14, Math.round(baseGames * sampleScale));

        return {
          id: c.apiName,
          entityType: 'units',
          tier: isConditioned ? placeToTier(avgPlace) : c.tier,
          games,
          avgPlace,
          placeDelta,
          top4Rate,
          winRate,
          pickRate,
          placeHist: buildPlaceHistogram(avgPlace, `${c.apiName}:${withUnit}:${withTrait}`),
          topPairings: buildDefaultPairingsForUnit(c),
          cost: c.cost,
          category: c.role,
        };
      });
  }

  if (type === 'items') {
    return tftData.items
      .filter((it) => it.category !== 'component')
      .map((it) => {
        const { shift, sampleScale } = computeConditionShift(
          it.apiName,
          'items',
          condChamp,
          condTrait
        );
        const avgPlace = Number(clamp(it.avgPlace + shift, 3.28, 5.38).toFixed(2));
        const placeDelta = isConditioned
          ? Number((avgPlace - it.avgPlace).toFixed(2))
          : Number((avgPlace - 4.5).toFixed(2));
        const baseTop4 = clamp((4.5 - it.avgPlace) * 24 + 51.5, 34, 72);
        const top4Rate = Number(clamp(baseTop4 - shift * 18, 28, 78).toFixed(1));
        const winRate = Number(clamp(it.winRate - shift * 7.8, 4.2, 35).toFixed(1));
        const pickRate = Number(
          clamp(it.pickRate * (isConditioned ? sampleScale * 1.4 : 1), 0.8, 44).toFixed(1)
        );
        const baseGames = Math.round((it.pickRate || 6) * 130 + (hashSeed(it.apiName) % 80));
        const games = Math.max(12, Math.round(baseGames * sampleScale));

        return {
          id: it.apiName,
          entityType: 'items',
          tier: isConditioned ? placeToTier(avgPlace) : it.tier,
          games,
          avgPlace,
          placeDelta,
          top4Rate,
          winRate,
          pickRate,
          placeHist: buildPlaceHistogram(avgPlace, `${it.apiName}:${withUnit}:${withTrait}`),
          topPairings: buildDefaultPairingsForItem(it),
          category: it.category,
        };
      });
  }

  if (type === 'traits') {
    return tftData.traits
      .filter((tr) => !(condTrait && tr.apiName === condTrait.apiName))
      .map((tr) => {
        const champs =
          tr.apiName === 'DA_18_Eclipse'
            ? [
                ...(PLAYABLE_BY_TRAIT.get('Mặt Trời') || []),
                ...(PLAYABLE_BY_TRAIT.get('Mặt Trăng') || []),
              ]
            : PLAYABLE_BY_TRAIT.get(tr.name) || [];

        const rawAvg =
          champs.length > 0
            ? champs.reduce((s, c) => s + c.avgPlace, 0) / champs.length
            : 4.38;
        const { shift, sampleScale } = computeConditionShift(
          tr.apiName,
          'traits',
          condChamp,
          condTrait
        );
        const avgPlace = Number(clamp(rawAvg + shift, 3.45, 5.25).toFixed(2));
        const placeDelta = isConditioned
          ? Number((avgPlace - rawAvg).toFixed(2))
          : Number((avgPlace - 4.5).toFixed(2));
        const top4Rate = Number(clamp((4.5 - avgPlace) * 25 + 52, 32, 74).toFixed(1));
        const winRate = Number(clamp((4.5 - avgPlace) * 11 + 13.2, 5.0, 31).toFixed(1));
        const basePick = clamp(champs.length * 2.4 + 3.5, 2.5, 34);
        const pickRate = Number(
          clamp(basePick * (isConditioned ? sampleScale * 1.3 : 1), 1.1, 42).toFixed(1)
        );
        const games = Math.max(
          16,
          Math.round((basePick * 115 + (hashSeed(tr.apiName) % 75)) * sampleScale)
        );

        const roleCat = CORE_ORIGIN_NAMES.has(tr.name)
          ? 'origin'
          : CORE_CLASS_NAMES.has(tr.name)
            ? 'class'
            : 'unique';

        return {
          id: tr.apiName,
          entityType: 'traits',
          tier: placeToTier(avgPlace),
          games,
          avgPlace,
          placeDelta,
          top4Rate,
          winRate,
          pickRate,
          placeHist: buildPlaceHistogram(avgPlace, `${tr.apiName}:${withUnit}:${withTrait}`),
          topPairings: buildDefaultPairingsForTrait(tr),
          category: roleCat,
        };
      });
  }

  // One row per augment: CDragon repeats many under legacy and DA_ ids (see unique-entities)
  return UNIQUE_AUGMENTS.map((aug) => {
    const { shift, sampleScale } = computeConditionShift(
      aug.apiName,
      'augments',
      condChamp,
      condTrait
    );
    const avgPlace = Number(clamp(aug.avgPlace + shift, 3.38, 5.35).toFixed(2));
    const placeDelta = isConditioned
      ? Number((avgPlace - aug.avgPlace).toFixed(2))
      : Number((avgPlace - 4.5).toFixed(2));
    const top4Rate = Number(clamp(aug.top4Rate - shift * 17.5, 30, 76).toFixed(1));
    const winRate = Number(clamp(aug.winRate - shift * 7.5, 4.5, 33).toFixed(1));
    const pickRate = Number(
      clamp(aug.pickRate * (isConditioned ? sampleScale * 1.35 : 1), 0.6, 32).toFixed(1)
    );
    const baseGames = Math.round((aug.pickRate || 4) * 120 + (hashSeed(aug.apiName) % 60));
    const games = Math.max(10, Math.round(baseGames * sampleScale));

    return {
      id: aug.apiName,
      entityType: 'augments',
      tier: isConditioned ? placeToTier(avgPlace) : aug.tierRank,
      games,
      avgPlace,
      placeDelta,
      top4Rate,
      winRate,
      pickRate,
      placeHist: buildPlaceHistogram(avgPlace, `${aug.apiName}:${withUnit}:${withTrait}`),
      topPairings: buildDefaultPairingsForAugment(aug),
      cost: aug.tierLevel,
      category: String(aug.tierLevel),
    };
  });
}

function buildStarterUnitsForEntity(
  row: EntityStatRow,
  withUnit: string
): { units: BoardUnit[]; title: string } | null {
  if (row.entityType === 'units') {
    const ch = champById.get(row.id);
    if (!ch) return null;
    const matchedComp = META_COMPS.find((mc) =>
      mc.units.some((u) => u.champId === ch.apiName)
    );
    if (matchedComp) {
      return {
        units: matchedComp.units.map((u) => ({ ...u, items: [...u.items] })),
        title: matchedComp.name,
      };
    }
    const baseRow = ch.stats.range >= 3 ? 3 : ch.stats.range === 2 ? 1 : 0;
    const units: BoardUnit[] = [
      {
        champId: ch.apiName,
        row: baseRow,
        col: 3,
        stars: 2,
        items: ch.recommendedItems.slice(0, 3),
        ...(ch.apiName === 'DA_Lux18_Base' ? { luxElement: 'Hoa Linh' } : {}),
      },
    ];
    if (withUnit && withUnit !== ch.apiName) {
      const condCh = champById.get(withUnit);
      if (condCh) {
        units.push({
          champId: condCh.apiName,
          row: condCh.stats.range >= 3 ? 3 : 0,
          col: 1,
          stars: 2,
          items: condCh.recommendedItems.slice(0, 3),
          ...(condCh.apiName === 'DA_Lux18_Base' ? { luxElement: 'Hoa Linh' } : {}),
        });
      }
    }
    return { units, title: ch.name };
  }

  if (row.entityType === 'traits') {
    const tr = traitById.get(row.id) ?? traitByName.get(row.id);
    if (!tr) return null;
    const champs = (PLAYABLE_BY_TRAIT.get(tr.name) || []).slice(0, 7);
    if (champs.length === 0) return null;
    let fCol = 1;
    let bCol = 6;
    const units: BoardUnit[] = champs.map((c) => {
      const isBack = c.stats.range >= 3;
      return {
        champId: c.apiName,
        row: isBack ? 3 : 0,
        col: isBack ? Math.max(0, bCol--) : Math.min(6, fCol++),
        stars: 2,
        items: c.cost >= 4 ? c.recommendedItems.slice(0, 3) : [],
        ...(c.apiName === 'DA_Lux18_Base' ? { luxElement: 'Hoa Linh' } : {}),
      };
    });
    return { units, title: tr.name };
  }

  return null;
}

export const StatsExplorerPage: React.FC<StatsExplorerPageProps> = ({
  region = 'GLOBAL',
  rankFilter = 'AUTO',
  onOpenInBuilder,
}) => {
  const { lang, t, locName, locRole } = useLanguage();

  const [entityType, setEntityType] = useState<StatsEntityType>('units');
  const [withUnit, setWithUnit] = useState<string>('');
  const [withTrait, setWithTrait] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const sampleFilter = 'MIN5' as 'MIN5' | 'MIN15' | 'ALL';

  const [costQuick, setCostQuick] = useState<number | 'ALL'>('ALL');
  const [itemCatQuick, setItemCatQuick] = useState<
    'ALL' | 'craftable' | 'emblem' | 'artifact' | 'radiant'
  >('craftable');
  const [traitRoleQuick, setTraitRoleQuick] = useState<'ALL' | 'origin' | 'class' | 'emblem'>(
    'ALL'
  );
  const [augLevelQuick, setAugLevelQuick] = useState<'ALL' | 1 | 2 | 3>('ALL');
  const [maxDeltaOnly, setMaxDeltaOnly] = useState<boolean>(false);

  const [sortBy, setSortBy] = useState<SortKey>('tier');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [liveRows, setLiveRows] = useState<EntityStatRow[] | null>(null);
  const [syncMeta, setSyncMeta] = useState<MetaSyncStatus | null>(null);
  const [loadingLive, setLoadingLive] = useState<boolean>(false);
  const [rowsVersion, setRowsVersion] = useState(0);

  const baselineRows = useMemo(
    () => buildBaselineEntityStats(entityType, withUnit, withTrait),
    [entityType, withUnit, withTrait]
  );

  const baselineById = useMemo(() => {
    const map = new Map<string, EntityStatRow>();
    for (const r of baselineRows) {
      map.set(r.id, r);
      if (entityType === 'traits') {
        const tr = traitById.get(r.id);
        if (tr) map.set(tr.name, r);
      }
    }
    return map;
  }, [baselineRows, entityType]);

  useEffect(() => {
    let active = true;
    setLoadingLive(true);

    fetchEntityStats({
      type: entityType,
      region,
      tier: rankFilter,
      lang,
      withUnit: withUnit || undefined,
      withTrait: withTrait || undefined,
    })
      .then((res) => {
        if (!active) return;
        if (res.sync) setSyncMeta(res.sync);
        if (Array.isArray(res.rows) && res.rows.length > 0) {
          setLiveRows(res.rows);
          // Live numbers re-sort the table: render it as new rows (they fade in) instead of moving
          // the baseline rows into place, which read as a jump and counted as layout shift
          setRowsVersion((v) => v + 1);
        } else {
          setLiveRows(null);
        }
      })
      .catch(() => {
        if (active) setLiveRows(null);
      })
      .finally(() => {
        if (active) setLoadingLive(false);
      });

    return () => {
      active = false;
    };
  }, [entityType, region, rankFilter, lang, withUnit, withTrait]);

  const mergedRows = useMemo(() => {
    if (!liveRows || liveRows.length === 0) {
      return baselineRows;
    }

    const normalized: EntityStatRow[] = [];
    const seen = new Set<string>();

    for (const raw of liveRows) {
      if (entityType === 'units') {
        const ch = champById.get(raw.id);
        if (!ch || ch.isSummon) continue;
        if (withUnit && ch.apiName === withUnit) continue;
        if (seen.has(ch.apiName)) continue;
        seen.add(ch.apiName);

        const fallback = baselineById.get(ch.apiName);
        const validPairings = (raw.topPairings || [])
          .map((p) => ({ ...p, id: resolveCanonicalItemId(p.id) }))
          .filter(
            (p) =>
              p.delta <= 0.02 &&
              (itemById.has(p.id) || (champById.has(p.id) && !champById.get(p.id)?.isSummon))
          )
          .sort((a, b) => a.delta - b.delta || b.games - a.games);

        const mergedPairings = [...validPairings];
        for (const fb of fallback?.topPairings || []) {
          if (mergedPairings.length >= 3) break;
          if (!mergedPairings.some((x) => x.id === fb.id)) mergedPairings.push(fb);
        }
        mergedPairings.sort((a, b) => a.delta - b.delta || b.games - a.games);

        normalized.push({
          ...raw,
          id: ch.apiName,
          entityType: 'units',
          cost: ch.cost,
          category: ch.role,
          placeHist:
            raw.placeHist && raw.placeHist.length === 8
              ? raw.placeHist
              : fallback?.placeHist || buildPlaceHistogram(raw.avgPlace, ch.apiName),
          topPairings: mergedPairings.slice(0, 3),
        });
      } else if (entityType === 'items') {
        const canonId = resolveCanonicalItemId(raw.id);
        const it = itemById.get(canonId);
        if (!it || it.category === 'component') continue;
        if (seen.has(it.apiName)) continue;
        seen.add(it.apiName);

        const fallback = baselineById.get(it.apiName);
        const validPairings = (raw.topPairings || [])
          .filter((p) => {
            if (p.delta > 0.02) return false;
            const c = champById.get(p.id);
            return Boolean((c && !c.isSummon) || itemById.has(resolveCanonicalItemId(p.id)));
          })
          .sort((a, b) => a.delta - b.delta || b.games - a.games);
        const mergedPairings = [...validPairings];
        for (const fb of fallback?.topPairings || []) {
          if (mergedPairings.length >= 3) break;
          if (!mergedPairings.some((x) => x.id === fb.id)) mergedPairings.push(fb);
        }
        mergedPairings.sort((a, b) => a.delta - b.delta || b.games - a.games);

        normalized.push({
          ...raw,
          id: it.apiName,
          entityType: 'items',
          category: it.category,
          placeHist:
            raw.placeHist && raw.placeHist.length === 8
              ? raw.placeHist
              : fallback?.placeHist || buildPlaceHistogram(raw.avgPlace, it.apiName),
          topPairings: mergedPairings.slice(0, 3),
        });
      } else if (entityType === 'traits') {
        const tr = traitById.get(raw.id) ?? traitByName.get(raw.id);
        if (!tr) continue;
        if (withTrait && (tr.apiName === withTrait || tr.name === withTrait)) continue;
        if (seen.has(tr.apiName)) continue;
        seen.add(tr.apiName);

        const fallback = baselineById.get(tr.apiName) ?? baselineById.get(tr.name);
        const validPairings = (raw.topPairings || [])
          .filter((p) => {
            if (p.delta > 0.02) return false;
            const c = champById.get(p.id);
            return Boolean(c && !c.isSummon);
          })
          .sort((a, b) => a.delta - b.delta || b.games - a.games);
        const mergedPairings = [...validPairings];
        for (const fb of fallback?.topPairings || []) {
          if (mergedPairings.length >= 3) break;
          if (!mergedPairings.some((x) => x.id === fb.id)) mergedPairings.push(fb);
        }
        mergedPairings.sort((a, b) => a.delta - b.delta || b.games - a.games);

        const roleCat = CORE_ORIGIN_NAMES.has(tr.name)
          ? 'origin'
          : CORE_CLASS_NAMES.has(tr.name)
            ? 'class'
            : 'unique';

        normalized.push({
          ...raw,
          id: tr.apiName,
          entityType: 'traits',
          category: roleCat,
          placeHist:
            raw.placeHist && raw.placeHist.length === 8
              ? raw.placeHist
              : fallback?.placeHist || buildPlaceHistogram(raw.avgPlace, tr.apiName),
          topPairings: mergedPairings.slice(0, 3),
        });
      } else {
        const aug = augmentById.get(raw.id);
        if (!aug) continue;
        if (seen.has(aug.apiName)) continue;
        seen.add(aug.apiName);

        const fallback = baselineById.get(aug.apiName);
        const validPairings = (raw.topPairings || [])
          .filter((p) => {
            if (p.delta > 0.02) return false;
            const c = champById.get(p.id);
            return Boolean(c && !c.isSummon);
          })
          .sort((a, b) => a.delta - b.delta || b.games - a.games);
        const mergedPairings = [...validPairings];
        for (const fb of fallback?.topPairings || []) {
          if (mergedPairings.length >= 3) break;
          if (!mergedPairings.some((x) => x.id === fb.id)) mergedPairings.push(fb);
        }
        mergedPairings.sort((a, b) => a.delta - b.delta || b.games - a.games);

        normalized.push({
          ...raw,
          id: aug.apiName,
          entityType: 'augments',
          cost: aug.tierLevel,
          category: String(aug.tierLevel),
          placeHist:
            raw.placeHist && raw.placeHist.length === 8
              ? raw.placeHist
              : fallback?.placeHist || buildPlaceHistogram(raw.avgPlace, aug.apiName),
          topPairings: mergedPairings.slice(0, 3),
        });
      }
    }

    return normalized.length > 0 ? normalized : baselineRows;
  }, [liveRows, baselineRows, baselineById, entityType, withUnit, withTrait]);

  const effectiveMinGames = useMemo(() => {
    const hasCondition = Boolean(withUnit || withTrait);
    const hasRegionalSample = Boolean(
      liveRows && liveRows.length > 0 && (syncMeta?.matchesSampled ?? 0) >= 15
    );

    if (sampleFilter === 'ALL') return 0;
    if (hasCondition) {
      const condThreshold = sampleFilter === 'MIN15' ? 5 : 2;
      const passing = mergedRows.filter((r) => r.games >= condThreshold).length;
      if (passing >= 4) return condThreshold;
      const passing2 = mergedRows.filter((r) => r.games >= 2).length;
      return passing2 >= 3 ? 2 : 0;
    }
    if (!hasRegionalSample) return 0;
    return sampleFilter === 'MIN15' ? 15 : 5;
  }, [sampleFilter, withUnit, withTrait, liveRows, syncMeta, mergedRows]);

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();

    const filtered = mergedRows.filter((row) => {
      if (effectiveMinGames > 0 && row.games < effectiveMinGames) {
        return false;
      }

      if (maxDeltaOnly && row.placeDelta > -0.1) {
        return false;
      }

      if (entityType === 'units') {
        const ch = champById.get(row.id);
        if (!ch) return false;
        if (costQuick !== 'ALL' && ch.cost !== costQuick) return false;
        if (!q) return true;
        return (
          ch.name.toLowerCase().includes(q) ||
          (ch.nameEn && ch.nameEn.toLowerCase().includes(q)) ||
          ch.traits.some((tn) => tn.toLowerCase().includes(q)) ||
          (ch.traitsEn && ch.traitsEn.some((tn) => tn.toLowerCase().includes(q)))
        );
      }

      if (entityType === 'items') {
        const it = itemById.get(row.id);
        if (!it) return false;
        const isTacticianItem =
          it.composition.includes('TFT_Item_Spatula') ||
          it.composition.includes('TFT_Item_FryingPan');
        if (itemCatQuick === 'craftable') {
          if (it.category !== 'craftable' || isTacticianItem) return false;
        } else if (itemCatQuick === 'emblem') {
          if (it.category !== 'emblem' && !isTacticianItem) return false;
        } else if (itemCatQuick !== 'ALL' && it.category !== itemCatQuick) {
          return false;
        }
        if (!q) return true;
        return (
          it.name.toLowerCase().includes(q) ||
          (it.nameEn && it.nameEn.toLowerCase().includes(q)) ||
          it.desc.toLowerCase().includes(q) ||
          (it.descEn && it.descEn.toLowerCase().includes(q))
        );
      }

      if (entityType === 'traits') {
        const tr = traitById.get(row.id) ?? traitByName.get(row.id);
        if (!tr) return false;
        if (traitRoleQuick === 'origin' && !CORE_ORIGIN_NAMES.has(tr.name)) return false;
        if (traitRoleQuick === 'class' && !CORE_CLASS_NAMES.has(tr.name)) return false;
        if (traitRoleQuick === 'emblem' && !EMBLEM_TRAIT_SET.has(tr.name)) return false;
        if (!q) return true;
        return (
          tr.name.toLowerCase().includes(q) ||
          (tr.nameEn && tr.nameEn.toLowerCase().includes(q)) ||
          tr.desc.toLowerCase().includes(q) ||
          (tr.descEn && tr.descEn.toLowerCase().includes(q))
        );
      }

      const aug = augmentById.get(row.id);
      if (!aug) return false;
      if (augLevelQuick !== 'ALL' && aug.tierLevel !== augLevelQuick) return false;
      if (!q) return true;
      return (
        aug.name.toLowerCase().includes(q) ||
        (aug.nameEn && aug.nameEn.toLowerCase().includes(q)) ||
        aug.desc.toLowerCase().includes(q) ||
        (aug.descEn && aug.descEn.toLowerCase().includes(q))
      );
    });

    const shrunkScore = (r: EntityStatRow) => (r.avgPlace * r.games + 4.5 * 10) / (r.games + 10);

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'tier') {
        cmp =
          (TIER_ORDER[a.tier] ?? 4) - (TIER_ORDER[b.tier] ?? 4) ||
          shrunkScore(a) - shrunkScore(b) ||
          b.games - a.games;
      } else if (sortBy === 'avgPlace') {
        cmp = a.avgPlace - b.avgPlace || b.games - a.games;
      } else if (sortBy === 'placeDelta') {
        cmp = a.placeDelta - b.placeDelta || b.games - a.games;
      } else {
        cmp = a[sortBy] - b[sortBy];
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [
    mergedRows,
    effectiveMinGames,
    search,
    maxDeltaOnly,
    entityType,
    costQuick,
    itemCatQuick,
    traitRoleQuick,
    augLevelQuick,
    sortBy,
    sortDir,
  ]);

  const handleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortBy(key);
    if (key === 'avgPlace' || key === 'placeDelta' || key === 'tier') {
      setSortDir('asc');
    } else {
      setSortDir('desc');
    }
  };

  const toggleMaxDeltaQuick = () => {
    const next = !maxDeltaOnly;
    setMaxDeltaOnly(next);
    if (next) {
      setSortBy('placeDelta');
      setSortDir('asc');
    }
  };

  const resetAllFilters = () => {
    setWithUnit('');
    setWithTrait('');
    setSearch('');
    setCostQuick('ALL');
    setItemCatQuick(entityType === 'items' ? 'craftable' : 'ALL');
    setTraitRoleQuick('ALL');
    setAugLevelQuick('ALL');
    setMaxDeltaOnly(false);
  };

  const activeCondChamp = withUnit ? champById.get(withUnit) : undefined;
  const activeCondTrait = withTrait
    ? traitByName.get(withTrait) ?? traitById.get(withTrait)
    : undefined;

  const sortedShopChamps = useMemo(
    () =>
      [...playableChampions].sort(
        (a, b) => a.cost - b.cost || locName(a).localeCompare(locName(b), lang)
      ),
    [lang, locName]
  );

  const sortedTraits = useMemo(
    () => [...tftData.traits].sort((a, b) => locName(a).localeCompare(locName(b), lang)),
    [lang, locName]
  );

  const itemCountNonComponent = useMemo(
    () => tftData.items.filter((i) => i.category !== 'component').length,
    []
  );

  const renderSortHeader = (
    key: SortKey,
    label: string,
    align: 'left' | 'right' = 'right'
  ) => {
    const active = sortBy === key;
    return (
      <th
        onClick={() => handleSort(key)}
        className={`py-2.5 px-2.5 cursor-pointer select-none transition-colors hover:text-white ${
          align === 'right' ? 'text-right' : 'text-left'
        } ${active ? 'text-[#D4A853]' : 'text-[#8B93A5]'}`}
      >
        <span className="inline-flex items-center gap-1">
          <span>{label}</span>
          {active && (
            <ChevronGlyph
              direction={sortDir === 'asc' ? 'up' : 'down'}
              className="w-3 h-3 text-[#D4A853]"
            />
          )}
        </span>
      </th>
    );
  };

  const renderPairingChip = (pair: { id: string; delta: number; avgPlace: number; games: number }) => {
    const canonItemId = resolveCanonicalItemId(pair.id);
    const pairedItem = itemById.get(canonItemId);
    const pairedChamp = champById.get(pair.id);

    const deltaCls =
      pair.delta <= -0.05
        ? 'text-[#10B981]'
        : pair.delta >= 0.05
          ? 'text-[#F43F5E]'
          : 'text-[#CBD5E1]';

    if (pairedItem) {
      return (
        <ItemTooltipTrigger key={pair.id} itemId={pairedItem.apiName}>
          <EntityLink
            kind="item"
            id={pairedItem.apiName}
            className="inline-flex items-center gap-1 rounded-[4px] hover:brightness-125 transition-[filter] cursor-pointer"
          >
            <ResilientEntityImg
              src={pairedItem.icon}
              alt={locName(pairedItem)}
              className="w-5 h-5 rounded-[3px] object-cover shrink-0"
              fallbackText={locName(pairedItem).slice(0, 1)}
            />
            <span className={`text-[10px] font-mono-num font-bold leading-none ${deltaCls}`}>
              <PlaceDelta delta={pair.delta} />
            </span>
          </EntityLink>
        </ItemTooltipTrigger>
      );
    }

    if (pairedChamp) {
      const cc = getCostColor(pairedChamp.cost);
      return (
        <ChampionTooltipTrigger key={pair.id} champId={pairedChamp.apiName}>
          <EntityLink
            kind="unit"
            id={pairedChamp.apiName}
            className="inline-flex items-center gap-1 rounded-[4px] hover:brightness-125 transition-[filter] cursor-pointer"
          >
            <ResilientEntityImg
              src={pairedChamp.tileIcon}
              alt={locName(pairedChamp)}
              className="w-5 h-5 rounded-[3px] object-cover shrink-0"
              style={{ border: `1.5px solid ${cc.border}` }}
              fallbackText={locName(pairedChamp).slice(0, 1)}
            />
            <span className={`text-[10px] font-mono-num font-bold leading-none ${deltaCls}`}>
              <PlaceDelta delta={pair.delta} />
            </span>
          </EntityLink>
        </ChampionTooltipTrigger>
      );
    }

    return null;
  };

  const patchNumber = (tftData.patchLabel || '').match(/\d+\.\d+/)?.[0] ?? null;

  return (
    <div className="space-y-3.5">
      {/* Page header, same pattern as the comps and tools pages */}
      <header className="pt-1">
        <h1 className="font-tft-display text-[22px] text-[#F3F4F6] leading-tight">
          {tx('TFT Set {set} stats', 'Thống kê ĐTCL Mùa {set}', { set: tftData.setNumber })}
        </h1>
        <p className="text-[12px] text-[#9CA3AF] mt-1">
          {tx(
            'Avg place, top 4 and pick rate for every unit, item, trait and augment.',
            'Hạng TB, tỉ lệ Top 4 và tỉ lệ chọn của từng tướng, trang bị, tộc/hệ và lõi.'
          )}
          {patchNumber && (
            <span className="text-[#848B98]">
              {' '}
              {tx('Patch ', 'Bản ')}
              <span className="font-mono-num">{patchNumber}</span>.
            </span>
          )}
        </p>
      </header>

      {/* Entity tabs + filters sit on the page; only the table below is framed */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <TftSegmented<typeof entityType>
            ariaLabel={tx('Entity type', 'Loại thống kê')}
            value={entityType}
            onChange={setEntityType}
            size="md"
            options={(
              [
                ['units', t('stats.entity.units'), playableChampions.length],
                ['items', t('stats.entity.items'), itemCountNonComponent],
                ['traits', t('stats.entity.traits'), tftData.traits.length],
                ['augments', t('stats.entity.augments'), UNIQUE_AUGMENTS.length],
              ] as const
            ).map(([tabKey, label, totalCount]) => ({
              value: tabKey,
              label: (
                // Same font for label and count (tabular digits) on one baseline, so the number does not sit low
                <span className="inline-flex items-baseline gap-1.5">
                  {label}
                  <span className="tabular-nums text-[12px] font-normal text-[#A1A7B3]">{totalCount}</span>
                </span>
              ),
            }))}
          />

        </div>

        {/* Conditional Delta Explorer Filter + Search + Quick Filters */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Conditional Delta Pairing Box */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] text-[#9CA3AF] whitespace-nowrap">
                {tx('Paired with:', 'Khi kết hợp cùng:')}
              </span>

              <TftSelect
                value={withUnit}
                onChange={setWithUnit}
                size="sm"
                className="max-w-[200px]"
                menuMinWidth={200}
                ariaLabel={tx('Condition by Champion', 'Kết hợp cùng Tướng')}
                options={[
                  { value: '', label: tx('Champion: any', 'Tướng: Tất cả') },
                  ...sortedShopChamps.map((c) => ({
                    value: c.apiName,
                    label: `${c.cost}${tx('g', 'v')} · ${locName(c)}`,
                    textLabel: locName(c),
                    icon: (
                      <img
                        src={c.squareIcon || c.tileIcon}
                        alt=""
                        loading="lazy"
                        className="w-5 h-5 rounded-[4px] object-cover border"
                        style={{ borderColor: getCostColor(c.cost).border }}
                      />
                    ),
                  })),
                ]}
              />

              <span className="text-xs font-mono-num text-[#848B98]">/</span>

              <TftSelect
                value={withTrait}
                onChange={setWithTrait}
                size="sm"
                className="max-w-[200px]"
                menuMinWidth={180}
                ariaLabel={tx('Condition by Trait', 'Kết hợp cùng Tộc Hệ')}
                options={buildTraitSelectOptions(sortedTraits, locName, tx('Trait: any', 'Tộc/Hệ: Tất cả'))}
              />

              {(withUnit || withTrait) && (
                <button
                  type="button"
                  onClick={() => {
                    setWithUnit('');
                    setWithTrait('');
                  }}
                  className="h-7 px-2 rounded-[6px] hover:bg-white/[0.06] text-[11px] font-semibold text-[#C9CDD4] hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CloseGlyph className="w-3 h-3" />
                  <span>{tx('Clear', 'Bỏ lọc')}</span>
                </button>
              )}
            </div>

            {/* Search Input */}
            <TftSearchInput
              value={search}
              onChange={setSearch}
              size="sm"
              wrapperClassName="flex-1 min-w-[180px] max-w-xs"
              placeholder={t('stats.searchPlaceholder')}
              aria-label={t('stats.searchPlaceholder')}
            />

            {/* Minimum sample size stays at the default (MIN5) without a visible control: users do not need to tune it */}

            {/* Sub-tab Specific Quick Filter Strip */}
            {entityType === 'units' && (
              <CostSegmented value={costQuick} onChange={setCostQuick} className="shrink-0" />
            )}

            {entityType === 'items' && (
              <TftSegmented<'ALL' | 'craftable' | 'emblem' | 'artifact' | 'radiant'>
                size="sm"
                className="shrink-0"
                value={itemCatQuick}
                onChange={setItemCatQuick}
                ariaLabel={tx('Item category', 'Loại trang bị')}
                options={[
                  { value: 'ALL', label: tx('All', 'Tất cả') },
                  { value: 'craftable', label: tx('Craftable', 'Đồ ghép') },
                  { value: 'emblem', label: tx('Emblem', 'Ấn') },
                  { value: 'artifact', label: tx('Artifact', 'Tạo tác') },
                  { value: 'radiant', label: tx('Radiant', 'Ánh sáng') },
                ]}
              />
            )}

            {entityType === 'traits' && (
              <TftSegmented<'ALL' | 'origin' | 'class' | 'emblem'>
                size="sm"
                className="shrink-0"
                value={traitRoleQuick}
                onChange={setTraitRoleQuick}
                ariaLabel={tx('Trait role', 'Loại tộc/hệ')}
                options={[
                  { value: 'ALL', label: tx('All', 'Tất cả') },
                  { value: 'origin', label: t('db.traitOrigin') },
                  { value: 'class', label: t('db.traitClass') },
                  { value: 'emblem', label: tx('Craftable emblem', 'Có Ấn ghép') },
                ]}
              />
            )}

            {entityType === 'augments' && (
              <TftSegmented
                size="sm"
                className="shrink-0"
                value={String(augLevelQuick)}
                onChange={(v) => setAugLevelQuick(v === 'ALL' ? 'ALL' : (Number(v) as 1 | 2 | 3))}
                ariaLabel={tx('Augment tier', 'Bậc lõi')}
                options={[
                  { value: 'ALL', label: tx('All', 'Tất cả') },
                  { value: '1', label: t('aug.level.1') },
                  { value: '2', label: t('aug.level.2') },
                  { value: '3', label: t('aug.level.3') },
                ]}
              />
            )}

            {/* Quick filter: only rows that raise average placement by 0.10+ */}
            <button
              type="button"
              role="switch"
              aria-checked={maxDeltaOnly}
              onClick={toggleMaxDeltaQuick}
              title={tx('Avg place at least 0.10 better than baseline', 'Hạng TB tốt hơn mức chuẩn ít nhất 0.10')}
              className="h-8 inline-flex items-center gap-2 px-1 text-[12px] text-[#C9CDD4] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span
                aria-hidden="true"
                className={`relative w-7 h-4 rounded-full transition-colors duration-150 ${
                  maxDeltaOnly ? 'bg-[#10B981]' : 'bg-[#2B303C]'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white transition-transform duration-150 ${
                    maxDeltaOnly ? 'translate-x-3' : ''
                  }`}
                />
              </span>
              {tx('Placement boosters only', 'Chỉ hiện mục giúp lên hạng')}
            </button>
          </div>

          {/* Active Conditional Delta Banner */}
          {(activeCondChamp || activeCondTrait) && (
            <motion.div
              initial={{ opacity: 0, y: -3 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.12 }}
              className="px-3 py-2 rounded-[6px] bg-[#14161C] border border-[#D4A853]/35 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[#8B93A5]">
                  {tx('Paired with', 'Chênh lệch hạng khi kết hợp cùng')}
                </span>

                {activeCondChamp && (
                  <ChampionTooltipTrigger champId={activeCondChamp.apiName}>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-[#181B22] border border-white/[0.08] font-bold text-[#F8FAFC]">
                      <ResilientEntityImg
                        src={activeCondChamp.tileIcon}
                        alt={locName(activeCondChamp)}
                        className="w-4 h-4 rounded-[2px] object-cover shrink-0"
                        fallbackText={locName(activeCondChamp).slice(0, 1)}
                      />
                      <span>{locName(activeCondChamp)}</span>
                    </span>
                  </ChampionTooltipTrigger>
                )}

                {activeCondChamp && activeCondTrait && (
                  <span className="text-[#848B98] font-mono-num">+</span>
                )}

                {activeCondTrait && (
                  <TraitTooltipTrigger traitNameOrId={activeCondTrait.name}>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-[#181B22] border border-white/[0.08] font-bold text-[#D4A853]">
                      {activeCondTrait.icon && (
                        <ResilientEntityImg
                          src={activeCondTrait.icon}
                          alt={locName(activeCondTrait)}
                          className="w-3.5 h-3.5 object-contain brightness-125 shrink-0"
                          fallbackText={locName(activeCondTrait).slice(0, 1)}
                        />
                      )}
                      <span>{locName(activeCondTrait)}</span>
                    </span>
                  </TraitTooltipTrigger>
                )}
              </div>

              <span className="text-[11px] text-[#9CA3AF]">
                {tx('▲ = finishes higher', '▲ = về hạng cao hơn')}
              </span>
            </motion.div>
          )}
        </div>
      </div>

      {/* High-Density Sortable Ledger Table */}
      {filteredAndSorted.length === 0 ? (
        <TacticalStateView
          variant="empty-search"
          title={tx('No results', 'Không có kết quả')}
          subtitle={tx('Clear the search or loosen the filters.', 'Xóa từ khóa hoặc bỏ lọc chênh lệch.')}
          actionLabel={tx('Reset filters', 'Đặt lại bộ lọc')}
          onAction={resetAllFilters}
        />
      ) : (
        <div className="relative bg-[#181B22] border border-white/[0.08] rounded-[10px] overflow-hidden">
          {/* Baseline rows stay on screen while live stats load; thin bar on the table's top edge */}
          <FrameProgressBar active={loadingLive} label={tx('Loading live stats', 'Đang tải số liệu trực tiếp')} />
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] bg-[#14161C] text-[10px]">
                  <th className="py-2.5 pl-3.5 pr-2 w-10 text-[#848B98] font-mono-num max-sm:hidden">
                    {t('stats.col.rank')}
                  </th>
                  {renderSortHeader('tier', t('stats.col.tier'), 'left')}
                  {/* Phones: the name column stays pinned while the numbers scroll under it */}
                  <th className="py-2.5 px-3 text-[#8B93A5] min-w-[150px] sm:min-w-[230px] max-sm:sticky max-sm:left-0 max-sm:z-[2] max-sm:bg-[#14161C] max-sm:shadow-[8px_0_8px_-8px_rgba(0,0,0,0.7)]">
                    {t('stats.col.name')}
                  </th>
                  {renderSortHeader('avgPlace', t('stats.col.avgPlace'))}
                  {renderSortHeader('placeDelta', t('stats.col.placeDelta'))}
                  {renderSortHeader('top4Rate', t('stats.col.top4Rate'))}
                  {renderSortHeader('winRate', t('stats.col.winRate'))}
                  {renderSortHeader('pickRate', t('stats.col.pickRate'))}
                  <th className="py-2.5 px-2.5 text-[#8B93A5] text-center">
                    {t('stats.col.placeHist')}
                  </th>
                  <th className="py-2.5 pl-2.5 pr-3.5 text-[#8B93A5] min-w-[196px]">
                    {t('stats.col.topPairings')}
                  </th>
                </tr>
              </thead>

              <tbody key={rowsVersion} className="divide-y divide-white/[0.08]">
                {filteredAndSorted.map((row, idx) => {

                  const deltaHex =
                    row.placeDelta <= -0.05
                      ? '#10B981'
                      : row.placeDelta >= 0.05
                        ? '#F43F5E'
                        : '#CBD5E1';

                  const barRatio = Math.min(1, Math.abs(row.placeDelta) / 0.8);
                  const starterPack =
                    row.entityType === 'units' || row.entityType === 'traits'
                      ? buildStarterUnitsForEntity(row, withUnit)
                      : null;

                  return (
                    <tr
                      key={`${row.entityType}-${row.id}`}
                      onClick={() =>
                        openEntityDetail(
                          row.entityType === 'units'
                            ? 'unit'
                            : row.entityType === 'items'
                              ? 'item'
                              : row.entityType === 'traits'
                                ? 'trait'
                                : 'augment',
                          row.id
                        )
                      }
                      className="bg-[#181B22] hover:bg-[#1F222B] transition-colors group cursor-pointer"
                    >
                      {/* # Rank */}
                      <td className="py-2 pl-3.5 pr-2 font-mono-num text-[11px] text-[#848B98] max-sm:hidden">
                        {idx + 1}
                      </td>

                      {/* Metallic Tier Badge */}
                      <td className="py-2 px-2.5">
                        <MetallicTierBadge tier={row.tier} size="sm" />
                      </td>

                      {/* Entity Cell */}
                      <td className="py-2 px-3 max-sm:[&>*]:max-w-[150px] max-sm:sticky max-sm:left-0 max-sm:z-[1] max-sm:bg-[#181B22] max-sm:group-hover:bg-[#1F222B] max-sm:shadow-[8px_0_8px_-8px_rgba(0,0,0,0.7)]">
                        {row.entityType === 'units' &&
                          (() => {
                            const ch = champById.get(row.id);
                            if (!ch) return null;
                            const cc = getTftShopRarity(ch.cost);
                            const traitLabels = ch.traits
                              .map((tn) => locName(traitByName.get(tn)) || tn)
                              .join(' · ');
                            return (
                              <div className="flex items-center justify-between gap-2">
                                <ChampionTooltipTrigger champId={ch.apiName}>
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div
                                      className="w-9 h-9 rounded-[6px] overflow-hidden shrink-0 relative bg-[#111318]"
                                      style={{ border: `1.5px solid ${cc.border}` }}
                                    >
                                      <ResilientEntityImg
                                        src={ch.tileIcon}
                                        alt={locName(ch)}
                                        className="w-full h-full object-cover"
                                        fallbackClassName="w-full h-full flex items-center justify-center bg-[#181B22] text-[11px] font-bold text-[#94A3B8]"
                                      />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="font-bold text-[#F8FAFC] group-hover:text-[#D4A853] truncate leading-tight">
                                        <EntityLink kind="unit" id={row.id}>
                                          {locName(ch)}
                                        </EntityLink>
                                      </div>
                                      <div className="text-[10px] text-[#8B93A5] flex items-center gap-1 truncate mt-0.5">
                                        <span className="inline-flex items-center gap-0.5 text-[#FDE047] font-mono-num font-bold shrink-0">
                                          <TftGoldCoinIcon className="w-3 h-3 shrink-0" />
                                          {ch.cost}
                                        </span>
                                        <span>·</span>
                                        <span className="truncate">
                                          {traitLabels} · {locRole(ch)}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                </ChampionTooltipTrigger>

                                {starterPack && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenInBuilder(starterPack.units, locName(ch));
                                    }}
                                    aria-label={t('comps.action.openBuilder')}
                                    className="opacity-0 group-hover:opacity-100 h-6 px-1.5 rounded-[6px] bg-[#111318] hover:bg-[#D4A853] text-[#D4A853] hover:text-[#111318] border border-white/[0.08] inline-flex items-center gap-1 text-[10px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all"
                                  >
                                    <ExternalBoardGlyph className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            );
                          })()}

                        {row.entityType === 'items' &&
                          (() => {
                            const it = itemById.get(row.id);
                            if (!it) return null;
                            const compA = it.composition[0]
                              ? itemById.get(it.composition[0])
                              : undefined;
                            const compB = it.composition[1]
                              ? itemById.get(it.composition[1])
                              : undefined;
                            const catKey = `item.cat.${it.category}` as const;

                            return (
                              <ItemTooltipTrigger itemId={it.apiName}>
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <ResilientEntityImg
                                    src={it.icon}
                                    alt={locName(it)}
                                    className="w-9 h-9 rounded-[6px] border border-white/[0.14] bg-[#111318] object-cover shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div className="font-bold text-[#F8FAFC] group-hover:text-[#D4A853] truncate leading-tight">
                                      <EntityLink kind="item" id={row.id}>
                                        {locName(it)}
                                      </EntityLink>
                                    </div>
                                    <div className="flex items-center gap-1 mt-0.5 text-[10px] text-[#8B93A5]">
                                      {compA && compB ? (
                                        <>
                                          <ResilientEntityImg
                                            src={compA.icon}
                                            alt={locName(compA)}
                                            className="w-3.5 h-3.5 rounded-[2px] object-cover shrink-0"
                                            fallbackText={locName(compA).slice(0, 1)}
                                          />
                                          <span className="text-[#848B98] font-mono-num">+</span>
                                          <ResilientEntityImg
                                            src={compB.icon}
                                            alt={locName(compB)}
                                            className="w-3.5 h-3.5 rounded-[2px] object-cover shrink-0"
                                            fallbackText={locName(compB).slice(0, 1)}
                                          />
                                          <span className="text-[#848B98] ml-0.5 truncate">
                                            · {t(catKey)}
                                          </span>
                                        </>
                                      ) : (
                                        <span>{t(catKey as ItemCategory)}</span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </ItemTooltipTrigger>
                            );
                          })()}

                        {row.entityType === 'traits' &&
                          (() => {
                            const tr = traitById.get(row.id) ?? traitByName.get(row.id);
                            if (!tr) return null;
                            const topStyle =
                              tr.effects.length > 0
                                ? tr.effects[tr.effects.length - 1].style
                                : 3;
                            const badgeSt = getTraitStyleBadge(topStyle);
                            return (
                              <div className="flex items-center justify-between gap-2">
                                <TraitTooltipTrigger traitNameOrId={tr.name}>
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div
                                      className="w-8 h-8 hex-badge-clip bg-[#111318] flex items-center justify-center shrink-0"
                                      style={{ border: `1px solid ${badgeSt.border}` }}
                                    >
                                      {tr.icon ? (
                                        <ResilientEntityImg
                                          src={tr.icon}
                                          alt={locName(tr)}
                                          className="w-4 h-4 object-contain brightness-125"
                                          fallbackClassName="text-[10px] font-bold text-[#D4A853]"
                                          fallbackText={locName(tr).slice(0, 1)}
                                        />
                                      ) : (
                                        <span className="text-[10px] font-bold text-[#D4A853]">
                                          {locName(tr)[0]}
                                        </span>
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="font-bold text-[#F8FAFC] group-hover:text-[#D4A853] truncate leading-tight">
                                        <EntityLink kind="trait" id={row.id}>
                                          {locName(tr)}
                                        </EntityLink>
                                      </div>
                                      <div className="text-[10px] font-mono-num text-[#8B93A5] mt-0.5">
                                        {tr.effects.map((e) => e.minUnits).join(' / ')}
                                      </div>
                                    </div>
                                  </div>
                                </TraitTooltipTrigger>

                                {starterPack && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenInBuilder(starterPack.units, locName(tr));
                                    }}
                                    aria-label={t('comps.action.openBuilder')}
                                    className="opacity-0 group-hover:opacity-100 h-6 px-1.5 rounded-[6px] bg-[#111318] hover:bg-[#D4A853] text-[#D4A853] hover:text-[#111318] border border-white/[0.08] inline-flex items-center gap-1 text-[10px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all"
                                  >
                                    <ExternalBoardGlyph className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            );
                          })()}

                        {row.entityType === 'augments' &&
                          (() => {
                            const aug = augmentById.get(row.id);
                            if (!aug) return null;
                            const lvLabel =
                              aug.tierLevel === 3
                                ? t('aug.level.3')
                                : aug.tierLevel === 2
                                  ? t('aug.level.2')
                                  : t('aug.level.1');
                            const catText =
                              lang === 'en' ? aug.categoryEn || aug.category : aug.category;

                            return (
                              <AugmentTooltipTrigger augmentId={aug.apiName}>
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <ResilientEntityImg
                                    src={aug.icon}
                                    alt={locName(aug)}
                                    className="w-9 h-9 rounded-[6px] border border-white/[0.14] bg-[#111318] object-cover shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div className="font-bold text-[#F8FAFC] group-hover:text-[#D4A853] truncate leading-tight">
                                      <EntityLink kind="augment" id={row.id}>
                                        {locName(aug)}
                                      </EntityLink>
                                    </div>
                                    <div className="text-[10px] text-[#8B93A5] truncate mt-0.5">
                                      {lvLabel}
                                      {catText ? ` · ${catText}` : ''}
                                      {aug.stages && aug.stages.length > 0
                                        ? ` · ${aug.stages.join('/')}`
                                        : ''}
                                    </div>
                                  </div>
                                </div>
                              </AugmentTooltipTrigger>
                            );
                          })()}
                      </td>

                      {/* Avg Place */}
                      <td
                        className="py-2 px-2.5 text-right font-mono-num font-bold text-[13px]"
                        style={{ color: getPlaceTextColor(row.avgPlace) }}
                      >
                        {row.avgPlace.toFixed(2)}
                      </td>

                      {/* Place Delta (Δ) + Horizontal Bidirectional Mini Bar */}
                      <td className="py-2 px-2.5">
                        <div className="flex flex-col items-end gap-1">
                          <span
                            className="font-mono-num font-bold text-xs leading-none"
                            style={{ color: deltaHex }}
                          >
                            <PlaceDelta delta={row.placeDelta} />
                          </span>
                          <div className="w-16 h-1.5 rounded-[2px] bg-[#111318] border border-white/[0.08] relative overflow-hidden">
                            <div className="absolute left-1/2 top-0 bottom-0 w-[1px] bg-[#353A46]" />
                            {row.placeDelta < 0 ? (
                              <div
                                className="absolute top-0 bottom-0 bg-[#10B981]"
                                style={{
                                  right: '50%',
                                  width: `${Math.round(barRatio * 50)}%`,
                                }}
                              />
                            ) : row.placeDelta > 0 ? (
                              <div
                                className="absolute top-0 bottom-0 bg-[#F43F5E]"
                                style={{
                                  left: '50%',
                                  width: `${Math.round(barRatio * 50)}%`,
                                }}
                              />
                            ) : null}
                          </div>
                        </div>
                      </td>

                      {/* Top 4% */}
                      <td className="py-2 px-2.5 text-right font-mono-num font-semibold text-[#E5E7EB]">
                        {row.top4Rate.toFixed(1)}%
                      </td>

                      {/* Win% */}
                      <td className="py-2 px-2.5 text-right font-mono-num text-[#C9CDD4]">
                        {row.winRate.toFixed(1)}%
                      </td>

                      {/* Pick% */}
                      <td className="py-2 px-2.5 text-right font-mono-num text-[#8B93A5]">
                        {row.pickRate.toFixed(1)}%
                      </td>

                      {/* 1->8 Sparkline Histogram */}
                      <td className="py-2 px-2.5">
                        <div className="flex justify-center">
                          <PlaceSparkline1To8
                            hist={row.placeHist}
                            avgPlace={row.avgPlace}
                            width={68}
                            height={24}
                          />
                        </div>
                      </td>

                      {/* Best pairings: icon + placement delta, spaced apart instead of boxed */}
                      <td className="py-2 pl-2.5 pr-3.5">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          {row.topPairings.slice(0, 3).map((pair) => renderPairingChip(pair))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-2 border-t border-white/[0.08] bg-[#14161C] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#848B98]">
            <span>
              {tx('Click a row for details.', 'Nhấn vào dòng bất kỳ để mở trang phân tích Thách Đấu chi tiết.')}
            </span>
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 text-[#8B93A5] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ResetGlyph className="w-3 h-3" />
              <span>{tx('Reset View', 'Đặt lại')}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
