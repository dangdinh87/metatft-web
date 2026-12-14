import { ChampionImage } from '../common/ChampionImage';
import React, { useEffect, useMemo, useState } from 'react';
import {
  baseComponents,
  lookupRecipe,
  playableChampions,
  tftData,
  traitByName,
  costFillStyle,
  costRingStyle,
} from '../../data/gameData';
import { isUniqueTrait } from '../../lib/trait-kind';
import { onActiveSetChange } from '../../data/set-registry';
import type { BoardUnit, Champion, EntityStatRow, ItemCategory, StatsRegion, TftItem, Trait } from '../../types/tft';
import { fetchEntityStats } from '../../utils/apiClient';
import { TraitStatsTable, type TraitRoleKind, type TraitSortKey } from './trait-stats-table';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { getTftShopRarity } from '../../utils/tftGold';
import { EntityLink } from '../common/EntityLink';
import { ChampPortrait } from '../common/ChampPortrait';
import { ItemIcon } from '../common/ItemIcon';
import { TftSelect } from '../primitives/TftSelect';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSegmented } from '../primitives/TftSegmented';
import {
  AugmentTooltipTrigger,
  ChampionTooltipTrigger,
  TraitHexBadge,
  TraitTooltipTrigger,
} from '../common/TftTooltip';
import { TftGoldCoinIcon, TftGoldStackIcon } from '../common/TftIcons';
import { CostSegmented } from '../primitives/CostSegmented';
import { UNIQUE_AUGMENTS, UNIQUE_WISPS } from './unique-entities';
import { buildTraitSelectOptions } from '../primitives/trait-select-options';
import { tx } from '../../lib/i18n/tx';
import { entityMatchesSearchText, rankBySearch, searchRank } from '../../lib/search/fold-search';
import { useDebouncedSearch } from '../../lib/ui/use-debounced-search';

export type DbSubTab = 'champions' | 'traits' | 'items' | 'wisps' | 'augments' | 'universe';

export interface DatabasePageProps {
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
  /** Sub-tab to open first (from /champions, /items, /traits, /augments URLs). */
  initialSubTab?: DbSubTab;
  /** Lets the app mirror the sub-tab in the URL. */
  onSubTabChange?: (tab: DbSubTab) => void;
  /** Region + rank filter for the live rates on the traits list. */
  region?: StatsRegion;
  rankFilter?: string;
}

// Set 19 'wisps' are Baron's Mystical Instruments; Set 18 they were Forest Wisps (Bùa Rừng).
let IS_INSTRUMENT_SET = tftData.setNumber >= 19;

/* ---------------- PRECOMPUTED TRAIT INDEXES (PLAYABLE SHOP UNITS) ---------------- */
// Rebuilt in place when the active set switches (see set-registry.ts).

const CHAMPS_BY_TRAIT = new Map<string, Champion[]>();
// Votes for origin vs class are derived from slot order on champions (first trait = origin,
// later traits = class) so no set-specific trait names are hardcoded.
const TRAIT_SLOT_VOTES = new Map<string, { origin: number; cls: number }>();


const byChampCountDesc = (a: string, b: string) =>
  (CHAMPS_BY_TRAIT.get(b)?.length ?? 0) - (CHAMPS_BY_TRAIT.get(a)?.length ?? 0) ||
  a.localeCompare(b, 'vi');

const CORE_ORIGIN_NAMES: string[] = [];
const CORE_CLASS_NAMES: string[] = [];
const ORIGIN_SET = new Set<string>();
const CLASS_SET = new Set<string>();
const EMBLEM_BY_TRAIT = new Map<string, TftItem>();

function buildTraitIndexes(): void {
  IS_INSTRUMENT_SET = tftData.setNumber >= 19;
  CHAMPS_BY_TRAIT.clear();
  TRAIT_SLOT_VOTES.clear();
  CORE_ORIGIN_NAMES.length = 0;
  CORE_CLASS_NAMES.length = 0;
  ORIGIN_SET.clear();
  CLASS_SET.clear();
  EMBLEM_BY_TRAIT.clear();

  for (const c of playableChampions) {
    c.traits.forEach((tName, idx) => {
      const arr = CHAMPS_BY_TRAIT.get(tName);
      if (arr) arr.push(c);
      else CHAMPS_BY_TRAIT.set(tName, [c]);
      const votes = TRAIT_SLOT_VOTES.get(tName) ?? { origin: 0, cls: 0 };
      if (idx === 0) votes.origin += 1;
      else votes.cls += 1;
      TRAIT_SLOT_VOTES.set(tName, votes);
    });
  }
  for (const arr of CHAMPS_BY_TRAIT.values()) {
    arr.sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'vi'));
  }

  for (const tr of tftData.traits) {
    const votes = TRAIT_SLOT_VOTES.get(tr.name);
    if (!votes || isUniqueTrait(tr)) continue;
    // Prefer explicit dataset kind (Set 19+); fall back to slot-order votes for older datasets
    const isClass = tr.kind ? tr.kind === 'class' : votes.cls > votes.origin;
    (isClass ? CORE_CLASS_NAMES : CORE_ORIGIN_NAMES).push(tr.name);
  }
  CORE_ORIGIN_NAMES.sort(byChampCountDesc);
  CORE_CLASS_NAMES.sort(byChampCountDesc);
  for (const n of CORE_ORIGIN_NAMES) ORIGIN_SET.add(n);
  for (const n of CORE_CLASS_NAMES) CLASS_SET.add(n);

  for (const it of tftData.items) {
    if (it.emblemTraitName) {
      const prev = EMBLEM_BY_TRAIT.get(it.emblemTraitName);
      if (!prev || (prev.composition.length !== 2 && it.composition.length === 2)) {
        EMBLEM_BY_TRAIT.set(it.emblemTraitName, it);
      }
    }
  }
}
buildTraitIndexes();
onActiveSetChange(buildTraitIndexes);

function getTraitRoleKind(trait: Trait): 'origin' | 'class' | 'unique' {
  if (ORIGIN_SET.has(trait.name)) return 'origin';
  if (CLASS_SET.has(trait.name)) return 'class';
  return 'unique';
}


/* ---------------- SHARED PARTS ---------------- */

const Num: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => <span className={`font-mono-num ${className}`}>{children}</span>;

const sectionTitle = 'text-[13px] font-semibold text-[#F3F4F6]';


interface TabOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

