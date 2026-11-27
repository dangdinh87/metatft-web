import React, { useEffect, useMemo, useState } from 'react';
import {
  baseComponents,
  getTraitStyleBadge,
  lookupRecipe,
  playableChampions,
  tftData,
  traitByName,
} from '../../data/gameData';
import { onActiveSetChange } from '../../data/set-registry';
import type { BoardUnit, Champion, ItemCategory, TftItem, Trait } from '../../types/tft';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { getTftShopRarity } from '../../utils/tftGold';
import { openEntityDetail } from '../details/detailTypes';
import { EntityLink } from '../common/EntityLink';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { ChampPortrait } from '../common/ChampPortrait';
import { ItemIcon } from '../common/ItemIcon';
import { TftSelect } from '../primitives/TftSelect';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSegmented } from '../primitives/TftSegmented';
import {
  AugmentTooltipTrigger,
  ChampionTooltipTrigger,
  TraitTooltipTrigger,
} from '../common/TftTooltip';
import { TftGoldCoinIcon } from '../common/TftIcons';
import { CostSegmented } from '../primitives/CostSegmented';
import { UNIQUE_AUGMENTS, UNIQUE_WISPS } from './unique-entities';
import { buildTraitSelectOptions } from '../primitives/trait-select-options';
import { tx } from '../../lib/i18n/tx';

export type DbSubTab = 'champions' | 'traits' | 'items' | 'wisps' | 'augments' | 'universe';

export interface DatabasePageProps {
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
  /** Sub-tab to open first (from /champions, /items, /traits, /augments URLs). */
  initialSubTab?: DbSubTab;
  /** Lets the app mirror the sub-tab in the URL. */
  onSubTabChange?: (tab: DbSubTab) => void;
}

// Set 19 'wisps' are Baron's Mystical Instruments; Set 18 they were Forest Wisps (Bùa Rừng).
let IS_INSTRUMENT_SET = tftData.setNumber >= 19;

/* ---------------- PRECOMPUTED TRAIT INDEXES (PLAYABLE SHOP UNITS) ---------------- */
// Rebuilt in place when the active set switches (see set-registry.ts).

const CHAMPS_BY_TRAIT = new Map<string, Champion[]>();
// Votes for origin vs class are derived from slot order on champions (first trait = origin,
// later traits = class) so no set-specific trait names are hardcoded.
const TRAIT_SLOT_VOTES = new Map<string, { origin: number; cls: number }>();

/** Single-breakpoint (1 unit) traits belong to one champion and are neither origin nor class. */
const isUniqueTrait = (trait: Trait) =>
  trait.effects.length <= 1 && (trait.effects[0]?.minUnits ?? 1) <= 1;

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

const EstimateNote: React.FC = () => (
  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#9CA3AF]">
    <span className="px-1.5 py-[1px] rounded-[4px] bg-white/[0.06] text-[10px] font-medium shrink-0">
      {tx('Estimate', 'Ước tính')}
    </span>
    {tx(
      'Avg place, rates and tiers are estimates, not sampled from matches.',
      'Hạng TB, tỉ lệ và bậc là số ước tính, chưa lấy từ trận đấu.'
    )}
  </span>
);

const sectionTitle = 'text-[13px] font-semibold text-[#F3F4F6]';

/** Teal only for avg place at or below 4.15, otherwise neutral. */
const placeColor = (avg: number) => (avg <= 4.15 ? '#2DD4BF' : '#E5E7EB');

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

const CARD = 'bg-[#181B22] border border-white/[0.08] rounded-[10px]';

