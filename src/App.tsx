import { supportsEmblemLab } from './data/set19-verified-rules';
import { filterForRankSet, parseRankSet, rankSetOfFilter, rankSetParam } from './lib/rank-set';
import { Suspense, lazy, startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CommandPalette } from './components/CommandPalette';
import { AssistantDock } from './components/assistant/AssistantDock';
import {
  Navbar,
  RANK_FILTER_OPTIONS,
  REGION_OPTIONS,
  type PageTab,
  type RankFilter,
} from './components/Navbar';
import { MetaCompsPage } from './components/comps/MetaCompsPage';
import {
  OPEN_DETAIL_EVENT,
  OPEN_PLAYER_EVENT,
  type PlayerProfileRef,
  type DetailEntityKind,
  type DetailRoute,
} from './components/details/detailTypes';
import { SMEECH_ID } from './lib/smeech/smeech-id';
import { META_COMPS } from './data/metaComps';
import { tx } from './lib/i18n/tx';
import { useLanguage } from './lib/i18n/LanguageContext';
import { PageSkeleton } from './components/common/page-skeletons';
import { DelayedReveal, LoadingStatus } from './components/primitives/loading-states';
import { readVisitorCountry } from './lib/geo/visitor-geo';
import { defaultRegionForVisitor } from './lib/geo/ip-locale-redirect';
import { DEFAULT_URL_REGION, regionFromUrlParam, regionToUrlParam, toServerRegion, type BoardUnit, type RegionCode, type StatsRegion } from './types/tft';
import { decodeBoardState } from './utils/boardCodec';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ScrollToTopButton } from './components/common/ScrollToTopButton';
import { FloatingReportButton } from './components/common/FloatingReportButton';
import { NotFoundPage } from './components/common/not-found-page';
import { afterDataSettled, fetchMetaComps } from './utils/apiClient';
import { SetBackdrop } from './components/common/SetBackdrop';
import { applyClientSeoLazy } from './lib/seo/apply-client-seo-lazy';
import { prepareAnnouncer } from './lib/ui/announce';
import { readRollAcademyPreset, ROLL_ACADEMY_PARAMS } from './lib/seo/roll-academy-link';
import { EMBLEM_PLANNER_PARAMS } from './lib/emblem-lab/url-params';
import { RollAcademyPhoneGate } from './components/roll-academy/RollAcademyPhoneGate';
import { LOCALES, type SiteLang } from './lib/seo/site-config';
import {
  ENTITY_HUBS,
  buildSitePath,
  parseSitePath,
  type EntityHub,
  type PlayerRef,
  type SiteRoute,
} from './lib/seo/site-routes';
import { ACTIVE_SET_NUMBER, LIVE_SET_NUMBER, isPbeActive } from './data/set-registry';
import { FaqPage } from './components/seo/HomeFaq';
import { ContactPage } from './components/legal/ContactPage';
import { LegalPage } from './components/legal/LegalPage';
import { LatestArticlesStrip } from './components/articles/LatestArticlesStrip';
import { keepShopAccLastSeen, recordShopAccVisit } from './components/support/shop-acc-banner';
import type { ToolGuideKey } from './lib/seo/tool-page-guides';
import { SiteFooter } from './components/seo/SiteFooter';
import { preloadQuietly } from './lib/chunk-reload';
import type { DbSubTab } from './components/database/DatabasePage';

function isEntityHub(tab: string | null | undefined): tab is EntityHub {
  return Boolean(tab && (ENTITY_HUBS as readonly string[]).includes(tab));
}

const loadStatsExplorerPage = () => import('./components/explorer/StatsExplorerPage');
const loadTeamBuilderPage = () => import('./components/builder/TeamBuilderPage');
const loadPlayerLookupPage = () => import('./components/players/PlayerLookupPage');
const loadDatabasePage = () => import('./components/database/DatabasePage');
const loadRankToolsPage = () => import('./components/tools/RankToolsPage');
const loadRollAcademyPage = () => import('./components/roll-academy/RollAcademyPage');
const loadEmblemLabPage = () => import('./components/emblem-lab/EmblemLabPage');
const loadEntityDetailRouter = () => import('./components/details/EntityDetailRouter');
const loadNewsListPage = () => import('./components/articles/NewsListPage');
const loadArticleDetailPage = () => import('./components/articles/ArticleDetailPage');
const ToolPageGuide = lazy(() => import('./components/seo/ToolPageGuide'));
const loadSet19Page = () => import('./components/set19/Set19Page');
const preloadNewsPages = () => {
  preloadQuietly(loadNewsListPage);
  preloadQuietly(loadArticleDetailPage);
};

const StatsExplorerPage = lazy(() =>
  loadStatsExplorerPage().then((m) => ({ default: m.StatsExplorerPage }))
);
const TeamBuilderPage = lazy(() =>
  loadTeamBuilderPage().then((m) => ({ default: m.TeamBuilderPage }))
);
const PlayerLookupPage = lazy(() =>
  loadPlayerLookupPage().then((m) => ({ default: m.PlayerLookupPage }))
);
const DatabasePage = lazy(() =>
  loadDatabasePage().then((m) => ({ default: m.DatabasePage }))
);
const RankToolsPage = lazy(() =>
  loadRankToolsPage().then((m) => ({ default: m.RankToolsPage }))
);
const RollAcademyPage = lazy(() =>
  loadRollAcademyPage().then((m) => ({ default: m.RollAcademyPage }))
);
const EmblemLabPage = lazy(loadEmblemLabPage);
const EntityDetailRouter = lazy(() =>
  loadEntityDetailRouter().then((m) => ({ default: m.EntityDetailRouter }))
);
const NewsListPage = lazy(loadNewsListPage);
const ArticleDetailPage = lazy(loadArticleDetailPage);
const Set19Page = lazy(loadSet19Page);
// Launch-week strip above the tier list: its own chunk (and CSS), with a same-height placeholder

