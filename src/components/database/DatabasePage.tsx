import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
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
import { AugmentTooltipTrigger } from '../common/TftTooltip';
import { TftGoldCoinIcon, TftGoldStackIcon } from '../common/TftIcons';
import { CostSegmented } from '../primitives/CostSegmented';
import { ChampionCatalogTile } from './champion-catalog-tile';
import { ResponsiveTabs } from './responsive-tabs';
import { ContentIcon, GameTabs, type GameTab } from './collection-ui';
import { UniverseTab } from './universe-tab';
import { CheatSheetTab } from './cheat-sheet-tab';
import { CHEAT_SHEET_PATCH, CHEAT_SHEET_SET } from '../../lib/cheat-sheet/cheat-sheet-data';
import { GridIcon, RankingIcon } from '../common/ui-icons';
import { buildSitePath } from '../../lib/seo/site-routes';
import { followSiteLink } from '../../lib/ui/follow-site-link';
import { ItemCatalogGrid } from './item-catalog-grid';
import { TraitCatalogCard } from './trait-catalog-card';
import { UNIQUE_AUGMENTS, UNIQUE_WISPS } from './unique-entities';
import { buildTraitSelectOptions } from '../primitives/trait-select-options';
import { tx } from '../../lib/i18n/tx';
import { rankBySearch, searchRank } from '../../lib/search/fold-search';
import { useDebouncedSearch } from '../../lib/ui/use-debounced-search';
import { preloadQuietly } from '../../lib/chunk-reload';
import { loadSpecialItems } from '../../lib/stats/special-items-client';
import { useHashFilter } from '../../lib/ui/use-hash-filter';
import { AUGMENT_TIER_HASH, costHash } from '../palette-pages';

const loadSpecialItemsTab = () => import('./special-items/special-items-tab');
// Straight to /tao-tac or /anh-sang: ask for the chunk and the numbers while the page shell is still drawing
if (typeof window !== 'undefined' && /\/(tao-tac|anh-sang|artifacts|radiant-items)\/?$/.test(window.location.pathname)) {
  preloadQuietly(loadSpecialItemsTab);
  void loadSpecialItems();
}
const SpecialItemsTab = lazy(loadSpecialItemsTab);