export const DatabasePage: React.FC<DatabasePageProps> = ({ initialSubTab, onSubTabChange }) => {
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

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <ResponsiveTabs
          value={subTab}
          onChange={setSubTab}
          options={tabs}
          ariaLabel={tx('Database sections', 'Mục dữ liệu')}
        />
        <span className="text-[11px] text-[#9CA3AF]">
          {isEn ? tftData.patchLabelEn || tftData.patchLabel : tftData.patchLabel}
        </span>
      </div>

      {subTab === 'champions' && <ChampionsTab />}
      {subTab === 'traits' && <TraitsTab />}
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
  const [search, setSearch] = useState('');
  const [costFilter, setCostFilter] = useState<number | 'ALL'>('ALL');
  const [traitFilter, setTraitFilter] = useState<string>('ALL');

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return playableChampions.filter((c) => {
      if (costFilter !== 'ALL' && c.cost !== costFilter) return false;
      if (traitFilter !== 'ALL' && !c.traits.includes(traitFilter)) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.nameEn && c.nameEn.toLowerCase().includes(q)) ||
        c.traits.some((tr) => tr.toLowerCase().includes(q)) ||
        (c.traitsEn && c.traitsEn.some((tr) => tr.toLowerCase().includes(q))) ||
        c.ability.name.toLowerCase().includes(q) ||
        (c.ability.nameEn && c.ability.nameEn.toLowerCase().includes(q))
      );
    });
  }, [search, costFilter, traitFilter]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <TftSearchInput
          value={search}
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
            const rarity = getTftShopRarity(Math.min(cost, 5));
            return (
              <section key={cost} aria-label={tx('{cost} cost', '{cost} vàng', { cost })}>
                <h3 className="mb-2 inline-flex items-center gap-1.5 text-[12px] text-[#9CA3AF]">
                  <TftGoldCoinIcon className="w-3.5 h-3.5" />
                  <span className="font-mono-num font-semibold" style={{ color: rarity.text }}>
                    {cost}
                  </span>
                  <span>{tx('cost', 'vàng')}</span>
                  <span className="text-[#6B7280]">
                    · <Num>{champs.length}</Num> {tx('champions', 'tướng')}
                  </span>
                </h3>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-x-2 gap-y-3">
                  {[...champs]
                    .sort((x, y) => locName(x).localeCompare(locName(y), lang))
                    .map((c) => (
                      <ChampionTooltipTrigger key={c.apiName} champId={c.apiName} className="block">
                        <EntityLink
                          kind="unit"
                          id={c.apiName}
                          className="group w-full flex flex-col items-center gap-1 cursor-pointer outline-none"
                        >
                          <span
                            className="block w-[60px] h-[60px] rounded-[8px] overflow-hidden bg-[#111318] transition-[filter,transform] duration-150 group-hover:brightness-110 group-focus-visible:ring-1 group-focus-visible:ring-white/60"
                            style={{ border: `1.5px solid ${rarity.border}` }}
                          >
                            <img
                              src={c.squareIcon || c.tileIcon}
                              alt=""
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          </span>
                          <span className="w-full truncate text-center text-[11px] text-[#D1D5DB] group-hover:text-white">
                            {locName(c)}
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

type TraitFilterMode = 'ALL' | 'CRAFTABLE_EMBLEM' | 'VERTICAL_6';
type TraitViewMode = 'list' | 'matrix';

const TraitsTab: React.FC = () => {
  const { lang, t, locName, locDesc } = useLanguage();
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<TraitFilterMode>('ALL');
  const [viewMode, setViewMode] = useState<TraitViewMode>('list');
  const [hoveredMatrixCell, setHoveredMatrixCell] = useState<{
    origin: string;
    cls: string;
  } | null>(null);

  const matchesTraitFilter = (trait: Trait) => {
    if (filterMode === 'CRAFTABLE_EMBLEM') {
      const emb = EMBLEM_BY_TRAIT.get(trait.name);
      return Boolean(emb && emb.composition.length === 2);
    }
    if (filterMode === 'VERTICAL_6') {
      return trait.effects.some((e) => e.minUnits >= 6);
    }
    return true;
  };

  const filteredTraits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...tftData.traits]
      .filter((tr) => {
        if (!matchesTraitFilter(tr)) return false;
        if (!q) return true;
        const champs = CHAMPS_BY_TRAIT.get(tr.name) || [];
        return (
          tr.name.toLowerCase().includes(q) ||
          (tr.nameEn && tr.nameEn.toLowerCase().includes(q)) ||
          tr.desc.toLowerCase().includes(q) ||
          (tr.descEn && tr.descEn.toLowerCase().includes(q)) ||
          champs.some(
            (c) =>
              c.name.toLowerCase().includes(q) ||
              (c.nameEn && c.nameEn.toLowerCase().includes(q))
          )
        );
      })
      .sort((a, b) => {
        const order = { origin: 0, class: 1, unique: 2 };
        const ak = getTraitRoleKind(a);
        const bk = getTraitRoleKind(b);
        if (order[ak] !== order[bk]) return order[ak] - order[bk];
        return locName(a).localeCompare(locName(b), lang);
      });
  }, [search, filterMode, lang, locName]);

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
              value={search}
              onChange={setSearch}
              size="sm"
              wrapperClassName="min-w-[210px] flex-1 max-w-xs"
              placeholder={tx(
                'Search traits, effects or champions',
                'Tìm tộc/hệ, hiệu ứng hoặc tên tướng'
              )}
              aria-label={tx('Search traits', 'Tìm tộc/hệ')}
            />

            <ResponsiveTabs<TraitFilterMode>
              size="sm"
              value={filterMode}
              onChange={setFilterMode}
              ariaLabel={tx('Trait filter', 'Lọc tộc/hệ')}
              options={[
                { value: 'ALL', label: tx('All', 'Tất cả') },
                {
                  value: 'CRAFTABLE_EMBLEM',
                  label: tx('Craftable emblem', 'Có ấn ghép được'),
                },
                { value: 'VERTICAL_6', label: tx('Breakpoint 6+', 'Mốc từ 6 tướng') },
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
        <div className={`${CARD} overflow-hidden`}>
          <div className="px-4 pt-3 pb-2 flex items-baseline justify-between gap-2">
            <span className="text-[11px] text-[#9CA3AF]">
              {tx(
                'Select a champion to open stats, ability and comps.',
                'Nhấn vào tướng để mở chỉ số, kỹ năng và đội hình.'
              )}
            </span>
            <span className="text-[11px] text-[#9CA3AF] shrink-0">
              <Num className="text-[#F3F4F6]">{filteredTraits.length}</Num>{' '}
              {tx('traits', 'tộc/hệ')}
            </span>
          </div>

          <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
            {filteredTraits.map((tr) => {
              const emblem = EMBLEM_BY_TRAIT.get(tr.name);
              const roleKind = getTraitRoleKind(tr);
              const roleLabel =
                roleKind === 'origin'
                  ? t('db.traitOrigin')
                  : roleKind === 'class'
                    ? t('db.traitClass')
                    : t('db.traitUnique');
              const topStyle = tr.effects.length > 0 ? tr.effects[tr.effects.length - 1].style : 0;
              const badgePalette = getTraitStyleBadge(topStyle);

              const directChamps = CHAMPS_BY_TRAIT.get(tr.name) || [];
              const displayChamps = directChamps;

              return (
                <div
                  key={tr.apiName}
                  onClick={() => openEntityDetail('trait', tr.apiName)}
                  className="p-4 hover:bg-[#1D2028] transition-colors grid grid-cols-1 xl:grid-cols-[270px_1fr_340px] gap-4 items-start cursor-pointer"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <TraitTooltipTrigger traitNameOrId={tr.name}>
                        <div
                          className="w-9 h-9 hex-badge-clip bg-[#111318] flex items-center justify-center shrink-0"
                          style={{ border: `1px solid ${badgePalette.border}` }}
                        >
                          {tr.icon ? (
                            <img
                              src={tr.icon}
                              alt={locName(tr)}
                              loading="lazy"
                              className="w-4.5 h-4.5 object-contain brightness-125"
                            />
                          ) : (
                            <span className="text-[12px] font-semibold text-[#D1D5DB]">
                              {locName(tr)[0]}
                            </span>
                          )}
                        </div>
                      </TraitTooltipTrigger>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <EntityLink
                            kind="trait"
                            id={tr.apiName}
                            className="text-[13px] font-semibold text-[#F3F4F6]"
                          >
                            {locName(tr)}
                          </EntityLink>
                          <span className="text-[11px] text-[#9CA3AF]">{roleLabel}</span>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-1">
                          {tr.effects.map((eff) => {
                            const st = getTraitStyleBadge(eff.style);
                            return (
                              <span
                                key={eff.minUnits}
                                className="px-1.5 py-0.5 rounded-[4px] text-[10px] font-mono-num font-semibold border"
                                style={{
                                  backgroundColor: st.bg,
                                  borderColor: st.border,
                                  color: st.text,
                                }}
                              >
                                {eff.minUnits}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {emblem && (
                      <EntityLink
                        kind="item"
                        id={emblem.apiName}
                        className="inline-flex items-center gap-1.5 text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors"
                      >
                        <ItemIcon itemId={emblem.apiName} size="xs" />
                        {emblem.composition.length === 2 ? (
                          <>
                            <span className="text-[11px]">=</span>
                            <ItemIcon itemId={emblem.composition[0]} size="xs" />
                            <span className="text-[11px]">+</span>
                            <ItemIcon itemId={emblem.composition[1]} size="xs" />
                          </>
                        ) : (
                          <span className="text-[11px]">{locName(emblem)}</span>
                        )}
                      </EntityLink>
                    )}
                  </div>

                  <div className="text-[12px] text-[#D1D5DB] leading-relaxed whitespace-pre-line">
                    {locDesc(tr)}
                  </div>

                  <div onClick={(e) => e.stopPropagation()}>
                    <div className="text-[11px] text-[#9CA3AF] mb-1.5">
                      {tx('Champions with this trait', 'Tướng thuộc tộc/hệ này')}{' '}
                      <Num>({displayChamps.length})</Num>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {displayChamps.map((c) => (
                        <ChampPortrait
                          key={c.apiName}
                          champId={c.apiName}
                          size="xs"
                          showName
                          onClick={() => openEntityDetail('unit', c.apiName)}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className={`${CARD} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.06]">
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
                              <div className="flex items-center gap-1">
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

                <tbody className="divide-y divide-white/[0.06]">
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
                                          style={{ border: `1.5px solid ${rarity.border}` }}
                                        >
                                          <img
                                            src={c.squareIcon || c.tileIcon}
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
            <h3 className={`${sectionTitle} mb-3`}>
              {tx('Unique and multi-origin champions', 'Tướng độc nhất và nhiều tộc')}{' '}
              <Num className="font-normal text-[#9CA3AF]">({specialAndDualUnits.length})</Num>
            </h3>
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
  const [search, setSearch] = useState('');

  const itemList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tftData.items
      .filter((it) => {
        if (catFilter !== 'ALL' && it.category !== catFilter) return false;
        if (!q) return true;
        return (
          it.name.toLowerCase().includes(q) ||
          (it.nameEn && it.nameEn.toLowerCase().includes(q)) ||
          it.desc.toLowerCase().includes(q) ||
          (it.descEn && it.descEn.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.avgPlace - b.avgPlace);
  }, [catFilter, search]);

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
      <div className={`${CARD} grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-white/[0.06]`}>
        <div className="xl:col-span-8 p-4 overflow-x-auto">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <h2 className={sectionTitle}>{tx('Recipe table', 'Bảng ghép đồ')}</h2>
            <span className="text-[11px] text-[#9CA3AF]">
              {tx('Hover or select a cell', 'Di chuột hoặc nhấn vào ô')}
            </span>
          </div>

          <table className="border-collapse mx-auto">
            <thead>
              <tr className="border-b border-white/[0.08]">
                <th className="w-9 h-9 border-r border-white/[0.08] text-[10px] font-medium text-[#9CA3AF]">
                  10×10
                </th>
                {baseComponents.map((comp) => (
                  <th key={comp.apiName} className="p-1" onMouseEnter={() => setSelectedItem(comp)}>
                    <EntityLink kind="item" id={comp.apiName}>
                      <ItemIcon
                        itemId={comp.apiName}
                        size="sm"
                        className="cursor-pointer hover:border-[#D4A853] transition-colors"
                      />
                    </EntityLink>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {baseComponents.map((rowComp, rIdx) => (
                <tr key={rowComp.apiName}>
                  <td
                    className="p-1 border-r border-white/[0.08]"
                    onMouseEnter={() => setSelectedItem(rowComp)}
                  >
                    <EntityLink kind="item" id={rowComp.apiName}>
                      <ItemIcon
                        itemId={rowComp.apiName}
                        size="sm"
                        className="cursor-pointer hover:border-[#D4A853] transition-colors"
                      />
                    </EntityLink>
                  </td>
                  {baseComponents.map((colComp, cIdx) => {
                    const result = lookupRecipe(rowComp.apiName, colComp.apiName);
                    const isActive = selectedItem?.apiName === result?.apiName;
                    return (
                      <td key={`${rIdx}-${cIdx}`} className="p-0.5">
                        {result ? (
                          <EntityLink
                            kind="item"
                            id={result.apiName}
                            onMouseEnter={() => setSelectedItem(result)}
                            className={`inline-block p-0.5 rounded-[4px] transition-colors cursor-pointer ${
                              isActive ? 'bg-white/[0.12]' : 'hover:bg-white/[0.06]'
                            }`}
                          >
                            <ItemIcon
                              itemId={result.apiName}
                              size="sm"
                              className="cursor-pointer hover:border-[#D4A853] transition-colors"
                            />
                          </EntityLink>
                        ) : (
                          <div className="w-7 h-7 rounded-[4px] bg-[#111318]" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="xl:col-span-4 p-4 flex flex-col justify-between gap-4">
          {selectedItem ? (
            <>
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <EntityLink kind="item" id={selectedItem.apiName} className="flex shrink-0">
                    <ItemIcon
                      itemId={selectedItem.apiName}
                      size="lg"
                      showTooltip={false}
                      className="cursor-pointer hover:border-[#D4A853] transition-colors"
                    />
                  </EntityLink>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <EntityLink
                        kind="item"
                        id={selectedItem.apiName}
                        className="inline-block text-[13px] font-semibold text-[#F3F4F6] hover:underline truncate cursor-pointer"
                      >
                        {locName(selectedItem)}
                      </EntityLink>
                      <MetallicTierBadge tier={selectedItem.tier} size="sm" />
                    </div>
                    {selectedItem.composition.length === 2 && (
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <EntityLink kind="item" id={selectedItem.composition[0]} className="flex">
                          <ItemIcon
                            itemId={selectedItem.composition[0]}
                            size="xs"
                            className="cursor-pointer hover:border-[#D4A853] transition-colors"
                          />
                        </EntityLink>
                        <span className="text-[11px] text-[#9CA3AF]">+</span>
                        <EntityLink kind="item" id={selectedItem.composition[1]} className="flex">
                          <ItemIcon
                            itemId={selectedItem.composition[1]}
                            size="xs"
                            className="cursor-pointer hover:border-[#D4A853] transition-colors"
                          />
                        </EntityLink>
                      </div>
                    )}
                  </div>
                </div>

                <p className="text-[12px] text-[#D1D5DB] leading-relaxed whitespace-pre-line">
                  {locDesc(selectedItem)}
                </p>

                <div className="flex flex-wrap gap-x-7 gap-y-2">
                  <div>
                    <div className="text-[11px] text-[#9CA3AF]">{tx('Avg place', 'Hạng TB')}</div>
                    <div
                      className="font-mono-num text-[16px] font-semibold mt-0.5"
                      style={{ color: placeColor(selectedItem.avgPlace) }}
                    >
                      {selectedItem.avgPlace.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#9CA3AF]">{tx('Win rate', 'Top 1')}</div>
                    <div className="font-mono-num text-[16px] font-semibold text-[#F3F4F6] mt-0.5">
                      {selectedItem.winRate}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#9CA3AF]">{tx('Pick rate', 'Tỉ lệ chọn')}</div>
                    <div className="font-mono-num text-[16px] font-semibold text-[#F3F4F6] mt-0.5">
                      {selectedItem.pickRate}%
                    </div>
                  </div>
                </div>
                <EstimateNote />
              </div>

              <EntityLink
                kind="item"
                id={selectedItem.apiName}
                className="flex items-center justify-center w-full h-8 px-3 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] border border-white/[0.08] text-[12px] font-medium text-[#E5E7EB] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {tx('Item details', 'Chi tiết trang bị')}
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
            value={search}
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
          <div className="hidden sm:flex items-center gap-4 shrink-0">
            <span className="w-12 text-right">{tx('Avg place', 'Hạng TB')}</span>
            <span className="w-14 text-right">{tx('Win rate', 'Top 1')}</span>
            <span className="w-8 text-right">{tx('Tier', 'Bậc')}</span>
          </div>
        </div>

        <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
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
              <div className="flex items-center gap-4 shrink-0 font-mono-num text-[12px]">
                <span
                  className="w-12 text-right font-semibold"
                  style={{ color: placeColor(it.avgPlace) }}
                >
                  {it.avgPlace.toFixed(2)}
                </span>
                <span className="w-14 text-right text-[#9CA3AF] hidden sm:inline">
                  {it.winRate}%
                </span>
                <span className="w-8 flex justify-end">
                  <MetallicTierBadge tier={it.tier} size="sm" />
                </span>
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
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'ALL' | 'economy' | 'combat' | 'summon'>('ALL');
  const [costBand, setCostBand] = useState<'ALL' | 'LOW' | 'MID' | 'HIGH'>('ALL');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return UNIQUE_WISPS.filter((w) => {
      if (catFilter !== 'ALL' && w.category !== catFilter) return false;
      if (costBand === 'LOW' && w.cost > 1) return false;
      if (costBand === 'MID' && (w.cost < 2 || w.cost > 3)) return false;
      if (costBand === 'HIGH' && w.cost < 4) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        (w.nameEn && w.nameEn.toLowerCase().includes(q)) ||
        w.desc.toLowerCase().includes(q) ||
        (w.descEn && w.descEn.toLowerCase().includes(q))
      );
    });
  }, [search, catFilter, costBand]);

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
          value={search}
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
        <EstimateNote />
      </div>

      <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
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

              <MetallicTierBadge tier={w.tier} size="sm" />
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
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<'ALL' | '1' | '2' | '3'>('ALL');
  const [catFilter, setCatFilter] = useState<string>('ALL');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return UNIQUE_AUGMENTS.filter((a) => {
      if (levelFilter !== 'ALL' && a.tierLevel !== Number(levelFilter)) return false;
      if (catFilter !== 'ALL' && a.category !== catFilter) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        (a.nameEn && a.nameEn.toLowerCase().includes(q)) ||
        a.desc.toLowerCase().includes(q) ||
        (a.descEn && a.descEn.toLowerCase().includes(q))
      );
    });
  }, [search, levelFilter, catFilter]);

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
          value={search}
          onChange={setSearch}
          size="sm"
          wrapperClassName="w-full sm:w-64"
          placeholder={tx('Search augments', 'Tìm lõi')}
          aria-label={tx('Search augments', 'Tìm lõi')}
        />
      </div>

      <div className="px-4 pb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-[#9CA3AF]">
          <Num className="text-[#F3F4F6]">{filtered.length}</Num> {tx('augments', 'lõi')}
          {filtered.length > 120 && (
            <span>
              {isEn ? ', showing the first ' : ', hiển thị 120 lõi đầu'}
              {isEn && <Num>120</Num>}
            </span>
          )}
        </span>
        <EstimateNote />
      </div>

      <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
        {filtered.slice(0, 120).map((aug) => {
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
                    src={aug.icon}
                    alt={locName(aug)}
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
                  <MetallicTierBadge tier={aug.tierRank} size="sm" />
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
        <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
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
        <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
          {(tftData.queues || []).map((q) => (
            <div key={q.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {q.icon && (
                  <img
                    src={q.icon}
                    alt=""
                    className="w-7 h-7 rounded-[6px] bg-[#111318] object-contain"
                  />
                )}
                <span className="text-[12px] font-semibold text-[#F3F4F6]">{q.name}</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-[#9CA3AF]">
                <span className="font-mono-num">{q.id}</span>
                <span>{q.queueType}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