/** Segmented pills from md up, a select on phones so long tab lists never overflow. */
function ResponsiveTabs<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  size = 'md',
}: {
  value: T;
  options: ReadonlyArray<TabOption<T>>;
  onChange: (v: T) => void;
  ariaLabel: string;
  size?: 'xs' | 'sm' | 'md';
}) {
  return (
    <>
      <div className="hidden md:block">
        <TftSegmented<T>
          value={value}
          onChange={onChange}
          size={size}
          ariaLabel={ariaLabel}
          options={options.map((o) => ({
            value: o.value,
            label:
              o.count === undefined ? (
                o.label
              ) : (
                <>
                  {o.label}
                  <span className="font-mono-num text-[#9CA3AF] ml-1.5">{o.count}</span>
                </>
              ),
          }))}
        />
      </div>
      <div className="md:hidden">
        <TftSelect<T>
          value={value}
          onChange={onChange}
          size="sm"
          ariaLabel={ariaLabel}
          className="w-full justify-between min-w-[180px]"
          options={options.map((o) => {
            const text = o.count === undefined ? o.label : `${o.label} (${o.count})`;
            return { value: o.value, label: text, textLabel: text };
          })}
        />
      </div>
    </>
  );
}

const CARD = 'bg-[#181B22] rounded-[10px]';
/** Recipe grid icon: fills its square cell, no frame of its own. */
const RECIPE_ICON = '!w-full !h-full !border-0 !rounded-[5px]';

export const DatabasePage: React.FC<DatabasePageProps> = ({ initialSubTab, onSubTabChange, region, rankFilter }) => {
  const { lang } = useLanguage();
  const isEn = lang === 'en';
  const [subTab, setSubTabState] = useState<DbSubTab>(initialSubTab ?? 'champions');
  const setSubTab = (next: DbSubTab) => {
    setSubTabState(next);
    onSubTabChange?.(next);
  };
  // Follow URL-driven changes (footer link to /items while already on the database page, Back)
  useEffect(() => {
    if (initialSubTab) setSubTabState(initialSubTab);
  }, [initialSubTab]);

  const tabs: TabOption<DbSubTab>[] = [
    { value: 'champions', label: tx('Champions', 'Tướng'), count: playableChampions.length },
    { value: 'traits', label: tx('Traits', 'Tộc/hệ'), count: tftData.traits.length },
    { value: 'items', label: tx('Items', 'Trang bị'), count: tftData.items.length },
    // Hidden while the active set has no wisps/instruments with official data yet
    ...(UNIQUE_WISPS.length > 0
      ? [{ value: 'wisps' as const, label: IS_INSTRUMENT_SET ? tx('Instruments', 'Nhạc cụ') : tx('Forest wisps', 'Bùa Rừng'), count: UNIQUE_WISPS.length }]
      : []),
    { value: 'augments', label: tx('Augments', 'Lõi'), count: UNIQUE_AUGMENTS.length },
    { value: 'universe', label: tx('Universe', 'Vũ trụ ĐTCL') },
  ];

  // One H1 per section, worded the way people search ("Trang bị ĐTCL Mùa 18")
  const set = tftData.setNumber;
  const heading: Record<DbSubTab, string> = {
    champions: tx('TFT Set {set} champions', 'Tướng ĐTCL Mùa {set}', { set }),
    traits: tx('TFT Set {set} traits', 'Tộc/hệ ĐTCL Mùa {set}', { set }),
    items: tx('TFT Set {set} items', 'Trang bị ĐTCL Mùa {set}', { set }),
    wisps: IS_INSTRUMENT_SET
      ? tx('TFT Set {set} instruments', 'Nhạc cụ ĐTCL Mùa {set}', { set })
      : tx('TFT Set {set} forest wisps', 'Bùa Rừng ĐTCL Mùa {set}', { set }),
    augments: tx('TFT Set {set} augments', 'Lõi Công Nghệ ĐTCL Mùa {set}', { set }),
    universe: tx('TFT universe', 'Vũ trụ ĐTCL'),
  };
  const patchLabel = isEn ? tftData.patchLabelEn || tftData.patchLabel : tftData.patchLabel;

  return (
    <div className="space-y-3">
      <header className="pt-1">
        <h1 className="font-tft-display text-[22px] text-[#F3F4F6] leading-tight">{heading[subTab]}</h1>
        <p className="text-[12px] text-[#9CA3AF] mt-1">
          {/* Not 'official' while the set still runs on the provisional pre-launch build of its data */}
          {tftData.provisional ? tx('Riot data, ', 'Dữ liệu Riot, ') : tx('Official Riot data, ', 'Dữ liệu chính thức từ Riot, ')}
          {patchLabel.replace(/\s*[•·].*$/, '').replace(/^(Bản|Patch)\s*/i, (m) => m.toLowerCase())}.
        </p>
      </header>
      <ResponsiveTabs
        value={subTab}
        onChange={setSubTab}
        options={tabs}
        ariaLabel={tx('Database sections', 'Mục dữ liệu')}
      />

      {subTab === 'champions' && <ChampionsTab />}
      {subTab === 'traits' && <TraitsTab region={region} rankFilter={rankFilter} />}
      {subTab === 'items' && <ItemsTab />}
      {subTab === 'wisps' && <WispsTab />}
      {subTab === 'augments' && <AugmentsTab />}
      {subTab === 'universe' && <UniverseTab />}
    </div>
  );
};

/* ---------------- CHAMPIONS TAB ---------------- */

