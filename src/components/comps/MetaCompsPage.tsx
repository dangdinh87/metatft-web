import { ChampionImage } from '../common/ChampionImage';
import { compCoachingLines } from './comp-coaching-lines';
import React, {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { COMP_COACHING_EN, META_COMPS, OFFBEAT_COMPS } from '../../data/metaComps';
import { mergeStaticAndLiveComps } from './merge-live-comps';
import { EmblemPoolContext, emblemLabPool } from './emblem-pool';
import {
  calculateSynergies,
  champById,
  itemById,
  adoptObservedPatch,
  resolveCanonicalItemId,
  tftData,
  traitById,
  costRingStyle,
} from '../../data/gameData';
import { applyClientSeoLazy } from '../../lib/seo/apply-client-seo-lazy';
import { HomeMetaGuide } from '../seo/HomeMetaGuide';
import { HomeWhySection } from '../seo/HomeWhySection';
import { isRareComp, isThinComp } from '../../lib/consensus/rare-comp';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { buildSitePath } from '../../lib/seo/site-routes';
import { TftSegmented } from '../primitives/TftSegmented';
import type {
  BoardUnit,
  MetaComp,
  MetaSyncStatus,
  StatsRegion,
} from '../../types/tft';
import { regionToUrlParam } from '../../types/tft';
import { fetchMetaComps, peekMetaComps } from '../../utils/apiClient';
import { calculateBoardGoldCost } from '../../utils/tftGold';
import { FILTER_ACTIVE_TRIGGER } from '../primitives/filter-trigger-style';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { CopyTeamCodeButton } from '../common/copy-team-code-button';
import { CompDetailTabs } from './comp-detail-tabs';
import { byTop4Rate, byWinRate, headlinePool } from './comp-headline-picks';
import { OffbeatNote } from './offbeat-comp-note';
import { isOffbeatCurrent } from '../../lib/offbeat/offbeat-current';
import { OffbeatLikeButton, useOffbeatLikes } from './offbeat-likes';
import { CompFullscreenView } from './comp-fullscreen-view';
import { sortUnitsCarryFirst, splitCoreFlexUnits } from './comp-detail-data';
import { TraitHoneycomb } from './trait-honeycomb';
import { usePhoneCrestFit } from '../../lib/ui/use-phone-crest-fit';
import { playstyleFilterOptions, type ArchetypeFilter } from './playstyle-filter-options';
import { CuratedBadge, DifficultyBadge, HeroAugmentChip, PlaystyleBadge } from './comp-badges';
import { PatchTrendChip } from './comp-signals-ui';
import { compHeroAugment, heroAugmentShare } from '../../lib/hero-augment';
import { isHeroCompId } from '../../lib/hero-comp-id';
import { isRealPatchTrend } from '../../lib/clustering/comp-signals';
import { CompPeekTrigger } from './comp-peek-card';
import { ProgressiveRows } from './progressive-rows';
import { OffbeatStrip, RevealRow, SortDirectionButton, TierMoveIcon, TierStrip } from './comp-list-ui';
import { copyText } from '../../lib/ui/copy-text';
import { TftGoldStackIcon } from '../common/TftIcons';
import {
  CheckIcon,
  ChevronIcon,
  CloseIcon,
  FilterIcon,
  LinkIcon,
  PinIcon,
} from '../common/ui-icons';
import { ChampionTooltipTrigger, HintTooltip as ExplainTooltip } from '../common/TftTooltip';
import { TraitBadge } from '../common/TraitBadge';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { CompReturnPill } from './comp-return-pill';
import { openEntityDetail } from '../details/detailTypes';
import { entityHref, isModifiedClick } from '../../lib/seo/entity-link';
import { HintTooltip } from '../primitives/HintTooltip';
import { TacticalStateView } from '../primitives/TacticalStateView';
import { FrameProgressBar, LoadingStatus, Skeleton } from '../primitives/loading-states';
import { CompSearchCombobox } from './comp-search-combobox';
import { compEntityKeys, countEntityKeys, type SearchChip, type SuggestEntity, type SuggestKind } from './comp-search-suggest';
import { TftSelect } from '../primitives/TftSelect';
import { RankFilterSelect } from '../rank-filter-select';
import { RegionFilterSelect } from '../region-filter-select';
import type { RankFilter } from '../Navbar';
import { compCoreRoles } from './ItemBagOptimizer';
import { compTraitFit, compTraitProfile, traitFitScore, type CompTraitFit } from './comp-trait-filter';
import { ItemMultiSelect } from './item-multi-select';
import { MobileSheet, SheetStagger } from '../common/mobile-sheet';
import { compItemUsage, itemFitRank, itemPoolCounts, rankCompItemFits, type CompItemFit } from './comp-item-signals';
import { TIER_ORDER, tierThenAvgPlace, trustOrder } from './comp-list-order';
import { isStaleBuild, staleViewFallbackRank } from './stale-tier-build';
import { TraitMultiSelect } from './trait-multi-select';
import { TraitMatchMark } from './trait-match-mark';
import { disambiguateCompNames } from '../../lib/clustering/comp-name-dedupe';
import { formatTimeAgo } from '../../utils/timeAgo';
import { ACTIVE_SET, LIVE_SET_NUMBER } from '../../data/set-registry';
import { answerQuery, chipNeeds, type CompMatch, type UnitPlace } from './comp-query';
import { compHits } from './comp-query-index';
import { CompSearchNote, SearchMatchChips, placeLabel, useNeedsLabel } from './comp-search-note';
import { searchRow } from './comp-search-board';
import { useCompSearch } from './use-comp-search';
import { appendDerivedTagsEn } from '../../lib/comp-derived-tags';
import { hasObservedSample } from '../../lib/observed-stats';
import { scrollBehavior } from '../../lib/ui/scroll-behavior';
import { captureListLayout, playListFlip, type ListLayoutSnapshot } from '../../lib/ui/list-flip';
import { useDebouncedSearch } from '../../lib/ui/use-debounced-search';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { defaultBoardUnits } from './comp-default-board';
import { track } from '../../lib/track';
import { orderTraits } from '../../lib/trait-order';

const NO_CHIPS: readonly SearchChip[] = [];

export interface MetaCompsPageProps {
  region?: StatsRegion;
  onRegionChange?: (region: StatsRegion) => void;
  rankFilter?: string;
  onRankFilterChange?: (rank: RankFilter) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
  /** 'offbeat' = the /bai-di page: only the bài dị rows, no tier list (Định 09/12/2026: own page). */
  view?: 'tierList' | 'offbeat';
  /** Opens /bai-di (the link under the tier list). */
  onOpenOffbeat?: () => void;
}

type SortKey = 'itemFit' | 'traitFit' | 'avgPlace' | 'top4Rate' | 'winRate' | 'pickRate' | 'trend';
/** The order each sort shows, best-first then reversed, in words that fit that stat (the sort names carry no direction). */
const SORT_ORDER_WORDS: Record<SortKey, () => [best: string, worst: string]> = {
  avgPlace: () => [tx('Best first', 'Tốt nhất trước'), tx('Worst first', 'Kém nhất trước')],
  top4Rate: () => [tx('Highest first', 'Cao nhất trước'), tx('Lowest first', 'Thấp nhất trước')],
  winRate: () => [tx('Highest first', 'Cao nhất trước'), tx('Lowest first', 'Thấp nhất trước')],
  pickRate: () => [tx('Highest first', 'Cao nhất trước'), tx('Lowest first', 'Thấp nhất trước')],
  trend: () => [tx('Biggest climb first', 'Lên hạng mạnh nhất trước'), tx('Biggest drop first', 'Tụt hạng mạnh nhất trước')],
  traitFit: () => [tx('Best fit first', 'Hợp nhất trước'), tx('Worst fit first', 'Ít hợp nhất trước')],
  itemFit: () => [tx('Best fit first', 'Hợp nhất trước'), tx('Worst fit first', 'Ít hợp nhất trước')],
};
function compRequiresEmblem(comp: MetaComp): boolean {
  return comp.units.some((u) =>
    u.items.some((id) => resolveCanonicalItemId(id).includes('Emblem') || id.includes('Emblem'))
  );
}

function getInitialExpandedCompId(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('comp')?.trim();
  return raw || null;
}


/** Comp text with its commit conditions / notes matched to the comp's own board (comp-coaching-lines). */
function getCompText(comp: MetaComp, lang: Language): ReturnType<typeof getCompTextRaw> {
  const raw = getCompTextRaw(comp, lang);
  return { ...raw, ...compCoachingLines(comp, raw.whenToPlay, raw.guide, lang !== 'vi') };
}

function getCompTextRaw(comp: MetaComp, lang: Language): {
  name: string;
  subtitle: string;
  whenToPlay: string[];
  guide: string[];
  tags: string[];
} {
  if (lang === 'vi') {
    return {
      name: comp.name,
      subtitle: comp.subtitle,
      whenToPlay: comp.whenToPlay ?? [],
      guide: comp.guide,
      tags: comp.tags,
    };
  }

  const enEntry = COMP_COACHING_EN[comp.id];
  const heroAug = isHeroCompId(comp.id) ? compHeroAugment(comp.units)?.augment : undefined;
  const heroLine = heroAug ? `Needs the Hero Augment ${heroAug.nameEn || heroAug.name}: ${heroAug.descEn || heroAug.desc}` : null;
  const synergies = calculateSynergies(comp.units).filter((s) => s.style > 0);
  const { carryChamp, tankChamp } = compCoreRoles(comp);

  const fallbackNameEn =
    comp.nameEn ||
    `${synergies
      .slice(0, 2)
      .map((s) => s.trait.nameEn || s.trait.name)
      .join(' ')} ${carryChamp?.nameEn || carryChamp?.name || ''}`.trim() ||
    comp.name;

  const fallbackSubtitleEn =
    comp.subtitleEn ||
    `${carryChamp?.nameEn || carryChamp?.name || 'Core'}${
      tankChamp && tankChamp.apiName !== carryChamp?.apiName
        ? ` & ${tankChamp.nameEn || tankChamp.name}`
        : ''
    } • ${comp.playstyle}`;

  return {
    name: fallbackNameEn,
    subtitle: fallbackSubtitleEn,
    whenToPlay: enEntry?.whenToPlay ?? [
      // A Hero Augment comp (hero-comp-id.ts): the augment it needs, as the Vietnamese line from meta-engine says
      ...(heroLine ? [heroLine] : []),
      `Open with strong components for ${carryChamp?.nameEn || carryChamp?.name || 'your carry'} and stable Stage 2 upgrades.`,
      `Low lobby contention on ${carryChamp?.nameEn || carryChamp?.name || 'key 4-cost units'} and ${tankChamp?.nameEn || tankChamp?.name || 'frontline tanks'}.`,
    ],
    guide: enEntry?.guide ?? [
      'Preserve HP in Stage 2-3 using upgraded 2-star item holders while building toward 50g interest.',
      `Execute your ${comp.playstyle} power spike to stabilize around ${carryChamp?.nameEn || carryChamp?.name || 'your primary carry'} and ${tankChamp?.nameEn || tankChamp?.name || 'primary tank'}.`,
      'Scout opponent corners on Stage 4+ and mirror positioning to dodge enemy crowd control and shroud.',
    ],
    tags: appendDerivedTagsEn(
      enEntry?.tags ?? synergies.slice(0, 3).map((s) => s.trait.nameEn || s.trait.name),
      comp.tags
    ),
  };
}


/** Ids + avg places: equal signatures sort the same, so the list can keep its nodes. */
function compsSignature(list: MetaComp[]): string {
  return list.map((c) => `${c.id}:${c.avgPlace}`).join('|');
}

export const MetaCompsPage: React.FC<MetaCompsPageProps> = ({
  region = 'GLOBAL',
  onRegionChange,
  rankFilter = 'AUTO',
  onRankFilterChange,
  onOpenInBuilder,
  view = 'tierList',
  onOpenOffbeat,
}) => {
  const { lang, locale, t, locName } = useLanguage();

  // Live comps fetched moments ago (e.g. switching back from the PBE set) render at once, no re-sort
  const [cachedLive] = useState(() => peekMetaComps({ region, tier: rankFilter, lang }));
  // Same-named comps get a telling champion appended (the server does it too; this covers the bundled list)
  const [comps, setComps] = useState<MetaComp[]>(() =>
    disambiguateCompNames(cachedLive ? mergeStaticAndLiveComps(cachedLive.comps) : META_COMPS)
  );
  const [syncStatus, setSyncStatus] = useState<MetaSyncStatus | null>(() => cachedLive?.sync ?? null);
  // Emblem Lab's comps for the live payload on screen (emblem-pool.ts): the drawers' "Ấn hay ghép" names an emblem
  // only on a comp Emblem Lab lists for it. Built from the raw payload as Emblem Lab builds it (`comps` drops repeated
  // comps and renames), null while only the bundled guides are on screen
  const [emblemPool, setEmblemPool] = useState<MetaComp[] | null>(() => (cachedLive ? emblemLabPool(cachedLive.comps) : null));
  // True while live numbers are on their way
  const [liveLoading, setLiveLoading] = useState(() => !cachedLive);
  // The view ("server:rank:language") whose live comps are on screen; null while only the bundled guides
  // are. Those guides (all lowSample, no ranked numbers) are not a tier list: the list shows placeholders,
  // and the guides only when the live request failed. Never "no comp matches these filters" with no filter
  // set (10/12/2026: Googlebot, blocked from /api/, indexed that text as the homepage snippet; new visitors
  // saw it flash too). The key keeps a failed switch to KR from passing VN2's numbers off as KR's.
  const [liveKey, setLiveKey] = useState<string | null>(() => (cachedLive ? `${region}:${rankFilter}:${lang}` : null));
  const hasLive = liveKey !== null;
  const liveKeyRef = useRef(liveKey);
  liveKeyRef.current = liveKey;
  // The payload the list on screen was built from
  const shownPayloadRef = useRef(cachedLive);
  const [liveFailed, setLiveFailed] = useState(false);
  const [liveReload, setLiveReload] = useState(0);
  const [listVersion, setListVersion] = useState(0);
  const compsRef = useRef(comps);
  // Sort / filter changes keep the row nodes and animate them (FLIP, lib/ui/list-flip): the layout on
  // screen is captured here, the motion plays once the change is committed (effect below). Nothing
  // covers the page meanwhile, so clicks (e.g. in the trait menu) keep working.
  const listRef = useRef<HTMLDivElement>(null);
  const pendingFlipRef = useRef<ListLayoutSnapshot | null>(null);
  const inListTransition = useCallback((update: () => void) => {
    pendingFlipRef.current = captureListLayout(listRef.current);
    update();
  }, []);
  const changeArchetype = useCallback((next: ArchetypeFilter) => {
    track('filter_playstyle', { item: next });
    inListTransition(() => setArchetype(next));
  }, [inListTransition]);
  // Tộc/Hệ filter: picked trait apiNames (OR + ranked, see comp-trait-filter). The list follows the
  // deferred value, so the open menu answers each click at once and the rows move a moment later.
  const [traitFilter, setTraitFilter] = useState<string[]>([]);
  const deferredTraitFilter = useDeferredValue(traitFilter);
  // "Đồ đang có": components / items the player holds (canonical ids, components may repeat)
  const [itemPicks, setItemPicks] = useState<string[]>([]);
  const deferredItemPicks = useDeferredValue(itemPicks);
  compsRef.current = comps;
  const [search, setSearch] = useState('');
  const searchTrackedRef = useRef(false);
  // Exact unit / item filters picked from the search box suggestions (comp-search-combobox)
  const [searchChips, setSearchChips] = useState<SearchChip[]>([]);
  const deferredSearchChips = useDeferredValue(searchChips);
  // Once per page view, not per key; what was typed is never sent
  const searched = search.trim().length >= 2 || searchChips.length > 0;
  useEffect(() => {
    if (searched && !searchTrackedRef.current) {
      searchTrackedRef.current = true;
      track('comp_search');
    }
  }, [searched]);
  // A shared ?comp= link opens that comp even when it is a thin one the list would hide
  const [deepLinkedCompId] = useState(getInitialExpandedCompId);
  const listedComps = useMemo(() => comps.filter((c) => !isThinComp(c)), [comps]);
  const [archetype, setArchetype] = useState<ArchetypeFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('avgPlace');
  // Column whose order the user reversed: any other column starts again from best-first
  const [reversedSort, setReversedSort] = useState<SortKey | null>(null);
  // Full-screen comp view (opened from the highlight cards). Its history entry carries `compOverlay`,
  // so Back closes it and coming back to that entry (e.g. from the builder) reopens it.
  const [overlay, setOverlay] = useState<{ id: string; rect: DOMRect | null } | null>(() => {
    const id = typeof window !== 'undefined' ? (window.history.state as { compOverlay?: string } | null)?.compOverlay : undefined;
    return id ? { id, rect: null } : null;
  });
  const overlayOpenRef = useRef(overlay !== null);
  overlayOpenRef.current = overlay !== null;
  // After the full-screen view closes, the card under the old click point would keep its hover fill
  // (Chrome re-checks :hover only when the pointer moves): no hover fill on the pulse cards until it does
  const [pulseHoverOff, setPulseHoverOff] = useState(false);
  const overlayWasOpenRef = useRef(overlay !== null);
  useEffect(() => {
    const wasOpen = overlayWasOpenRef.current;
    overlayWasOpenRef.current = overlay !== null;
    if (!wasOpen || overlay !== null) return;
    setPulseHoverOff(true);
    const onMove = () => setPulseHoverOff(false);
    window.addEventListener('pointermove', onMove, { once: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [overlay]);
  const [expandedId, setExpandedId] = useState<string | null>(() =>
    overlay ? null : getInitialExpandedCompId()
  );
  // /comps and /bai-di are this one component with another `view`: what was open on the page you left must not follow
  // you (its rows are not on the new page, so every row there stayed dimmed; owner 27/12/2026: "qua bài dị vẫn bị làm
  // mờ, cần reset"). Set while rendering, so the new page never paints one dimmed frame.
  const [openView, setOpenView] = useState(view);
  if (openView !== view) {
    setOpenView(view);
    // The URL already belongs to the new page: its ?comp= when Back returns to an open row, else nothing
    setExpandedId(getInitialExpandedCompId());
  }
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);
  // Pinned comps stay at the top of the list; kept in localStorage so they survive reloads
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('metatft:pinned-comps') : null;
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const togglePin = useCallback((id: string) => {
    setPinnedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      try {
        window.localStorage.setItem('metatft:pinned-comps', JSON.stringify(next));
      } catch {
        // storage unavailable (private mode): pins last for this visit only
      }
      return next;
    });
  }, []);

  // Instant 0ms render with META_COMPS, seamlessly upgrading with live SQLite clustered metrics
  useEffect(() => {
    let cancelled = false;
    const key = `${region}:${rankFilter}:${lang}`;
    // The server saw a newer live patch than this bundle's label: retitle the page to match SSR
    const adoptPatch = (sync: MetaSyncStatus) => {
      const livePatch = sync.setNumber === LIVE_SET_NUMBER ? /\d+\.\d+/.exec(sync.patchLabel || '')?.[0] : null;
      if (adoptObservedPatch(livePatch)) applyClientSeoLazy(window.location.pathname);
    };
    // Back on the tier list with its numbers still fresh: the first render already shows them. Asking again answered
    // with the same payload and rebuilt all ~50 rows a second time (25/12/2026)
    const cached = peekMetaComps({ region, tier: rankFilter, lang });
    if (cached && cached === shownPayloadRef.current && liveKeyRef.current === key) {
      if (cached.sync) adoptPatch(cached.sync);
      setLiveLoading(false);
      return;
    }
    setLiveLoading(true);
    setLiveFailed(false);
    const show = (next: MetaComp[]) => {
      // Different numbers → new list nodes: the re-sorted list fades in fresh instead of rows
      // jumping to new positions (which also counted as layout shift). Same data: keep nodes.
      if (compsSignature(next) !== compsSignature(compsRef.current)) setListVersion((v) => v + 1);
      setComps(next);
    };
    const fail = () => {
      setLiveFailed(true);
      // This view's own numbers stay. Another server's or rank's must not pass for this one's (with
      // their "updated N min ago"): back to the guides, which the retry line labels as such.
      if (liveKeyRef.current === key) return;
      shownPayloadRef.current = null;
      setLiveKey(null);
      setSyncStatus(null);
      setEmblemPool(null);
      show(disambiguateCompNames(META_COMPS));
    };
    fetchMetaComps({ region, tier: rankFilter, lang })
      .then((payload) => {
        if (cancelled) return;
        // fetchMetaComps never throws: a failed request answers with the bundled guides themselves.
        // On the PBE / an archive set those guides are the only data, so they count as the list there.
        const baselineOnly = !payload?.comps?.length || payload.comps === META_COMPS;
        if (baselineOnly && ACTIVE_SET.status === 'live') {
          fail();
        } else if (payload?.comps && payload.comps.length > 0) {
          shownPayloadRef.current = payload;
          setLiveKey(key);
          show(disambiguateCompNames(mergeStaticAndLiveComps(payload.comps)));
          // The PBE / an archive set's guides are a list, not ranked boards: Emblem Lab has no answer there either
          setEmblemPool(payload.failure || payload.comps === META_COMPS ? null : emblemLabPool(payload.comps));
        }
        // A failed request carries a placeholder sync status (bootstrap): keep the last real one
        if (payload?.sync && !payload.failure) {
          setSyncStatus(payload.sync);
          adoptPatch(payload.sync);
        }
      })
      .catch(() => {
        // Offline / blocked: as a failed answer above
        if (!cancelled) fail();
      })
      .finally(() => {
        if (!cancelled) setLiveLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [region, rankFilter, lang, liveReload]);

  // Auto-expand & scroll if ?comp=<id> is in URL on mount or browser navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncUrlComp = () => {
      const overlayId = (window.history.state as { compOverlay?: string } | null)?.compOverlay;
      if (overlayId) {
        setOverlay((prev) => (prev?.id === overlayId ? prev : { id: overlayId, rect: null }));
        return;
      }
      // Back from the full-screen view: just close it. The page stays where it was (the URL may still hold an
      // older ?comp from a row opened earlier, which must not expand that row and scroll down to it).
      if (overlayOpenRef.current) {
        setOverlay(null);
        return;
      }
      const urlCompId = new URLSearchParams(window.location.search).get('comp')?.trim();
      if (urlCompId) {
        setExpandedId(urlCompId);
        window.requestAnimationFrame(() => {
          const el = document.getElementById(`comp-row-${urlCompId}`);
          el?.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest' });
        });
      }
    };
    syncUrlComp();
    window.addEventListener('popstate', syncUrlComp);
    return () => window.removeEventListener('popstate', syncUrlComp);
  }, []);

  // Top 4 Standout Comps for Tactical Hex Pulse Strip
  const metaPulseItems = useMemo(() => {
    // Only comps with enough ranked boards behind them can be called best at anything: a 2-game comp
    // at 50% firsts must not headline the page (lowSample comps are kept for the list, not the strip)
    const source = comps.filter((c) => hasObservedSample(c) && !c.lowSample && !isRareComp(c));
    if (source.length === 0) return [];
    const usedIds = new Set<string>();
    // Comps picked although a better one in the same pool was already featured on an earlier card:
    // their tooltip says so, otherwise "most top 4s" at 59% sits next to a listed comp at 82%
    const passedOver = new Set<string>();
    /** First comp of `pool` (already sorted best-first) not featured yet; none → the card is dropped. */
    const take = (pool: MetaComp[]): MetaComp | undefined => {
      const pick = pool.find((c) => !usedIds.has(c.id));
      if (pick) {
        usedIds.add(pick.id);
        if (pool[0] && pool[0].id !== pick.id) passedOver.add(pick.id);
      }
      return pick;
    };
    const passedOverNote = (c: MetaComp) =>
      passedOver.has(c.id)
        ? ' ' + tx('The higher comp is already on another card, so it is not repeated.', 'Đội cao hơn đã có ở thẻ khác nên không lặp lại.')
        : '';

    // "Best at…" cards need a comp people actually play, ranked on sample-adjusted rates (comp-headline-picks)
    const headline = headlinePool(source);
    const topWinComp = take([...headline].sort(byWinRate));
    const top4Comp =
      take([...headline].filter((c) => !compRequiresEmblem(c) && c.playstyle !== 'Fast 9').sort(byTop4Rate)) ??
      take([...headline].sort(byTop4Rate));
    const bestRerollComp = take(
      [...headline]
        .filter((c) => c.playstyle.startsWith('Slow Roll'))
        // Best = best average placement (the page's main ranking, so the tier badge agrees with the pick)
        .sort((a, b) => a.avgPlace - b.avgPlace || b.top4Rate - a.top4Rate)
    );
    const strong = (c: MetaComp) => c.tier === 'S+' || c.tier === 'S' || c.tier === 'A';
    // "Rarely played" must be true, not just the least picked of the strong comps: picked by fewer players than
    // the median comp and low-contest. GLOBAL 17/12/2026 had no such S/A comp and the old fallback headlined Beach
    // Pop Ashe at 3.26% (median 2.36%) as "Mạnh mà ít người chơi" (owner: "bài này mà ít ng chơi, bị ngáo hả ?").
    // None → no card.
    const picks = source.map((c) => c.pickRate).sort((a, b) => a - b);
    const medianPick = picks[Math.floor(picks.length / 2)] ?? 0;
    const lowContestedComp = take(
      [...source]
        .filter((c) => strong(c) && c.contested === 'Thấp' && c.pickRate <= medianPick && !compRequiresEmblem(c))
        .sort((a, b) => a.pickRate - b.pickRate || a.avgPlace - b.avgPlace)
    );

    const cards = [
      topWinComp && {
        key: 'win',
        label: tx('Most 1st places', 'Top 1 nhiều nhất'),
        metric: `${topWinComp.winRate.toFixed(1)}%`,
        metricCls: 'text-[#F3F4F6]',
        sub: `${tx('Avg', 'TB')} ${topWinComp.avgPlace.toFixed(2)}`,
        hint: tx(
          'Takes 1st place most often among comps at least 1% of players pick: about {n} in 100 games.',
          'Top 1 nhiều nhất trong các đội có từ 1% người chơi trở lên: khoảng {n}/100 trận.',
          { n: Math.round(topWinComp.winRate) }
        ),
        comp: topWinComp,
      },
      top4Comp && {
        key: 'top4',
        label: tx('Most top 4s', 'Top 4 ổn định nhất'),
        metric: `${top4Comp.top4Rate.toFixed(1)}%`,
        metricCls: 'text-[#F3F4F6]',
        sub: `${tx('Avg', 'TB')} ${top4Comp.avgPlace.toFixed(2)}`,
        hint: tx(
          'Top 4 in about {n} in 100 games: the highest among comps that skip Fast 9 and need no emblem.',
          'Lọt top 4 khoảng {n}/100 trận, cao nhất trong các đội không lên 9 nhanh và không cần ấn.',
          { n: Math.round(top4Comp.top4Rate) }
        ) + passedOverNote(top4Comp),
        comp: top4Comp,
      },
      bestRerollComp && {
        key: 'reroll',
        label: tx('Best reroll', 'Reroll tốt nhất'),
        // Same shape as the other cards (a % headline, "Avg x.xx · playstyle" below): the headline used to be
        // the bare average placement in teal, which read as a different stat from its neighbours
        metric: `${bestRerollComp.top4Rate.toFixed(1)}%`,
        metricCls: 'text-[#F3F4F6]',
        sub: `${tx('Avg', 'TB')} ${bestRerollComp.avgPlace.toFixed(2)}`,
        hint: tx(
          'The reroll comp with the best average placement. Top 4 in about {n} in 100 games.',
          'Đội reroll có hạng TB tốt nhất. Lọt top 4 khoảng {n}/100 trận.',
          { n: Math.round(bestRerollComp.top4Rate) }
        ) + passedOverNote(bestRerollComp),
        comp: bestRerollComp,
      },
      lowContestedComp && {
        key: 'uncontested',
        label: tx('Strong, rarely played', 'Mạnh mà ít người chơi'),
        metric: `${lowContestedComp.pickRate.toFixed(2)}%`,
        metricCls: 'text-[#F3F4F6]',
        // No bare contest level ("Thấp" read as a mystery word): every comp on this card is low-contest anyway
        sub: `${tx('Avg', 'TB')} ${lowContestedComp.avgPlace.toFixed(2)}`,
        hint: tx(
          'The least picked S or A tier comp: only {pct} of players, so its units are rarely contested.',
          'Đội bậc S/A ít người chọn nhất: chỉ {pct} người chơi, nên ít bị tranh tướng.',
          { pct: `${lowContestedComp.pickRate.toFixed(2)}%` }
        ) + passedOverNote(lowContestedComp),
        comp: lowContestedComp,
      },
    ];
    return cards.filter((c): c is NonNullable<typeof c> => Boolean(c));
  }, [comps, lang]);

  // First patch of a set (or a filter with too few games on both patches): the API sends no patchTrend,
  // so "change vs last patch" has nothing to sort by. Hide the option and fall back to tier order.
  const hasPatchTrend = useMemo(() => comps.some((c) => isRealPatchTrend(c.patchTrend)), [comps]);
  const effectiveSort: SortKey =
    (sortBy === 'traitFit' && traitFilter.length < 2) ||
    (sortBy === 'itemFit' && itemPicks.length === 0) ||
    (sortBy === 'trend' && !hasPatchTrend)
      ? 'avgPlace'
      : sortBy;
  const sortReversed = reversedSort === effectiveSort;
  // Reverse click: applies at once, the rows on screen slide to their new places (list FLIP)
  const toggleSortDirection = useCallback(() => {
    inListTransition(() => setReversedSort((cur) => (cur === effectiveSort ? null : effectiveSort)));
  }, [effectiveSort, inListTransition]);

  // Traits each comp's final board plays + emblems its build uses (see comp-trait-filter), and how many
  // tier-list comps play each trait (menu order). "Bài dị" comps get profiles too (their own list).
  const traitProfileById = useMemo(
    () => new Map([...comps, ...OFFBEAT_COMPS].map((c) => [c.id, compTraitProfile(c)])),
    [comps]
  );
  const traitUsage = useMemo(() => {
    const usage = new Map<string, number>();
    for (const c of comps) for (const id of traitProfileById.get(c.id)?.played ?? []) usage.set(id, (usage.get(id) ?? 0) + 1);
    return usage;
  }, [comps, traitProfileById]);
  // Units and items on every comp's board: what the empty search box offers, before the search index is read
  const entityKeysById = useMemo(
    () => new Map(comps.map((c) => [c.id, compEntityKeys(c.units, resolveCanonicalItemId)])),
    [comps]
  );
  // Fit of every comp to the picked traits (null = plays none of them); rows read it for their chip
  const traitFitById = useMemo(() => {
    const map = new Map<string, CompTraitFit | null>();
    for (const [id, profile] of traitProfileById) map.set(id, compTraitFit(profile, deferredTraitFilter));
    return map;
  }, [traitProfileById, deferredTraitFilter]);
  // Picking a 2nd trait ranks by fit; dropping below 2 goes back to tier
  const changeTraitFilter = useCallback(
    (next: string[]) => {
      if (next.length > 0) track('filter_trait', { item: next[next.length - 1] });
      inListTransition(() => {
        setTraitFilter(next);
        if (next.length >= 2) setSortBy('traitFit');
        else setSortBy((s) => (s === 'traitFit' ? 'avgPlace' : s));
      });
    },
    [inListTransition]
  );

  // Typing pauses 150 ms before the list re-filters (one pass per word, not per letter); the box and its
  // suggestions stay live. Then the list re-filters at lower priority.
  const settledSearch = useDebouncedSearch(search);
  const deferredSearch = useDeferredValue(settledSearch);
  const isFiltering = deferredSearch !== settledSearch || deferredSearchChips !== searchChips;

  // The Playstyle filter first: the search answers over the comps it leaves, so "no comp has both" is true of the list
  const styleComps = useMemo(
    () =>
      comps.filter((comp) => {
        if (archetype === 'FAST') return comp.playstyle === 'Fast 8' || comp.playstyle === 'Fast 9';
        if (archetype === 'REROLL') return comp.playstyle.startsWith('Slow Roll');
        if (archetype === 'HERO') return compHeroAugment(comp.units) !== null;
        if (archetype === 'EMBLEM') return compRequiresEmblem(comp);
        if (archetype === 'EASY') return comp.difficulty === 'Dễ';
        return true;
      }),
    [comps, archetype]
  );
  const compSearch = useCompSearch(comps, styleComps, deferredSearch, deferredSearchChips);
  const { matches: searchMatches, partial: searchPartial } = compSearch.answer;
  const searchActive = compSearch.active;

  // Every filter except Tộc/Hệ: the trait menu counts how many of these comps play each trait
  const matchesOtherFilters = useMemo(() => {
    const styled = new Set(styleComps.map((c) => c.id));
    // Comps with too few ranked games stay off the list (a 3-game "100% top 4" read as nonsense next to
    // ranked tiers). A search still finds them, and pinned or deep-linked ones stay where the user put them.
    // Only against live numbers: every bundled guide is lowSample, so without them nothing would show
    const hiddenThin = (comp: MetaComp) =>
      hasLive && isThinComp(comp) && !pinnedIds.includes(comp.id) && comp.id !== deepLinkedCompId;
    return (comp: MetaComp): boolean => styled.has(comp.id) && (searchActive ? searchMatches.has(comp.id) : !hiddenThin(comp));
  }, [styleComps, searchActive, searchMatches, pinnedIds, deepLinkedCompId, hasLive]);

  const needsLabel = useNeedsLabel();
  const searchFoundNothing = searchActive && searchMatches.size === 0;
  // How often the box fails: once per visit, when the words have rested, and never the words themselves
  const emptySearchSent = useRef(false);
  useEffect(() => {
    if (!searchFoundNothing || emptySearchSent.current) return;
    const timer = window.setTimeout(() => {
      emptySearchSent.current = true;
      track('comp_search_empty');
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [searchFoundNothing, deferredSearch]);

  // What a pick from the search menu would leave, counted over the comps the picked chips leave
  const { popularEntities, searchEntities } = useMemo(() => {
    const chipAnswer =
      compSearch.lexicon && searchChips.length > 0
        ? answerQuery(comps.map((c) => ({ id: c.id, hits: compHits(c) })), chipNeeds(searchChips, compSearch.lexicon))
        : null;
    const pool = chipAnswer && !chipAnswer.partial ? comps.filter((c) => chipAnswer.matches.has(c.id)) : comps;
    const entitiesOf = (counts: ReadonlyMap<string, number>): SuggestEntity[] => {
      const out: SuggestEntity[] = [];
      for (const [key, count] of counts) {
        const [kind, id] = key.split(/:(.*)/s);
        const entity = kind === 'unit' ? champById.get(id) : kind === 'trait' ? traitById.get(id) : kind === 'item' || kind === 'emblem' ? itemById.get(id) : undefined;
        if (entity) out.push({ kind: kind === 'emblem' ? 'item' : (kind as SuggestKind), id, name: entity.name, nameEn: entity.nameEn, count });
      }
      return out;
    };
    return {
      popularEntities: entitiesOf(countEntityKeys(pool.map((c) => entityKeysById.get(c.id) ?? new Set<string>()))),
      searchEntities: compSearch.lexicon ? entitiesOf(countEntityKeys(pool.map((c) => new Set(compHits(c).keys())))) : [],
    };
  }, [comps, entityKeysById, searchChips, compSearch.lexicon]);
  // "Bài dị" filter: the tier list empties (the bài dị cards below it are all that shows), so the
  // trait menu counts nothing there either
  const traitPool = useMemo(
    () =>
      (archetype === 'OFFBEAT' ? [] : comps)
        .filter(matchesOtherFilters)
        .flatMap((c) => traitProfileById.get(c.id) ?? []),
    [archetype, comps, matchesOtherFilters, traitProfileById]
  );

  // How each comp's ranked boards use every item (comp-item-signals), the picker's tile counts over the
  // comps left by the other filters, and the fit levels of those comps to the picked items
  const itemUsageById = useMemo(() => new Map(comps.map((c) => [c.id, compItemUsage(c)])), [comps]);
  const itemPoolComps = useMemo(
    () => (archetype === 'OFFBEAT' ? [] : comps).filter(matchesOtherFilters),
    [archetype, comps, matchesOtherFilters]
  );
  const itemUsageCounts = useMemo(
    () => itemPoolCounts(itemPoolComps.map((c) => itemUsageById.get(c.id) ?? new Map())),
    [itemPoolComps, itemUsageById]
  );
  const itemFitById = useMemo(
    () => rankCompItemFits(new Map(itemPoolComps.map((c) => [c.id, itemUsageById.get(c.id) ?? new Map()])), deferredItemPicks),
    [itemPoolComps, itemUsageById, deferredItemPicks]
  );
  // Picking items ranks by fit; clearing them goes back to tier
  const changeItemPicks = useCallback(
    (next: string[]) => {
      if (next.length > 0) track('filter_item', { item: next[next.length - 1] });
      inListTransition(() => {
        setItemPicks(next);
        if (next.length > 0) setSortBy('itemFit');
        else setSortBy((s) => (s === 'itemFit' ? 'avgPlace' : s));
      });
    },
    [inListTransition]
  );

  // Every comp in display order, plus which ones the filters keep. Rows that don't match stay mounted
  // but hidden, so clearing a filter shows existing rows instead of building 40 heavy rows again.
  const { orderedComps, visibleIds } = useMemo(() => {
    const matches = (comp: MetaComp): boolean =>
      matchesOtherFilters(comp) &&
      (deferredTraitFilter.length === 0 || traitFitById.get(comp.id) != null) &&
      (deferredItemPicks.length === 0 || itemFitById.has(comp.id));
    // "Bài dị" filter: the tier list empties and the bài dị cards (below it) are all that shows
    const ordered = [...(archetype === 'OFFBEAT' ? [] : comps)].sort((a, b) => {
        const pinDiff = (pinnedIds.includes(b.id) ? 1 : 0) - (pinnedIds.includes(a.id) ? 1 : 0);
        if (pinDiff !== 0) return pinDiff;
        // Ranking by picked traits: how many of them a comp plays outranks the S+ pick (a 1/2 S+ comp
        // must not sit above 2/2 comps). The direction toggle flips it like any column.
        if (effectiveSort === 'traitFit') {
          const fitDiff = traitFitScore(traitFitById.get(b.id)) - traitFitScore(traitFitById.get(a.id));
          if (fitDiff !== 0) return sortReversed ? -fitDiff : fitDiff;
        }
        // Ranking by held items: Rất hợp, Hợp, Tạm, best score first (outranks the S+ pick too)
        if (effectiveSort === 'itemFit') {
          const fitDiff = itemFitRank(itemFitById.get(b.id)) - itemFitRank(itemFitById.get(a.id));
          if (fitDiff !== 0) return sortReversed ? -fitDiff : fitDiff;
        }

        // Search: comps with everything asked first, then those built around it (comp-query.ts)
        const rankDiff = (searchMatches.get(b.id)?.rank ?? 0) - (searchMatches.get(a.id)?.rank ?? 0);
        if (rankDiff !== 0) return rankDiff;
        // Comps without enough ranked games never outrank trusted ones, whatever the sort column; comps on < 0.5% of
        // boards go after the played ones (other sites leave them off): a 0.26%-pick Malzahar at 3.26 headed the list
        // sorted by avg place (owner 14/12/2026). Sorting by pick rate orders them anyway. Emblem Lab sorts by the same
        // pieces (comp-list-order.ts), so its rows keep this order.
        const trust = trustOrder(a, b, effectiveSort === 'pickRate');
        if (trust !== 0) return trust;
        // Unobserved guides tie on every number (all neutral), so the editorial tier settles them
        const tierDiff = TIER_ORDER[a.tier] - TIER_ORDER[b.tier];
        // Best-first order of the chosen column; the direction toggle flips it (pins and search rank stay on top)
        const byColumn = (): number => {
          if (effectiveSort === 'traitFit') {
            const fitDiff = traitFitScore(traitFitById.get(b.id)) - traitFitScore(traitFitById.get(a.id));
            return fitDiff || a.avgPlace - b.avgPlace || tierDiff;
          }
          if (effectiveSort === 'winRate') return b.winRate - a.winRate || tierDiff;
          if (effectiveSort === 'top4Rate') return b.top4Rate - a.top4Rate || tierDiff;
          if (effectiveSort === 'pickRate') return b.pickRate - a.pickRate || tierDiff;
          if (effectiveSort === 'trend') {
            // Biggest climb vs the previous patch first; comps without a trend go after
            // A trend inside placement noise sorts with the comps that have none
            const ta = isRealPatchTrend(a.patchTrend) ? a.patchTrend.delta : Number.POSITIVE_INFINITY;
            const tb = isRealPatchTrend(b.patchTrend) ? b.patchTrend.delta : Number.POSITIVE_INFINITY;
            return ta - tb || tierDiff;
          }
          // Default: tier first, then avg place. Avg place alone put an S comp at 3.75 above the S+ pick at 4.01
          // (S+ also needs other sites to agree, so it is not just the best avg place) — owner 19/12/2026:
          // "S+ nhưng ở dưới S". No separate 'Bậc' column: inside one tier the order is avg place anyway.
          return tierThenAvgPlace(a, b);
        };
        // Comps without a trend stay last in both directions (reversing must not float them to the top)
        if (effectiveSort === 'trend' && isRealPatchTrend(a.patchTrend) !== isRealPatchTrend(b.patchTrend)) {
          return isRealPatchTrend(a.patchTrend) ? -1 : 1;
        }
        return sortReversed ? -byColumn() : byColumn();
      });
    return { orderedComps: ordered, visibleIds: new Set(ordered.filter(matches).map((c) => c.id)) };
  }, [comps, searchMatches, archetype, matchesOtherFilters, deferredTraitFilter, traitFitById, deferredItemPicks, itemFitById, effectiveSort, sortReversed, pinnedIds]);
  const filteredComps = useMemo(() => orderedComps.filter((c) => visibleIds.has(c.id)), [orderedComps, visibleIds]);
  // Placeholder rows until the first live list (a ?comp= deep link shows the guides at once, so its row is there)
  const showListSkeleton = !hasLive && liveLoading && !deepLinkedCompId;
  const filtersActive =
    search.trim() !== '' || searchChips.length > 0 || archetype !== 'ALL' || traitFilter.length > 0 || itemPicks.length > 0;
  // Play the captured FLIP once the new order / visibility is on screen (deferred values included)
  useLayoutEffect(() => {
    if (!pendingFlipRef.current) return;
    playListFlip(listRef.current, pendingFlipRef.current);
    pendingFlipRef.current = null;
  }, [orderedComps, visibleIds]);
  const visibleIndex = useMemo(() => new Map(filteredComps.map((c, i) => [c.id, i])), [filteredComps]);

  // Phones: the filter row is one "Bộ lọc" button; this many of the sheet's comp filters are set (region/rank aside)
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const sheetFilterCount = (archetype !== 'ALL' ? 1 : 0) + (traitFilter.length > 0 ? 1 : 0) + (itemPicks.length > 0 ? 1 : 0);

  const resetAllFilters = useCallback(() => {
    inListTransition(() => {
      setSearch('');
      setSearchChips([]);
      setArchetype('ALL');
      setTraitFilter([]);
      setItemPicks([]);
    });
  }, [inListTransition]);

  // The open comp lives in ?comp= so the link reopens it
  const writeCompParam = useCallback((compId: string | null) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (compId) url.searchParams.set('comp', compId);
    else url.searchParams.delete('comp');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }, []);

  const expandedIdRef = useRef(expandedId);
  expandedIdRef.current = expandedId;
  const toggleExpand = useCallback((id: string) => {
    if (expandedIdRef.current !== id) track('comp_open', { item: id });
    setExpandedId((prev) => {
      const next = prev === id ? null : id;
      writeCompParam(next);
      return next;
    });
  }, [writeCompParam]);

  // A filter change closes the open comp: it may be filtered out, and while one is open every other row
  // is dimmed, so the new list would show up all faded. The first render is skipped (a ?comp= link opens
  // its comp on load); search does not close it (the dimming below only applies while it is listed).
  const filterKey = `${archetype}|${traitFilter.join(',')}|${itemPicks.join(',')}`;
  const lastFilterKeyRef = useRef(filterKey);
  useEffect(() => {
    if (lastFilterKeyRef.current === filterKey) return;
    lastFilterKeyRef.current = filterKey;
    setExpandedId((prev) => {
      if (prev) writeCompParam(null);
      return null;
    });
  }, [filterKey, writeCompParam]);

  // Highlight card → the comp's own page (owner 17/12/2026: "vô detail của bài đó sẽ tốt hơn popup"; it used to
  // open a full-screen view). Ctrl/Cmd/Shift/middle click opens the page in a new tab, like a link. The overlay
  // below stays only for history entries made before this change.
  const openCompPage = useCallback((compId: string, e: React.MouseEvent | React.KeyboardEvent) => {
    if ('button' in e && isModifiedClick(e)) {
      window.open(entityHref('comp', compId), '_blank', 'noopener');
      return;
    }
    openEntityDetail('comp', compId);
  }, []);

  const closeCompOverlay = useCallback(() => {
    // Our own entry: step back so Back/Forward stay consistent (popstate then clears the state)
    if ((window.history.state as { compOverlay?: string } | null)?.compOverlay) window.history.back();
    else setOverlay(null);
  }, []);

  const overlayComp = useMemo(
    () => (overlay ? comps.find((c) => c.id === overlay.id) ?? null : null),
    [overlay, comps]
  );
  const overlayLocalized = useMemo(() => (overlayComp ? getCompText(overlayComp, lang) : null), [overlayComp, lang]);

  const handleShareCompLink = useCallback(
    async (comp: MetaComp) => {
      if (typeof window === 'undefined') return;
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'comps');
      url.searchParams.set('comp', comp.id);
      const regionParam = regionToUrlParam(region);
      if (regionParam) url.searchParams.set('region', regionParam);
      else url.searchParams.delete('region');
      if (lang === 'en') {
        url.searchParams.set('lang', 'en');
      }
      window.history.replaceState(
        window.history.state,
        '',
        `${url.pathname}${url.search}${url.hash}`
      );
      // The shared link always names its server, VN2 included: opened abroad, the visitor's IP default
      // (JP1, NA1…) must not swap in another server's numbers (audit 10/12/2026 P2-31)
      const shared = new URL(url);
      shared.searchParams.set('region', regionParam ?? region);
      const shareUrl = shared.toString();
      if (!(await copyText(shareUrl))) return;
      track('comp_share', { place: 'list', item: comp.id });
      setCopiedShareId(comp.id);
      window.setTimeout(() => {
        setCopiedShareId((prev) => (prev === comp.id ? null : prev));
      }, 2000);
    },
    [region, lang]
  );

  const openBuilderRef = React.useRef(onOpenInBuilder);
  openBuilderRef.current = onOpenInBuilder;
  const stableOpenInBuilder = useCallback((units: BoardUnit[], title?: string) => {
    openBuilderRef.current(units, title);
  }, []);


  // Tier-list rows dim while a comp is open, unless that comp is a tier-list comp the filters hide now
  // (then nothing on screen is open and the whole list would just look faded)
  const listHasOpen =
    expandedId !== null && (visibleIds.has(expandedId) || !orderedComps.some((c) => c.id === expandedId));

  // Filter row pinned under the header (md+): `filterStuck` turns on its frosted fill. It is stuck when its
  // top sits at the header's bottom edge (56px): observed 1px above that line, it reads as cut off.
  const filterBarRef = useRef<HTMLDivElement>(null);
  const [filterStuck, setFilterStuck] = useState(false);
  useEffect(() => {
    const el = filterBarRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      // Stuck = held at the header line. On phones (not sticky) it only passes that line on its way out:
      // the 0 threshold fires once it is gone and clears the flag again.
      ([entry]) => {
        const top = entry.boundingClientRect.top;
        setFilterStuck(entry.intersectionRatio < 1 && top >= 54 && top <= 57);
      },
      { rootMargin: '-57px 0px 0px 0px', threshold: [0, 1] }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Re-render once a minute so "Cập nhật N phút trước" stays current.
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  // Ranked games behind the numbers. Without any (a new set on its bundled PBE preview, source
  // 'bootstrap') there is no "updated N min ago" and nothing to split by rank.
  const hasRankedSample = (syncStatus?.matchesSampled ?? 0) > 0 && syncStatus?.source !== 'bootstrap';
  // When the tier list itself was computed (newest comp build), not when matches were last crawled: the
  // crawl ran every 10 min while the comp build was stuck for days, and the label said "9 phút trước".
  const builtAt = useMemo(() => {
    let max = 0;
    for (const c of comps) {
      const t = c.isLiveClustered && c.updatedAt ? Date.parse(c.updatedAt) : NaN;
      if (Number.isFinite(t) && t > max) max = t;
    }
    return max > 0 ? new Date(max).toISOString() : syncStatus?.lastSyncAt;
  }, [comps, syncStatus?.lastSyncAt]);
  const updatedLabel = hasRankedSample ? formatTimeAgo(builtAt, lang, nowTick) : null;
  // This view's numbers stopped rebuilding (> 48 h): say so next to the age, and for GLOBAL Grandmaster+ /
  // Challenger (their slow scan is the one that keeps failing) offer Master+ (audit 10/12/2026 P1-6)
  const buildStale = hasLive && hasRankedSample && isStaleBuild(builtAt, nowTick);
  const staleFallbackRank = buildStale ? staleViewFallbackRank(region, rankFilter) : null;
  // The same 48 h rule for every bracket in the rank picker, from the API's per-bracket build times
  const bracketBuiltAt = syncStatus?.bracketBuiltAt;
  const staleRanks = useMemo(() => {
    const out = new Set<string>();
    if (!bracketBuiltAt) return out;
    for (const [bracket, at] of Object.entries(bracketBuiltAt)) {
      if (isStaleBuild(at, nowTick)) out.add(bracket === 'ALL' ? 'AUTO' : bracket);
    }
    return out;
  }, [bracketBuiltAt, nowTick]);
  // Disabled only on the default "all ranks" view once the status is known: a picked rank with no
  // games keeps the picker so the user can switch back
  const rankFilterDisabled =
    syncStatus !== null && !hasRankedSample && (rankFilter === 'AUTO' || rankFilter === 'ALL');
  const patchNumber = (syncStatus?.patchLabel || tftData.patchLabel || '').match(/\d+\.\d+/)?.[0] ?? null;
  // The "Riot chỉnh cân bằng …: xem thay đổi" link on the patch line was removed (owner 23/12/2026: "bỏ dòng"); the
  // header's Tin Tức "Mới" chip still points at the newest patch / mid-patch notes
  // Bài dị live for the patch they were added on; a newer live patch hides them
  const currentOffbeat = useMemo(() => OFFBEAT_COMPS.filter((c) => isOffbeatCurrent(c, patchNumber)), [patchNumber]);

  // Bài dị with everything the tier list's search asks for: the link under the list says so and takes the words along
  const offbeatFound = useMemo(() => {
    if (compSearch.needs.length === 0) return 0;
    const found = answerQuery(currentOffbeat.map((c) => ({ id: c.id, hits: compHits(c) })), compSearch.needs);
    return found.partial ? 0 : found.matches.size;
  }, [currentOffbeat, compSearch.needs]);

  // /bai-di: sort (newest first by default) and likes; the tier list view never fetches likes
  const [offbeatSort, setOffbeatSort] = useState<'new' | 'old' | 'likes'>('new');
  const likes = useOffbeatLikes(view === 'offbeat');
  const offbeatAt = (c: MetaComp) => c.offbeat?.addedAt ?? '';
  // Search by name, champion, trait or item (owner 22/12/2026: "cần bổ sung ô search ở các chỗ")
  const [offbeatQueryInput, setOffbeatQuery] = useState('');
  const offbeatSearch = useCompSearch(currentOffbeat, currentOffbeat, useDebouncedSearch(offbeatQueryInput), NO_CHIPS);
  const shownOffbeat = offbeatSearch.active ? currentOffbeat.filter((c) => offbeatSearch.answer.matches.has(c.id)) : currentOffbeat;
  // A handful of rows: sorted on every render (likes change the "most liked" order live)
  const sortedOffbeat = [...shownOffbeat].sort((a, b) =>
    (offbeatSearch.answer.matches.get(b.id)?.rank ?? 0) - (offbeatSearch.answer.matches.get(a.id)?.rank ?? 0) ||
    (offbeatSort === 'old'
      ? offbeatAt(a).localeCompare(offbeatAt(b))
      : offbeatSort === 'likes'
        ? likes.countOf(b.id) - likes.countOf(a.id) || offbeatAt(b).localeCompare(offbeatAt(a))
        : offbeatAt(b).localeCompare(offbeatAt(a)))
  );

  // "Quay lại <comp>" pill once the open comp scrolls off screen (owner 16/12/2026). Not for the full-screen
  // view, which covers the page. Portaled like the overlay so an animated ancestor cannot trap `position: fixed`.
  const openComp =
    expandedId === null || overlay
      ? null
      : orderedComps.find((c) => c.id === expandedId) ?? currentOffbeat.find((c) => c.id === expandedId) ?? null;
  const returnPillPortal =
    typeof document !== 'undefined' &&
    createPortal(
      <CompReturnPill
        compId={openComp?.id ?? null}
        name={openComp ? getCompText(openComp, lang).name : ''}
        tier={openComp?.tier}
      />,
      document.body
    );

  // Full-screen comp view: portaled to <body> (an animated ancestor would trap `position: fixed`)
  const overlayPortal =
    typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {overlayComp && overlayLocalized && (
              <CompFullscreenView
                key={overlayComp.id}
                comp={overlayComp}
                lang={lang}
                localized={overlayLocalized}
                originRect={overlay?.rect ?? null}
                isShareCopied={copiedShareId === overlayComp.id}
                onShareLink={handleShareCompLink}
                onOpenInBuilder={(units, title) => {
                  setOverlay(null);
                  stableOpenInBuilder(units, title);
                }}
                onClose={closeCompOverlay}
              />
            )}
          </AnimatePresence>,
          document.body
        );

  // /bai-di: the offbeat comps alone, same rows (expand, copy code, open in builder) as on the tier list
  if (view === 'offbeat') {
    return (
      <div className="space-y-2.5 pb-12">
        <header className="pt-1 pb-1 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <h1 className="font-tft-display text-[22px] text-[#F3F4F6] leading-tight">
              {tx('Offbeat TFT Set {set} comps', 'Bài dị ĐTCL Mùa {set}', { set: tftData.setNumber })}
            </h1>
            <p className="mt-1 text-[13px] text-[#9CA3AF]">
              {tx(
                'Odd builds kept outside the tier list, with our guide videos.',
                'Giáo án lạ, nằm ngoài bảng xếp bậc, kèm video hướng dẫn.'
              )}
            </p>
          </div>
          {currentOffbeat.length > 1 && (
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <TftSearchInput
              value={offbeatQueryInput}
              onChange={setOffbeatQuery}
              size="sm"
              wrapperClassName="w-full sm:w-64"
              placeholder={tx('Search comps by unit, trait or item', 'Tìm đội hình theo tướng, tộc hệ hoặc trang bị')}
              aria-label={tx('Search comps by unit, trait or item', 'Tìm đội hình theo tướng, tộc hệ hoặc trang bị')}
            />
            <TftSegmented<'new' | 'old' | 'likes'>
              ariaLabel={tx('Sort', 'Sắp xếp')}
              size="md"
              value={offbeatSort}
              onChange={setOffbeatSort}
              options={[
                { value: 'new', label: tx('Newest', 'Mới nhất') },
                { value: 'old', label: tx('Oldest', 'Cũ nhất') },
                { value: 'likes', label: tx('Most liked', 'Nhiều like') },
              ]}
            />
            </div>
          )}
        </header>
        {shownOffbeat.length === 0 && currentOffbeat.length > 0 && (
          <p className="py-6 text-center text-[13px] text-[#8B919C]">
            {tx('No comp matches “{q}”', 'Không có đội hình nào khớp “{q}”', { q: offbeatQueryInput.trim() })}
          </p>
        )}
        {currentOffbeat.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-[#8B919C]">
            {tx('No offbeat comps for this patch yet.', 'Bản này chưa có bài dị nào.')}
          </p>
        ) : (
          <div data-has-open={sortedOffbeat.some((c) => c.id === expandedId)} className="comp-rows group/list flex flex-col gap-1">
            <CompSearchNote needs={offbeatSearch.needs} partial={offbeatSearch.answer.partial} leftOut={offbeatSearch.parsed.unknown.length > 0} />
            <ProgressiveRows
              items={sortedOffbeat}
              isHidden={() => false}
              mountAll={deepLinkedCompId !== null}
              renderRow={(comp) => (
              <CompLedgerRow
                key={comp.id}
                comp={comp}
                lang={lang}
                expanded={expandedId === comp.id}
                searchMatch={offbeatSearch.answer.matches.get(comp.id)}
                isShareCopied={copiedShareId === comp.id}
                onToggle={toggleExpand}
                onShareLink={handleShareCompLink}
                isPinned={false}
                onTogglePin={togglePin}
                onOpenInBuilder={stableOpenInBuilder}
                like={{ count: likes.countOf(comp.id), liked: likes.likedOf(comp.id), onToggle: () => likes.toggle(comp.id) }}
              />
              )}
            />
          </div>
        )}
        {overlayPortal}
        {returnPillPortal}
      </div>
    );
  }

  // The filter controls, rendered inline from sm up and stacked full width in the phone filter sheet
  const renderFilters = (full: boolean) => {
    const fullCls = full ? 'w-full' : undefined;
    return (
      <>
      {onRegionChange && (
        <RegionFilterSelect
          value={region}
          onChange={(next) => {
            track('filter_region', { item: next });
            onRegionChange(next);
          }}
          size="sm"
          className={fullCls}
        />
      )}

      {onRankFilterChange && (
        <RankFilterSelect
          value={rankFilter}
          onChange={(next) => {
            track('filter_rank', { item: String(next) });
            onRankFilterChange(next);
          }}
          size="sm"
          className={fullCls}
          disabled={rankFilterDisabled}
          maxLevel={syncStatus?.topRankLevel}
          staleRanks={staleRanks}
        />
      )}

      {/* No tier filter: the list is sorted by tier already, so S / A / B read top to bottom */}
      <TftSelect<ArchetypeFilter>
        ariaLabel={tx('Playstyle', 'Lối chơi')}
        prefix={tx('Playstyle', 'Lối chơi')}
        active={archetype !== 'ALL'}
        value={archetype}
        onChange={changeArchetype}
        size="sm"
        className={fullCls}
        menuMinWidth={210}
        options={playstyleFilterOptions(
          {
            ALL: listedComps.length,
            FAST: listedComps.filter((c) => c.playstyle === 'Fast 8' || c.playstyle === 'Fast 9').length,
            REROLL: listedComps.filter((c) => c.playstyle.startsWith('Slow Roll')).length,
            HERO: listedComps.filter((c) => compHeroAugment(c.units) !== null).length,
            EMBLEM: listedComps.filter(compRequiresEmblem).length,
            EASY: listedComps.filter((c) => c.difficulty === 'Dễ').length,
            // Bài dị have their own page (/bai-di) now: no filter option here
            OFFBEAT: 0,
          },
          {
            ALL: tx('All playstyles', 'Mọi lối chơi'),
            FAST: t('comps.filter.fast'),
            REROLL: t('comps.filter.reroll'),
            HERO: tx('Hero Augment', 'Lõi Anh Hùng'),
            EMBLEM: t('comps.filter.emblem'),
            EASY: t('comps.filter.easy'),
            OFFBEAT: tx('Offbeat comps', 'Bài dị'),
          }
        )}
      />

      <TraitMultiSelect
        traits={tftData.traits}
        value={traitFilter}
        onChange={changeTraitFilter}
        pool={traitPool}
        usage={traitUsage}
        className={fullCls}
      />

      <ItemMultiSelect value={itemPicks} onChange={changeItemPicks} usage={itemUsageCounts} className={fullCls} />
      </>
    );
  };
  const renderSort = (full: boolean) => (
    <>
    {/* "Xếp theo: Bậc" on the trigger itself at every width (the loose "Bậc" beside "Bậc: Tất cả" read as a filter) */}
    <TftSelect<SortKey>
      ariaLabel={tx('Sort by', 'Xếp theo')}
      prefix={tx('Sort', 'Xếp theo')}
      value={effectiveSort}
      onChange={(next) =>
        inListTransition(() => {
          setSortBy(next);
          setReversedSort(null);
        })
      }
      size="sm"
      className={full ? 'flex-1 min-w-0' : undefined}
      menuMinWidth={190}
      options={[
        ...(itemPicks.length > 0
          ? [{
              value: 'itemFit' as const,
              label: tx('Item fit', 'Hợp đồ'),
              textLabel: tx('Fits your items', 'Hợp đồ đang có'),
              menuLabel: tx('Fits your items', 'Hợp đồ đang có'),
            }]
          : []),
        ...(traitFilter.length >= 2
          ? [{
              value: 'traitFit' as const,
              label: tx('Trait fit', 'Hợp tộc/hệ'),
              textLabel: tx('Fits the picked traits', 'Hợp tộc/hệ đã chọn'),
              menuLabel: tx('Fits the picked traits', 'Hợp tộc/hệ đã chọn'),
            }]
          : []),
        // One avg-place sort, the default (owner 14/12/2026: "mặc định xếp theo hạng TB", then "bậc và hạng
        // trung bình đang giống nhau": letters come from the avg place, so a 'Bậc' sort was the same list)
        { value: 'avgPlace', label: t('comps.sort.avgPlace') },
        { value: 'top4Rate', label: t('comps.sort.top4Rate') },
        { value: 'winRate', label: t('comps.sort.winRate') },
        { value: 'pickRate', label: t('comps.sort.pickRate') },
        ...(hasPatchTrend
          ? [{
              value: 'trend' as const,
              // Short on the trigger so the filter row stays on one line; full wording in the menu
              label: tx('Patch change', 'Biến động'),
              textLabel: tx('Change vs last patch', 'Biến động so với bản trước'),
              menuLabel: tx('Change vs last patch', 'Biến động so với bản trước'),
            }]
          : []),
      ]}
    />
    {/* Every column, tier included, reads both ways (owner 12/12/2026: "bậc cũng có sort chứ") */}
    {(() => {
      const [best, worst] = SORT_ORDER_WORDS[effectiveSort]();
      return (
        <SortDirectionButton
          bestFirst={!sortReversed}
          label={sortReversed ? worst : best}
          nextLabel={sortReversed ? best : worst}
          onToggle={toggleSortDirection}
        />
      );
    })()}
    </>
  );
  const resetSheetFilters = () =>
    inListTransition(() => {
      setArchetype('ALL');
      setTraitFilter([]);
      setItemPicks([]);
    });

  const tierListPage = (
    <div className="space-y-2.5 pb-12">
      {/* Page header: title + data freshness (what MetaTFT, tactics.tools, Mobalytics and Blitz all show) */}
      <header className="pt-1 pb-1">
        <h1 className="font-tft-display text-[22px] text-[#F3F4F6] leading-tight">
          {/* The server's H1 word for word (seo-copy compsH1), so the page Google renders says the same */}
          {tx('Best TFT Set {set} comps', ACTIVE_SET.status === 'live' && patchNumber ? 'Meta TFT {patch}: đội hình ĐTCL mạnh nhất Mùa {set}' : 'Đội hình ĐTCL mạnh nhất Mùa {set}', { set: tftData.setNumber, patch: patchNumber ?? '' })}
        </h1>
        {/* Live set: patch + freshness sit under the filter bar (see below); PBE and archive keep their own note here */}
        {ACTIVE_SET.status !== 'live' && (
        <p className="text-[12px] text-[#9CA3AF] mt-1">
          {ACTIVE_SET.status === 'pbe' ? (
            // PBE comps come from global PBE games (all ranks), not the live region/rank sync,
            // so the live "updated N min ago · Challenger VN2" freshness would be misleading.
            <span className="text-[#F5A623]">
              {tx(
                'PBE preview (provisional): global PBE games, all ranks, no ranked matches yet',
                'Bản xem trước PBE (tạm): số liệu PBE toàn cầu, mọi rank, chưa có trận xếp hạng'
              )}
            </span>
          ) : ACTIVE_SET.status === 'archive' ? (
            // A finished set: static snapshot, so no "updated N min ago"
            // No "old / archived set" wording (owner): just the patch
            patchNumber ? (
              <span className="text-[#9CA3AF]">
                {tx('Patch', 'Bản')} <span className="font-mono-num">{patchNumber}</span>
              </span>
            ) : null
          ) : null}
          {ACTIVE_SET.status === 'pbe' && patchNumber && (
            <>
              {' '}· {tx('patch', 'bản')} <span className="font-mono-num">{patchNumber}</span>
            </>
          )}
        </p>
        )}
      </header>

      {/* Top Meta Pulse Strip: no card frame (the comp list below is the one framed block); a hairline closes it */}
      {/* Cold load: the bundled comps carry no ranked sample, so the strip only exists once live stats land.
          Hold its exact height meanwhile, otherwise it pops in and shoves the filters and list down. */}
      {metaPulseItems.length === 0 && liveLoading && <MetaPulseSkeleton />}
      {metaPulseItems.length > 0 && (
        <motion.div
          className="pb-1.5"
          // Fades over its placeholder on a cold load; a cached visit renders it at once
          initial={cachedLive ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          {/* Phones: a sideways swipe strip, one card and the next peeking (owner 14/12/2026: the four cards
              stacked took ~300px above the list); sm+: the grid */}
          <div className={`${PULSE_STRIP_CLASS} ${metaPulseItems.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-4'}`}>
            {metaPulseItems.map((item, idx) => {
              const { primaryCarry, carryChamp } = compCoreRoles(item.comp);
              const isSelected = overlay?.id === item.comp.id;
              const localized = getCompText(item.comp, lang);

              return (
                <div
                  key={item.key}
                  role="button"
                  tabIndex={0}
                  onClick={(e) => openCompPage(item.comp.id, e)}
                  onAuxClick={(e) => {
                    if (e.button === 1) openCompPage(item.comp.id, e);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openCompPage(item.comp.id, e);
                    }
                  }}
                  className={`${PULSE_CARD_MOBILE} px-3 py-2 text-left transition-colors cursor-pointer select-none ${
                    idx % 2 === 1 ? '' : ''
                  } ${idx >= 2 ? '' : ''} ${
                    isSelected
                      ? 'bg-[#1F222B]'
                      : pulseHoverOff
                        ? ''
                        : 'hover:bg-[#1F222B]'
                  }`}
                >
                  {/* Hover the label row for a plain-language reading of the card and its number */}
                  <ExplainTooltip
                    title={item.label}
                    text={
                      <>
                        {item.hint}
                        <span className="block mt-1.5 text-[#8B919C]">
                          {tx(
                            'Avg = average placement (1–8), lower is better.',
                            'TB = hạng trung bình (1–8), càng thấp càng tốt.'
                          )}
                        </span>
                      </>
                    }
                    className="flex items-center justify-between gap-2 mb-1 cursor-help"
                  >
                    <span className="text-[12px] font-semibold text-[#E5E7EB] truncate underline decoration-dotted decoration-[#6B7280] underline-offset-[3px]">
                      {item.label}
                    </span>
                    <span
                      className={`text-[12px] font-mono-num font-semibold shrink-0 ${item.metricCls}`}
                    >
                      {item.metric}
                    </span>
                  </ExplainTooltip>

                  <div className="flex items-center gap-2.5 min-w-0">
                    {/* Carry portrait with the tier tile on its corner, so name and subline share one left edge */}
                    <div className="relative shrink-0">
                      {carryChamp ? (
                        <ChampionTooltipTrigger
                          champId={primaryCarry.champId}
                          stars={primaryCarry.stars}
                          items={primaryCarry.items}
                          luxElement={primaryCarry.luxElement}
                        >
                          <div
                            className="w-9 h-9 rounded-[6px] overflow-hidden bg-[#111318]"
                            style={costRingStyle(carryChamp?.cost ?? 4, 1.5, '#111318')}
                          >
                            <ChampionImage
                              championId={carryChamp.apiName}
                              kind="portrait"
                              alt={locName(carryChamp)}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        </ChampionTooltipTrigger>
                      ) : (
                        <div className="w-9 h-9 rounded-[6px] bg-[#111318]" />
                      )}
                      <MetallicTierBadge
                        tier={item.comp.tier}
                        size="sm"
                        className="absolute -right-1.5 -bottom-1.5 ring-2 ring-[#181B22]"
                      />
                    </div>

                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="text-[13px] font-semibold text-[#F3F4F6] truncate">{localized.name}</div>
                      {/* Same playstyle badge as the comp rows below (hover explains it), then the average */}
                      <div className="mt-1 flex items-center gap-1.5 min-w-0">
                        <PlaystyleBadge playstyle={item.comp.playstyle} levelBoards={item.comp.levelBoards} />
                        <span className="text-[11px] text-[#8B919C] font-mono-num truncate">{item.sub}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* Bundled PBE numbers are shown (alone or blended into early ranked games): say so in one quiet line */}
      {tftData.provisional &&
        tftData.pbeStats &&
        (!comps.some((c) => c.isLiveClustered) || comps.some((c) => c.pbeBlended)) && (
        <p className="text-[12px] text-[#8B919C]">
          {comps.some((c) => c.pbeBlended)
            ? tx(
                'Early Set {n} ranked games blended with PBE rates, shifting to ranked only as games add up.',
                'Tỉ lệ đầu mùa kết hợp trận rank thật với số liệu PBE, dần chuyển hẳn sang trận rank.',
                { n: tftData.setNumber }
              )
            : tx(
                'Rates from PBE games until Set {n} ranked data arrives.',
                'Tỉ lệ tạm tính từ máy chủ PBE, sẽ thay bằng trận rank thật khi có dữ liệu xếp hạng Mùa {n}.',
                { n: tftData.setNumber }
              )}
        </p>
      )}
      {/* Filter bar (MetaTFT-style): filters on the left, sort + search on the right */}
      {/* From lg up (one-row site header) the filter row sticks under the header while the list scrolls. Stuck, it gets the
          header's frosted fill, stretched edge to edge by a clipped box-shadow (no horizontal overflow).
          Below lg it stays in the flow: the header itself wraps to two rows there and the filters to two or three. */}
      <div
        ref={filterBarRef}
        data-stuck={filterStuck}
        className="relative z-30 lg:sticky lg:top-14 py-1.5 before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:bg-[#0B0C10] before:shadow-[0_0_0_100vmax_#0B0C10] before:[clip-path:inset(0_-100vmax)] before:opacity-0 before:transition-opacity before:duration-200 data-[stuck=true]:before:opacity-100"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
          {/* sm+: the filters inline. Phones (<sm): one "Bộ lọc" button + the search box; the filters and the sort
              open in a bottom sheet (owner 22/12/2026, after the wrapped rows read "lồi lõm" and a 2-column grid "gê") */}
          <div className="hidden sm:contents">
            {/* No leading funnel: every trigger names its filter, the glyph only took room (owner 24/12/2026: "dài quá") */}
            {renderFilters(false)}
            {/* Clear the comp filters in one click, at the end of the filters it clears; only while one is on (owner
                24/12/2026: "có action xóa hết filter"). Phones have the sheet's "Đặt lại". The search box keeps its own × */}
            {/* An × with its name in the tooltip, like the clear × on the Tộc/Hệ and item triggers: the worded button
                pushed the row onto a second line (owner 24/12/2026: "dài quá làm xuống dòng") */}
            {sheetFilterCount > 0 && (
              <HintTooltip label={tx('Reset filters', 'Đặt lại bộ lọc')}>
                <button
                  type="button"
                  aria-label={tx('Reset filters', 'Đặt lại bộ lọc')}
                  onClick={resetSheetFilters}
                  className="shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-[8px] text-[#9AA1AD] hover:text-white hover:bg-white/[0.05] cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-white/50 transition-colors duration-150"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </HintTooltip>
            )}
          </div>

          {/* Right side: sort + quick filter */}
          {/* Takes the rest of the row and lets the search box shrink first, so a longer trigger
              (picked trait crests, "trait fit" sort) narrows the search instead of dropping this group a line.
              The explicit min width is what the line break reads: left to its content, the search field's own
              ~150px counted, and a 1-pixel-wider font dropped the group a line at 1254px (owner 15/12/2026).
              296 = sort trigger (~150) + direction (32) + search at its 96 floor + gaps (310 / 110 left the empty row at
              1024px 5px short of one line, owner 24/12/2026: "dài quá làm xuống dòng"). */}
          <div className="flex items-center justify-end gap-2 w-full sm:w-auto sm:flex-1 sm:basis-0 sm:min-w-[296px]">
            <button
              type="button"
              onClick={() => setFilterSheetOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={filterSheetOpen}
              className={`sm:hidden touch-hit shrink-0 inline-flex items-center gap-1.5 h-8 pl-2.5 pr-3 rounded-[8px] text-[12px] font-semibold cursor-pointer transition-colors ${
                sheetFilterCount > 0 ? FILTER_ACTIVE_TRIGGER : 'bg-[#181B22] text-[#E5E7EB] active:bg-[#262A34]'
              }`}
            >
              <FilterIcon className={`w-4 h-4 ${sheetFilterCount > 0 ? 'text-[#F5A623]' : 'text-[#9CA3AF]'}`} />
              {tx('Filters', 'Bộ lọc')}
              {/* The count rolls (old one up and out, new one in from below), like the Tộc/Hệ trigger's count */}
              <span className="relative inline-flex overflow-hidden empty:hidden">
                <AnimatePresence initial={false} mode="popLayout">
                  {sheetFilterCount > 0 && (
                    <motion.span
                      key={sheetFilterCount}
                      className="font-mono-num text-[13px] font-semibold text-[#F5A623]"
                      initial={{ y: 10, opacity: 0 }}
                      animate={{ y: 0, opacity: 1, transition: { duration: 0.22, ease: [0.23, 1, 0.32, 1] } }}
                      exit={{ y: -10, opacity: 0, transition: { duration: 0.14 } }}
                    >
                      {sheetFilterCount}
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
            </button>
            <div className="max-sm:hidden contents">{renderSort(false)}</div>
            {/* Combobox like MetaTFT's "Filter Comps": words filter live, suggestions turn into exact chips */}
            <CompSearchCombobox
              query={search}
              onQueryChange={setSearch}
              chips={searchChips}
              onChipsChange={(next) => inListTransition(() => setSearchChips(next))}
              entities={searchEntities}
              popular={popularEntities}
              lexicon={compSearch.lexicon}
              onEngage={compSearch.prepare}
              pickedTraits={traitFilter}
              onPickTrait={(id) => {
                if (!traitFilter.includes(id)) changeTraitFilter([...traitFilter, id]);
              }}
              className="flex-1 min-w-[96px] sm:max-w-[240px]"
            />
          </div>
        </div>
      </div>

      {/* Phones: every filter + the sort in one sheet; picks apply at once, the footer closes it */}
      <MobileSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title={tx('Filters', 'Bộ lọc')}
        footer={
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={sheetFilterCount === 0}
              onClick={resetSheetFilters}
              className="h-10 px-3 rounded-[8px] text-[14px] text-[#9AA1AD] hover:text-white hover:bg-white/[0.05] disabled:opacity-40 disabled:pointer-events-none transition-colors duration-150 cursor-pointer"
            >
              {tx('Reset', 'Đặt lại')}
            </button>
            <button
              type="button"
              onClick={() => setFilterSheetOpen(false)}
              className="h-10 px-5 rounded-[8px] text-[14px] font-semibold bg-[#D4A853] text-[#15171C] hover:bg-[#E0B866] active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
            >
              {tx('Show {n} comps', 'Xem {n} đội hình', { n: filteredComps.length })}
            </button>
          </div>
        }
      >
        {/* Each control rises in on its own (the fragment's children become the stagger rows) */}
        <SheetStagger className="flex flex-col gap-2 pt-1">
          {renderFilters(true).props.children}
          <div className="flex items-center gap-2">{renderSort(true)}</div>
        </SheetStagger>
      </MobileSheet>

      {/* Patch line: scrolls with the page */}
      <div className="flex flex-col gap-2 empty:hidden">

        {/* Patch + freshness: only for the live set (PBE / archive say their own thing in the header);
            hidden when neither is known. Never a match count; servers and ranks are not spelled out. */}
        {ACTIVE_SET.status === 'live' && (patchNumber || updatedLabel) && (
          <p className="text-[12px] text-[#848B98]">
            {patchNumber && (
              <>
                {tx('Patch ', 'Bản ')}
                <span className="font-mono-num">{patchNumber}</span>
              </>
            )}
            {updatedLabel && (
              <>
                {patchNumber ? ' · ' : ''}
                <span className={buildStale ? 'text-[#F5A623]' : undefined}>
                  {tx('Updated {ago}', 'Cập nhật {ago}', { ago: updatedLabel })}
                  {buildStale && tx(': these numbers are out of date', ': số liệu đã cũ')}
                </span>
                {staleFallbackRank && onRankFilterChange && (
                  <>
                    {' · '}
                    <button
                      type="button"
                      onClick={() => onRankFilterChange(staleFallbackRank)}
                      className="font-semibold text-[#F5D388] hover:underline underline-offset-2 cursor-pointer"
                    >
                      {tx('See Master+ instead', 'Xem Cao Thủ+')}
                    </button>
                  </>
                )}
              </>
            )}
          </p>
        )}
      </div>

      {/* Comp table: one container, row dividers, one sortable header. Dims while a deferred search re-filters. */}
      <div className={`transition-opacity duration-150 ${isFiltering ? 'opacity-50' : 'opacity-100'}`}>
        <div
          ref={listRef}
          // New data → fresh nodes, so the rows ease in again (each row via RevealRow). Sort, filter and
          // search keep the nodes: rows only move (runListTransition), rows that appear ease in.
          key={listVersion}
          data-has-open={listHasOpen}
          className="comp-rows group/list relative flex flex-col gap-1"
        >
          <FrameProgressBar active={liveLoading} label={tx('Loading live stats', 'Đang tải số liệu mới')} />
          {showListSkeleton && archetype !== 'OFFBEAT' && <CompListSkeleton />}
          {liveFailed && !hasLive && !liveLoading && archetype !== 'OFFBEAT' && (
            <p role="status" className="px-1 pb-1 text-[12.5px] text-[#9CA3AF]">
              {tx(
                'Live stats did not load: these are the guide comps without numbers.',
                'Chưa tải được số liệu mới: đang hiện đội hình hướng dẫn, chưa có số liệu.'
              )}{' '}
              <button type="button" onClick={() => setLiveReload((n) => n + 1)} className="font-semibold text-[#F5D388] hover:underline">
                {tx('Retry', 'Thử lại')}
              </button>
            </p>
          )}
          {!showListSkeleton && filteredComps.length > 0 && (
            <CompSearchNote needs={compSearch.needs} partial={searchPartial} leftOut={compSearch.parsed.unknown.length > 0} />
          )}
          {!showListSkeleton && filteredComps.length === 0 && archetype !== 'OFFBEAT' && (
            // Empty result: plain text where the table would be, no frame around it
            <div>
              {filtersActive ? (
                <TacticalStateView
                  variant="empty-search"
                  title={
                    !searchFoundNothing
                      ? tx('No comp matches these filters', 'Không có đội hình nào khớp bộ lọc')
                      : compSearch.needs.length > 0
                        ? tx('No listed comp uses {names} yet', 'Chưa có đội hình nào trong bảng dùng {names}', { names: needsLabel(compSearch.needs) })
                        : tx('No comp matches “{q}”', 'Không có đội hình nào khớp “{q}”', { q: deferredSearch.trim() })
                  }
                  subtitle={
                    searchFoundNothing && compSearch.needs.length === 0
                      ? tx(
                          'Try a unit, trait, item or playstyle, for example “jinx jazz” or “reroll level 6”.',
                          'Thử gõ tên tướng, tộc hệ, trang bị hoặc lối chơi, ví dụ “jinx jazz” hay “reroll cấp 6”.'
                        )
                      : tx(
                          'Try clearing search keywords or switching the Playstyle filter.',
                          'Thử xóa từ khóa tìm kiếm hoặc đổi bộ lọc Lối chơi.'
                        )
                  }
                  actionLabel={tx('Reset filters', 'Đặt lại bộ lọc')}
                  onAction={resetAllFilters}
                />
              ) : (
                // No filter set and still nothing: not enough ranked games yet for this server / rank
                <TacticalStateView
                  variant="empty-cache"
                  title={tx('Not enough ranked games for this view yet', 'Chưa đủ trận xếp hạng cho lựa chọn này')}
                  subtitle={tx('Try another server or rank.', 'Thử máy chủ hoặc mức rank khác.')}
                  actionLabel={tx('Retry', 'Thử lại')}
                  onAction={() => setLiveReload((n) => n + 1)}
                />
              )}
            </div>
          )}
          {!showListSkeleton && (
            <ProgressiveRows
              items={orderedComps}
              isHidden={(comp) => !visibleIds.has(comp.id)}
              mountAll={deepLinkedCompId !== null}
              renderRow={(comp) => (
              <RevealRow key={comp.id} index={visibleIndex.get(comp.id) ?? 0} rowId={comp.id} hidden={!visibleIds.has(comp.id)} easeIn={!cachedLive || listVersion > 0}>
                <CompLedgerRow
                  comp={comp}
                  lang={lang}
                  traitFit={deferredTraitFilter.length >= 2 ? traitFitById.get(comp.id) ?? undefined : undefined}
                  matchedTraits={traitFitById.get(comp.id)?.hits}
                  itemFit={deferredItemPicks.length > 0 ? itemFitById.get(comp.id) : undefined}
                  searchMatch={searchMatches.get(comp.id)}
                  expanded={expandedId === comp.id}
                  isShareCopied={copiedShareId === comp.id}
                  onToggle={toggleExpand}
                  onShareLink={handleShareCompLink}
                  isPinned={pinnedIds.includes(comp.id)}
                  onTogglePin={togglePin}
                  onOpenInBuilder={stableOpenInBuilder}
                />
              </RevealRow>
              )}
            />
          )}
        </div>
      </div>

      {/* Bài dị live on their own page (/bai-di): one line here points there */}
      {currentOffbeat.length > 0 && onOpenOffbeat && (
        <a
          href={buildSitePath({ lang: locale, tab: 'comps', detail: null, offbeat: true }).pathname}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            if (offbeatFound > 0) setOffbeatQuery([...searchChips.map((c) => locName(c.kind === 'unit' ? champById.get(c.id) : itemById.get(c.id))), search.trim()].join(' ').trim());
            onOpenOffbeat();
          }}
          className="group mt-8 flex items-center gap-3 rounded-[10px] bg-[#181B22] px-4 py-3 transition-colors hover:bg-[#1D2028] cursor-pointer"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] text-[13px] font-bold text-[#15171C]"
            style={{ backgroundColor: '#A78BFA' }}
          >
            {tx('ODD', 'DỊ')}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold text-[#F3F4F6]">
              {tx('Offbeat comps', 'Bài dị')} <span className="font-mono-num text-[#8B919C]">{offbeatFound || currentOffbeat.length}</span>
            </span>
            <span className="block truncate text-[12px] text-[#8B919C]">
              {offbeatFound > 0
                ? tx('With {names}', 'Có {names}', { names: needsLabel(compSearch.needs) })
                : tx('Odd builds, with our guide videos.', 'Giáo án lạ, kèm video hướng dẫn.')}
            </span>
          </span>
          <span className="shrink-0 text-[13px] font-semibold text-[#C9CDD4] group-hover:text-white">{tx('View', 'Xem')} →</span>
        </a>
      )}

      {hasLive && <HomeMetaGuide comps={comps} patch={patchNumber} />}
      {/* Four selling points under Choncc poses, every language (owner 23/12/2026: "làm cho web mình đi, SEO tốt hơn") */}
      <HomeWhySection />

      {/* Full-screen comp view: portaled to <body> (an animated ancestor would trap `position: fixed`) */}
      {overlayPortal}
      {returnPillPortal}
    </div>
  );
  // The drawers (rows and the full-screen view, portaled but still in this tree) rank "Ấn hay ghép" over Emblem Lab's comps
  return <EmblemPoolContext.Provider value={emblemPool}>{tierListPage}</EmblemPoolContext.Provider>;
};

/* ==================== COLLAPSIBLE ~72PX COMP ROW & 4-TAB DRAWER ==================== */

interface CompLedgerRowProps {
  comp: MetaComp;
  lang: Language;
  /** Fit to the picked traits (only with 2+ picked): chip "2/3". */
  traitFit?: CompTraitFit;
  /** Fit to the held items ("Đồ đang có"): Rất hợp / Hợp / Tạm chip. */
  itemFit?: CompItemFit;
  /** What the search found in this comp: the row draws the board that has it (comp-search-board.ts) */
  searchMatch?: CompMatch;
  /** Picked traits this comp plays: their crests go first and get the activation mark. */
  matchedTraits?: readonly string[];
  expanded: boolean;
  isShareCopied: boolean;
  onToggle: (id: string) => void;
  onShareLink: (comp: MetaComp) => void;
  isPinned: boolean;
  /** Absent: no pin button (Emblem Lab lists comps it does not pin) */
  onTogglePin?: (id: string) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
  /** Emblem Lab: the lineup shown in the header and counted for its crests (the board with the picked emblems on
   *  their holders); the drawer keeps the comp's own units */
  lineup?: BoardUnit[];
  /** Emblem Lab: units wearing a picked emblem → those emblems (portrait ringed amber, the emblem framed in its items) */
  wearers?: ReadonlyMap<string, readonly string[]>;
  /** Emblem Lab: a line under the header (who wears the emblem, the breakpoint it adds, how often players do) */
  note?: React.ReactNode;
  /** Emblem Lab: traits a worn emblem adds to → that emblem's icon on the crest's corner */
  traitMarks?: ReadonlyMap<string, { icon: string; name: string }>;
  /** Which list the row is in, for the "Chép mã game" count (default: the tier list) */
  copyPlace?: string;
  /** Bài dị on /bai-di: the like button leads the row's actions */
  like?: { count: number; liked: boolean; onToggle: () => void };
  /**
   * Emblem Lab "Tự xếp đội": the strip of a comp the site or the AI assembled, with no games behind it (drawn by the
   * Emblem Lab chunk, so the tier list's bundle does not carry it). Set = a generated row: this strip instead of a
   * tier, no stats, no drawer, no share link (no comp page) and no name hover.
   */
  generatedStrip?: React.ReactNode;
}

/** Shared column layout so the table header and every comp row line up. */
// Name/traits column takes the slack, units get a fixed 560px (10 tiles of 52px + group gap; a longer lineup
// scrolls inside its column, never over the stats), stats stay auto. The page is 1280px wide, so the full table
// fits a 1366px screen and a 1536px one (Windows 125%) after the 17px Windows scrollbar.
// From lg (1024px) name and units share a line and the stat strip spans below; under lg each row
// stacks: name, units, stats.
const COMP_ROW_GRID =
  // xl: the lineup column takes the free width (a fixed 560px left ~230px empty before the stats, Định 08/12)
  // and its portraits grow to 52px; the name column stays 220–260px. Lineup floor 572px: a 9 + 1 lineup is
  // 566px (58px name cells bleed 3px past the first and last portrait); at 560 it scrolled and the edge fade
  // cut "Có thể thay" (Cổ Điển Jhin, 1200px page, 11/12/2026)
  'grid grid-cols-1 lg:grid-cols-[minmax(200px,1fr)_560px] xl:grid-cols-[minmax(224px,272px)_minmax(572px,1fr)_auto] items-center gap-x-4 gap-y-2';
const COMP_KPI_COLS = 'grid-cols-4 gap-x-3 sm:gap-x-5 xl:grid-cols-[repeat(4,62px)] xl:gap-x-2.5';
const COMP_ACTIONS_W = 'xl:w-[140px]';
/** Closed rows fade back while another comp is open (list has data-has-open, the row has data-open=false). */
const DIM_WHEN_OTHER_OPEN =
  'transition-opacity duration-200 group-data-[has-open=true]/list:group-data-[open=false]/row:opacity-50';

const CompLedgerRowComponent: React.FC<CompLedgerRowProps> = ({
  comp,
  lang,
  traitFit,
  itemFit,
  searchMatch,
  matchedTraits,
  expanded: isOpen,
  isShareCopied,
  onToggle,
  onShareLink,
  isPinned,
  onTogglePin,
  onOpenInBuilder,
  copyPlace = 'list',
  like,
  lineup,
  wearers,
  note,
  traitMarks,
  generatedStrip,
}) => {
  const generated = generatedStrip !== undefined;
  const { t, locName } = useLanguage();
  // A reroll comp shows its level 7–8 board, not the level 9 one (comp-default-board.ts)
  const mainUnits = useMemo(() => defaultBoardUnits(comp), [comp]);
  const found = useMemo(() => (searchMatch ? searchRow(comp, searchMatch) : undefined), [comp, searchMatch]);
  const rowUnits = found?.board?.units ?? mainUnits;
  const headerUnits = lineup ?? rowUnits;
  // Emblem wearers: the portrait ringed amber, the emblem framed amber among its items
  const wearerOf = (champId: string) => wearers?.get(champId);
  // Ringed: an emblem's wearer, or a unit the search asked for
  const lit = (champId: string) => Boolean(wearerOf(champId)) || found?.asked.has(champId) === true;
  // A crest, with the emblem that adds to it on its top-right corner (Emblem Lab): the trait counts read "after the
  // emblem". The corner a pointy-top hex leaves empty, so the icon covers no art; it replaces the match tick there
  const crestOf = (syn: ReturnType<typeof calculateSynergies>[number]) => {
    const mark = traitMarks?.get(syn.trait.apiName);
    if (!mark) return <TraitBadge activeTrait={syn} crest className="shrink-0" />;
    return (
      <span className="relative inline-flex shrink-0">
        <TraitBadge activeTrait={syn} crest className="shrink-0" />
        <img
          src={mark.icon}
          alt={mark.name}
          title={mark.name}
          className="pointer-events-none absolute -right-[3px] -top-[2px] z-10 h-[13px] w-[13px] rounded-[3px] border border-[#111318] object-cover"
        />
      </span>
    );
  };
  // `isOpen` flips on the click and drives everything cheap (ring, chevron, drawer shell + skeleton).
  // `expanded` trails it by one low-priority render: the drawer's data and panel are built from it, so
  // the click paints first and the heavy body mounts in time slices instead of one long task.
  const expanded = useDeferredValue(isOpen);

  const localized = useMemo(() => getCompText(comp, lang), [comp, lang]);
  const compGoldCost = useMemo(() => calculateBoardGoldCost(rowUnits), [rowUnits]);
  // Hero Augment the lineup is built on (Riot sends no augments: read off the hero unit's damage items)
  const heroAug = useMemo(() => compHeroAugment(comp.units), [comp.units]);
  const heroBadge = (champId: string) =>
    heroAug && heroAug.champId === champId ? { icon: heroAug.augment.icon, name: locName(heroAug.augment) } : undefined;
  const coreRoles = useMemo(() => compCoreRoles(comp), [comp]);
  const synergies = useMemo(() => orderTraits(calculateSynergies(headerUnits), comp.name), [headerUnits, comp.name]);
  // Row crests: the traits that make the comp first (lib/trait-order.ts). A one-champion unique trait (style 4, count 1) is on
  // by default and says nothing about the comp, so it goes last (still listed under "+N"). Traits picked
  // in the Tộc/Hệ filter that this comp plays go before all of them, so their marks never hide in "+N".
  const matchedSet = useMemo(() => new Set(matchedTraits ?? []), [matchedTraits]);
  const phoneCrests = usePhoneCrestFit();
  const activeSynergies = useMemo(() => {
    const active = synergies.filter((s) => s.style > 0);
    const solo = (s: (typeof active)[number]) => (s.style === 4 && s.count <= 1 ? 1 : 0);
    const picked = (s: (typeof active)[number]) => (matchedSet.has(s.trait.apiName) ? 0 : 1);
    return [...active].sort((a, b) => picked(a) - picked(b) || solo(a) - solo(b));
  }, [synergies, matchedSet]);

  const sortedUnits = useMemo(
    () => sortUnitsCarryFirst(headerUnits, coreRoles.primaryCarry?.champId),
    [headerUnits, coreRoles.primaryCarry]
  );


  // Seeded comps with no ranked boards behind them carry placeholder numbers: the row shows dashes
  const observed = hasObservedSample(comp);
  // Owner-picked (S+) comp: brighter carry art and an "Editor's pick" pill. Until it has a reliable ranked
  // sample its stats block is hidden (dashes, or "100% top 4" off two games, under a gold S+ read as broken)
  const curated = comp.curated === true;
  // A bài dị has no comp stats: its column stays empty (width kept) and its numbers, if any, sit in the note
  const offbeat = comp.offbeat !== undefined;
  const showKpis = !offbeat && !generated && (!curated || (observed && !comp.lowSample));
  const avgPlaceColor = observed && comp.avgPlace <= 4.15 ? '#D4A853' : '#E5E7EB';

  // The lineup splits into core units ("Tướng chính") and swappable ones ("Có thể thay").
  const { coreUnits, flexUnits } = useMemo(
    () => splitCoreFlexUnits(comp, sortedUnits, coreRoles.primaryCarry?.champId, coreRoles.primaryTank?.champId),
    [comp, sortedUnits, coreRoles.primaryCarry, coreRoles.primaryTank]
  );

  const asideGroups = useMemo(() => {
    const groups = new Map<UnitPlace, string[]>();
    for (const { champId, where } of found?.extras ?? []) groups.set(where, [...(groups.get(where) ?? []), champId]);
    return [...groups];
  }, [found]);
  // Ten portraits do not fit the lineup column at full size: the last one was cut
  const portraitSize = asideGroups.length > 0 && headerUnits.length + (found?.extras.length ?? 0) >= 10 ? 'sm8' : 'sm9';

  const squareBtn =
    'touch-hit w-8 h-8 rounded-[8px] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors duration-150 outline-none focus-visible:bg-white/[0.08]';
  const squareIdle = 'text-[#8B919C] hover:bg-white/[0.06] hover:text-white';

  // The board the row shows
  const copyProps = {
    units: headerUnits,
    place: copyPlace,
    compId: comp.id,
  };

  return (
    <article
      id={`comp-row-${comp.id}`}
      data-open={isOpen}
      // Open comp: lighter surface + full amber ring. While one comp is open the others' content dims
      // (a CSS state on the list, not a prop: opening a row re-renders just that row, not all of them).
      // Hover only adds the gold ring and a faint fill lift; it never changes the content's colours.
      // Rows scrolled out of view skip layout and paint (content-visibility; sizes = measured row heights:
      // ~198px phone, ~274px tablet, 176/129px desktop; median of the live list 25/12/2026, keep in step with
      // ROW_PLACEHOLDER in progressive-rows.tsx), which keeps the open/close height animation and
      // sort/filter changes cheap with ~50 rows (~12k nodes) on the page. Phones were left out until 09/12:
      // a sort click laid out every row (forced reflow in the list FLIP) → mobile INP p75 432 ms on "/";
      // with it, click → next frame 267–347 → 57–91 ms (4× CPU throttle, 390px).
      className={`group/row relative overflow-hidden scroll-mt-16 lg:scroll-mt-32 transition-[background-color] duration-[240ms] ease-[cubic-bezier(0.23,1,0.32,1)] [content-visibility:auto] [contain-intrinsic-size:auto_198px] sm:[contain-intrinsic-size:auto_274px] lg:[contain-intrinsic-size:auto_176px] xl:[contain-intrinsic-size:auto_129px] ${
        isOpen ? 'bg-[#20242D] rounded-[10px]' : 'bg-[#181B22] hover:bg-[#1D2028] rounded-[8px]'
      }`}
    >
      {/* Focus ring drawn as a top overlay so the drawer's own surfaces can't paint over its lower edge */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-30 rounded-[10px] border border-[#F5A623]/70 transition-opacity duration-200 ${
          isOpen ? 'opacity-100' : 'opacity-0'
        }`}
      />
      {/* Hover: a soft gold glowing outline. Always mounted and transparent at rest; opacity fades it in over
          240ms (strong ease-out) and back out a little quicker (160ms: the base state's duration applies on
          leave). Closed rows only; the open one has the amber ring. */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-30 rounded-[8px] shadow-[inset_0_0_0_1.5px_rgba(212,168,83,0.8),inset_0_0_30px_rgba(212,168,83,0.14)] opacity-0 transition-opacity duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
          isOpen ? '' : 'group-hover/row:opacity-100 group-hover/row:duration-[240ms]'
        }`}
      />
      {/* S+ only: a faint ice-blue wash off the diamond strip, so the row reads as the featured one at a glance */}
      {curated && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 left-0 w-[55%] max-h-[120px] bg-[linear-gradient(90deg,rgba(130,205,245,0.12),rgba(130,205,245,0)_100%)] ${DIM_WHEN_OTHER_OPEN}`}
        />
      )}
      {/* Single-row header: a click anywhere toggles the body (mouse convenience). It holds links and
          buttons, so it is not itself a role=button (that flattened them for screen readers); keyboard
          users toggle with the chevron button, which carries aria-expanded / aria-controls. */}
      <div
        data-copy-scope
        onClick={generated ? undefined : () => onToggle(comp.id)}
        // Left padding clears the tier strip (w-8 / sm:w-9) plus the usual 12px
        className={`relative isolate py-2 pr-3 pl-11 sm:pl-12 ${COMP_ROW_GRID} ${DIM_WHEN_OTHER_OPEN} ${generated ? '' : 'cursor-pointer'}`}
      >
        {/* Faded carry splash art on the right, masked from transparent (left) to ~22% (right). Inside the
            header (isolated, art at -z-10) so it is exactly as tall as the header at every width and never
            ends in a visible edge; the header's own dimming covers it. */}
        {coreRoles.carryChamp && (
          <div aria-hidden="true" className={`pointer-events-none absolute inset-y-0 right-0 -z-10 ${curated ? 'w-[58%]' : 'w-[46%]'} overflow-hidden`}>
            <ChampionImage
              championId={coreRoles.carryChamp.apiName}
              kind="hero"
              hideMissing
              alt=""
              loading="lazy"
              decoding="async"
              className={`w-full h-full object-cover object-[50%_28%] ${curated ? 'opacity-[0.3]' : 'opacity-[0.13]'}`}
              style={{
                maskImage: 'linear-gradient(to right, transparent 0%, #000 70%)',
                WebkitMaskImage: 'linear-gradient(to right, transparent 0%, #000 70%)',
              }}
            />
          </div>
        )}
        {generated ? generatedStrip : offbeat ? <OffbeatStrip /> : <TierStrip tier={comp.tier} />}
        {/* Name · traits · playstyle (the tier letter lives in the strip on the row's left edge) */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="min-w-0 flex-1">
            {/* Hover the name (mouse): when to play + core items, without opening the row */}
            {/* Hero Augment: its icon right after the name (owner 16/12/2026: "to hơn chút và sau tên comp"), outside
                the name's hover peek so the two hovers don't fight; the same icon sits on the hero unit's portrait */}
            <div className="flex items-center gap-1.5 min-w-0">
              {generated ? (
                <h2 className="min-w-0 text-[14px] font-semibold text-[#F3F4F6] leading-snug line-clamp-2 break-words">{localized.name}</h2>
              ) : (
                <CompPeekTrigger comp={comp} name={localized.name} whenToPlay={localized.whenToPlay} units={sortedUnits} className="block min-w-0">
                  {/* One line, never wrapped (owner 23/12/2026: "ko được xuống dòng mà"): a name too long for the column ends
                      in "…", the tier arrow stays right after it */}
                  <h2 className="flex min-w-0 items-center text-[14px] font-semibold text-[#F3F4F6] leading-snug">
                    {/* The name opens the comp's page (owner 27/12/2026); the rest of the row still opens the drawer. A
                        bài dị has no page: its name opens the row like everything else */}
                    {offbeat ? (
                      <span className="min-w-0 truncate" title={localized.name}>{localized.name}</span>
                    ) : (
                      <EntityLink
                        kind="comp"
                        id={comp.id}
                        className="min-w-0 truncate underline-offset-4 decoration-[#F3F4F6]/40 hover:text-white hover:underline focus-visible:underline outline-none"
                      >
                        {localized.name}
                      </EntityLink>
                    )}
                    {comp.tierMove && (
                      <span className="shrink-0 flex items-center">
                        <TierMoveIcon move={comp.tierMove} />
                      </span>
                    )}
                  </h2>
                </CompPeekTrigger>
              )}
              {heroAug && <HeroAugmentChip hero={heroAug} share={heroAugmentShare(comp, heroAug.champId)} />}
            </div>
            {/* One line of trait crests (as many as fit); the rest collapse into "+N" (measured, never clipped).
                Two lines made every row ~40px taller than the big sites' 100px rows. */}
            {/* Big game crests in a honeycomb (6 + 5 shifted half a crest since 16/12; Định 08/12: "xếp giống ảnh tôi gửi");
                the tier texture gives the breakpoint, the tooltip the count, the rest goes into "+N". */}
            {/* sm+: the honeycomb (6 + 5). Phones: one line of as many crests as fit, then "+N" (owner 26/12/2026: "còn chỗ trống tộc hệ thì cứ show ra"; 14/12/2026: one comp filled
                the screen, then "sao mất hết … tộc hệ": the crests stay, on one line) */}
            <TraitHoneycomb
              className="mt-1.5 max-sm:hidden"
              items={activeSynergies.map((syn, i) => (
                <TraitMatchMark
                  key={syn.trait.apiName}
                  matched={matchedSet.has(syn.trait.apiName)}
                  order={i}
                  tick={!traitMarks?.has(syn.trait.apiName)}
                >
                  {crestOf(syn)}
                </TraitMatchMark>
              ))}
              // "+N": a plain list (icon · name · count) of the traits that did not fit
              renderHidden={(from) => (
                <span className="mt-1.5 grid gap-1">
                  {activeSynergies.slice(from).map((syn) => (
                    <span key={syn.trait.apiName} className="flex items-center gap-2 text-[12.5px] text-[#E5E7EB]">
                      {syn.trait.icon && <img src={syn.trait.icon} alt="" className="w-4 h-4 object-contain" />}
                      <span className="flex-1 truncate">{locName(syn.trait)}</span>
                      <span className="font-mono-num text-[#9CA3AF]">{syn.count}</span>
                    </span>
                  ))}
                </span>
              )}
            />
            <TraitHoneycomb
              // Bài dị: two buttons beside the name, so the crests start below them instead of under the heart
              className={`${like ? 'mt-3' : 'mt-1'} sm:hidden`}
              singleLine={phoneCrests}
              items={activeSynergies.map((syn, i) => (
                <TraitMatchMark
                  key={syn.trait.apiName}
                  matched={matchedSet.has(syn.trait.apiName)}
                  order={i}
                  tick={!traitMarks?.has(syn.trait.apiName)}
                >
                  {crestOf(syn)}
                </TraitMatchMark>
              ))}
              // "+N": a plain list (icon · name · count) of the traits that did not fit
              renderHidden={(from) => (
                <span className="mt-1.5 grid gap-1">
                  {activeSynergies.slice(from).map((syn) => (
                    <span key={syn.trait.apiName} className="flex items-center gap-2 text-[12.5px] text-[#E5E7EB]">
                      {syn.trait.icon && <img src={syn.trait.icon} alt="" className="w-4 h-4 object-contain" />}
                      <span className="flex-1 truncate">{locName(syn.trait)}</span>
                      <span className="font-mono-num text-[#9CA3AF]">{syn.count}</span>
                    </span>
                  ))}
                </span>
              )}
            />
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 mt-1.5 text-[11px] text-[#8B919C] min-w-0">
              {/* Playstyle + difficulty badges (solid fill, no outline); hover explains each */}
              {curated && <CuratedBadge />}
              <PlaystyleBadge playstyle={comp.playstyle} levelBoards={comp.levelBoards} />
              <DifficultyBadge difficulty={comp.difficulty} />
              <span
                className="inline-flex items-center gap-1 font-mono-num text-[#F5C451]"
                title={tx('Total board cost: {cost} gold', 'Tổng giá đội hình: {cost} vàng', { cost: compGoldCost })}
              >
                <TftGoldStackIcon className="w-3.5 h-3.5" />
                {compGoldCost}
              </span>
              {traitFit && <TraitFitChip fit={traitFit} />}
              {itemFit && <ItemFitChip fit={itemFit} />}
              {searchMatch && <SearchMatchChips match={searchMatch} row={found} />}
            </div>
          </div>
          {/* Phones: "copy game code" beside the name, always there (the other buttons wait for the open row;
              owner 14/12/2026: "sao mất hết copy") */}
          <div className="-mr-1 flex shrink-0 items-center gap-1 self-start sm:hidden" onClick={(e) => e.stopPropagation()}>
            {/* Bài dị: the heart, without its count (owner 27/12/2026: "mobile cần show tym, ko show số liệu vì khá ít") */}
            {like && <OffbeatLikeButton count={like.count} liked={like.liked} onToggle={like.onToggle} compact />}
            <CopyTeamCodeButton {...copyProps} variant="icon" />
          </div>
        </div>

        {/* Phones: the whole lineup on one line of 30px portraits (stars and items kept, names in the open row and
            the portrait's tooltip), flex units dimmed. Owner 14/12/2026: "tối ưu cho mobile … chỉ hiện đủ 1 comp";
            a row was ~360px tall with two lines of 46px named portraits, now ~165px (4 comps a screen). */}
        {/* Equal columns that shrink with the card (a 360px phone clipped the 9th portrait of a flex row) */}
        <div className="sm:hidden grid grid-flow-col [grid-auto-columns:minmax(0,1fr)] items-end gap-[2px] min-w-0">
          {(found?.extras ?? []).map(({ champId }) => (
            <ChampPortrait key={`m-x-${champId}`} champId={champId} size="xxs" shape="circle" highlight className="min-w-0 justify-self-stretch" />
          ))}
          {[...coreUnits, ...flexUnits].map((u, i) => (
            <ChampPortrait
              key={`m-${u.champId}-${u.row}-${u.col}`}
              champId={u.champId}
              stars={u.stars}
              items={u.items}
              luxElement={u.luxElement}
              size="xxs"
              shape="circle"
              starsFrom={3}
              heroAugment={heroBadge(u.champId)}
              highlight={lit(u.champId)}
              markedItems={wearerOf(u.champId)}
              className={`min-w-0 justify-self-stretch ${!lit(u.champId) && i >= coreUnits.length ? 'opacity-70' : ''}`}
            />
          ))}
        </div>
        {/* Lineup: Core | Flex (sm+; phones use the one-line list above). 12px of padding inside, given back by a negative
            margin (the units stay where they were, the track width is the same): a wearer's amber ring and glow (Emblem
            Lab) on the first or last unit were cut off by the scroll box's edge */}
        <div className={`max-sm:hidden flex items-end ${asideGroups.length > 0 ? 'sm:gap-2' : 'sm:gap-3'} sm:-mx-3 sm:px-3 sm:overflow-x-auto sm:overflow-y-hidden scroll-row min-w-0`}>
          {/* Searched units the drawn board lacks come first: a long lineup scrolls, and its end would hide them */}
          {asideGroups.map(([where, ids]) => (
            <div key={where} className="shrink-0">
              <div className="mb-0.5 text-[11px] text-[#E9C86F] whitespace-nowrap">{placeLabel(where)}</div>
              <div className="flex items-end gap-1 xl:gap-[3px]">
                {ids.map((id) => (
                  <ChampPortrait key={id} champId={id} size={portraitSize} shape="circle" showName highlight className="shrink-0" />
                ))}
              </div>
            </div>
          ))}
          {/* Labeled groups: "Core" / "Flex" (label only: the owner bans hairlines) */}
          <div className="shrink-0 max-sm:contents">
            {/* Labels cost a line on phones: there the flex units are told apart by their dimmed look */}
            <div className="mb-0.5 text-[11px] text-[#8B919C] max-sm:hidden">
              {tx('Core', 'Tướng chính')}
            </div>
          <div className="flex items-end gap-1 xl:gap-[3px] shrink-0 max-sm:contents">
            {coreUnits.map((u) => (
              <ChampPortrait
                key={`${u.champId}-${u.row}-${u.col}`}
                champId={u.champId}
                stars={u.stars}
                items={u.items}
                luxElement={u.luxElement}
                size={portraitSize}
                shape="circle"
                starsFrom={3}
                showName
                heroAugment={heroBadge(u.champId)}
                highlight={lit(u.champId)}
                markedItems={wearerOf(u.champId)}
                className="shrink-0"
              />
            ))}
          </div>
          </div>
          {flexUnits.length > 0 && (
            <div className="shrink-0 max-sm:contents">
            <div className="mb-0.5 text-[11px] text-[#8B919C] max-sm:hidden">
              {tx('Swappable', 'Có thể thay')}
            </div>
            <div className="flex items-end gap-1 xl:gap-[3px] shrink-0 max-sm:contents">
              {flexUnits.map((u) => (
                <ChampPortrait
                  key={`${u.champId}-${u.row}-${u.col}`}
                  champId={u.champId}
                  stars={u.stars}
                  items={u.items}
                  luxElement={u.luxElement}
                  size={portraitSize}
                  shape="circle"
                  starsFrom={3}
                  showName
                  highlight={lit(u.champId)}
                  markedItems={wearerOf(u.champId)}
                  className={`shrink-0 ${lit(u.champId) ? '' : 'opacity-80'}`}
                />
              ))}
            </div>
            </div>
          )}
        </div>

        {/* KPIs + actions (spans the row on lg, its own column on xl). The stats keep their natural
            width; on narrow phones the action buttons wrap to their own line instead of squeezing
            the numbers into each other. */}
        <div className="flex flex-wrap items-center justify-between xl:justify-end gap-x-4 gap-y-2 lg:col-span-2 xl:col-span-1">
          {/* Hidden, not removed, on xl when an owner-picked comp has no reliable sample: it still holds the third
              column's width so the lineup lines up with other rows. Below xl it collapses with the buttons. */}
          {/* Stats live in the row with their own labels (no table header); "—" until ranked games exist */}
          <div
            aria-hidden={showKpis ? undefined : true}
            className={`grid shrink-0 ${COMP_KPI_COLS} font-mono-num ${showKpis ? '' : 'invisible max-xl:hidden'}`}
            title={observed ? undefined : tx('Waiting for ranked games this set', 'Đang chờ trận rank mùa này')}
          >
            {[
              {
                k: tx('Avg', 'TB'),
                v: observed ? comp.avgPlace.toFixed(2) : '—',
                color: avgPlaceColor,
                bold: true,
                // Under the avg place it qualifies (owner 16/12/2026: "nên để dưới số trung bình và show hợp lý"),
                // only when the change beats placement noise (isRealPatchTrend)
                sub: observed && isRealPatchTrend(comp.patchTrend) ? <PatchTrendChip trend={comp.patchTrend} /> : null,
                hint: tx('Average placement', 'Hạng trung bình'),
                why: `${tx(
                  'Average finishing place with this comp, from 1 (first) to 8 (last). Lower is better; 4.5 is an average game.',
                  'Hạng trung bình khi kết thúc trận với đội này, từ 1 (nhất) tới 8 (bét). Càng thấp càng tốt; 4.5 là mức trung bình.'
                )}${
                  observed && isRealPatchTrend(comp.patchTrend)
                    ? ` ${tx('Patch {prev}: {a} → {cur}: {b}.', 'Bản {prev}: {a} → bản {cur}: {b}.', {
                        prev: comp.patchTrend.prevPatch,
                        a: comp.patchTrend.prevAvgPlace.toFixed(2),
                        cur: comp.patchTrend.patch,
                        b: comp.patchTrend.avgPlace.toFixed(2),
                      })}`
                    : ''
                }`,
              },
              {
                k: tx('Pick', 'TL chọn'),
                v: observed ? `${comp.pickRate.toFixed(1)}%` : '—',
                hint: tx('Pick rate', 'Tỉ lệ chọn'),
                why: tx(
                  'Share of players who play this comp. High means many players go for it, so its champions get contested.',
                  'Phần trăm người chơi chọn đội này. Càng cao càng nhiều người chơi, dễ bị tranh tướng.'
                ),
              },
              {
                k: tx('Win', 'Top 1'),
                v: observed ? `${comp.winRate.toFixed(1)}%` : '—',
                hint: tx('Win rate', 'Tỉ lệ về nhất'),
                why: tx('Share of games this comp finishes first.', 'Phần trăm số trận đội này về nhất.'),
              },
              {
                k: 'Top 4',
                v: observed ? `${comp.top4Rate.toFixed(1)}%` : '—',
                hint: tx('Top 4 rate', 'Tỉ lệ Top 4'),
                why: tx(
                  'Share of games this comp finishes in the top 4, the places that gain rank points.',
                  'Phần trăm số trận đội này lọt Top 4, tức là được cộng điểm rank.'
                ),
              },
            ].map((m) => (
              <div key={m.k} className="xl:text-right">
                {/* Hover (or tap) a number for what it means (owner 12/12/2026: "giải thích nó là gì") */}
                <HintTooltip label={m.hint} description={m.why}>
                  <span className="block cursor-help">
                    <span className="block text-[12px] max-sm:text-[11px] text-[#8B919C] font-sans whitespace-nowrap">{m.k}</span>
                    <span
                      className={`block leading-tight ${m.bold ? 'text-[19px] max-sm:text-[16px] font-bold' : 'text-[17px] max-sm:text-[15px] font-semibold text-[#E5E7EB]'}`}
                      style={m.color ? { color: m.color } : undefined}
                    >
                      {m.v}
                    </span>
                    {'sub' in m && m.sub && <span className="block leading-none mt-0.5">{m.sub}</span>}
                  </span>
                </HintTooltip>
              </div>
            ))}
          </div>

          {/* Phones: the buttons show once the row is open (a tap on the row opens it), not on every closed row */}
          <div className={`flex items-center justify-end gap-1 max-sm:gap-0.5 sm:max-xl:pointer-coarse:gap-3 ml-auto ${like ? '' : COMP_ACTIONS_W} ${expanded ? '' : 'max-sm:hidden'}`} onClick={(e) => e.stopPropagation()}>
            {/* Phones have the heart beside the name */}
            {like && (
              <span className="mr-1.5 max-sm:hidden">
                <OffbeatLikeButton count={like.count} liked={like.liked} onToggle={like.onToggle} />
              </span>
            )}
            {/* Copy the Team Planner code: paste it in game (Team Planner → paste) */}
            <HintTooltip
              label={tx('Copy game code', 'Chép mã game')}
              description={tx(
                'In TFT, open Team Planner and paste the code to load this comp.',
                'Mở game, vào Chuẩn Bị Đội Hình rồi bấm Dán Đội.'
              )}
            >
              <CopyTeamCodeButton {...copyProps} variant="icon" />
            </HintTooltip>
            {/* Phones: link and pin are hidden so the stats and buttons share one line (the open row has "Chép link") */}
            {/* A generated comp has no page to link to and no drawer to open */}
            {!generated && (
            <span className="max-sm:hidden contents">
            <HintTooltip
              label={isShareCopied ? tx('Link copied', 'Đã chép link') : tx('Copy link', 'Chép link')}
              description={tx('A link straight to this comp, to share with friends.', 'Link mở thẳng đội hình này, để gửi cho bạn bè.')}
            >
              <button
                type="button"
                onClick={() => onShareLink(comp)}
                aria-label={tx('Copy link', 'Chép link')}
                className={`${squareBtn} ${isShareCopied ? 'text-[#10B981]' : squareIdle}`}
              >
                {isShareCopied ? <CheckIcon className="w-4 h-4" /> : <LinkIcon className="w-4 h-4" />}
              </button>
            </HintTooltip>
            {!offbeat && onTogglePin && (
            <HintTooltip
              label={isPinned ? tx('Unpin', 'Bỏ ghim') : tx('Pin to top', 'Ghim lên đầu')}
              description={tx('Pinned comps stay at the top of the list.', 'Đội hình đã ghim luôn nằm đầu danh sách.')}
            >
              <button
                type="button"
                aria-pressed={isPinned}
                onClick={() => onTogglePin(comp.id)}
                aria-label={isPinned ? tx('Unpin', 'Bỏ ghim') : tx('Pin to top', 'Ghim lên đầu')}
                className={`${squareBtn} ${isPinned ? 'bg-[#F5A623]/[0.14] text-[#F5A623] hover:bg-[#F5A623]/[0.22]' : squareIdle}`}
              >
                <PinIcon className={`w-[18px] h-[18px] ${isPinned ? 'pin-drop' : ''}`} filled={isPinned} />
              </button>
            </HintTooltip>
            )}
            </span>
            )}
            {!generated && (
            <button
              type="button"
              onClick={() => onToggle(comp.id)}
              aria-label={isOpen ? t('comps.action.collapse') : t('comps.action.expand')}
              aria-expanded={isOpen}
              aria-controls={`comp-body-${comp.id}`}
              className={`${squareBtn} ${squareIdle}`}
            >
              <ChevronIcon
                direction="down"
                className={`w-3.5 h-3.5 transition-transform duration-200 ease-out ${isOpen ? 'rotate-180' : ''}`}
              />
            </button>
            )}
          </div>
        </div>
        {/* Bài dị: one description line across the row, under the lineup */}
        {offbeat && <OffbeatNote comp={comp} className="col-span-full" />}
        {/* Emblem Lab: who wears the picked emblems, under the lineup (its buttons must not toggle the row) */}
        {note && (
          <div className="col-span-full min-w-0 cursor-default" onClick={(e) => e.stopPropagation()}>
            {note}
          </div>
        )}
      </div>

      {/* Multi-Tab Expanded Tactical Drawer (Smooth 60fps Framer Motion) */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            // Height eases open (the row clips it), the content fades in a beat behind; collapse is a bit quicker
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0, transition: { duration: 0.18, ease: [0.4, 0, 0.2, 1] } }}
            transition={{
              height: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
              opacity: { duration: 0.2, delay: 0.04, ease: 'easeOut' },
            }}
            id={`comp-body-${comp.id}`}
            className="relative overflow-hidden"
          >
            <CompDetailTabs
              comp={comp}
              lang={lang}
              localized={localized}
              ready={expanded}
              isShareCopied={isShareCopied}
              onShareLink={onShareLink}
              onOpenInBuilder={onOpenInBuilder}
              openAt={found?.openAt}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  );
};

export const CompLedgerRow = React.memo(CompLedgerRowComponent);

/**
 * "2/3": how many picked traits this comp plays (their crests are ticked on the row itself); "· Ấn" when
 * its build already uses one of their emblems. The chip springs in, the count rolls when it changes,
 * and a full match (every picked trait) gets one brass sheen across the chip.
 */
/**
 * "Rất hợp / Hợp / Tạm" for the held items, with the items this comp uses. A picked component shows what the
 * comp builds from it ("Chảo → Ấn Đồ Tể"): a bare Frying Pan beside Jhin said nothing (owner 11/12/2026).
 * Vietnamese only: "Cốt lõi" reads like Lõi (augments) to VN players, so the English keys stay as they were.
 */
const ITEM_FIT_LABEL: Record<CompItemFit['level'], () => string> = {
  core: () => tx('Core', 'Rất hợp'),
  good: () => tx('Good', 'Hợp'),
  ok: () => tx('Okay', 'Tạm'),
};
const ItemIcon: React.FC<{ src: string }> = ({ src }) => (
  <img src={src} alt="" width={16} height={16} className="w-4 h-4 rounded-[3px] object-cover" />
);
/** Small round face of the unit wearing an item, beside that item's icon on the chip. */
const WearerFace: React.FC<{ champId: string }> = ({ champId }) => {
  const champ = champById.get(champId);
  if (!champ) return null;
  return <img src={champ.squareIcon} alt="" width={16} height={16} className="w-4 h-4 rounded-full object-cover ring-1 ring-black/40" />;
};

const ItemFitChip: React.FC<{ fit: CompItemFit }> = ({ fit }) => {
  const { locName } = useLanguage();
  const groups = fit.hits
    .map((id) => ({
      item: itemById.get(id),
      made: (fit.builds[id] ?? []).map((b) => itemById.get(b)).filter((i): i is NonNullable<typeof i> => Boolean(i)),
    }))
    .filter((g): g is { item: NonNullable<typeof g.item>; made: typeof g.made } => Boolean(g.item))
    .slice(0, 2);
  // The item that ends up on a unit: what the component builds, or the picked full item itself
  const worn = (g: (typeof groups)[number]) => (g.made.length ? g.made : [g.item]);
  const wearer = (itemId: string) => fit.wearers[itemId]?.[0];
  const champName = (champId: string) => {
    const c = champById.get(champId);
    return c ? locName(c) : '';
  };
  // "Chảo Vàng → Ấn Đồ Tể (Lucian), Ấn Hitmaker (Smeech)" for the tooltip
  const withWearers = (items: Array<(typeof groups)[number]['item']>) =>
    items
      .map((m) => {
        const names = (fit.wearers[m.apiName] ?? []).map(champName).filter(Boolean);
        return names.length ? `${locName(m)} (${names.join(', ')})` : locName(m);
      })
      .join(', ');
  const list = groups.map((g) => (g.made.length ? `${locName(g.item)} → ${withWearers(g.made)}` : withWearers([g.item]))).join(' · ');
  // A single worn item: the wearer's name fits on the chip; otherwise faces only (tooltip has the names)
  const pairs = groups.flatMap(worn);
  const single = pairs.length === 1 ? pairs[0] : null;
  const singleWearer = single ? wearer(single.apiName) : undefined;
  return (
    <motion.span
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 460, damping: 28 }}
      className={`h-6 pl-2 pr-1 rounded-[4px] inline-flex items-center gap-1.5 font-semibold whitespace-nowrap text-[12px] ${
        fit.level === 'core' ? 'bg-[#D4A853]/[0.18] text-[#E9C86F]' : fit.level === 'good' ? 'bg-[#10B981]/[0.14] text-[#6EE7B7]' : 'bg-white/[0.06] text-[#C9CDD4]'
      }`}
      title={tx('Uses {list}', 'Dùng {list}', { list })}
    >
      {ITEM_FIT_LABEL[fit.level]()}
      {groups.map((g) => (
        <span key={g.item.apiName} className="inline-flex items-center gap-0.5">
          <ItemIcon src={g.item.icon} />
          {g.made.length > 0 && <span aria-hidden className="text-[11px] opacity-70">→</span>}
          {g.made.map((m) => (
            <ItemIcon key={m.apiName} src={m.icon} />
          ))}
          {!single &&
            worn(g).map((m) => {
              const who = wearer(m.apiName);
              return who ? <WearerFace key={`w-${m.apiName}`} champId={who} /> : null;
            })}
        </span>
      ))}
      {single && singleWearer && (
        <span className="inline-flex items-center gap-1 pr-1 font-medium">
          <WearerFace champId={singleWearer} />
          {champName(singleWearer)}
        </span>
      )}
      {/* Snapshot built before holders were counted: the built item's name, as before */}
      {single && !singleWearer && groups[0].made.length === 1 && <span className="pr-1 font-medium">{locName(single)}</span>}
    </motion.span>
  );
};

const TraitFitChip: React.FC<{ fit: CompTraitFit }> = ({ fit }) => {
  const { locName } = useLanguage();
  const names = fit.hits.map((id) => traitById.get(id)).filter((t): t is NonNullable<typeof t> => Boolean(t));
  const full = fit.hits.length === fit.total;
  return (
    <motion.span
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 460, damping: 28 }}
      className={`relative overflow-hidden h-6 px-2 rounded-[4px] inline-flex items-center gap-1 font-semibold whitespace-nowrap transition-colors duration-300 ${
        full ? 'bg-[#D4A853]/[0.18] text-[#E9C86F]' : 'bg-white/[0.06] text-[#C9CDD4]'
      }`}
      title={tx('Plays {list}', 'Chơi {list}', { list: names.map((t) => locName(t)).join(', ') })}
    >
      <span className="relative inline-flex overflow-hidden">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={`${fit.hits.length}/${fit.total}`}
            className="font-mono-num text-[12px]"
            initial={{ y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1, transition: { duration: 0.22, ease: [0.23, 1, 0.32, 1] } }}
            exit={{ y: -10, opacity: 0, transition: { duration: 0.14 } }}
          >
            {fit.hits.length}/{fit.total}
          </motion.span>
        </AnimatePresence>
      </span>
      {fit.emblemHits.length > 0 && <span className="text-[12px]">· {tx('Emblem', 'Ấn')}</span>}
      {full && (
        // One sweep per full match (keyed by the pick count, so a new full match sweeps again)
        <motion.span
          key={`sheen-${fit.total}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-[#F3D88E]/45 to-transparent"
          initial={{ x: '-120%' }}
          animate={{ x: '260%' }}
          transition={{ duration: 0.85, delay: 0.25, ease: [0.4, 0, 0.2, 1] }}
        />
      )}
    </motion.span>
  );
};


/**
 * Placeholder for the meta pulse strip while the first live stats load. Mirrors a real card line for line
 * (12px label row, 36px portrait beside a 13px name and a 20px badge row) so the swap moves nothing below.
 * A zero-width space in each text row gives it the real line height around the bar.
 */
/** Comp rows while the first live list loads: the height of real collapsed rows, no text for a crawler to index. */
const CompListSkeleton: React.FC = () => (
  <div className="flex flex-col gap-1">
    <LoadingStatus label={tx('Loading comps', 'Đang tải đội hình')} />
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <div key={i} aria-hidden="true" className="flex items-center gap-3 rounded-[8px] border border-[#1F232B] py-2 pr-3 pl-11 sm:pl-12 h-[100px]">
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-3.5 w-1/3 rounded-full" />
          <div className="flex gap-1.5">
            {[0, 1, 2, 3].map((j) => (
              <Skeleton key={j} className="w-7 h-7 rounded-[6px]" />
            ))}
          </div>
        </div>
        <div className="hidden sm:flex gap-1.5">
          {[0, 1, 2, 3, 4, 5, 6].map((j) => (
            <Skeleton key={j} className="w-10 h-10 rounded-[6px]" />
          ))}
        </div>
      </div>
    ))}
  </div>
);

/** Standout strip: a swipe row on phones (snap per card, no scrollbar), a grid from sm (columns follow the card count) */
const PULSE_STRIP_CLASS =
  'max-sm:flex max-sm:gap-2 max-sm:overflow-x-auto max-sm:snap-x max-sm:snap-mandatory max-sm:-mx-3 max-sm:px-3 max-sm:scroll-px-3 max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden sm:grid';
/** A phone card: 78% of the row so the next one peeks, its own tile since the cards no longer stack */
const PULSE_CARD_MOBILE = 'max-sm:w-[78%] max-sm:shrink-0 max-sm:snap-start max-sm:rounded-lg max-sm:bg-[#171A21]';

const MetaPulseSkeleton: React.FC = () => (
  <div className="pb-1.5">
    <LoadingStatus label={tx('Loading standout comps', 'Đang tải đội hình nổi bật')} />
    <div aria-hidden="true" className={`${PULSE_STRIP_CLASS} sm:grid-cols-2 xl:grid-cols-4`}>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className={`${PULSE_CARD_MOBILE} px-3 py-2`}>
          <div className="flex items-center justify-between gap-2 mb-1 text-[12px] font-semibold">
            <span className="flex items-center">&#8203;<Skeleton className="h-3 w-28 rounded-full" /></span>
            <Skeleton className="h-3 w-10 rounded-full" />
          </div>
          <div className="flex items-center gap-2.5 min-w-0">
            <Skeleton className="w-9 h-9 shrink-0 rounded-[6px]" />
            <div className="min-w-0 flex-1 leading-tight">
              <div className="flex items-center text-[13px] font-semibold">&#8203;<Skeleton className="h-3 w-3/4 rounded-full" /></div>
              <div className="mt-1 flex items-center gap-1.5">
                <Skeleton className="h-5 w-14 rounded-[5px]" />
                <Skeleton className="h-3 w-12 rounded-full" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  </div>
);
