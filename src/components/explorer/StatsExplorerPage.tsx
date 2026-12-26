import { ChampionImage } from '../common/ChampionImage';
import { UnitCostTag } from '../common/UnitCostTag';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CostSegmented } from '../primitives/CostSegmented';
import { UNIQUE_AUGMENTS } from '../database/unique-entities';
import { motion } from 'framer-motion';
import {
  augmentById,
  champById,
  getPlaceTextColor,
  itemById,
  playableChampions,
  resolveCanonicalItemId,
  tftData,
  traitById,
  traitByName,
  costRingStyle,
} from '../../data/gameData';
import { TraitHexCrest } from '../primitives/TraitHexCrest';
import { traitKind } from '../../lib/trait-kind';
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
  TierRank,
} from '../../types/tft';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { fetchEntityStats, retryWhenOnline } from '../../utils/apiClient';
import { rankBySearch, searchRank, searchRankCeiling } from '../../lib/search/fold-search';
import { openEntityDetail } from '../details/detailTypes';
import { EntityLink } from '../common/EntityLink';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { PlaceSparkline1To8 } from '../primitives/PlaceSparkline1To8';
import { LoadFailedNotice, LoadFailedState, TacticalStateView } from '../primitives/TacticalStateView';
import { DelayedReveal, LoadingStatus, Skeleton, SkeletonLine } from '../primitives/loading-states';
import { TftSelect } from '../primitives/TftSelect';
import { RankFilterSelect } from '../rank-filter-select';
import { RegionFilterSelect } from '../region-filter-select';
import type { RankFilter } from '../Navbar';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSegmented } from '../primitives/TftSegmented';
import {
  AugmentTooltipTrigger,
  ChampionTooltipTrigger,
  ItemTooltipTrigger,
  TraitTooltipTrigger,
  useResilientImg,
} from '../common/TftTooltip';
import { ChevronIcon, CloseIcon, ExternalLinkIcon, FilterIcon, ResetIcon } from '../common/ui-icons';
import { PlaceDelta } from '../primitives/PlaceDelta';
import { buildTraitSelectOptions } from '../primitives/trait-select-options';
import { useDebouncedSearch } from '../../lib/ui/use-debounced-search';
import { useIsPhone } from '../../lib/ui/use-is-phone';
import { MobileSheet, SheetStagger } from '../common/mobile-sheet';
import { FILTER_ACTIVE_TRIGGER } from '../primitives/filter-trigger-style';
import { StatsPhoneList } from './stats-phone-list';

export interface StatsExplorerPageProps {
  region?: StatsRegion;
  onRegionChange?: (region: StatsRegion) => void;
  rankFilter?: string;
  onRankFilterChange?: (rank: RankFilter) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
}