function preloadPageChunk(tab: PageTab): void {
  switch (tab) {
    case 'explorer':
      preloadQuietly(loadStatsExplorerPage);
      break;
    case 'builder':
      preloadQuietly(loadTeamBuilderPage);
      break;
    case 'players':
      preloadQuietly(loadPlayerLookupPage);
      break;
    case 'database':
      preloadQuietly(loadDatabasePage);
      break;
    case 'tools':
      preloadQuietly(loadRankToolsPage);
      break;
    case 'rollAcademy':
      preloadQuietly(loadRollAcademyPage);
      break;
    case 'emblemLab':
      preloadQuietly(loadEmblemLabPage);
      break;
    default:
      break;
  }
}

const VALID_TABS: readonly PageTab[] = [
  'comps',
  'explorer',
  'builder',
  'players',
  'database',
  'tools',
  'rollAcademy',
  'emblemLab',
];

const VALID_DETAIL_KINDS: readonly DetailEntityKind[] = [
  'comp',
  'unit',
  'item',
  'trait',
  'augment',
];

function isValidPageTab(val: string | null): val is PageTab {
  return val !== null && (VALID_TABS as readonly string[]).includes(val);
}

function isValidDetailKind(val: string | null): val is DetailEntityKind {
  return val !== null && (VALID_DETAIL_KINDS as readonly string[]).includes(val);
}

const REGION_STORAGE_KEY = 'metatft_region';

/**
 * No ?region= in the link: the server the visitor last picked, else their own server by IP country
 * (VN2 when unknown). Only the picker saves a choice, so opening a KR profile doesn't stick.
 */
function regionForVisitor(): StatsRegion {
  try {
    const saved = window.localStorage.getItem(REGION_STORAGE_KEY);
    if (isValidRegion(saved)) return saved.toUpperCase() as StatsRegion;
  } catch {
    // storage blocked: fall back to the IP guess
  }
  // Unknown visitor (no cookie, bots): the site's home server, which is also the link without ?region=.
  // A Vietnamese reader abroad keeps VN2 (ip-locale-redirect.ts, audit P2-31)
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language || ''];
  return defaultRegionForVisitor(readVisitorCountry(), languages, navigator.userAgent);
}

function saveRegionChoice(region: StatsRegion): void {
  try {
    window.localStorage.setItem(REGION_STORAGE_KEY, region);
  } catch {
    // ignore storage errors
  }
}

function isValidRegion(val: string | null): val is StatsRegion {
  if (!val) return false;
  return (REGION_OPTIONS as readonly string[]).includes(val.toUpperCase());
}

function isValidRankFilter(val: string | null): val is RankFilter {
  if (!val) return false;
  return (RANK_FILTER_OPTIONS as readonly string[]).includes(val.toUpperCase());
}

/** Rank filter of a URL: `?ranks=4,7` (a free pick, src/lib/rank-set.ts) first, then `?tier=` / `?rank=` */
function rankFilterFromParams(params: URLSearchParams): RankFilter | null {
  const set = parseRankSet(params.get('ranks'));
  if (set) return filterForRankSet(set) as RankFilter;
  const raw = params.get('tier') || params.get('rank');
  return isValidRankFilter(raw) ? (raw.toUpperCase() as RankFilter) : null;
}

function readDetailRouteFromParams(params: URLSearchParams): DetailRoute | null {
  const kind = params.get('detail');
  const id = params.get('id')?.trim() ?? '';
  if (isValidDetailKind(kind) && id) {
    return { kind, id };
  }
  return null;
}

function isRootPath(pathname: string): boolean {
  return pathname === '/' || pathname === '/en' || pathname === '/en/';
}

/**
 * Resolves tab + detail from the URL: pretty paths first (/champions/ahri), then legacy query
 * params (?tab=explorer, ?detail=unit&id=...) so old shared links keep working.
 */
function readRouteFromLocation(): { tab: PageTab; detail: DetailRoute | null } {
  const params = new URLSearchParams(window.location.search);
  const siteRoute: SiteRoute | null = parseSitePath(window.location.pathname);
  const detail = siteRoute?.detail ?? readDetailRouteFromParams(params);
  const tabParam = params.get('tab');
  if (siteRoute && !isRootPath(window.location.pathname)) {
    return { tab: siteRoute.tab, detail };
  }
  return { tab: isValidPageTab(tabParam) ? tabParam : 'comps', detail };
}

interface AppUrlState {
  lang: SiteLang;
  tab: PageTab;
  detail: DetailRoute | null;
  region: StatsRegion;
  rankFilter: RankFilter;
  /** Open player profile on the players tab → /players/{region}/{name-tag} */
  player: PlayerRef | null;
  /** Database sub-tab with its own URL (/champions, /items, /traits, /augments) */
  hub: EntityHub | null;
  /** /legal page open (shown instead of the tab content) */
  legal: boolean;
  /** /faq page open (shown instead of the tab content) */
  faq: boolean;
  /** /lien-he contact page open (shown instead of the tab content) */
  contact: boolean;
  /** /leaderboards: the players tab in ladder view */
  leaderboard: boolean;
  /** /news (slug null) or /news/{slug} open (shown instead of the tab content) */
  news: { slug: string | null } | null;
  /** /set-19 launch landing open (shown instead of the tab content) */
  set19: boolean;
  /** /bai-di: the comps tab showing only the offbeat comps (Định 09/12/2026: "bài dị nên để 1 page khác") */
  offbeat: boolean;
}

/** Query params owned by the stats explorer (see StatsExplorerPage) */
const EXPLORER_PARAMS = ['type', 'unit', 'trait', 'item'] as const;

