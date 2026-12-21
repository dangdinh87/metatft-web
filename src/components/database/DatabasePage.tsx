import React, { useEffect, useMemo, useState } from 'react';
import {
  playableChampions,
  tftData,
} from '../../data/gameData';
import { isUniqueTrait } from '../../lib/trait-kind';
import { onActiveSetChange } from '../../data/set-registry';
import type { BoardUnit, Champion, StatsRegion, TftItem } from '../../types/tft';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { getTftShopRarity } from '../../utils/tftGold';
import { EntityLink } from '../common/EntityLink';
import { TftSelect } from '../primitives/TftSelect';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSegmented } from '../primitives/TftSegmented';
import { AugmentTooltipTrigger } from '../common/TftTooltip';
import { TftGoldCoinIcon, TftGoldStackIcon } from '../common/TftIcons';
import { CostSegmented } from '../primitives/CostSegmented';
import { ChampionRosterCard } from './champion-roster-card';
import { ItemCatalogGrid } from './item-catalog-grid';
import { TraitCatalogCard } from './trait-catalog-card';
import { UNIQUE_AUGMENTS, UNIQUE_WISPS } from './unique-entities';
import { buildTraitSelectOptions } from '../primitives/trait-select-options';
import { tx } from '../../lib/i18n/tx';
import { rankBySearch, searchRank } from '../../lib/search/fold-search';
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



/* ---------------- SHARED PARTS ---------------- */

const Num: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => <span className={`font-mono-num ${className}`}>{children}</span>;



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
          {/* No 'Riot data': the site's numbers are its own (owner 16/12: 'ko show riot') */}
          {tx('Data for ', 'Dữ liệu ')}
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
                {/* Roster cards, Blitz style (champion-roster-card.tsx): art, role, traits, unlock and ability on
                    tablets and up, three a row on desktop; phones keep the compact art card, two a row. */}
                <div className="grid grid-cols-2 min-[480px]:grid-cols-3 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3">
                  {[...champs]
                    .sort((x, y) => locName(x).localeCompare(locName(y), lang))
                    .map((c) => (
                      <ChampionRosterCard key={c.apiName} champ={c} />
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

/**
 * /traits, Blitz style (owner 21/12/2026: "làm giống blitz cho trang tộc hệ"): every trait as a card (crest, name,
 * description, breakpoints, champions), three a row, alphabetical; the search keeps the best hits first.
 */
const TraitsTab: React.FC = () => {
  const { lang, locName, locDesc } = useLanguage();
  const [searchInput, setSearch] = useState('');
  const search = useDebouncedSearch(searchInput);

  const traits = useMemo(() => {
    const q = search.trim();
    const sorted = [...tftData.traits].sort((a, b) => locName(a).localeCompare(locName(b), lang));
    return rankBySearch(q, sorted, (tr) => {
      const champs = CHAMPS_BY_TRAIT.get(tr.name) || [];
      return searchRank(q, tr, [locName(tr), tr.name, tr.nameEn], [...champs.flatMap((c) => [locName(c), c.name, c.nameEn]), locDesc(tr)]);
    });
  }, [search, lang, locName, locDesc]);

  return (
    <div className="space-y-4">
      <TftSearchInput
        value={searchInput}
        onChange={setSearch}
        size="sm"
        wrapperClassName="w-full sm:w-72"
        placeholder={tx('Search traits or champions', 'Tìm tộc/hệ hoặc tướng')}
        aria-label={tx('Search traits', 'Tìm tộc/hệ')}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {traits.map((tr) => (
          <TraitCatalogCard key={tr.apiName} trait={tr} champs={CHAMPS_BY_TRAIT.get(tr.name) || []} />
        ))}
      </div>
    </div>
  );
};

/* ---------------- ITEMS TAB ---------------- */

/** /items: the Blitz-style catalog (item-catalog-grid.tsx); the recipe table lives in the builder and item bag tools */
const ItemsTab: React.FC = () => <ItemCatalogGrid />;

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
    const kept = UNIQUE_WISPS.filter((w) => {
      if (catFilter !== 'ALL' && w.category !== catFilter) return false;
      if (costBand === 'LOW' && w.cost > 1) return false;
      if (costBand === 'MID' && (w.cost < 2 || w.cost > 3)) return false;
      if (costBand === 'HIGH' && w.cost < 4) return false;
      return true;
    });
    return rankBySearch(q, kept, (w) => searchRank(q, w, [locName(w), w.name, w.nameEn], [w.desc, w.descEn]));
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
    const sorted = UNIQUE_AUGMENTS.filter(
      (a) => (levelFilter === 'ALL' || a.tierLevel === Number(levelFilter)) && (catFilter === 'ALL' || a.category === catFilter)
    ).sort((a, b) => b.tierLevel - a.tierLevel || locName(a).localeCompare(locName(b)));
    return rankBySearch(q, sorted, (a) => searchRank(q, a, [locName(a), a.name, a.nameEn], [a.desc, a.descEn]));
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