const ChampionsTab: React.FC = () => {
  const { lang, t, locName } = useLanguage();
  const [searchInput, setSearch] = useState('');
  const search = useDebouncedSearch(searchInput);
  const [costFilter, setCostFilter] = useState<number | 'ALL'>('ALL');
  const [traitFilter, setTraitFilter] = useState<string>('ALL');

  const list = useMemo(() => {
    // Accent-insensitive ("bang trom" finds Băng Trộm), nicknames included (lib/search/fold-search.ts)
    // Best hits first: name start, nickname, inside a name, then trait / ability words (searchRank)
    const filtered = playableChampions.filter(
      (c) => (costFilter === 'ALL' || c.cost === costFilter) && (traitFilter === 'ALL' || c.traits.includes(traitFilter))
    );
    return rankBySearch(search.trim(), filtered, (c) =>
      searchRank(search, c, [locName(c), c.name, c.nameEn], [
        ...c.traits,
        ...(c.traitsEn ?? []),
        c.ability.name,
        c.ability.nameEn,
      ])
    );
  }, [search, costFilter, traitFilter, locName]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <TftSearchInput
          value={searchInput}
          onChange={setSearch}
          size="sm"
          wrapperClassName="flex-1 min-w-[200px] max-w-xs"
          placeholder={t('db.champSearch')}
          aria-label={t('db.champSearch')}
        />

        <CostSegmented value={costFilter} onChange={setCostFilter} />

        <TftSelect
          value={traitFilter}
          onChange={setTraitFilter}
          size="sm"
          menuMinWidth={180}
          ariaLabel={tx('Filter by trait', 'Lọc theo tộc/hệ')}
          options={buildTraitSelectOptions(
            tftData.traits,
            locName,
            tx('Trait: all', 'Tộc/hệ: tất cả'),
            'ALL'
          )}
        />

        <span className="text-[12px] text-[#9CA3AF] ml-auto">
          <Num className="text-[#F3F4F6]">{list.length}</Num> {tx('champions', 'tướng')}
        </span>
      </div>

      {/* Portrait grid grouped by cost (Blitz / lolchess style). Details live in the tooltip. */}
      <div className="space-y-5">
        {[1, 2, 3, 4, 5, 6, 7]
          .map((cost) => ({ cost, champs: list.filter((c) => c.cost === cost) }))
          .filter((g) => g.champs.length > 0)
          .map(({ cost, champs }) => {
            const rarity = getTftShopRarity(cost);
            return (
              <section key={cost} aria-label={tx('{cost} cost', '{cost} vàng', { cost })}>
                <h2 className="mb-2 inline-flex items-center gap-1.5 text-[12px] text-[#9CA3AF]">
                  <span className="inline-flex" style={{ color: rarity.border }}>
                    <TftGoldStackIcon className="w-3.5 h-3.5" />
                  </span>
                  <span className="font-mono-num font-semibold" style={{ color: rarity.text }}>
                    {cost}
                  </span>
                  <span>{tx('cost', 'vàng')}</span>
                  <span className="text-[#848B98]">
                    · <Num>{champs.length}</Num> {tx('champions', 'tướng')}
                  </span>
                </h2>
                {/* Shop cards (user reference): full-bleed splash, name top-left, solid cost pill
                    top-right, traits in hexagon badges bottom-left. Flat: no border, no shadow.
                    Phones: 2 a row (3 from 480px), smaller type, so the page is not one card per
                    screen line (audit 10/12/2026 P2-22: /champions was 16,941px tall on a phone). */}
                <div className="grid grid-cols-2 min-[480px]:grid-cols-3 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2 sm:gap-3">
                  {[...champs]
                    .sort((x, y) => locName(x).localeCompare(locName(y), lang))
                    .map((c) => (
                      <ChampionTooltipTrigger key={c.apiName} champId={c.apiName} className="block">
                        <EntityLink
                          kind="unit"
                          id={c.apiName}
                          className="group relative block h-[148px] max-sm:h-[118px] rounded-[12px] max-sm:rounded-[10px] overflow-hidden bg-[#181B22] cursor-pointer outline-none transition-transform duration-150 hover:-translate-y-0.5 focus-visible:ring-1 focus-visible:ring-white/60"
                        >
                          <ChampionImage
                            championId={c.apiName}
                            kind="hero"
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="absolute inset-0 w-full h-full object-cover object-[50%_28%] transition-transform duration-300 group-hover:scale-105"
                          />
                          <span
                            aria-hidden="true"
                            className="absolute inset-0"
                            style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 34%, rgba(0,0,0,0) 46%, rgba(0,0,0,0.72) 100%)' }}
                          />
                          <span className="absolute left-3.5 top-2.5 right-16 max-sm:left-2.5 max-sm:top-2 max-sm:right-12 truncate text-[18px] max-sm:text-[15px] font-bold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.85)]">
                            {locName(c)}
                          </span>
                          <span
                            className="absolute right-2.5 top-2.5 h-6 pl-2 pr-2.5 max-sm:right-2 max-sm:top-2 max-sm:h-5 max-sm:pl-1.5 max-sm:pr-2 max-sm:gap-1 rounded-full inline-flex items-center gap-1.5 text-[13px] max-sm:text-[12px] font-bold"
                            style={costFillStyle(c.cost, '#FFFFFF')}
                          >
                            <TftGoldStackIcon className="w-3.5 h-3.5" />
                            {c.cost}
                          </span>
                          <span className="absolute left-3 bottom-2.5 right-3 max-sm:left-2 max-sm:bottom-2 max-sm:right-2 flex flex-col gap-1 max-sm:gap-0.5 [text-shadow:0_1px_3px_rgba(0,0,0,0.85)]">
                            {c.traits.map((tName) => {
                              const tr = traitByName.get(tName);
                              return (
                                <span key={tName} className="inline-flex items-center gap-2 max-sm:gap-1.5 text-[13px] max-sm:text-[12px] font-semibold text-white truncate">
                                  <TraitHexBadge icon={tr?.icon} className="w-[22px] h-[22px] max-sm:w-[18px] max-sm:h-[18px] shrink-0" />
                                  {tr ? locName(tr) : tName}
                                </span>
                              );
                            })}
                          </span>
                        </EntityLink>
                      </ChampionTooltipTrigger>
                    ))}
                </div>
              </section>
            );
          })}
      </div>
    </div>
  );
};

/* ---------------- TRAITS TAB ---------------- */

type TraitGroupFilter = 'ALL' | TraitRoleKind;
type TraitViewMode = 'list' | 'matrix';