/** Builds the canonical-style URL (path + remaining filters) for the given app state. */
function composeAppUrl(state: AppUrlState, dropParams: readonly string[] = []): string {
  const url = new URL(window.location.href);
  const player = state.tab === 'players' && !state.detail ? state.player : null;
  const { pathname, fallbackDetail } = buildSitePath({
    lang: state.lang,
    tab: state.tab,
    detail: state.detail,
    player,
    hub: state.tab === 'database' ? state.hub : null,
    leaderboard: state.tab === 'players' && !player && !state.detail && state.leaderboard,
    legal: state.legal && !state.detail,
    faq: state.faq && !state.detail,
    contact: state.contact && !state.detail,
    news: state.detail ? null : state.news,
    set19: state.set19 && !state.detail,
    offbeat: state.offbeat && state.tab === 'comps' && !state.detail,
    // The PBE set is shown (via /pbe or ?set=); its tier list lives at /pbe
    pbe: isPbeActive(),
  });
  // The tier list and /bai-di each keep their own open comp: ?comp= does not travel from one to the other
  if (Boolean(parseSitePath(url.pathname)?.offbeat) !== state.offbeat) url.searchParams.delete('comp');
  url.pathname = pathname;
  url.searchParams.delete('tab');
  url.searchParams.delete('lang');
  if (fallbackDetail && state.detail) {
    url.searchParams.set('detail', state.detail.kind);
    url.searchParams.set('id', state.detail.id);
  } else {
    url.searchParams.delete('detail');
    url.searchParams.delete('id');
  }
  // A profile URL already carries its region in the path; VN2 (default) stays out, all servers = `all`
  const regionParam = player ? null : regionToUrlParam(state.region);
  if (regionParam) url.searchParams.set('region', regionParam);
  else url.searchParams.delete('region');
  const pickedRanks = rankSetOfFilter(state.rankFilter);
  if (pickedRanks) {
    url.searchParams.set('ranks', rankSetParam(pickedRanks));
    url.searchParams.delete('tier');
  } else {
    url.searchParams.delete('ranks');
    if (state.rankFilter !== 'AUTO') url.searchParams.set('tier', state.rankFilter);
    else url.searchParams.delete('tier');
  }
  if (state.tab !== 'builder') {
    url.searchParams.delete('build');
    url.searchParams.delete('title');
  }
  // ?comp= opens a comp in the list; on a comp page the path already names it (the link was the id twice)
  if (state.tab !== 'comps' || state.detail) url.searchParams.delete('comp');
  if (state.tab !== 'rollAcademy' || state.detail) {
    for (const key of ROLL_ACADEMY_PARAMS) url.searchParams.delete(key);
  }
  const emblemLabShown = state.tab === 'emblemLab' && !state.detail && !state.legal && !state.faq && !state.contact && !state.news && !state.set19;
  if (!emblemLabShown) for (const key of EMBLEM_PLANNER_PARAMS) url.searchParams.delete(key);
  // The explorer's filters (?type=&unit=&trait=&item=) ride the URL only while the explorer itself is shown
  const explorerShown = state.tab === 'explorer' && !state.detail && !state.legal && !state.faq && !state.contact && !state.news && !state.set19;
  if (!explorerShown) for (const key of EXPLORER_PARAMS) url.searchParams.delete(key);
  // A non-live set (PBE or archive) rides along on ?set= so a reload keeps it; the PBE tier list
  // is the exception, its set is implied by the /pbe path
  const pbeHub = isPbeActive() && state.tab === 'comps' && !state.detail;
  if (ACTIVE_SET_NUMBER !== LIVE_SET_NUMBER && !pbeHub) url.searchParams.set('set', String(ACTIVE_SET_NUMBER));
  else url.searchParams.delete('set');
  for (const key of dropParams) url.searchParams.delete(key);
  return `${url.pathname}${url.search}${url.hash}`;
}

function currentRelativeUrl(): string {
  return `${window.location.pathname}${window.location.search}${window.location.hash}`;
}

interface InitialRouteState {
  tab: PageTab;
  region: StatsRegion;
  rankFilter: RankFilter;
  units: BoardUnit[];
  title: string;
  detailRoute: DetailRoute | null;
}

function readInitialRoute(): InitialRouteState {
  if (typeof window === 'undefined') {
    return {
      tab: 'comps',
      region: 'GLOBAL',
      rankFilter: 'AUTO',
      units: META_COMPS[0]?.units ?? [],
      title: META_COMPS[0]?.name ?? '',
      detailRoute: null,
    };
  }

  const params = new URLSearchParams(window.location.search);
  const region: StatsRegion = regionFromUrlParam(params.get('region')) ?? regionForVisitor();

  const rankFilter: RankFilter = rankFilterFromParams(params) ?? 'AUTO';

  const { tab: locationTab, detail: detailRoute } = readRouteFromLocation();

  const buildCode = params.get('build');
  if (buildCode) {
    const decoded = decodeBoardState(buildCode);
    if (decoded.length > 0) {
      const sharedTitle = params.get('title')?.trim() || tx('Shared comp', 'Đội hình chia sẻ');
      return {
        tab: 'builder',
        region,
        rankFilter,
        units: decoded,
        title: sharedTitle,
        detailRoute,
      };
    }
  }

  const compParam = params.get('comp');
  if (compParam) {
    return {
      tab: 'comps',
      region,
      rankFilter,
      units: META_COMPS[0]?.units ?? [],
      title: META_COMPS[0]?.name ?? '',
      detailRoute,
    };
  }

  return {
    tab: locationTab,
    region,
    rankFilter,
    units: META_COMPS[0]?.units ?? [],
    title: META_COMPS[0]?.name ?? '',
    detailRoute,
  };
}