const ResilientEntityImg: React.FC<{
  src?: string;
  alt: string;
  className: string;
  style?: React.CSSProperties;
  fallbackClassName?: string;
  fallbackText?: string;
  /** Marks this image as the only part of its row that opens the row's tooltip */
  'data-tooltip-hotspot'?: boolean;
}> = ({ src, alt, className, style, fallbackClassName, fallbackText, 'data-tooltip-hotspot': hotspot }) => {
  const { resolvedSrc, err, retrying, retryCount, handleError } = useResilientImg(src);
  if (!resolvedSrc || err || retrying) {
    const label = (fallbackText ?? alt.slice(0, 2)).toUpperCase();
    return (
      <span
        data-tooltip-hotspot={hotspot || undefined}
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
      data-tooltip-hotspot={hotspot || undefined}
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
  'S+': -1,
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
/** Set 18 name lists: only used when the dataset has no per-trait kind (Set 19+ has one). */
const LEGACY_TRAIT_KINDS = { origins: CORE_ORIGIN_NAMES, classes: CORE_CLASS_NAMES };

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

/**
 * Search + tier filter shared by the stats table and the stats-free augment list (accent-insensitive).
 * Here search only filters (searchRank ≥ 0: short words stay out of descriptions); the table keeps the
 * column order the user sorted by.
 */
function augmentSearchRank(aug: Augment, q: string, level: 'ALL' | 1 | 2 | 3, localName?: string): number {
  if (level !== 'ALL' && aug.tierLevel !== level) return -1;
  if (!q) return 0;
  return searchRank(q, aug, [localName, aug.name, aug.nameEn], [aug.desc, aug.descEn]);
}

/**
 * Row "Xếp bài" shortcut: revealed on row hover with a mouse, always shown on touch screens (hover never
 * fires there, and an invisible button still took taps meant for the row) and on keyboard focus
 * (audit 10/12/2026 P2-24).
 */
const BUILDER_BUTTON =
  'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 outline-none focus-visible:ring-1 focus-visible:ring-white/55 h-6 px-1.5 rounded-[6px] bg-[#111318] hover:bg-[#D4A853] text-[#D4A853] hover:text-[#111318] inline-flex items-center gap-1 text-[10px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all';

const SKELETON_NAME_WIDTHS = ['w-32', 'w-24', 'w-36', 'w-28', 'w-32', 'w-20', 'w-36', 'w-28', 'w-24', 'w-32'];

/** First load of a view: rows shaped like the table's (same height and hairlines), no numbers. */
const ExplorerTableSkeleton: React.FC<{ label: string }> = ({ label }) => (
  <div aria-busy="true" className="min-h-[540px] bg-[#181B22] rounded-[10px] overflow-hidden">
    <DelayedReveal>
      <div aria-hidden="true" className="h-9 bg-[#14161C]" />
      <div aria-hidden="true" className="">
        {SKELETON_NAME_WIDTHS.map((w, i) => (
          <div key={i} className="flex items-center gap-3 px-3.5 h-[53px]">
            <Skeleton className="w-6 h-6 rounded-[6px] shrink-0" />
            <Skeleton className="w-9 h-9 rounded-[6px] shrink-0" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <SkeletonLine className={w} />
              <SkeletonLine className="w-16" />
            </div>
            <div className="hidden sm:flex items-center gap-8 pr-2">
              <SkeletonLine className="w-9" />
              <SkeletonLine className="w-9" />
              <SkeletonLine className="w-9" />
              <SkeletonLine className="w-9" />
            </div>
          </div>
        ))}
      </div>
    </DelayedReveal>
    <LoadingStatus label={label} />
  </div>
);

/**
 * Augments with their description and no numbers. Riot's match API does not report augments, so there
 * is nothing observed to rank them by; this is what the tab shows until real picks exist.
 */
const AugmentInfoList: React.FC<{ augments: Augment[] }> = ({ augments }) => {
  const { lang, t, locName, locDesc } = useLanguage();
  return (
    <div className="bg-[#181B22] rounded-[10px] overflow-hidden">
      <p className="px-4 pt-3 pb-1 text-[12px] text-[#8B93A5]">
        {tx(
          'Each augment with its tier, type and the stages it can appear at.',
          'Danh sách lõi kèm bậc, loại và vòng có thể xuất hiện.'
        )}
      </p>
      <ul className="">
        {augments.map((aug) => {
          const lvLabel = t(`aug.level.${aug.tierLevel}` as const);
          const catText = lang === 'en' ? aug.categoryEn || aug.category : aug.category;
          return (
            <li key={aug.apiName}>
              <AugmentTooltipTrigger augmentId={aug.apiName} className="block">
                <div
                  onClick={() => openEntityDetail('augment', aug.apiName)}
                  className="flex items-center gap-3 px-2.5 sm:px-4 py-2.5 hover:bg-[#1F222B] transition-colors cursor-pointer group"
                >
                  <span data-tooltip-hotspot className="contents">
                    <ResilientEntityImg
                      src={aug.icon}
                      alt={locName(aug)}
                      className="w-9 h-9 rounded-[6px] bg-[#111318] object-cover shrink-0"
                    />
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-[13px] text-[#F8FAFC] group-hover:text-[#D4A853] truncate leading-tight">
                      <EntityLink kind="augment" id={aug.apiName}>
                        {locName(aug)}
                      </EntityLink>
                      {/* Phones: a line of its own, or a long name pushes the rounds off the row */}
                      <span className="sm:ml-2 max-sm:block max-sm:mt-0.5 text-[12px] font-normal text-[#8B93A5]">
                        {lvLabel}
                        {catText ? ` · ${catText}` : ''}
                        {aug.stages && aug.stages.length > 0 ? ` · ${aug.stages.join('/')}` : ''}
                      </span>
                    </div>
                    <div className="text-[12px] text-[#8B93A5] truncate mt-0.5">{locDesc(aug)}</div>
                  </div>
                </div>
              </AugmentTooltipTrigger>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

const ENTITY_TYPES: readonly StatsEntityType[] = ['units', 'items', 'traits', 'augments'];
/** Item filter list: finished items first, then radiant, emblem, artifact */
const ITEM_FILTER_ORDER: readonly ItemCategory[] = ['craftable', 'radiant', 'emblem', 'artifact'];

interface ExplorerFilters {
  type: StatsEntityType;
  /** Champion apiName */
  unit: string;
  /** Trait name (what the trait select holds) */
  trait: string;
  /** Item apiName */
  item: string;
}

/**
 * Filters kept in the URL (?type=items&unit=TFT18_Ahri&trait=…&item=…) so a view can be shared.
 * Region and rank (?region=, ?tier=) belong to the app shell. Unknown ids fall back to "any".
 */
function readExplorerFilters(): ExplorerFilters {
  const out: ExplorerFilters = { type: 'units', unit: '', trait: '', item: '' };
  if (typeof window === 'undefined') return out;
  const params = new URLSearchParams(window.location.search);
  const type = (params.get('type') ?? '').toLowerCase() as StatsEntityType;
  if (ENTITY_TYPES.includes(type)) out.type = type;
  out.unit = champById.get(params.get('unit') ?? '')?.apiName ?? '';
  const traitRaw = params.get('trait') ?? '';
  out.trait = (traitById.get(traitRaw) ?? traitByName.get(traitRaw))?.name ?? '';
  const itemRaw = params.get('item');
  out.item = itemRaw ? itemById.get(resolveCanonicalItemId(itemRaw))?.apiName ?? '' : '';
  return out;
}

/** Mirror the filters into the URL (replace: filtering never adds history entries) */
function writeExplorerFilters(filters: ExplorerFilters): void {
  const url = new URL(window.location.href);
  const set = (key: string, value: string) => {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  };
  set('type', filters.type === 'units' ? '' : filters.type);
  set('unit', filters.unit);
  // The trait select holds the display name; the URL carries the apiName so links survive a language change
  set('trait', filters.trait ? traitByName.get(filters.trait)?.apiName ?? filters.trait : '');
  set('item', filters.item);
  const next = `${url.pathname}${url.search}${url.hash}`;
  if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
    window.history.replaceState(window.history.state, '', next);
  }
}

/** Stats row type → detail page kind */
const DETAIL_KIND = { units: 'unit', items: 'item', traits: 'trait', augments: 'augment' } as const;

export const StatsExplorerPage: React.FC<StatsExplorerPageProps> = ({
  region = 'GLOBAL',
  onRegionChange,
  rankFilter = 'AUTO',
  onRankFilterChange,
  onOpenInBuilder,
}) => {
  const { lang, t, locName, locRole } = useLanguage();
  const isPhone = useIsPhone();
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const [initialFilters] = useState(readExplorerFilters);
  const [entityType, setEntityType] = useState<StatsEntityType>(initialFilters.type);
  const [withUnit, setWithUnit] = useState<string>(initialFilters.unit);
  const [withTrait, setWithTrait] = useState<string>(initialFilters.trait);
  const [withItem, setWithItem] = useState<string>(initialFilters.item);
  const [searchInput, setSearch] = useState<string>('');
  const search = useDebouncedSearch(searchInput);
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

  // Live rows tagged with the view they were fetched for: a view whose request has not settled shows a
  // skeleton, never rows of another view (and never bundled or invented numbers)
  // `failed`: the request errored or timed out, so empty rows mean "not loaded", not "not enough games"
  const [liveView, setLiveView] = useState<{ key: string; rows: EntityStatRow[]; failed?: boolean } | null>(null);
  const [syncMeta, setSyncMeta] = useState<MetaSyncStatus | null>(null);
  const [rowsVersion, setRowsVersion] = useState(0);
  const [liveReload, setLiveReload] = useState(0);

  useEffect(() => {
    writeExplorerFilters({ type: entityType, unit: withUnit, trait: withTrait, item: withItem });
  }, [entityType, withUnit, withTrait, withItem]);

  const viewKey = `${entityType}|${region}|${rankFilter}|${lang}|${withUnit}|${withTrait}|${withItem}`;
  // True once the live request for the current view has settled (rows or none)
  const liveResolved = liveView?.key === viewKey;
  const loadingLive = !liveResolved;
  const liveRows = liveResolved ? liveView.rows : null;
  const liveFailed = liveResolved && Boolean(liveView.failed);

  useEffect(() => {
    let active = true;
    const settle = (rows: EntityStatRow[], failed = false) => {
      if (!active) return;
      setLiveView({ key: viewKey, rows, failed });
      // Live numbers re-sort the table: render it as new rows (they fade in)
      setRowsVersion((v) => v + 1);
    };

    fetchEntityStats({
      type: entityType,
      region,
      tier: rankFilter,
      lang,
      withUnit: withUnit || undefined,
      withTrait: withTrait || undefined,
      withItem: withItem || undefined,
    })
      .then((res) => {
        // A failed request carries a placeholder sync status: keep the last real one
        if (active && res.sync && !res.failure) setSyncMeta(res.sync);
        settle(Array.isArray(res.rows) ? res.rows : [], Boolean(res.failure));
      })
      .catch(() => settle([], true));

    return () => {
      active = false;
    };
  }, [viewKey, entityType, region, rankFilter, lang, withUnit, withTrait, withItem, liveReload]);
  // Retry: back to the skeleton, then ask again
  const retryLive = useCallback(() => {
    setLiveView(null);
    setLiveReload((n) => n + 1);
  }, []);
  useEffect(() => (liveFailed ? retryWhenOnline(retryLive) : undefined), [liveFailed, retryLive]);

  const mergedRows = useMemo(() => {
    if (!liveRows || liveRows.length === 0) return [];

    const normalized: EntityStatRow[] = [];
    const seen = new Set<string>();
    // Observed values only: a missing histogram stays empty (the cell shows a dash)
    const observedHist = (raw: EntityStatRow) =>
      Array.isArray(raw.placeHist) && raw.placeHist.length === 8 ? raw.placeHist : [];
    const byBestDelta = (a: { delta: number; games: number }, b: { delta: number; games: number }) =>
      a.delta - b.delta || b.games - a.games;

    for (const raw of liveRows) {
      if (entityType === 'units') {
        const ch = champById.get(raw.id);
        if (!ch || ch.isSummon) continue;
        if (withUnit && ch.apiName === withUnit) continue;
        if (seen.has(ch.apiName)) continue;
        seen.add(ch.apiName);

        const validPairings = (raw.topPairings || [])
          .map((p) => ({ ...p, id: resolveCanonicalItemId(p.id) }))
          .filter(
            (p) =>
              p.delta <= 0.02 &&
              (itemById.has(p.id) || (champById.has(p.id) && !champById.get(p.id)?.isSummon))
          )
          .sort(byBestDelta);

        normalized.push({
          ...raw,
          id: ch.apiName,
          entityType: 'units',
          cost: ch.cost,
          category: ch.role,
          placeHist: observedHist(raw),
          topPairings: validPairings.slice(0, 3),
        });
      } else if (entityType === 'items') {
        const canonId = resolveCanonicalItemId(raw.id);
        const it = itemById.get(canonId);
        if (!it || it.category === 'component') continue;
        if (withItem && it.apiName === withItem) continue;
        if (seen.has(it.apiName)) continue;
        seen.add(it.apiName);

        const validPairings = (raw.topPairings || [])
          .filter((p) => {
            if (p.delta > 0.02) return false;
            const c = champById.get(p.id);
            return Boolean((c && !c.isSummon) || itemById.has(resolveCanonicalItemId(p.id)));
          })
          .sort(byBestDelta);

        normalized.push({
          ...raw,
          id: it.apiName,
          entityType: 'items',
          category: it.category,
          placeHist: observedHist(raw),
          topPairings: validPairings.slice(0, 3),
        });
      } else if (entityType === 'traits') {
        const tr = traitById.get(raw.id) ?? traitByName.get(raw.id);
        if (!tr) continue;
        if (withTrait && (tr.apiName === withTrait || tr.name === withTrait)) continue;
        if (seen.has(tr.apiName)) continue;
        seen.add(tr.apiName);

        const validPairings = (raw.topPairings || [])
          .filter((p) => {
            if (p.delta > 0.02) return false;
            const c = champById.get(p.id);
            return Boolean(c && !c.isSummon);
          })
          .sort(byBestDelta);

        const roleCat = traitKind(tr, LEGACY_TRAIT_KINDS);

        normalized.push({
          ...raw,
          id: tr.apiName,
          entityType: 'traits',
          category: roleCat,
          placeHist: observedHist(raw),
          topPairings: validPairings.slice(0, 3),
        });
      } else {
        const aug = augmentById.get(raw.id);
        if (!aug) continue;
        if (seen.has(aug.apiName)) continue;
        seen.add(aug.apiName);

        const validPairings = (raw.topPairings || [])
          .filter((p) => {
            if (p.delta > 0.02) return false;
            const c = champById.get(p.id);
            return Boolean(c && !c.isSummon);
          })
          .sort(byBestDelta);

        normalized.push({
          ...raw,
          id: aug.apiName,
          entityType: 'augments',
          cost: aug.tierLevel,
          category: String(aug.tierLevel),
          placeHist: observedHist(raw),
          topPairings: validPairings.slice(0, 3),
        });
      }
    }

    return normalized;
  }, [liveRows, entityType, withUnit, withTrait, withItem]);

  const effectiveMinGames = useMemo(() => {
    const hasCondition = Boolean(withUnit || withTrait || withItem);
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
  }, [sampleFilter, withUnit, withTrait, withItem, liveRows, syncMeta, mergedRows]);

  const filteredAndSorted = useMemo(() => {
    // Accent-insensitive ("phap su" finds Pháp Sư), nicknames included (lib/search/fold-search.ts)
    const q = search.trim();

    // Search rank of each row the other filters keep; short words then keep their best tier only
    const rowRank = new Map<EntityStatRow, number>();
    const ranked = (row: EntityStatRow, rank: number): boolean => {
      rowRank.set(row, rank);
      return rank >= 0;
    };
    const kept = mergedRows.filter((row) => {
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
        return ranked(row, searchRank(q, ch, [locName(ch), ch.name, ch.nameEn], [...ch.traits, ...(ch.traitsEn ?? [])]));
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
        return ranked(row, searchRank(q, it, [locName(it), it.name, it.nameEn], [it.desc, it.descEn]));
      }

      if (entityType === 'traits') {
        const tr = traitById.get(row.id) ?? traitByName.get(row.id);
        if (!tr) return false;
        if (traitRoleQuick === 'origin' && traitKind(tr, LEGACY_TRAIT_KINDS) !== 'origin') return false;
        if (traitRoleQuick === 'class' && traitKind(tr, LEGACY_TRAIT_KINDS) !== 'class') return false;
        if (traitRoleQuick === 'emblem' && !EMBLEM_TRAIT_SET.has(tr.name)) return false;
        if (!q) return true;
        return ranked(row, searchRank(q, tr, [locName(tr), tr.name, tr.nameEn], [tr.desc, tr.descEn]));
      }

      const aug = augmentById.get(row.id);
      if (!aug) return false;
      return ranked(row, augmentSearchRank(aug, q, augLevelQuick, locName(aug)));
    });
    const ceiling = q ? searchRankCeiling(q, rowRank.values()) : Infinity;
    const filtered = ceiling === Infinity ? kept : kept.filter((row) => (rowRank.get(row) ?? 0) <= ceiling);

    // Small samples shrink toward the row's own baseline (avgPlace − placeDelta): 4.5 for units and
    // augments, the group's mean for items and traits (audit P2-4)
    const shrunkScore = (r: EntityStatRow) => (r.avgPlace * r.games + (r.avgPlace - r.placeDelta) * 10) / (r.games + 10);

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
    locName,
  ]);

  // No observed augment rows: list the augments themselves, without numbers
  const augmentCatalogMode = entityType === 'augments' && mergedRows.length === 0;
  const augmentCatalog = useMemo(() => {
    if (!augmentCatalogMode) return [];
    const q = search.trim();
    return rankBySearch(q, UNIQUE_AUGMENTS, (aug) => augmentSearchRank(aug, q, augLevelQuick, locName(aug)));
  }, [augmentCatalogMode, search, augLevelQuick, locName]);
  const visibleCount = augmentCatalogMode ? augmentCatalog.length : filteredAndSorted.length;
  // Settled with no rows at all (not a search/filter miss): the server has no boards for this view
  const noLiveData = liveResolved && mergedRows.length === 0 && entityType !== 'augments';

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
    setWithItem('');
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
  const activeCondItem = withItem ? itemById.get(withItem) : undefined;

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

  const filterItems = useMemo(
    () =>
      tftData.items
        .filter((it) => ITEM_FILTER_ORDER.includes(it.category))
        .sort(
          (a, b) =>
            ITEM_FILTER_ORDER.indexOf(a.category) - ITEM_FILTER_ORDER.indexOf(b.category) ||
            locName(a).localeCompare(locName(b), lang)
        ),
    [lang, locName]
  );

  // Items and traits are graded against their own group's mean, not 4.5 (audit P2-4): name it above the
  // table. Rows built before that change still carry the 4.5 baseline, so nothing is said for them.
  const groupBaseline = useMemo(() => {
    if (entityType !== 'items' && entityType !== 'traits') return null;
    const row = liveRows?.find((r) => r.games > 0 && Number.isFinite(r.placeDelta));
    if (!row) return null;
    const mean = row.avgPlace - row.placeDelta;
    return Math.abs(mean - 4.5) < 0.005 ? null : mean;
  }, [entityType, liveRows]);

  const itemCountNonComponent = useMemo(
    () => tftData.items.filter((i) => i.category !== 'component').length,
    []
  );

  // Sortable column: a real button inside the header cell (keyboard + screen readers), aria-sort on the
  // sorted one (audit 10/12/2026 P2-24: it was a clickable <th> with no role or state)
  const renderSortHeader = (
    key: SortKey,
    label: string,
    align: 'left' | 'right' = 'right'
  ) => {
    const active = sortBy === key;
    return (
      <th
        scope="col"
        aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
        className={`py-0 px-0 ${align === 'right' ? 'text-right' : 'text-left'}`}
      >
        <button
          type="button"
          onClick={() => handleSort(key)}
          className={`w-full py-2.5 px-2.5 inline-flex items-center gap-1 cursor-pointer select-none transition-colors hover:text-white rounded-[4px] outline-none focus-visible:ring-1 focus-visible:ring-white/55 ${
            align === 'right' ? 'justify-end' : 'justify-start'
          } ${active ? 'text-[#D4A853]' : 'text-[#8B93A5]'}`}
        >
          <span>{label}</span>
          {active && (
            <ChevronIcon
              direction={sortDir === 'asc' ? 'up' : 'down'}
              className="w-3 h-3 text-[#D4A853]"
            />
          )}
        </button>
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
            className="inline-flex flex-col items-center gap-1 rounded-[4px] hover:brightness-125 transition-[filter] cursor-pointer"
          >
            <ResilientEntityImg
              data-tooltip-hotspot
              src={pairedItem.icon}
              alt={locName(pairedItem)}
              className="w-6 h-6 rounded-[3px] object-cover shrink-0"
              fallbackText={locName(pairedItem).slice(0, 1)}
            />
            <span className={`text-[12px] font-mono-num font-bold leading-none whitespace-nowrap ${deltaCls}`}>
              <PlaceDelta delta={pair.delta} />
            </span>
          </EntityLink>
        </ItemTooltipTrigger>
      );
    }

    if (pairedChamp) {
      return (
        <ChampionTooltipTrigger key={pair.id} champId={pairedChamp.apiName}>
          <EntityLink
            kind="unit"
            id={pairedChamp.apiName}
            className="inline-flex flex-col items-center gap-1 rounded-[4px] hover:brightness-125 transition-[filter] cursor-pointer"
          >
            <ChampionImage
              championId={pairedChamp.apiName}
              kind="portrait"
              alt={locName(pairedChamp)}
              className="w-6 h-6 rounded-[3px] object-cover shrink-0"
              style={costRingStyle(pairedChamp.cost, 1.5, '#181B22')}
            />
            <span className={`text-[12px] font-mono-num font-bold leading-none whitespace-nowrap ${deltaCls}`}>
              <PlaceDelta delta={pair.delta} />
            </span>
          </EntityLink>
        </ChampionTooltipTrigger>
      );
    }

    return null;
  };

  // The filter controls: inline in the filter row, or stacked full width in the phone filter sheet
  const serverAndRank = (cls?: string) => (
    <>
      {onRegionChange && <RegionFilterSelect value={region} onChange={onRegionChange} size="sm" className={cls} />}
      {onRankFilterChange && (
        <RankFilterSelect
          value={rankFilter}
          onChange={onRankFilterChange}
          size="sm"
          className={cls}
          maxLevel={syncMeta?.topRankLevel}
        />
      )}
    </>
  );
  const pairedUnitSelect = (cls: string) => (
    <TftSelect
      value={withUnit}
      onChange={setWithUnit}
      size="sm"
      className={cls}
      menuMinWidth={200}
      ariaLabel={tx('Condition by Champion', 'Kết hợp cùng Tướng')}
      options={[
        { value: '', label: tx('Champion: any', 'Tướng: Tất cả') },
        ...sortedShopChamps.map((c) => ({
          value: c.apiName,
          label: `${c.cost}${tx('g', 'v')} · ${locName(c)}`,
          textLabel: locName(c),
          icon: (
            <ChampionImage
              championId={c.apiName}
              kind="square"
              alt=""
              loading="lazy"
              className="w-5 h-5 rounded-[4px] object-cover border"
              style={costRingStyle(c.cost, 1, '#181B22')}
            />
          ),
        })),
      ]}
    />
  );
  const pairedTraitSelect = (cls: string) => (
    <TftSelect
      value={withTrait}
      onChange={setWithTrait}
      size="sm"
      className={cls}
      menuMinWidth={180}
      ariaLabel={tx('Condition by Trait', 'Kết hợp cùng Tộc Hệ')}
      options={buildTraitSelectOptions(sortedTraits, locName, tx('Trait: any', 'Tộc/Hệ: Tất cả'))}
    />
  );
  const pairedItemSelect = (cls: string) => (
    <TftSelect
      value={withItem}
      onChange={setWithItem}
      size="sm"
      className={cls}
      menuMinWidth={220}
      ariaLabel={tx('Condition by Item', 'Kết hợp cùng Trang bị')}
      options={[
        { value: '', label: tx('Item: any', 'Trang bị: Tất cả') },
        ...filterItems.map((it) => ({
          value: it.apiName,
          label: locName(it),
          textLabel: locName(it),
          icon: (
            <img
              src={it.icon}
              alt=""
              loading="lazy"
              className="w-5 h-5 rounded-[4px] object-cover"
            />
          ),
        })),
      ]}
    />
  );
  const boostersSwitch = (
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
  );
  const clearPairing = () => {
    setWithUnit('');
    setWithTrait('');
    setWithItem('');
  };
  /** Filters set in the phone sheet (server and rank aside, as on the comps page) */
  const sheetFilterCount = [withUnit, withTrait, withItem, maxDeltaOnly].filter(Boolean).length;
  const openRow = (row: EntityStatRow) => openEntityDetail(DETAIL_KIND[row.entityType], row.id);

  const quickFilters = (
    <>
      {entityType === 'units' && (
        <CostSegmented value={costQuick} onChange={setCostQuick} className={isPhone ? 'w-full' : 'shrink-0'} />
      )}

      {entityType === 'items' && (
        <TftSegmented<'ALL' | 'craftable' | 'emblem' | 'artifact' | 'radiant'>
          size="sm"
          fullWidth={isPhone}
          className={isPhone ? '' : 'shrink-0'}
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
          fullWidth={isPhone}
          className={isPhone ? '' : 'shrink-0'}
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
          fullWidth={isPhone}
          className={isPhone ? '' : 'shrink-0'}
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
    </>
  );

  const patchNumber = (tftData.patchLabel || '').match(/\d+\.\d+/)?.[0] ?? null;

  return (
    <div className="space-y-3.5">
      {/* Page header, same pattern as the comps and tools pages */}
      <header className="pt-1">
        <h1 className="font-tft-display text-[22px] text-[#F3F4F6] leading-tight">
          {tx('TFT Set {set} stats', 'Thống kê ĐTCL Mùa {set}', { set: tftData.setNumber })}
        </h1>
        {/* Not on phones: the site header already names the patch right above */}
        <p className="max-md:hidden text-[12px] text-[#9CA3AF] mt-1">
          <span>
            {tx(
              'Avg place, top 4 and pick rate for every unit, item and trait.',
              'Hạng TB, tỉ lệ Top 4 và tỉ lệ chọn của từng tướng, trang bị và tộc/hệ.'
            )}
          </span>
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
            fullWidth={isPhone}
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
                  {/* Phones: no counts, so the four tabs fit the screen without a cut-off one */}
                  {!isPhone && <span className="tabular-nums text-[12px] font-normal text-[#A1A7B3]">{totalCount}</span>}
                </span>
              ),
            }))}
          />

        </div>

        {/* Conditional Delta Explorer Filter + Search + Quick Filters */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {isPhone ? (
              <>
                {/* Phones: one "Bộ lọc" button + search, like the comps page; the rest opens in a sheet. The augment
                    list has no numbers to filter, so no button there */}
                {!augmentCatalogMode && (
                  <button
                    type="button"
                    onClick={() => setFilterSheetOpen(true)}
                    aria-haspopup="dialog"
                    aria-expanded={filterSheetOpen}
                    className={`touch-hit shrink-0 inline-flex items-center gap-1.5 h-9 pl-2.5 pr-3 rounded-[8px] text-[13px] font-semibold cursor-pointer transition-colors ${
                      sheetFilterCount > 0 ? FILTER_ACTIVE_TRIGGER : 'bg-[#181B22] text-[#E5E7EB] active:bg-[#262A34]'
                    }`}
                  >
                    <FilterIcon className={`w-4 h-4 ${sheetFilterCount > 0 ? 'text-[#F5A623]' : 'text-[#9CA3AF]'}`} />
                    {tx('Filters', 'Bộ lọc')}
                    {sheetFilterCount > 0 && <span className="font-mono-num text-[#F5A623]">{sheetFilterCount}</span>}
                  </button>
                )}
              </>
            ) : (
              !augmentCatalogMode && (
                // Server, rank and "paired with" only change numbers: the augment list has none, so they go
                <>
                  {serverAndRank()}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[12px] text-[#9CA3AF] whitespace-nowrap">
                      {tx('Paired with:', 'Khi kết hợp cùng:')}
                    </span>
                    {pairedUnitSelect('max-w-[200px]')}
                    <span className="text-xs font-mono-num text-[#848B98]">/</span>
                    {pairedTraitSelect('max-w-[200px]')}
                    <span className="text-xs font-mono-num text-[#848B98]">/</span>
                    {pairedItemSelect('max-w-[200px]')}
                    {(withUnit || withTrait || withItem) && (
                      <button
                        type="button"
                        onClick={clearPairing}
                        className="h-7 px-2 rounded-[6px] hover:bg-white/[0.06] text-[11px] font-semibold text-[#C9CDD4] hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <CloseIcon className="w-3 h-3" />
                        <span>{tx('Clear', 'Bỏ lọc')}</span>
                      </button>
                    )}
                  </div>
                </>
              )
            )}

            {/* Search Input */}
            <TftSearchInput
              value={searchInput}
              onChange={setSearch}
              size={isPhone ? 'md' : 'sm'}
              wrapperClassName={isPhone ? 'flex-1 min-w-0' : 'flex-1 min-w-[180px] max-w-xs'}
              placeholder={t('stats.searchPlaceholder')}
              aria-label={t('stats.searchPlaceholder')}
            />

            {/* Minimum sample size stays at the default (MIN5) without a visible control: users do not need to tune it */}

            {/* Phones: a line of their own, or the tier/trait groups squeeze the search down to its icon */}
            {isPhone ? <div className="basis-full flex">{quickFilters}</div> : quickFilters}

            {/* Quick filter: only rows that raise average placement by 0.10+ (in the sheet on phones) */}
            {!isPhone && !augmentCatalogMode && boostersSwitch}
          </div>

          {/* Active Conditional Delta Banner */}
          {!augmentCatalogMode && (activeCondChamp || activeCondTrait || activeCondItem) && (
            <motion.div
              initial={{ opacity: 0, y: -3 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.12 }}
              className="px-3 py-2 rounded-[6px] bg-[#14161C] border border-[#D4A853]/35 flex sm:flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[#8B93A5]">
                  {isPhone ? tx('Paired with:', 'Khi kết hợp cùng:') : tx('Paired with', 'Chênh lệch hạng khi kết hợp cùng')}
                </span>

                {activeCondChamp && (
                  <ChampionTooltipTrigger champId={activeCondChamp.apiName}>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-[#181B22] font-bold text-[#F8FAFC]">
                      <ChampionImage
                        data-tooltip-hotspot
                        championId={activeCondChamp.apiName}
                        kind="portrait"
                        alt={locName(activeCondChamp)}
                        className="w-4 h-4 rounded-[2px] object-cover shrink-0"
                      />
                      <span>{locName(activeCondChamp)}</span>
                    </span>
                  </ChampionTooltipTrigger>
                )}

                {activeCondChamp && (activeCondTrait || activeCondItem) && (
                  <span className="text-[#848B98] font-mono-num">+</span>
                )}

                {activeCondTrait && (
                  <TraitTooltipTrigger traitNameOrId={activeCondTrait.name}>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-[#181B22] font-bold text-[#D4A853]">
                      {activeCondTrait.icon && (
                        <ResilientEntityImg
                          data-tooltip-hotspot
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

                {activeCondTrait && activeCondItem && (
                  <span className="text-[#848B98] font-mono-num">+</span>
                )}

                {activeCondItem && (
                  <ItemTooltipTrigger itemId={activeCondItem.apiName}>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-[#181B22] font-bold text-[#F8FAFC]">
                      <ResilientEntityImg
                        data-tooltip-hotspot
                        src={activeCondItem.icon}
                        alt={locName(activeCondItem)}
                        className="w-4 h-4 rounded-[2px] object-cover shrink-0"
                        fallbackText={locName(activeCondItem).slice(0, 1)}
                      />
                      <span>{locName(activeCondItem)}</span>
                    </span>
                  </ItemTooltipTrigger>
                )}
              </div>
              {/* Phones clear it here: the desktop "Bỏ lọc" sits by the selects, which live in the sheet */}
              {isPhone && (
                <button
                  type="button"
                  onClick={clearPairing}
                  aria-label={tx('Clear', 'Bỏ lọc')}
                  className="touch-hit -mr-1 w-7 h-7 shrink-0 inline-flex items-center justify-center rounded-[6px] text-[#C9CDD4] active:bg-white/[0.08] cursor-pointer"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              )}

              <span className="max-md:hidden text-[11px] text-[#9CA3AF]">
                {tx('▲ = finishes higher', '▲ = về hạng cao hơn')}
              </span>
            </motion.div>
          )}
        </div>
      </div>

      {/* High-Density Sortable Ledger Table */}
      {loadingLive && entityType !== 'augments' ? (
        <ExplorerTableSkeleton label={tx('Loading stats', 'Đang tải số liệu')} />
      ) : liveFailed && entityType !== 'augments' ? (
        // The request failed: never "not enough ranked games" (Googlebot indexed that when /api was blocked)
        <LoadFailedState onRetry={retryLive} />
      ) : visibleCount === 0 && noLiveData ? (
        <TacticalStateView
          variant="empty-cache"
          title={tx('Stats are updating', 'Số liệu đang được cập nhật')}
          subtitle={tx(
            'There are not enough ranked games for this view yet. Check back soon.',
            'Chưa có đủ trận xếp hạng cho mục này. Hãy quay lại sau.'
          )}
        />
      ) : visibleCount === 0 ? (
        <TacticalStateView
          variant="empty-search"
          title={tx('No results', 'Không có kết quả')}
          subtitle={tx('Clear the search or loosen the filters.', 'Xóa từ khóa hoặc bỏ lọc chênh lệch.')}
          actionLabel={tx('Reset filters', 'Đặt lại bộ lọc')}
          onAction={resetAllFilters}
        />
      ) : augmentCatalogMode ? (
        <>
          {liveFailed && (
            <LoadFailedNotice
              className="mb-2"
              onRetry={retryLive}
              text={tx(
                'Stats did not load: this is the augment list without ranked numbers.',
                'Chưa tải được số liệu: đang hiện danh sách lõi, chưa có số liệu xếp hạng.'
              )}
            />
          )}
          <AugmentInfoList augments={augmentCatalog} />
        </>
      ) : isPhone ? (
        <StatsPhoneList key={rowsVersion} rows={filteredAndSorted} sortBy={sortBy} sortDir={sortDir} onSort={handleSort} onOpen={openRow} />
      ) : (
        <>
        {groupBaseline !== null && (
          <p className="mb-2 text-[12px] text-[#848B98]">
            {entityType === 'items'
              ? tx(
                  'Place ±: against the average placement of all items ({mean})',
                  'Chênh lệch: so với hạng TB chung của mọi trang bị ({mean})',
                  { mean: groupBaseline.toFixed(2) }
                )
              : tx(
                  'Place ±: against the average placement of all traits ({mean})',
                  'Chênh lệch: so với hạng TB chung của mọi tộc hệ ({mean})',
                  { mean: groupBaseline.toFixed(2) }
                )}
          </p>
        )}
        <div className="relative bg-[#181B22] rounded-[10px] overflow-hidden">
          <div className="overflow-x-auto overscroll-x-contain">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#14161C] text-[10px]">
                  <th scope="col" className="py-2.5 pl-3.5 pr-2 w-10 text-[#848B98] font-mono-num">
                    {t('stats.col.rank')}
                  </th>
                  {renderSortHeader('tier', t('stats.col.tier'), 'left')}
                  <th scope="col" className="py-2.5 px-3 text-[#8B93A5] min-w-[230px] w-full">
                    {t('stats.col.name')}
                  </th>
                  {renderSortHeader('avgPlace', t('stats.col.avgPlace'))}
                  {renderSortHeader('placeDelta', t('stats.col.placeDelta'))}
                  {renderSortHeader('top4Rate', t('stats.col.top4Rate'))}
                  {renderSortHeader('winRate', t('stats.col.winRate'))}
                  {renderSortHeader('pickRate', t('stats.col.pickRate'))}
                  <th scope="col" className="py-2.5 px-2.5 text-[#8B93A5] text-center">
                    {t('stats.col.placeHist')}
                  </th>
                  <th scope="col" className="py-2.5 pl-2.5 pr-3.5 text-[#8B93A5] whitespace-nowrap">
                    {t('stats.col.topPairings')}
                  </th>
                </tr>
              </thead>

              <tbody key={rowsVersion} className="">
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
                      onClick={() => openRow(row)}
                      className="bg-[#181B22] hover:bg-[#1F222B] transition-colors group cursor-pointer"
                    >
                      {/* # Rank */}
                      <td className="py-2 pl-3.5 pr-2 font-mono-num text-[11px] text-[#848B98]">
                        {idx + 1}
                      </td>

                      {/* Metallic Tier Badge */}
                      <td className="py-2 px-2.5">
                        <MetallicTierBadge tier={row.tier} size="sm" />
                      </td>

                      {/* Entity Cell */}
                      <td className="py-2 px-3 max-w-0">
                        {row.entityType === 'units' &&
                          (() => {
                            const ch = champById.get(row.id);
                            if (!ch) return null;
                            const traitLabels = ch.traits
                              .map((tn) => locName(traitByName.get(tn)) || tn)
                              .join(' · ');
                            return (
                              <div className="flex items-center justify-between gap-2">
                                <ChampionTooltipTrigger champId={ch.apiName}>
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div
                                      data-tooltip-hotspot
                                      className="w-9 h-9 rounded-[6px] overflow-hidden shrink-0 relative bg-[#111318]"
                                      style={costRingStyle(ch.cost, 1.5, '#111318')}
                                    >
                                      <ChampionImage
                                        championId={ch.apiName}
                                        kind="portrait"
                                        alt={locName(ch)}
                                        className="w-full h-full object-cover"
                                      />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="font-bold text-[#F8FAFC] group-hover:text-[#D4A853] truncate leading-tight">
                                        <EntityLink kind="unit" id={row.id}>
                                          {locName(ch)}
                                        </EntityLink>
                                      </div>
                                      <div className="text-[10px] text-[#8B93A5] flex items-center gap-1 truncate mt-0.5">
                                        <UnitCostTag cost={ch.cost} />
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
                                    className={BUILDER_BUTTON}
                                  >
                                    <ExternalLinkIcon className="w-3 h-3" />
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
                                    data-tooltip-hotspot
                                    src={it.icon}
                                    alt={locName(it)}
                                    className="w-9 h-9 rounded-[6px] bg-[#111318] object-cover shrink-0"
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
                            return (
                              <div className="flex items-center justify-between gap-2">
                                <TraitTooltipTrigger traitNameOrId={tr.name}>
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span data-tooltip-hotspot className="contents">
                                      <TraitHexCrest icon={tr.icon} label={locName(tr)} size={30} />
                                    </span>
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
                                    className={BUILDER_BUTTON}
                                  >
                                    <ExternalLinkIcon className="w-3 h-3" />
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
                                    data-tooltip-hotspot
                                    src={aug.icon}
                                    alt={locName(aug)}
                                    className="w-9 h-9 rounded-[6px] bg-[#111318] object-cover shrink-0"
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
                          <div className="w-16 h-1.5 rounded-[2px] bg-[#111318] relative overflow-hidden">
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
                          {row.placeHist.length === 8 ? (
                            <PlaceSparkline1To8
                              hist={row.placeHist}
                              avgPlace={row.avgPlace}
                              width={68}
                              height={24}
                            />
                          ) : (
                            <span className="text-[#848B98]">—</span>
                          )}
                        </div>
                      </td>

                      {/* Best pairings: placement delta under each icon, so all three stay on one row */}
                      <td className="py-2 pl-2.5 pr-3.5">
                        <div className="flex flex-nowrap items-start gap-2.5">
                          {row.topPairings.length === 0 && <span className="text-[#848B98]">—</span>}
                          {row.topPairings.slice(0, 3).map((pair) => renderPairingChip(pair))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-2 bg-[#14161C] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#848B98]">
            <span>
              {tx('Click a row for details.', 'Nhấn vào dòng bất kỳ để mở trang phân tích Thách Đấu chi tiết.')}
            </span>
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 text-[#8B93A5] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ResetIcon className="w-3 h-3" />
              <span>{tx('Reset View', 'Đặt lại')}</span>
            </button>
          </div>
        </div>
        </>
      )}

      <MobileSheet
        open={isPhone && filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title={tx('Filters', 'Bộ lọc')}
        footer={
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={sheetFilterCount === 0}
              onClick={() => {
                clearPairing();
                setMaxDeltaOnly(false);
              }}
              className="h-10 px-3 rounded-[8px] text-[14px] text-[#9AA1AD] hover:text-white hover:bg-white/[0.05] disabled:opacity-40 disabled:pointer-events-none transition-colors duration-150 cursor-pointer"
            >
              {tx('Reset', 'Đặt lại')}
            </button>
            <button
              type="button"
              onClick={() => setFilterSheetOpen(false)}
              className="h-10 px-5 rounded-[8px] text-[14px] font-semibold bg-[#D4A853] text-[#15171C] hover:bg-[#E0B866] active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
            >
              {tx('Done', 'Xong')}
            </button>
          </div>
        }
      >
        <SheetStagger className="flex flex-col gap-2 pt-1">
          {serverAndRank('w-full').props.children}
          <p className="pt-2 text-[12px] text-[#9CA3AF]">{tx('Paired with:', 'Khi kết hợp cùng:')}</p>
          {pairedUnitSelect('w-full')}
          {pairedTraitSelect('w-full')}
          {pairedItemSelect('w-full')}
          <TftSelect<SortKey>
            ariaLabel={tx('Sort by', 'Xếp theo')}
            prefix={tx('Sort', 'Xếp theo')}
            value={sortBy === 'placeDelta' ? 'avgPlace' : sortBy}
            onChange={(key) => {
              if (key !== sortBy) handleSort(key);
            }}
            size="sm"
            className="w-full mt-2"
            options={[
              { value: 'tier', label: t('stats.col.tier') },
              { value: 'avgPlace', label: t('stats.col.avgPlace') },
              { value: 'top4Rate', label: 'Top 4' },
              { value: 'winRate', label: 'Top 1' },
              { value: 'pickRate', label: t('stats.col.pickRate') },
            ]}
          />
          {boostersSwitch}
        </SheetStagger>
      </MobileSheet>
    </div>
  );
};