export type DbSubTab = 'champions' | 'traits' | 'items' | 'wisps' | 'augments' | 'artifacts' | 'radiant-items' | 'cheat-sheet' | 'universe';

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

  // Same names and order as the navbar's "Dữ Liệu" menu (owner 21/12/2026: "làm lại các tab chuẩn hơn")
  const tabs: GameTab<DbSubTab>[] = [
    { value: 'champions', label: tx('Champions', 'Tướng'), icon: <ContentIcon kind="champion" className="size-4" />, count: playableChampions.length },
    { value: 'items', label: tx('Items', 'Trang Bị'), icon: <ContentIcon kind="item" className="size-4" />, count: tftData.items.length },
    { value: 'traits', label: tx('Traits', 'Tộc/Hệ'), icon: <ContentIcon kind="trait" className="size-4" />, count: tftData.traits.length },
    { value: 'augments', label: tx('Augments', 'Lõi Nâng Cấp'), icon: <ContentIcon kind="augment" className="size-4" />, count: UNIQUE_AUGMENTS.length },
    // Hidden while the active set has no wisps/instruments with official data yet
    ...(UNIQUE_WISPS.length > 0
      ? [{ value: 'wisps' as const, label: IS_INSTRUMENT_SET ? tx('Instruments', 'Nhạc cụ') : tx('Forest wisps', 'Bùa Rừng'), count: UNIQUE_WISPS.length }]
      : []),
    // One entry for both groups; the switch between them is on the page
    { value: 'artifacts', label: tx('Artifacts & radiants', 'Tạo Tác & Ánh Sáng'), icon: <RankingIcon className="size-4" /> },
    { value: 'cheat-sheet', label: tx('Cheat sheet', 'Sổ Tay'), icon: <GridIcon className="size-4" /> },
    { value: 'universe', label: tx('Universe', 'Vũ Trụ ĐTCL'), icon: <ContentIcon kind="tactician" className="size-4" /> },
  ];

  // One H1 per section, worded the way people search ("Trang bị ĐTCL Mùa 18")
  const set = tftData.setNumber;
  const heading: Record<DbSubTab, string> = {
    champions: tx('TFT Set {set} champions', 'Tướng ĐTCL Mùa {set}', { set }),
    traits: tx('TFT Set {set} traits', 'Tộc/hệ ĐTCL Mùa {set}', { set }),
    // The words players search ("cách ghép đồ đtcl"), same as the server's H1; the tab above still says "Trang Bị"
    items: tx('TFT Set {set} item recipes', 'Cách ghép đồ ĐTCL Mùa {set}', { set }),
    wisps: IS_INSTRUMENT_SET
      ? tx('TFT Set {set} instruments', 'Nhạc cụ ĐTCL Mùa {set}', { set })
      : tx('TFT Set {set} forest wisps', 'Bùa Rừng ĐTCL Mùa {set}', { set }),
    augments: tx('TFT Set {set} augments', 'Lõi Nâng Cấp ĐTCL Mùa {set}', { set }),
    artifacts: tx('TFT Set {set} artifact tier list', 'Xếp hạng Tạo tác ĐTCL Mùa {set}', { set }),
    'radiant-items': tx('TFT Set {set} radiant item tier list', 'Xếp hạng Đồ Ánh Sáng ĐTCL Mùa {set}', { set }),
    'cheat-sheet': tx('TFT Set {set} cheat sheet', 'Sổ tay ĐTCL Mùa {set}', { set: CHEAT_SHEET_SET }),
    universe: tx('TFT universe', 'Vũ trụ ĐTCL'),
  };
  // The cheat sheet's drop tables are checked by hand per patch: it names the patch they were checked for, not the live one
  const patchLabel =
    subTab === 'cheat-sheet'
      ? tx('patch {patch}', 'bản {patch}', { patch: CHEAT_SHEET_PATCH })
      : isEn ? tftData.patchLabelEn || tftData.patchLabel : tftData.patchLabel;

  return (
    <div className="space-y-3">
      {/* Title left, the section tabs in the right corner on one row (owner 21/12/2026: "chưa có gì mà xuống nửa màn
          hình rồi"); under 1280px the tabs go under the title, scrolling sideways on phones: beside them "Lõi Nâng Cấp ĐTCL Mùa 19" broke into two or three lines */}
      <header className="flex flex-col gap-1 pt-1 xl:flex-row xl:items-end xl:justify-between xl:gap-4">
        <div className="min-w-0">
          <h1 className="font-tft-display text-[22px] text-[#F3F4F6] leading-tight">{heading[subTab]}</h1>
          <p className="text-[12px] text-[#9CA3AF] mt-0.5">
            {/* No 'Riot data': the site's numbers are its own (owner 16/12: 'ko show riot') */}
            {tx('Data for ', 'Dữ liệu ')}
            {patchLabel.replace(/\s*[•·].*$/, '').replace(/^(Bản|Patch)\s*/i, (m) => m.toLowerCase())}.
          </p>
        </div>
        <GameTabs<DbSubTab> value={subTab === 'radiant-items' ? 'artifacts' : subTab} onChange={setSubTab} tabs={tabs} ariaLabel={tx('Database sections', 'Mục dữ liệu')} className="-mx-2 xl:mx-0 xl:shrink-0" />
      </header>

      {subTab === 'champions' && <ChampionsTab />}
      {subTab === 'traits' && <TraitsTab />}
      {subTab === 'items' && <ItemsTab />}
      {subTab === 'wisps' && <WispsTab />}
      {subTab === 'augments' && <AugmentsTab />}
      {(subTab === 'artifacts' || subTab === 'radiant-items') && (
        <Suspense fallback={<div className="min-h-svh" />}>
          <SpecialItemsTab
            kind={subTab === 'artifacts' ? 'artifact' : 'radiant'}
            onKindChange={(kind) => setSubTab(kind === 'artifact' ? 'artifacts' : 'radiant-items')}
          />
        </Suspense>
      )}
      {subTab === 'cheat-sheet' && <CheatSheetTab />}
      {subTab === 'universe' && <UniverseTab />}
    </div>
  );
};

/* ---------------- CHAMPIONS TAB ---------------- */

const costFromHash = (hash: string): number | 'ALL' => playableChampions.find((c) => costHash(c.cost) === hash)?.cost ?? 'ALL';