/** Lazy tab chunk still loading: a page-shaped skeleton, revealed after 300ms so fast switches show nothing. */
function TacticalTabFallback() {
  return (
    <div aria-busy="true" className="min-h-svh">
      <DelayedReveal>
        <PageSkeleton />
      </DelayedReveal>
      <LoadingStatus label={tx('Loading page', 'Đang tải trang')} />
    </div>
  );
}

export function App() {
  const { lang, locale } = useLanguage();
  // Counts a return to the site for the shop-acc footer card (returning visitors only), whatever page opens first
  useEffect(() => {
    recordShopAccVisit();
    return keepShopAccLastSeen();
  }, []);
  const [initialRoute] = useState<InitialRouteState>(() => readInitialRoute());
  const [activeTab, setActiveTab] = useState<PageTab>(initialRoute.tab);
  const [region, setRegion] = useState<StatsRegion>(() => {
    const fromProfile = parseSitePath(window.location.pathname)?.player?.region ?? null;
    return isValidRegion(fromProfile) ? (fromProfile as StatsRegion) : initialRoute.region;
  });
  // The region picker: remembered for the next visit without a ?region= link
  const chooseRegion = useCallback((next: StatsRegion) => {
    saveRegionChoice(next);
    setRegion(next);
  }, []);
  const [rankFilter, setRankFilter] = useState<RankFilter>(initialRoute.rankFilter);
  const [builderUnits, setBuilderUnits] = useState<BoardUnit[]>(initialRoute.units);
  const [builderTitle, setBuilderTitle] = useState<string>(initialRoute.title);
  const [detailRoute, setDetailRoute] = useState<DetailRoute | null>(initialRoute.detailRoute);
  // Smeech's page has its own entry in the Công Cụ menu: that entry is the lit one, whatever tab it was opened from
  const smeechOpen = detailRoute?.kind === 'unit' && detailRoute.id === SMEECH_ID;
  // /players/{region}/{name-tag} opens that profile directly
  // /items, /champions, … open the database page on that sub-tab
  // /legal (and /privacy, /terms) open the legal page over the current tab
  const [legalOpen, setLegalOpen] = useState<boolean>(
    () => Boolean(parseSitePath(window.location.pathname)?.legal)
  );
  const [faqOpen, setFaqOpen] = useState<boolean>(
    () => Boolean(parseSitePath(window.location.pathname)?.faq)
  );
  const [contactOpen, setContactOpen] = useState<boolean>(
    () => Boolean(parseSitePath(window.location.pathname)?.contact)
  );
  const [newsRoute, setNewsRoute] = useState<{ slug: string | null } | null>(
    () => parseSitePath(window.location.pathname)?.news ?? null
  );
  const [set19Open, setSet19Open] = useState<boolean>(
    () => Boolean(parseSitePath(window.location.pathname)?.set19)
  );
  const [offbeatOpen, setOffbeatOpen] = useState<boolean>(
    () => Boolean(parseSitePath(window.location.pathname)?.offbeat)
  );
  const [leaderboardOpen, setLeaderboardOpen] = useState<boolean>(
    () => Boolean(parseSitePath(window.location.pathname)?.leaderboard)
  );
  const [dbHub, setDbHub] = useState<EntityHub | null>(
    () => parseSitePath(window.location.pathname)?.hub ?? null
  );
  const [activePlayer, setActivePlayer] = useState<PlayerRef | null>(
    () => parseSitePath(window.location.pathname)?.player ?? null
  );
  const [playerSearchQuery, setPlayerSearchQuery] = useState<string>(() => activePlayer?.riotId ?? '');
  const [cmdOpen, setCmdOpen] = useState(false);
  // The server answered this URL with 404 (see renderSeoHead): show the 404 view and keep the
  // URL as typed until the visitor navigates somewhere real
  const notFoundPathRef = useRef<string | null>(
    typeof document !== 'undefined' && document.querySelector('meta[name="mt-status"][content="404"]') !== null
      ? window.location.pathname
      : null
  );
  const [notFound, setNotFound] = useState(notFoundPathRef.current !== null);
  // Path whose <head> is current (the server rendered the landing one)
  const seoPathRef = useRef(typeof window !== 'undefined' ? window.location.pathname : '');
  // Launch-week teaser above the tier list: live set, VI/EN, gone after 2026-12-09

  // Latest URL-relevant state for stable callbacks (avoids re-creating every navigation handler)
  const urlStateRef = useRef<AppUrlState>({
    lang: locale,
    tab: activeTab,
    detail: detailRoute,
    region,
    rankFilter,
    player: activePlayer,
    hub: dbHub,
    leaderboard: leaderboardOpen,
    legal: legalOpen,
    faq: faqOpen,
    contact: contactOpen,
    news: newsRoute,
    set19: set19Open,
    offbeat: offbeatOpen,
  });
  urlStateRef.current = {
    lang: locale,
    tab: activeTab,
    detail: detailRoute,
    region,
    rankFilter,
    player: activePlayer,
    hub: dbHub,
    leaderboard: leaderboardOpen,
    legal: legalOpen,
    faq: faqOpen,
    contact: contactOpen,
    news: newsRoute,
    set19: set19Open,
    offbeat: offbeatOpen,
  };

  // Page switches render as a transition: React builds the next page in slices, so the tap paints at once instead of
  // after the whole page (INP p75 23/12/2026: bottom tabs 1.9 s, nav links 0.86 s; one 1.2 s task into /bai-di at 4×
  // CPU). The outgoing page dims meanwhile (index.css). `navCommit` changes every time, so the dim always clears.
  const [navCommit, setNavCommit] = useState(0);
  const navigateInTransition = useCallback((update: () => void) => {
    document.documentElement.dataset.navPending = '';
    // The new page's title is read out by screen readers once it is set (apply-client-seo.ts)
    prepareAnnouncer();
    startTransition(() => {
      update();
      setNavCommit((n) => n + 1);
    });
  }, []);
  // The new page starts at its top, in the frame it appears. Scrolling on the tap moved the OLD page first (and
  // smoothly, 0.5–0.9 s, with the new one swapped in halfway): that read as a stutter (owner 25/12/2026: "chuyển
  // trang rất giật lag"). The nav tabs did not scroll at all, so a page could open halfway down.
  useLayoutEffect(() => {
    if (navCommit === 0) return;
    delete document.documentElement.dataset.navPending;
    window.scrollTo({ top: 0, behavior: 'instant' });
    // The link that was pressed went away with its page: without this the next Tab starts from the top of the document
    if (!document.activeElement || document.activeElement === document.body) {
      document.getElementById('main-content')?.focus({ preventScroll: true });
    }
  }, [navCommit]);

  const pushAppUrl = useCallback(
    (patch: Partial<AppUrlState>, opts?: { dropParams?: string[]; state?: unknown }) => {
      setNotFound(false);
      const next = composeAppUrl({ ...urlStateRef.current, ...patch }, opts?.dropParams);
      if (next !== currentRelativeUrl()) {
        window.history.pushState(opts?.state ?? null, '', next);
      }
    },
    []
  );

  // Warm the other routes' chunks once the page has loaded and the main thread is idle, so tab and
  // detail switches are instant without competing with first paint and input on slow phones.
  // Skipped under Save-Data or 2G/3G (those chunks then load on first use, as tabs also preload on hover).
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (conn?.saveData || /(^|-)(2g|3g)$/.test(conn?.effectiveType ?? '')) return;
    const warm = () => {
      preloadQuietly(loadStatsExplorerPage);
      preloadQuietly(loadTeamBuilderPage);
      preloadQuietly(loadPlayerLookupPage);
      preloadQuietly(loadDatabasePage);
      preloadQuietly(loadRankToolsPage);
      preloadQuietly(loadEntityDetailRouter);
    };
    let idleId: number | undefined;
    let timer: number | undefined;
    const schedule = () => {
      // Safari has no requestIdleCallback: fall back to a short delay
      if (typeof window.requestIdleCallback === 'function') idleId = window.requestIdleCallback(warm, { timeout: 5000 });
      else timer = globalThis.setTimeout(warm, 2000) as unknown as number;
    };
    // …and after this page's own numbers and first pictures: these ~120 KB held the tier list back on 4G
    let stopWaiting: (() => void) | undefined;
    let gone = false;
    const onLoad = () => {
      stopWaiting = afterDataSettled(() => {
        const { __afterPictures: afterPictures } = window as Window & { __afterPictures?: (cb: () => void) => void };
        const go = () => {
          if (!gone) schedule();
        };
        if (afterPictures) afterPictures(go);
        else go();
      });
    };
    if (document.readyState === 'complete') onLoad();
    else window.addEventListener('load', onLoad, { once: true });
    return () => {
      window.removeEventListener('load', onLoad);
      gone = true;
      stopWaiting?.();
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timer !== undefined) globalThis.clearTimeout(timer);
    };
  }, []);

  const handleNavigateDetail = useCallback(
    (nextRoute: DetailRoute) => {
      preloadQuietly(loadEntityDetailRouter);
      pushAppUrl({ detail: nextRoute, legal: false, faq: false, contact: false, offbeat: false, news: null, set19: false }, { state: { tftDetail: true } });
      navigateInTransition(() => {
        setLegalOpen(false);
        setFaqOpen(false);
        setContactOpen(false);
        setOffbeatOpen(false);
        setNewsRoute(null);
        setSet19Open(false);
        setDetailRoute(nextRoute);
      });
    },
    [navigateInTransition, pushAppUrl]
  );

  const handleCloseDetail = useCallback(() => {
    const histState = window.history.state as { tftDetail?: boolean } | null;
    if (window.history.length > 1 && histState?.tftDetail) {
      window.history.back();
      return;
    }
    window.history.replaceState(null, '', composeAppUrl({ ...urlStateRef.current, detail: null }));
    setDetailRoute(null);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onOpenDetail = (e: Event) => {
      const custom = e as CustomEvent<DetailRoute>;
      if (custom.detail?.kind && custom.detail?.id) {
        handleNavigateDetail(custom.detail);
      }
    };
    window.addEventListener(OPEN_DETAIL_EVENT, onOpenDetail);
    return () => window.removeEventListener(OPEN_DETAIL_EVENT, onOpenDetail);
  }, [handleNavigateDetail]);

  // PlayerLink clicks anywhere → open that profile in-app
  useEffect(() => {
    const onOpenPlayer = (e: Event) => {
      const { region: r, riotId } = (e as CustomEvent<PlayerProfileRef>).detail ?? {};
      if (riotId) handleQuickPlayerSearchRef.current(riotId, r);
    };
    window.addEventListener(OPEN_PLAYER_EVENT, onOpenPlayer);
    return () => window.removeEventListener(OPEN_PLAYER_EVENT, onOpenPlayer);
  }, []);

  // Mirror state → URL (replace, no history entry) and keep <head> in sync with the route
  useEffect(() => {
    const next = composeAppUrl({
      lang: locale,
      tab: activeTab,
      detail: detailRoute,
      region,
      rankFilter,
      player: activePlayer,
    hub: dbHub,
    leaderboard: leaderboardOpen,
    legal: legalOpen,
    faq: faqOpen,
    contact: contactOpen,
    news: newsRoute,
    set19: set19Open,
    offbeat: offbeatOpen,
    });
    document.documentElement.lang = LOCALES[locale].htmlLang;
    if (notFound) return;
    if (next !== currentRelativeUrl()) {
      window.history.replaceState(window.history.state, '', next);
    }
    // The server already rendered the landing URL's head: rebuild it only once the path changes
    if (window.location.pathname !== seoPathRef.current) {
      seoPathRef.current = window.location.pathname;
      applyClientSeoLazy(window.location.pathname);
    }
  }, [locale, activeTab, region, rankFilter, detailRoute, activePlayer, dbHub, leaderboardOpen, legalOpen, faqOpen, contactOpen, newsRoute, set19Open, offbeatOpen, notFound]);

  // Cold loads: ask for live comps as soon as the app mounts, not after the page chunk arrives
  // (detail pages are lazy). fetchMetaComps caches and dedupes by params, so the page reuses it.
  useEffect(() => {
    if (notFound) return;
    const needsComps = detailRoute
      ? detailRoute.kind !== 'unit'
      : (activeTab === 'comps' || activeTab === 'emblemLab') && !legalOpen && !faqOpen && !contactOpen && !newsRoute && !set19Open;
    if (needsComps) void fetchMetaComps({ region, tier: rankFilter, lang });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- boot only
  }, []);

  useEffect(() => {
    const onPopState = () => {
      // Back to the URL that 404'd: show the 404 view again instead of rerouting it
      const backOnMissing = window.location.pathname === notFoundPathRef.current;
      setNotFound(backOnMissing);
      if (backOnMissing) return;
      const params = new URLSearchParams(window.location.search);
      const fromLocation = readRouteFromLocation();
      setDetailRoute(fromLocation.detail);
      const profile = parseSitePath(window.location.pathname)?.player ?? null;
      setActivePlayer(profile);
      setDbHub(parseSitePath(window.location.pathname)?.hub ?? null);
      setLeaderboardOpen(Boolean(parseSitePath(window.location.pathname)?.leaderboard));
      setLegalOpen(Boolean(parseSitePath(window.location.pathname)?.legal));
      setFaqOpen(Boolean(parseSitePath(window.location.pathname)?.faq));
      setContactOpen(Boolean(parseSitePath(window.location.pathname)?.contact));
      setNewsRoute(parseSitePath(window.location.pathname)?.news ?? null);
      setSet19Open(Boolean(parseSitePath(window.location.pathname)?.set19));
      setOffbeatOpen(Boolean(parseSitePath(window.location.pathname)?.offbeat));
      if (profile) {
        setPlayerSearchQuery(profile.riotId);
        if (isValidRegion(profile.region)) setRegion(profile.region as StatsRegion);
      }

      // No ?region= on a page URL means the default server (VN2); a profile path carries its own
      const urlRegion = regionFromUrlParam(params.get('region'));
      if (urlRegion) setRegion(urlRegion);
      else if (!profile) setRegion(DEFAULT_URL_REGION);
      // ...and none in it means the default ranks: Back shows the server and ranks that entry had, not a mix
      setRankFilter(rankFilterFromParams(params) ?? 'AUTO');

      const buildCode = params.get('build');
      if (buildCode) {
        const decoded = decodeBoardState(buildCode);
        if (decoded.length > 0) {
          setBuilderUnits(decoded);
          setBuilderTitle(params.get('title')?.trim() || tx('Shared comp', 'Đội hình chia sẻ'));
          setActiveTab('builder');
          return;
        }
      }

      if (params.get('comp')) {
        setActiveTab('comps');
        return;
      }

      setActiveTab(fromLocation.tab);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleTabChange = useCallback(
    (nextTab: PageTab) => {
      pushAppUrl({ tab: nextTab, detail: null, hub: null, leaderboard: false, legal: false, faq: false, contact: false, offbeat: false, news: null, set19: false });
      navigateInTransition(() => {
        setLeaderboardOpen(false);
        setLegalOpen(false);
        setFaqOpen(false);
        setContactOpen(false);
        setOffbeatOpen(false);
        setNewsRoute(null);
        setSet19Open(false);
        setDbHub(null);
        setDetailRoute(null);
        setActiveTab(nextTab);
      });
    },
    [navigateInTransition, pushAppUrl]
  );

  const handlePlayersViewChange = useCallback((mode: 'profile' | 'leaderboard') => {
    setLeaderboardOpen(mode === 'leaderboard');
    if (mode === 'leaderboard') setActivePlayer(null);
  }, []);

  // Navbar dropdown items open a tab, a database hub or the ladder; the nonce remounts the target
  // page so a page that reads its sub-view only at mount (database hub, ladder) shows the right one
  const [navNonce, setNavNonce] = useState(0);
  const handleNavigate = useCallback(
    (tab: PageTab, extra?: { hub?: EntityHub; leaderboard?: boolean }) => {
      const hub = tab === 'database' ? extra?.hub ?? null : null;
      const leaderboard = tab === 'players' && Boolean(extra?.leaderboard);
      if (leaderboard) setActivePlayer(null);
      pushAppUrl({ tab, detail: null, hub, leaderboard, legal: false, faq: false, contact: false, offbeat: false, news: null, set19: false, ...(leaderboard ? { player: null } : {}) });
      navigateInTransition(() => {
        setLeaderboardOpen(leaderboard);
        setLegalOpen(false);
        setFaqOpen(false);
        setContactOpen(false);
        setOffbeatOpen(false);
        setNewsRoute(null);
        setSet19Open(false);
        setDbHub(hub);
        setDetailRoute(null);
        setActiveTab(tab);
        setNavNonce((n) => n + 1);
      });
    },
    [navigateInTransition, pushAppUrl]
  );

  const handleOpenNews = useCallback(() => {
    pushAppUrl({ tab: 'comps', detail: null, hub: null, legal: false, faq: false, contact: false, offbeat: false, news: { slug: null }, set19: false });
    navigateInTransition(() => {
      setLegalOpen(false);
      setFaqOpen(false);
      setContactOpen(false);
      setOffbeatOpen(false);
      setSet19Open(false);
      setDbHub(null);
      setDetailRoute(null);
      setNewsRoute({ slug: null });
      setActiveTab('comps');
    });
  }, [navigateInTransition, pushAppUrl]);

  const handleOpenSet19 = useCallback(() => {
    preloadQuietly(loadSet19Page);
    pushAppUrl({ tab: 'comps', detail: null, hub: null, legal: false, faq: false, contact: false, offbeat: false, news: null, set19: true });
    navigateInTransition(() => {
      setLegalOpen(false);
      setFaqOpen(false);
      setContactOpen(false);
      setOffbeatOpen(false);
      setNewsRoute(null);
      setDbHub(null);
      setDetailRoute(null);
      setSet19Open(true);
      setActiveTab('comps');
    });
  }, [navigateInTransition, pushAppUrl]);

  /** /bai-di: the comps tab with only the offbeat comps (nav item "Bài Dị", the link under the tier list) */
  const handleOpenOffbeat = useCallback(() => {
    pushAppUrl({ tab: 'comps', detail: null, hub: null, legal: false, faq: false, contact: false, offbeat: true, news: null, set19: false });
    navigateInTransition(() => {
      setLegalOpen(false);
      setFaqOpen(false);
      setContactOpen(false);
      setNewsRoute(null);
      setSet19Open(false);
      setDbHub(null);
      setDetailRoute(null);
      setOffbeatOpen(true);
      setActiveTab('comps');
      setNavNonce((n) => n + 1);
    });
  }, [navigateInTransition, pushAppUrl]);

  const handleOpenInBuilder = useCallback((units: BoardUnit[], title?: string) => {
    preloadQuietly(loadTeamBuilderPage);
    pushAppUrl(
      { tab: 'builder', detail: null, legal: false, faq: false, contact: false, offbeat: false, news: null, set19: false },
      { dropParams: ['build', 'title', 'comp'] }
    );
    navigateInTransition(() => {
      setDetailRoute(null);
      setSet19Open(false);
      setLegalOpen(false);
      setFaqOpen(false);
      setContactOpen(false);
      setOffbeatOpen(false);
      setNewsRoute(null);
      setBuilderUnits(units.map((u) => ({ ...u, items: [...u.items] })));
      if (title) setBuilderTitle(title);
      setActiveTab('builder');
    });
  }, [navigateInTransition, pushAppUrl]);

  const handleQuickPlayerSearch = useCallback((riotId: string, profileRegion?: string) => {
    preloadQuietly(loadPlayerLookupPage);
    const nextRegion =
      profileRegion && isValidRegion(profileRegion)
        ? (profileRegion.toUpperCase() as RegionCode)
        : urlStateRef.current.region;
    const player = riotId.includes('#') ? { region: nextRegion, riotId } : null;
    pushAppUrl({ tab: 'players', detail: null, region: nextRegion, player, legal: false, faq: false, contact: false, offbeat: false, news: null, set19: false });
    setDetailRoute(null);
    setSet19Open(false);
    setLegalOpen(false);
    setFaqOpen(false);
    setContactOpen(false);
    setOffbeatOpen(false);
    setNewsRoute(null);
    setActivePlayer(player);
    setRegion(nextRegion);
    setPlayerSearchQuery(riotId);
    setActiveTab('players');
    window.scrollTo({ top: 0 });
  }, [pushAppUrl]);

  const handleQuickPlayerSearchRef = useRef(handleQuickPlayerSearch);
  handleQuickPlayerSearchRef.current = handleQuickPlayerSearch;

  // The lookup page reports which profile it actually loaded (typed search, region switch) → URL
  const handlePlayerLoaded = useCallback((riotId: string, loadedRegion: string) => {
    if (!riotId.includes('#')) return;
    setActivePlayer((prev) =>
      prev && prev.riotId.toLowerCase() === riotId.toLowerCase() && prev.region === loadedRegion
        ? prev
        : { region: loadedRegion, riotId }
    );
  }, []);

  const guideKey: ToolGuideKey | null =
    activeTab === 'rollAcademy' || activeTab === 'tools' || activeTab === 'builder' || (activeTab === 'emblemLab' && supportsEmblemLab(ACTIVE_SET_NUMBER))
      ? activeTab
      : activeTab === 'players' && !leaderboardOpen && !activePlayer
        ? 'players'
        : activeTab === 'database' && dbHub === 'universe'
          ? 'universe'
          : activeTab === 'database' && dbHub === 'cheat-sheet'
            ? 'cheatSheet'
            : activeTab === 'database' && dbHub === 'artifacts'
              ? 'artifacts'
              : activeTab === 'database' && dbHub === 'radiant-items'
                ? 'radiantItems'
                : activeTab === 'database' && (dbHub === 'items' || dbHub === 'augments')
                  ? dbHub
                  : activeTab === 'comps' && offbeatOpen
                    ? 'offbeat'
                    : null;

  return (
    <div className="relative isolate min-h-screen flex flex-col text-[#E4E7EC]">
      {/* Season art only on browsing pages; table pages (ladder, stats) stay on a plain canvas */}
      <SetBackdrop dim={activeTab === 'players' || activeTab === 'explorer' || activeTab === 'rollAcademy' || (set19Open && !detailRoute)} />
      <Navbar
        // The legal page is not a tab: no nav item is highlighted while it is open
        activeTab={smeechOpen || (legalOpen || faqOpen || contactOpen || newsRoute || set19Open || offbeatOpen) && !detailRoute ? ('' as PageTab) : activeTab}
        offbeatActive={offbeatOpen && !smeechOpen && activeTab === 'comps' && !detailRoute}
        onOpenOffbeat={handleOpenOffbeat}
        newsActive={Boolean(newsRoute) && !detailRoute}
        set19Active={set19Open && !detailRoute}
        onOpenSet19={handleOpenSet19}
        onPreloadSet19={() => preloadQuietly(loadSet19Page)}
        onOpenNews={handleOpenNews}
        onPreloadNews={preloadNewsPages}
        onTabChange={handleTabChange}
        onNavigate={handleNavigate}
        dbHub={activeTab === 'database' ? dbHub : null}
        smeechActive={smeechOpen}
        leaderboardActive={activeTab === 'players' && leaderboardOpen}
        onPreloadTab={preloadPageChunk}
        region={region}
        onQuickPlayerSearch={handleQuickPlayerSearch}
        onOpenCommandPalette={() => setCmdOpen(true)}
      />

      <main id="main-content" tabIndex={-1} className="flex-1 max-w-[1200px] w-full mx-auto px-3 sm:px-5 py-4 outline-none">
        <ErrorBoundary
          key={
            detailRoute
              ? `${detailRoute.kind}:${detailRoute.id}`
              : newsRoute
                ? `news:${newsRoute.slug ?? ''}`
                : set19Open
                  ? 'set19'
                  : `${activeTab}:${navNonce}`
          }
          lang={lang}
        >
        <Suspense fallback={<TacticalTabFallback />}>
          {notFound ? (
            <NotFoundPage
              hrefFor={(tab) => buildSitePath({ lang, tab, detail: null }).pathname}
              onNavigate={(tab) => handleNavigate(tab)}
              onSearch={() => setCmdOpen(true)}
            />
          ) : legalOpen && !detailRoute ? (
            <LegalPage />
          ) : faqOpen && !detailRoute ? (
            <FaqPage region={region} />
          ) : contactOpen && !detailRoute ? (
            <ContactPage />
          ) : set19Open && !detailRoute ? (
            <Set19Page />
          ) : newsRoute && !detailRoute ? (
            newsRoute.slug ? <ArticleDetailPage slug={newsRoute.slug} /> : <NewsListPage />
          ) : detailRoute ? (
            <EntityDetailRouter
              route={detailRoute}
              region={region}
              rankFilter={rankFilter}
              onNavigateDetail={handleNavigateDetail}
              onBack={handleCloseDetail}
              onOpenInBuilder={handleOpenInBuilder}
            />
          ) : (
            // No fade-in: the new page replaced the old one with an empty frame first, a blink on every switch (25/12/2026)
            <div key={activeTab}>
              {activeTab === 'comps' && (
                <>
                  <MetaCompsPage
                    view={offbeatOpen ? 'offbeat' : 'tierList'}
                    onOpenOffbeat={handleOpenOffbeat}
                    region={region}
                    onRegionChange={chooseRegion}
                    rankFilter={rankFilter}
                    onRankFilterChange={setRankFilter}
                    onOpenInBuilder={handleOpenInBuilder}
                  />
                  <LatestArticlesStrip />
                </>
              )}
              {activeTab === 'explorer' && (
                <StatsExplorerPage
                  region={region}
                  onRegionChange={chooseRegion}
                  rankFilter={rankFilter}
                  onRankFilterChange={setRankFilter}
                  onOpenInBuilder={handleOpenInBuilder}
                />
              )}
              {activeTab === 'builder' && (
                <TeamBuilderPage
                  units={builderUnits}
                  compTitle={builderTitle}
                  region={toServerRegion(region)}
                  onChangeUnits={setBuilderUnits}
                  onChangeTitle={setBuilderTitle}
                />
              )}
              {activeTab === 'players' && (
                <PlayerLookupPage
                  initialQuery={playerSearchQuery}
                  region={toServerRegion(region)}
                  onRegionChange={chooseRegion}
                  onOpenInBuilder={handleOpenInBuilder}
                  onPlayerLoaded={handlePlayerLoaded}
                  initialView={leaderboardOpen ? 'leaderboard' : 'profile'}
                  onViewModeChange={handlePlayersViewChange}
                />
              )}
              {activeTab === 'database' && (
                <DatabasePage
                  onOpenInBuilder={handleOpenInBuilder}
                  initialSubTab={dbHub ?? undefined}
                  onSubTabChange={(sub: DbSubTab) => setDbHub(isEntityHub(sub) ? sub : null)}
                  region={region}
                  rankFilter={rankFilter}
                />
              )}
              {activeTab === 'tools' && (
                <RankToolsPage onOpenInBuilder={handleOpenInBuilder} />
              )}
              {activeTab === 'emblemLab' && (
                <EmblemLabPage
                  region={region}
                  onRegionChange={chooseRegion}
                  rankFilter={rankFilter}
                  onRankFilterChange={setRankFilter}
                  onOpenInBuilder={handleOpenInBuilder}
                />
              )}
              {activeTab === 'rollAcademy' && (
                <RollAcademyPhoneGate homeHref={buildSitePath({ lang, tab: 'comps', detail: null }).pathname}>
                  <RollAcademyPage preset={readRollAcademyPreset(window.location.search)} />
                </RollAcademyPhoneGate>
              )}
              {guideKey && (
                <Suspense fallback={null}>
                  <ToolPageGuide page={guideKey} />
                </Suspense>
              )}
            </div>
          )}
        </Suspense>
        </ErrorBoundary>
      </main>

      <CommandPalette
        open={cmdOpen}
        region={region}
        rankFilter={rankFilter}
        onClose={() => setCmdOpen(false)}
        onNavigateTab={handleTabChange}
        onOpenInBuilder={handleOpenInBuilder}
        onQuickPlayerSearch={handleQuickPlayerSearch}
      />

      <ScrollToTopButton />
      <FloatingReportButton />
      <AssistantDock region={region} />

      <SiteFooter />
    </div>
  );
}

export default App;