const TraitsTab: React.FC<{ region?: StatsRegion; rankFilter?: string }> = ({ region = 'VN2', rankFilter }) => {
  const { lang, locName, locDesc } = useLanguage();
  const [searchInput, setSearch] = useState('');
  const search = useDebouncedSearch(searchInput);
  const [group, setGroup] = useState<TraitGroupFilter>('ALL');
  const [sort, setSort] = useState<TraitSortKey>('default');
  const [openId, setOpenId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<TraitViewMode>('list');
  const [stats, setStats] = useState<Map<string, EntityStatRow>>(() => new Map());
  const [hoveredMatrixCell, setHoveredMatrixCell] = useState<{
    origin: string;
    cls: string;
  } | null>(null);

  // Live trait rates (tier, avg place, top 4/1, pick). Empty for sets without observed games:
  // the table then drops its stat columns instead of showing dashes.
  useEffect(() => {
    let cancelled = false;
    fetchEntityStats({ type: 'traits', region, tier: rankFilter, lang }).then((res) => {
      if (!cancelled) setStats(new Map(res.rows.map((r) => [r.id, r])));
    });
    return () => {
      cancelled = true;
    };
  }, [region, rankFilter, lang]);

  const groupCounts = useMemo(() => {
    const counts: Record<TraitGroupFilter, number> = { ALL: tftData.traits.length, origin: 0, class: 0, unique: 0 };
    for (const tr of tftData.traits) counts[getTraitRoleKind(tr)] += 1;
    return counts;
  }, []);

  const filteredTraits = useMemo(() => {
    const q = search.trim();
    const stat = (tr: Trait) => stats.get(tr.apiName);
    const byName = (a: Trait, b: Trait) => locName(a).localeCompare(locName(b), lang);
    const compare: Record<TraitSortKey, (a: Trait, b: Trait) => number> = {
      default: byName,
      name: byName,
      avg: (a, b) => (stat(a)?.avgPlace ?? 9) - (stat(b)?.avgPlace ?? 9) || byName(a, b),
      top4: (a, b) => (stat(b)?.top4Rate ?? -1) - (stat(a)?.top4Rate ?? -1) || byName(a, b),
      win: (a, b) => (stat(b)?.winRate ?? -1) - (stat(a)?.winRate ?? -1) || byName(a, b),
      pick: (a, b) => (stat(b)?.pickRate ?? -1) - (stat(a)?.pickRate ?? -1) || byName(a, b),
    };
    return tftData.traits
      .filter((tr) => {
        if (group !== 'ALL' && getTraitRoleKind(tr) !== group) return false;
        if (!q) return true;
        const champs = CHAMPS_BY_TRAIT.get(tr.name) || [];
        return (
          entityMatchesSearchText(q, tr, [locName(tr), tr.name, tr.nameEn, locDesc(tr)]) ||
          champs.some((c) => entityMatchesSearchText(q, c, [locName(c), c.name, c.nameEn]))
        );
      })
      .sort(compare[sort]);
  }, [search, group, sort, stats, lang, locName, locDesc]);

  const matrixOrigins = useMemo(
    () =>
      CORE_ORIGIN_NAMES.map((n) => traitByName.get(n)).filter((tr): tr is Trait => Boolean(tr)),
    []
  );

  const matrixClasses = useMemo(
    () =>
      CORE_CLASS_NAMES.map((n) => traitByName.get(n)).filter((tr): tr is Trait => Boolean(tr)),
    []
  );

  const specialAndDualUnits = useMemo(() => {
    return playableChampions
      .filter((c) => {
        const originCount = c.traits.filter((tr) => ORIGIN_SET.has(tr)).length;
        const hasUnique = c.traits.some((tr) => !ORIGIN_SET.has(tr) && !CLASS_SET.has(tr));
        return hasUnique || originCount >= 2;
      })
      .sort((a, b) => b.cost - a.cost || a.name.localeCompare(b.name, 'vi'));
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {viewMode === 'list' ? (
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <TftSearchInput
              value={searchInput}
              onChange={setSearch}
              size="sm"
              wrapperClassName="min-w-[210px] flex-1 max-w-xs"
              placeholder={tx('Search traits or champions', 'Tìm tộc/hệ hoặc tướng')}
              aria-label={tx('Search traits', 'Tìm tộc/hệ')}
            />

            <ResponsiveTabs<TraitGroupFilter>
              size="sm"
              value={group}
              onChange={setGroup}
              ariaLabel={tx('Trait group', 'Nhóm tộc/hệ')}
              options={[
                { value: 'ALL', label: tx('All', 'Tất cả'), count: groupCounts.ALL },
                { value: 'origin', label: tx('Origins', 'Tộc'), count: groupCounts.origin },
                { value: 'class', label: tx('Classes', 'Hệ'), count: groupCounts.class },
                { value: 'unique', label: tx('Unique', 'Độc nhất'), count: groupCounts.unique },
              ]}
            />
          </div>
        ) : (
          <div className="min-w-0">
            <h2 className={sectionTitle}>
              {tx('Origin × class matrix', 'Bảng tộc × hệ')}{' '}
              <Num className="font-normal text-[#9CA3AF]">
                ({matrixOrigins.length} × {matrixClasses.length})
              </Num>
            </h2>
            <p className="text-[11px] text-[#9CA3AF] hidden md:block">
              {tx(
                'Hover a portrait for stats and best items. Select it to open the unit page.',
                'Di chuột lên tướng để xem chỉ số và đồ chuẩn. Nhấn để mở trang tướng.'
              )}
            </p>
          </div>
        )}

        <TftSegmented<TraitViewMode>
          size="md"
          className="shrink-0"
          value={viewMode}
          onChange={setViewMode}
          ariaLabel={tx('View mode', 'Chế độ xem')}
          options={[
            { value: 'list', label: tx('List', 'Danh sách') },
            { value: 'matrix', label: tx('Matrix', 'Bảng tộc × hệ') },
          ]}
        />
      </div>

      {viewMode === 'list' ? (
        <TraitStatsTable
          traits={filteredTraits}
          grouped={group === 'ALL' && sort === 'default'}
          kindOf={getTraitRoleKind}
          champsOf={(tr) => CHAMPS_BY_TRAIT.get(tr.name) || []}
          emblemOf={(tr) => EMBLEM_BY_TRAIT.get(tr.name)}
          stats={stats}
          sort={sort}
          onSort={setSort}
          openId={openId}
          onToggle={(id) => setOpenId((cur) => (cur === id ? null : id))}
        />
      ) : (
        <div className="space-y-3">
          <div className={`${CARD} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="">
                    <th className="sticky left-0 z-20 bg-[#181B22] px-2.5 py-1.5 text-left min-w-[136px]">
                      <div className="text-[11px] font-medium text-[#9CA3AF]">
                        {tx('Origin (rows), class (columns)', 'Tộc (hàng), hệ (cột)')}
                      </div>
                    </th>
                    {matrixClasses.map((cls) => {
                      const isColActive = hoveredMatrixCell?.cls === cls.name;
                      const emb = EMBLEM_BY_TRAIT.get(cls.name);
                      return (
                        <th
                          key={cls.apiName}
                          className={`px-1 py-1.5 min-w-[68px] transition-colors ${
                            isColActive ? 'bg-white/[0.05]' : ''
                          }`}
                        >
                          <TraitTooltipTrigger traitNameOrId={cls.name}>
                            <EntityLink
                              kind="trait"
                              id={cls.apiName}
                              className="w-full flex flex-col items-center gap-0.5 cursor-pointer"
                            >
                              <div data-tooltip-hotspot className="flex items-center gap-1">
                                <img
                                  src={cls.icon}
                                  alt=""
                                  className="w-3.5 h-3.5 object-contain brightness-125"
                                />
                                {emb && emb.composition.length === 2 && (
                                  <img
                                    src={emb.icon}
                                    alt=""
                                    className="w-3 h-3 rounded-[2px] object-cover"
                                  />
                                )}
                              </div>
                              <span
                                className={`text-[11px] font-medium leading-tight text-center ${
                                  isColActive ? 'text-white' : 'text-[#D1D5DB]'
                                }`}
                              >
                                {locName(cls)}
                              </span>
                              <span className="text-[10px] font-mono-num text-[#9CA3AF] leading-none">
                                {cls.effects.map((e) => e.minUnits).join('/')}
                              </span>
                            </EntityLink>
                          </TraitTooltipTrigger>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                <tbody className="">
                  {matrixOrigins.map((origin) => {
                    const isRowActive = hoveredMatrixCell?.origin === origin.name;
                    const originEmb = EMBLEM_BY_TRAIT.get(origin.name);
                    return (
                      <tr key={origin.apiName}>
                        <td
                          className={`sticky left-0 z-10 px-2.5 py-1 transition-colors ${
                            isRowActive ? 'bg-[#1D2028]' : 'bg-[#181B22]'
                          }`}
                        >
                          <TraitTooltipTrigger traitNameOrId={origin.name}>
                            <EntityLink
                              kind="trait"
                              id={origin.apiName}
                              className="w-full flex items-center justify-between gap-1.5 cursor-pointer text-left"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <img
                                  data-tooltip-hotspot
                                  src={origin.icon}
                                  alt=""
                                  className="w-3.5 h-3.5 object-contain brightness-125 shrink-0"
                                />
                                <div className="min-w-0">
                                  <div
                                    className={`text-[12px] font-medium leading-tight truncate ${
                                      isRowActive ? 'text-white' : 'text-[#D1D5DB]'
                                    }`}
                                  >
                                    {locName(origin)}
                                  </div>
                                  <div className="text-[10px] font-mono-num text-[#9CA3AF] leading-none mt-0.5">
                                    {origin.effects.map((e) => e.minUnits).join('/')}
                                  </div>
                                </div>
                              </div>
                              {originEmb && originEmb.composition.length === 2 && (
                                <img
                                  src={originEmb.icon}
                                  alt=""
                                  className="w-3.5 h-3.5 rounded-[2px] object-cover shrink-0"
                                />
                              )}
                            </EntityLink>
                          </TraitTooltipTrigger>
                        </td>

                        {matrixClasses.map((cls) => {
                          const cellChamps = playableChampions
                            .filter(
                              (c) =>
                                c.traits.includes(origin.name) && c.traits.includes(cls.name)
                            )
                            .sort((a, b) => a.cost - b.cost);
                          const isCross =
                            hoveredMatrixCell?.origin === origin.name ||
                            hoveredMatrixCell?.cls === cls.name;

                          return (
                            <td
                              key={`${origin.apiName}-${cls.apiName}`}
                              onMouseEnter={() =>
                                setHoveredMatrixCell({ origin: origin.name, cls: cls.name })
                              }
                              onMouseLeave={() => setHoveredMatrixCell(null)}
                              className={`p-1 text-center align-middle transition-colors ${
                                isCross ? 'bg-white/[0.05]' : ''
                              }`}
                            >
                              {cellChamps.length > 0 ? (
                                <div className="flex flex-wrap items-center justify-center gap-0.5">
                                  {cellChamps.map((c) => {
                                    const rarity = getTftShopRarity(c.cost);
                                    return (
                                      <ChampionTooltipTrigger key={c.apiName} champId={c.apiName}>
                                        <EntityLink
                                          kind="unit"
                                          id={c.apiName}
                                          aria-label={locName(c)}
                                          className="inline-block w-7 h-7 rounded-[4px] overflow-hidden relative bg-[#1F222B] cursor-pointer hover:brightness-110 transition"
                                          style={costRingStyle(c.cost, 1.5, '#1F222B')}
                                        >
                                          <ChampionImage
                                            championId={c.apiName}
                                            kind="square"
                                            alt=""
                                            loading="lazy"
                                            className="w-full h-full object-cover"
                                          />
                                          <span
                                            className="absolute bottom-0 right-0 px-0.5 text-[8px] font-semibold font-mono-num leading-none text-[#FDE047]"
                                            style={{ backgroundColor: rarity.barBg }}
                                          >
                                            {c.cost}
                                          </span>
                                        </EntityLink>
                                      </ChampionTooltipTrigger>
                                    );
                                  })}
                                </div>
                              ) : (
                                <span className="text-[10px] text-[#353A46] select-none">·</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className={`${CARD} p-4`}>
            <h2 className={`${sectionTitle} mb-3`}>
              {tx('Unique and multi-origin champions', 'Tướng độc nhất và nhiều tộc')}{' '}
              <Num className="font-normal text-[#9CA3AF]">({specialAndDualUnits.length})</Num>
            </h2>
            <div className="flex flex-wrap gap-2">
              {specialAndDualUnits.map((c) => (
                <EntityLink
                  key={c.apiName}
                  kind="unit"
                  id={c.apiName}
                  className="inline-flex items-center gap-2 px-2 py-1.5 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] text-left cursor-pointer transition-colors"
                >
                  <ChampPortrait champId={c.apiName} size="xs" link={false} />
                  <div className="min-w-0">
                    <div className="text-[12px] font-semibold text-[#F3F4F6]">{locName(c)}</div>
                    <div className="text-[11px] text-[#9CA3AF]">
                      {c.traits.map((tn) => locName(traitByName.get(tn)) || tn).join(' · ')}
                    </div>
                  </div>
                </EntityLink>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------------- ITEMS TAB ---------------- */

const ItemsTab: React.FC = () => {
  const { t, locName, locDesc } = useLanguage();
  const [selectedItem, setSelectedItem] = useState<TftItem | null>(
    () => tftData.items.find((i) => i.apiName === 'TFT_Item_InfinityEdge') ?? tftData.items[0]
  );
  const [catFilter, setCatFilter] = useState<ItemCategory | 'ALL'>('craftable');
  const [searchInput, setSearch] = useState('');
  const search = useDebouncedSearch(searchInput);

  const itemList = useMemo(() => {
    const q = search.trim();
    return tftData.items
      .filter((it) => {
        if (catFilter !== 'ALL' && it.category !== catFilter) return false;
        if (!q) return true;
        return entityMatchesSearchText(q, it, [locName(it), it.name, it.nameEn, it.desc, it.descEn]);
      })
      .sort((a, b) => locName(a).localeCompare(locName(b)));
  }, [catFilter, search, locName]);

  const catOptions: TabOption<ItemCategory | 'ALL'>[] = [
    { value: 'craftable', label: t('item.cat.craftable') },
    { value: 'emblem', label: t('item.cat.emblem') },
    { value: 'artifact', label: t('item.cat.artifact') },
    { value: 'radiant', label: t('item.cat.radiant') },
    { value: 'component', label: t('item.cat.component') },
    { value: 'ALL', label: tx('All', 'Tất cả') },
  ];

  return (
    <div className="space-y-3">
      {/* Flat layout: the grid fills its column (icons scale with the width), no card chrome */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 lg:gap-8 items-start">
        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <h2 className={sectionTitle}>{tx('Recipe table', 'Bảng ghép đồ')}</h2>
            <span className="text-[12px] text-[#9CA3AF]">
              {tx('Hover or tap a cell', 'Di chuột hoặc chạm vào ô')}
            </span>
          </div>

          <div
            className="grid gap-[3px] sm:gap-1.5 max-w-[760px]"
            style={{ gridTemplateColumns: `repeat(${baseComponents.length + 1}, minmax(0, 1fr))` }}
            role="grid"
            aria-label={tx('Recipe table', 'Bảng ghép đồ')}
          >
            {/* corner */}
            <div aria-hidden />
            {baseComponents.map((comp) => (
              <EntityLink
                key={`col-${comp.apiName}`}
                kind="item"
                id={comp.apiName}
                onMouseEnter={() => setSelectedItem(comp)}
                className="block aspect-square opacity-80 hover:opacity-100 transition-opacity"
              >
                <ItemIcon itemId={comp.apiName} size="sm" className={RECIPE_ICON} />
              </EntityLink>
            ))}
            {baseComponents.map((rowComp, rIdx) => (
              <React.Fragment key={rowComp.apiName}>
                <EntityLink
                  kind="item"
                  id={rowComp.apiName}
                  onMouseEnter={() => setSelectedItem(rowComp)}
                  className="block aspect-square opacity-80 hover:opacity-100 transition-opacity"
                >
                  <ItemIcon itemId={rowComp.apiName} size="sm" className={RECIPE_ICON} />
                </EntityLink>
                {baseComponents.map((colComp, cIdx) => {
                  const result = lookupRecipe(rowComp.apiName, colComp.apiName);
                  const isActive = selectedItem?.apiName === result?.apiName;
                  return result ? (
                    <EntityLink
                      key={`${rIdx}-${cIdx}`}
                      kind="item"
                      id={result.apiName}
                      onMouseEnter={() => setSelectedItem(result)}
                      onFocus={() => setSelectedItem(result)}
                      className={`block aspect-square rounded-[5px] transition-[transform,box-shadow] duration-100 ${
                        isActive ? 'ring-2 ring-[#D4A853] scale-[1.04]' : 'hover:scale-[1.06]'
                      }`}
                    >
                      <ItemIcon itemId={result.apiName} size="sm" showTooltip={false} className={RECIPE_ICON} />
                    </EntityLink>
                  ) : (
                    <div key={`${rIdx}-${cIdx}`} className="aspect-square rounded-[5px] bg-white/[0.03]" />
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>

        <div className="lg:sticky lg:top-24 flex flex-col gap-4">
          {selectedItem ? (
            <>
              <div className="flex items-start gap-4">
                <EntityLink kind="item" id={selectedItem.apiName} className="flex shrink-0">
                  <ItemIcon itemId={selectedItem.apiName} size="lg" showTooltip={false} className="!w-16 !h-16 !border-0 !rounded-[6px]" />
                </EntityLink>
                <div className="min-w-0">
                  <EntityLink
                    kind="item"
                    id={selectedItem.apiName}
                    className="block text-[17px] font-semibold text-[#F3F4F6] hover:underline cursor-pointer"
                  >
                    {locName(selectedItem)}
                  </EntityLink>
                  {selectedItem.composition.length === 2 && (
                    <div className="flex items-center gap-2 mt-2">
                      <EntityLink kind="item" id={selectedItem.composition[0]} className="flex">
                        <ItemIcon itemId={selectedItem.composition[0]} size="sm" className="!border-0" />
                      </EntityLink>
                      <span className="text-[13px] text-[#9CA3AF]">+</span>
                      <EntityLink kind="item" id={selectedItem.composition[1]} className="flex">
                        <ItemIcon itemId={selectedItem.composition[1]} size="sm" className="!border-0" />
                      </EntityLink>
                    </div>
                  )}
                </div>
              </div>

              <p className="text-[14px] text-[#D1D5DB] leading-relaxed whitespace-pre-line">{locDesc(selectedItem)}</p>

              <EntityLink
                kind="item"
                id={selectedItem.apiName}
                className="self-start text-[13px] font-semibold text-[#F5D388] hover:underline cursor-pointer"
              >
                {tx('Item details →', 'Chi tiết trang bị →')}
              </EntityLink>
            </>
          ) : null}
        </div>
      </div>

      <div className={`${CARD} overflow-hidden`}>
        <div className="px-4 pt-3 pb-2 flex flex-wrap items-center justify-between gap-2.5">
          <ResponsiveTabs<ItemCategory | 'ALL'>
            size="sm"
            value={catFilter}
            onChange={setCatFilter}
            options={catOptions}
            ariaLabel={tx('Item category', 'Loại trang bị')}
          />

          <TftSearchInput
            value={searchInput}
            onChange={setSearch}
            size="sm"
            wrapperClassName="w-full sm:w-56"
            placeholder={tx('Search items', 'Tìm trang bị')}
            aria-label={tx('Search items', 'Tìm trang bị')}
          />
        </div>

        <div className="px-4 pb-2 flex items-center justify-between gap-3 text-[11px] text-[#9CA3AF]">
          <span>
            <Num className="text-[#F3F4F6]">{itemList.length}</Num> {tx('items', 'trang bị')}
          </span>
        </div>

        <div className="">
          {itemList.map((it) => (
            <EntityLink
              key={it.apiName}
              kind="item"
              id={it.apiName}
              className="px-4 py-2.5 hover:bg-[#1D2028] flex items-center justify-between gap-4 cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <ItemIcon
                  itemId={it.apiName}
                  size="sm"
                  className="cursor-pointer hover:border-[#D4A853] transition-colors"
                />
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold text-[#F3F4F6] truncate">
                    {locName(it)}
                  </div>
                  <div className="text-[11px] text-[#9CA3AF] truncate">{locDesc(it)}</div>
                </div>
              </div>
            </EntityLink>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ---------------- WISPS TAB ---------------- */

const WispsTab: React.FC = () => {
  const { lang, t, locName, locDesc } = useLanguage();
  const isEn = lang === 'en';
  const [searchInput, setSearch] = useState('');
  const search = useDebouncedSearch(searchInput);
  const [catFilter, setCatFilter] = useState<'ALL' | 'economy' | 'combat' | 'summon'>('ALL');
  const [costBand, setCostBand] = useState<'ALL' | 'LOW' | 'MID' | 'HIGH'>('ALL');

  const filtered = useMemo(() => {
    const q = search.trim();
    return UNIQUE_WISPS.filter((w) => {
      if (catFilter !== 'ALL' && w.category !== catFilter) return false;
      if (costBand === 'LOW' && w.cost > 1) return false;
      if (costBand === 'MID' && (w.cost < 2 || w.cost > 3)) return false;
      if (costBand === 'HIGH' && w.cost < 4) return false;
      if (!q) return true;
      return entityMatchesSearchText(q, w, [locName(w), w.name, w.nameEn, w.desc, w.descEn]);
    });
  }, [search, catFilter, costBand, locName]);

  const catLabel = (c: string) =>
    c === 'economy'
      ? tx('Economy', 'Kinh tế, cửa hàng')
      : c === 'summon'
        ? tx('Summon, special', 'Triệu hồi, đặc biệt')
        : tx('Combat', 'Giao tranh');

  return (
    <div className={`${CARD} overflow-hidden`}>
      <div className="px-4 pt-3 pb-2 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <ResponsiveTabs<'ALL' | 'economy' | 'combat' | 'summon'>
            size="sm"
            value={catFilter}
            onChange={setCatFilter}
            ariaLabel={IS_INSTRUMENT_SET ? tx('Instrument category', 'Nhóm nhạc cụ') : tx('Wisp category', 'Nhóm bùa rừng')}
            options={[
              { value: 'ALL', label: tx('All', 'Tất cả'), count: UNIQUE_WISPS.length },
              { value: 'economy', label: tx('Economy', 'Kinh tế') },
              { value: 'combat', label: tx('Combat', 'Giao tranh') },
              { value: 'summon', label: tx('Summon', 'Triệu hồi') },
            ]}
          />
          <ResponsiveTabs<'ALL' | 'LOW' | 'MID' | 'HIGH'>
            size="sm"
            value={costBand}
            onChange={setCostBand}
            ariaLabel={tx('Cost band', 'Khoảng giá')}
            options={[
              { value: 'ALL', label: tx('All costs', 'Mọi giá') },
              { value: 'LOW', label: tx('0–1g', '0–1v') },
              { value: 'MID', label: tx('2–3g', '2–3v') },
              { value: 'HIGH', label: tx('4g+', '4v+') },
            ]}
          />
        </div>

        <TftSearchInput
          value={searchInput}
          onChange={setSearch}
          size="sm"
          wrapperClassName="w-full sm:w-64"
          placeholder={IS_INSTRUMENT_SET ? tx('Search instruments', 'Tìm nhạc cụ') : tx('Search forest wisps', 'Tìm bùa rừng')}
          aria-label={IS_INSTRUMENT_SET ? tx('Search instruments', 'Tìm nhạc cụ') : tx('Search forest wisps', 'Tìm bùa rừng')}
        />
      </div>

      <div className="px-4 pb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-[#9CA3AF]">
          <Num className="text-[#F3F4F6]">{filtered.length}</Num> {IS_INSTRUMENT_SET ? tx('instruments', 'nhạc cụ') : tx('wisps', 'bùa rừng')}
        </span>
      </div>

      <div className="">
        {filtered.map((w) => {
          const upDesc = isEn ? w.upgradeDescEn || w.upgradeDesc : w.upgradeDesc;
          return (
            <div
              key={w.apiName}
              className="px-4 py-3 hover:bg-[#1D2028] flex items-start justify-between gap-4"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <img
                  src={w.icon}
                  alt={locName(w)}
                  loading="lazy"
                  className="w-8 h-8 rounded-[6px] bg-[#111318] object-cover shrink-0 mt-0.5"
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    <span className="text-[12px] font-semibold text-[#F3F4F6]">{locName(w)}</span>
                    <span
                      className="inline-flex items-center gap-1 text-[11px] text-[#F5A623]"
                      title={t('tooltip.cost', { cost: w.cost })}
                    >
                      <TftGoldCoinIcon className="w-3 h-3 shrink-0" />
                      <Num>{w.cost}</Num>
                    </span>
                    <span className="text-[11px] text-[#9CA3AF]">{catLabel(w.category)}</span>
                  </div>
                  <p className="text-[12px] text-[#D1D5DB] leading-relaxed">{locDesc(w)}</p>
                  {upDesc && (
                    <p className="text-[12px] text-[#9CA3AF] leading-relaxed">
                      <span className="font-medium text-[#D1D5DB]">
                        {tx('Enhanced: ', 'Bản cường hóa: ')}
                      </span>
                      {upDesc}
                    </p>
                  )}
                </div>
              </div>

            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------- AUGMENTS TAB ---------------- */

const AugmentsTab: React.FC = () => {
  const { lang, t, locName, locDesc } = useLanguage();
  const isEn = lang === 'en';
  const [searchInput, setSearch] = useState('');
  const search = useDebouncedSearch(searchInput);
  const [levelFilter, setLevelFilter] = useState<'ALL' | '1' | '2' | '3'>('ALL');
  const [catFilter, setCatFilter] = useState<string>('ALL');

  const filtered = useMemo(() => {
    const q = search.trim();
    return UNIQUE_AUGMENTS.filter((a) => {
      if (levelFilter !== 'ALL' && a.tierLevel !== Number(levelFilter)) return false;
      if (catFilter !== 'ALL' && a.category !== catFilter) return false;
      if (!q) return true;
      return entityMatchesSearchText(q, a, [locName(a), a.name, a.nameEn, a.desc, a.descEn]);
    }).sort((a, b) => b.tierLevel - a.tierLevel || locName(a).localeCompare(locName(b)));
  }, [search, levelFilter, catFilter, locName]);

  const levelLabel = (lv: 1 | 2 | 3) =>
    lv === 3 ? t('aug.level.3') : lv === 2 ? t('aug.level.2') : t('aug.level.1');

  return (
    <div className={`${CARD} overflow-hidden`}>
      <div className="px-4 pt-3 pb-2 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <ResponsiveTabs<'ALL' | '1' | '2' | '3'>
            size="sm"
            value={levelFilter}
            onChange={setLevelFilter}
            ariaLabel={tx('Augment level', 'Cấp lõi')}
            options={[
              { value: 'ALL', label: tx('All', 'Tất cả') },
              { value: '1', label: t('aug.level.1') },
              { value: '2', label: t('aug.level.2') },
              { value: '3', label: t('aug.level.3') },
            ]}
          />

          <TftSelect
            value={catFilter}
            onChange={setCatFilter}
            size="sm"
            ariaLabel={tx('Filter by category', 'Lọc theo nhóm')}
            options={[
              { value: 'ALL', label: tx('Category: all', 'Nhóm: tất cả') },
              { value: 'Kinh tế', label: tx('Economy', 'Kinh tế') },
              { value: 'Giao tranh', label: tx('Combat', 'Giao tranh') },
              { value: 'Trang bị', label: tx('Items', 'Trang bị') },
              { value: 'Tộc/Hệ', label: tx('Traits', 'Tộc/hệ') },
            ]}
          />
        </div>

        <TftSearchInput
          value={searchInput}
          onChange={setSearch}
          size="sm"
          wrapperClassName="w-full sm:w-64"
          placeholder={tx('Search augments', 'Tìm lõi')}
          aria-label={tx('Search augments', 'Tìm lõi')}
        />
      </div>

      <div className="px-4 pb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-[#9CA3AF]">
          {/* Every match is listed (no cap): the old ", hiển thị 120 lõi đầu" note was untrue (audit P3-23) */}
          <Num className="text-[#F3F4F6]">{filtered.length}</Num> {tx('augments', 'lõi')}
        </span>
      </div>

      <div className="">
        {filtered.map((aug) => {
          const catDisp = isEn ? aug.categoryEn || aug.category : aug.category;
          return (
            <AugmentTooltipTrigger key={aug.apiName} augmentId={aug.apiName}>
              <EntityLink
                kind="augment"
                id={aug.apiName}
                className="px-4 py-2.5 hover:bg-[#1D2028] flex items-center justify-between gap-4 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <img
                    data-tooltip-hotspot
                    src={aug.icon}
                    alt=""
                    loading="lazy"
                    className="w-9 h-9 rounded-[6px] bg-[#111318] object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-x-2 flex-wrap">
                      <span className="text-[12px] font-semibold text-[#F3F4F6] truncate">
                        {locName(aug)}
                      </span>
                      <span className="text-[11px] text-[#9CA3AF]">
                        {levelLabel(aug.tierLevel)}
                        {catDisp ? ` · ${catDisp}` : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#9CA3AF] truncate mt-0.5">{locDesc(aug)}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {aug.stages && (
                    <span className="hidden sm:inline text-[11px] font-mono-num text-[#9CA3AF]">
                      {aug.stages.join(' / ')}
                    </span>
                  )}
                </div>
              </EntityLink>
            </AugmentTooltipTrigger>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------- UNIVERSE TAB ---------------- */

type UniverseSection = 'portals' | 'regalia' | 'tacticians' | 'arenas' | 'queues';

/** Riot ships some queue names in ALL CAPS ("HƯỚNG DẪN"): show them in sentence case like the rest. */
function queueLabel(name: string): string {
  if (name !== name.toLocaleUpperCase('vi')) return name;
  const lower = name.toLocaleLowerCase('vi');
  return lower.charAt(0).toLocaleUpperCase('vi') + lower.slice(1);
}

const UniverseTab: React.FC = () => {
  const { locName, locDesc, locTierName } = useLanguage();
  const portalCount = tftData.portals?.length ?? 0;
  const [section, setSection] = useState<UniverseSection>(portalCount > 0 ? 'portals' : 'regalia');

  const regaliaEntries = Object.entries(tftData.regalia || {});
  const sectionOptions: TabOption<UniverseSection>[] = [
    ...(portalCount > 0
      ? [{ value: 'portals' as const, label: tx('Encounters', 'Kỳ ngộ'), count: portalCount }]
      : []),
    { value: 'regalia', label: tx('Rank emblems', 'Huy hiệu rank'), count: regaliaEntries.length },
    { value: 'tacticians', label: tx('Tacticians', 'Linh thú và chibi'), count: tftData.tacticians?.length ?? 0 },
    { value: 'arenas', label: tx('Arenas', 'Sàn đấu'), count: tftData.arenas?.length ?? 0 },
    { value: 'queues', label: tx('Game modes', 'Chế độ chơi'), count: tftData.queues?.length ?? 0 },
  ];

  return (
    <div className={`${CARD} overflow-hidden`}>
      <div className="px-4 pt-3 pb-3 flex flex-wrap items-center justify-between gap-2">
        <ResponsiveTabs<UniverseSection>
          size="sm"
          value={section}
          onChange={setSection}
          ariaLabel={tx('Universe sections', 'Mục vũ trụ ĐTCL')}
          options={sectionOptions}
        />
        <span className="text-[11px] text-[#9CA3AF]">
          {tx('Set {setNumber} collection', 'Bộ sưu tập Mùa {setNumber}', {
            setNumber: tftData.setNumber,
          })}
        </span>
      </div>

      {section === 'portals' && (
        <div className="">
          {(tftData.portals || []).map((p) => (
            <div key={p.apiName} className="px-4 py-2.5 flex items-center gap-3 hover:bg-[#1D2028]">
              {p.icon && (
                <img
                  src={p.icon}
                  alt={locName(p)}
                  loading="lazy"
                  className="w-8 h-8 rounded-[6px] bg-[#111318] object-cover shrink-0"
                />
              )}
              <div className="min-w-0">
                <div className="text-[12px] font-semibold text-[#F3F4F6]">{locName(p)}</div>
                <div className="text-[11px] text-[#9CA3AF]">{locDesc(p)}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {section === 'regalia' && (
        <div className="px-4 pb-4 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
          {regaliaEntries.map(([tier, url]) => (
            <div
              key={tier}
              className="p-3 rounded-[8px] bg-[#1F222B] flex flex-col items-center gap-2"
            >
              <img src={url} alt="" className="w-12 h-12 object-contain" />
              <span className="text-[12px] font-medium text-[#F3F4F6]">{locTierName(tier)}</span>
            </div>
          ))}
        </div>
      )}

      {section === 'tacticians' && (
        <div className="px-4 pb-4 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
          {(tftData.tacticians || []).map((tact) => (
            <div
              key={tact.id}
              className="p-2.5 rounded-[8px] bg-[#1F222B] flex flex-col items-center gap-1.5 text-center"
            >
              <img
                src={tact.icon}
                alt=""
                loading="lazy"
                className="w-12 h-12 rounded-[6px] object-cover"
              />
              <span className="text-[11px] font-medium text-[#D1D5DB] line-clamp-2">
                {tact.name}
              </span>
            </div>
          ))}
        </div>
      )}

      {section === 'arenas' && (
        <div className="px-4 pb-4 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
          {(tftData.arenas || []).map((a) => (
            <div
              key={a.id}
              className="p-2.5 rounded-[8px] bg-[#1F222B] flex flex-col items-center gap-1.5 text-center"
            >
              <img
                src={a.icon}
                alt=""
                loading="lazy"
                className="w-16 h-12 rounded-[6px] object-cover"
              />
              <span className="text-[11px] font-medium text-[#D1D5DB] line-clamp-2">{a.name}</span>
            </div>
          ))}
        </div>
      )}

      {section === 'queues' && (
        <div className="grid gap-[3px] sm:grid-cols-2">
          {(tftData.queues || []).map((q) => (
            <div key={q.id} className="px-3 py-2.5 flex items-center gap-3 rounded-[8px] bg-[#15181F]">
              {q.icon && (
                <img
                  src={q.icon}
                  alt=""
                  loading="lazy"
                  onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
                  className="w-8 h-8 object-contain shrink-0"
                />
              )}
              <span className="flex-1 min-w-0 text-[13px] font-semibold text-[#F3F4F6] truncate">{queueLabel(q.name)}</span>
              {/* Player-facing tag instead of Riot's internal queue id / type */}
              {/RANKED/.test(q.queueType) && (
                <span className="shrink-0 h-5 px-1.5 inline-flex items-center rounded-[5px] bg-[#F5A623]/[0.16] text-[11px] font-semibold text-[#F5C451]">
                  {tx('Ranked', 'Xếp hạng')}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