const ChampionsTab: React.FC = () => {
  const { lang, t, locName, locale } = useLanguage();
  // Numbers live on the stats page; the roster links there instead of repeating the table
  const statsHref = buildSitePath({ lang: locale, tab: 'explorer', detail: null }).pathname;
  const [searchInput, setSearch] = useState('');
  const search = useDebouncedSearch(searchInput);
  const [costFilter, setCostFilter] = useHashFilter<number | 'ALL'>(costFromHash, (cost) => (cost === 'ALL' ? '' : costHash(cost)));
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
          wrapperClassName="flex-1 min-w-[200px] sm:max-w-xs"
          placeholder={t('db.champSearch')}
          aria-label={t('db.champSearch')}
        />

        <CostSegmented value={costFilter} onChange={setCostFilter} className="max-sm:w-full" />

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

        <span className="ml-auto inline-flex items-center gap-3 text-[12px] text-[#9CA3AF]">
          <span>
            <Num className="text-[#F3F4F6]">{list.length}</Num> {tx('champions', 'tướng')}
          </span>
          <a
            href={statsHref}
            onClick={(e) => followSiteLink(e, statsHref)}
            className="font-semibold text-[#E5E7EB] underline decoration-white/25 underline-offset-4 hover:text-white hover:decoration-white/60"
          >
            {tx('Champion stats →', 'Số liệu tướng →')}
          </a>
        </span>
      </div>

      {/* Compact tiles grouped by cost (champion-catalog-tile.tsx); the ability lives in the hover card and the champion page */}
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
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-[repeat(auto-fill,minmax(108px,1fr))] sm:gap-2">
                  {[...champs]
                    .sort((x, y) => locName(x).localeCompare(locName(y), lang))
                    .map((c) => (
                      <ChampionCatalogTile key={c.apiName} champ={c} />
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
      <div className="columns-1 sm:columns-2 lg:columns-3 gap-3">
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

type AugmentLevel = 'ALL' | '1' | '2' | '3';
const levelFromHash = (hash: string): AugmentLevel => (['1', '2', '3'] as const).find((lv) => AUGMENT_TIER_HASH[lv] === hash) ?? 'ALL';

const AugmentsTab: React.FC = () => {
  const { t, locName } = useLanguage();
  const [searchInput, setSearch] = useState('');
  const search = useDebouncedSearch(searchInput);
  const [levelFilter, setLevelFilter] = useHashFilter<AugmentLevel>(levelFromHash, (lv) => (lv === 'ALL' ? '' : AUGMENT_TIER_HASH[lv]));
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

  // One section per rarity, highest first; names sort inside so "Băng Trộm II / II+ / II++" sit side by side
  const sections = ([3, 2, 1] as const)
    .map((lv) => ({ lv, augs: filtered.filter((a) => a.tierLevel === lv) }))
    .filter((g) => g.augs.length > 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <TftSearchInput
          value={searchInput}
          onChange={setSearch}
          size="sm"
          wrapperClassName="w-full sm:w-72"
          placeholder={tx('Search augments', 'Tìm lõi')}
          aria-label={tx('Search augments', 'Tìm lõi')}
        />
        <ResponsiveTabs<AugmentLevel>
          size="sm"
          value={levelFilter}
          onChange={setLevelFilter}
          ariaLabel={tx('Augment level', 'Cấp lõi')}
          options={[
            { value: 'ALL', label: tx('All', 'Tất cả') },
            { value: '3', label: t('aug.level.3') },
            { value: '2', label: t('aug.level.2') },
            { value: '1', label: t('aug.level.1') },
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
        {/* Every match is listed (no cap) */}
        <span className="ml-auto text-[12px] text-[#9CA3AF]">
          <Num className="text-[#F3F4F6]">{filtered.length}</Num> {tx('augments', 'lõi')}
        </span>
      </div>

      {sections.length === 0 && <p className="text-[13px] text-[#9CA3AF]">{tx('No augment matches.', 'Không có lõi nào khớp.')}</p>}
      {sections.map(({ lv, augs }) => (
        <section key={lv} aria-label={levelLabel(lv)}>
          <h2 className="mb-2.5 text-[18px] font-semibold text-[#F3F4F6]">
            {levelLabel(lv)} <span className="font-mono-num text-[13px] font-normal text-[#9CA3AF]">{augs.length}</span>
          </h2>
          {/* Icon tiles (the MetaTFT augment grid): name in two lines, the stages it shows up at; the text is in the hover card */}
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-[repeat(auto-fill,minmax(96px,1fr))] sm:gap-2">
            {augs.map((aug) => (
              <AugmentTooltipTrigger key={aug.apiName} augmentId={aug.apiName} className="block h-full">
                <EntityLink
                  kind="augment"
                  id={aug.apiName}
                  className="group flex h-full flex-col items-center gap-1.5 rounded-[10px] border border-white/[0.07] bg-[#15181F] px-1 pt-2.5 pb-2 sm:px-1.5 sm:pt-3 cursor-pointer transition-colors hover:border-white/[0.18] hover:bg-[#1A1E26]"
                >
                  <img data-tooltip-hotspot src={aug.icon} alt="" loading="lazy" className="h-10 w-10 object-contain" />
                  <span className="flex min-h-[2.5em] w-full items-start justify-center text-center text-[11px] sm:text-[12px] font-semibold leading-[1.25] text-[#E5E7EB] [overflow-wrap:anywhere] group-hover:text-white">
                    {locName(aug)}
                  </span>
                  {aug.stages && aug.stages.length > 0 && (
                    <span className="mt-auto font-mono-num text-[10.5px] text-[#848B98]">{aug.stages.join(' · ')}</span>
                  )}
                </EntityLink>
              </AugmentTooltipTrigger>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};
