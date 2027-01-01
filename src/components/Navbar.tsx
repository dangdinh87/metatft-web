import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { rankSetOfFilter, tierOfLevel } from '../lib/rank-set';
import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../lib/i18n/LanguageContext';
import { tx } from '../lib/i18n/tx';
import { EMBLEM_LAB_NAV_LABEL, emblemLabHref } from '../lib/seo/emblem-lab-link';
import { LOCALES, SITE_LANGS, type SiteLang } from '../lib/seo/site-config';
import { buildSitePath, type EntityHub, type SiteRoute } from '../lib/seo/site-routes';
import { toServerRegion, type StatsRegion } from '../types/tft';
import { triggerMetaSync } from '../utils/apiClient';
import { SearchGlyph, TftRerollIcon } from './common/TftIcons';
import { Keycap } from './primitives/TftSearchInput';
import { IS_APPLE_PLATFORM, MOD_KEY_LABEL } from '../lib/ui/modifier-key-label';
import { TftSelect } from './primitives/TftSelect';
import { ACTIVE_SET } from '../data/set-registry';
import { supportsEmblemLab } from '../data/set19-verified-rules';
import { useActiveSetNumber } from '../lib/sets/use-active-set';
import { GlobeIcon, GridIcon, RankingIcon } from './common/ui-icons';
import { NavTabIndicator, navTabClass } from './common/nav-tab-style';
import { ContentIcon } from './database/collection-ui';
import { MobileBottomNav, type BottomNavEntry } from './mobile-bottom-nav';
import { scrollBehavior } from '../lib/ui/scroll-behavior';
import { isNewBadgeActive, navNewUntil } from '../lib/ui/new-badge';
import { SMEECH_ID, SMEECH_NAV_NEW_UNTIL } from '../lib/smeech/smeech-id';
import { openEntityDetail } from './details/detailTypes';
import { UnlockBadge } from './common/UnlockBadge';
import { isOffbeatNew } from '../lib/offbeat/offbeat-new-badge';
import { OFFBEAT_COMPS } from '../data/metaComps';
import { patchUpdateCopy, usePatchUpdate } from './articles/use-latest-patch-update';
import { useIsPhone } from '../lib/ui/use-is-phone';
import { ShopAccHeaderLink, useShopAccVisible } from './support/shop-acc-banner';

export type PageTab = 'comps' | 'explorer' | 'builder' | 'players' | 'database' | 'tools' | 'rollAcademy' | 'emblemLab';

/**
 * Rank bracket in the URL (`?tier=`). AUTO = the default Gold+ view (same data as ALL); every
 * tier reads "<tier> and above" (see src/lib/rank-brackets.ts for the precomputed brackets).
 */
export type RankFilter =
  | 'AUTO'
  | 'CHALLENGER'
  | 'GRANDMASTER'
  | 'MASTER'
  | 'DIAMOND'
  | 'EMERALD'
  | 'PLATINUM'
  | 'GOLD'
  | 'SILVER'
  | 'BRONZE'
  | 'IRON'
  | 'ALL'
  // A free pick of ladder tiers ("RANKS:4,7" = Gold + Diamond), see src/lib/rank-set.ts; `?ranks=4,7` in the URL
  | `RANKS:${string}`;

/** GLOBAL (all servers pooled) is the default stats view; the rest are single servers */
export const REGION_OPTIONS: readonly StatsRegion[] = [
  'GLOBAL',
  'VN2',
  'KR',
  'NA1',
  'EUW1',
  'OC1',
  'JP1',
];

/** Every value accepted from the URL */
export const RANK_FILTER_OPTIONS: readonly RankFilter[] = [
  'AUTO',
  'CHALLENGER',
  'GRANDMASTER',
  'MASTER',
  'DIAMOND',
  'EMERALD',
  'PLATINUM',
  'GOLD',
  'SILVER',
  'BRONZE',
  'IRON',
  'ALL',
];

/**
 * Rows of the rank selector, top to bottom: one tick box per ladder tier, ticked from the chosen floor up to
 * Challenger (stats are "<tier> and above"). AUTO (the default since 12/12/2026, owner: "mặc định select từ bạch
 * kim tới thách đấu"; 14/12: "default từ vàng trở lên") is the Gold row; IRON ticks every row (= every rank).
 */
export const RANK_SELECT_OPTIONS: readonly RankFilter[] = [
  'CHALLENGER',
  'GRANDMASTER',
  'MASTER',
  'DIAMOND',
  'EMERALD',
  'PLATINUM',
  'AUTO',
  'SILVER',
  'BRONZE',
  'IRON',
];

/** URL values that mean the default Gold+ view */
const DEFAULT_RANK_ALIASES = new Set(['AUTO', 'ALL', 'GOLD']);
/** Ladder tier the default view starts at (its crest and "<tier>+" label) */
export const DEFAULT_RANK_FLOOR = 'GOLD';

/** Flag per site language (public/icons/flags, from flagcdn). Spain ships as a small PNG. */
/** "Mới" on a menu entry: the day the feature went live, the badge hides itself 14 days later (navNewUntil) */
const ROLL_ACADEMY_NEW_UNTIL = navNewUntil('2026-12-01');
/** Emblem Lab rebuilt with "Đội gợi ý" (22/12/2026): "Mới" on its entry and on the Công Cụ menu */
const EMBLEM_LAB_NEW_UNTIL = navNewUntil('2026-12-22');
const CHEAT_SHEET_NEW_UNTIL = navNewUntil('2026-12-28');
/** Artifact and radiant tier lists (/tao-tac, /anh-sang) */
const SPECIAL_ITEMS_NEW_UNTIL = navNewUntil('2026-12-29');

/** Locales whose nav labels fit in one row next to the search box at 1280px+ (Japanese does not: 57px too long). */
const INLINE_NAV_LOCALES: ReadonlySet<SiteLang> = new Set<SiteLang>(['vi', 'en', 'ko', 'zh-tw']);

const LANG_FLAG: Record<SiteLang, string> = {
  vi: 'vn.svg',
  en: 'gb.svg',
  ko: 'kr.svg',
  ja: 'jp.svg',
  'zh-tw': 'tw.svg',
  th: 'th.svg',
  id: 'id.svg',
  'pt-br': 'br.svg',
  es: 'es.png',
};

export const LangFlag: React.FC<{ lang: SiteLang; className?: string }> = ({ lang, className = '' }) => (
  <img
    src={`/icons/flags/${LANG_FLAG[lang] ?? 'gb.svg'}`}
    alt=""
    aria-hidden="true"
    className={`w-[18px] h-[12px] rounded-[2px] object-cover shrink-0 ${className}`}
  />
);

/** Flag per Riot server (public/icons/flags, from flagcdn): NA → US, EUW → EU, OC → Australia. */
const REGION_FLAG: Partial<Record<StatsRegion, string>> = {
  VN2: 'vn.svg',
  KR: 'kr.svg',
  NA1: 'us.svg',
  EUW1: 'eu.svg',
  OC1: 'au.svg',
  JP1: 'jp.svg',
};

/** Region picker icon: the server's flag, or a globe for "all servers". */
export const RegionFlag: React.FC<{ region: StatsRegion; className?: string }> = ({ region, className = '' }) => {
  const flag = REGION_FLAG[region];
  if (!flag) return <GlobeIcon className={`w-[18px] h-[18px] text-[#848B98] shrink-0 ${className}`} aria-hidden="true" />;
  return (
    <img
      src={`/icons/flags/${flag}`}
      alt=""
      aria-hidden="true"
      className={`w-[18px] h-[12px] rounded-[2px] object-cover shrink-0 ${className}`}
    />
  );
};

/** "Việt Nam (VN2)" → "Việt Nam": people know the country, not Riot's server code. */
export const regionName = (label: string) => label.replace(/\s*\([^)]*\)\s*$/, '');

/** Rank scope for subtitles: "Gold+" (the default), "All ranks" (Iron), "Challenger", or "<tier>+". */
export function rankScopeLabel(rank: RankFilter | string | undefined, t: (key: string) => string): string {
  const key = String(rank || 'AUTO').toUpperCase();
  if (DEFAULT_RANK_ALIASES.has(key) || (!(RANK_FILTER_OPTIONS as readonly string[]).includes(key) && !rankSetOfFilter(key))) {
    return `${t(`rank.${DEFAULT_RANK_FLOOR}`)}+`;
  }
  if (key === 'IRON') return t('rank.ALL');
  const set = rankSetOfFilter(key);
  if (set) {
    if (set.length === 1) return t(`rank.${tierOfLevel(set[0])}`);
    // Two tiers read in full ("Vàng, Kim Cương"); more read as a count
    return set.length === 2
      ? set.map((l) => t(`rank.${tierOfLevel(l)}`)).reverse().join(', ')
      : tx('{n} ranks', '{n} rank', { n: set.length });
  }
  // Challenger is the top of the ladder: "and above" adds nothing
  return key === 'CHALLENGER' ? t('rank.CHALLENGER') : `${t(`rank.${key}`)}+`;
}

/** Official TFT ranked crest (CommunityDragon ranked-mini-crests/*_tft.svg). */
export const RankCrest: React.FC<{ tier: string; className?: string }> = ({ tier, className = 'w-4 h-4' }) => (
  <img
    src={`/icons/ranks/${tier.toLowerCase()}.svg`}
    alt=""
    aria-hidden="true"
    className={`${className} object-contain shrink-0`}
  />
);

/** Selector icon for a rank filter value */
export const RankFilterIcon: React.FC<{ rank: RankFilter }> = ({ rank }) => {
  // A free pick shows the crest of its highest tier
  const set = rankSetOfFilter(rank);
  const tier = set ? tierOfLevel(set[set.length - 1]) : DEFAULT_RANK_ALIASES.has(rank) ? DEFAULT_RANK_FLOOR : rank;
  return <RankCrest tier={tier} className="w-4 h-4" />;
};



export interface NavbarProps {
  activeTab: PageTab;
  onTabChange: (tab: PageTab) => void;
  onPreloadTab?: (tab: PageTab) => void;
  /** Stats region; only the admin sync button reads it (the picker lives in each page's filter bar) */
  region: StatsRegion;
  /** Kept for API stability; the navbar no longer has its own player search box. */
  onQuickPlayerSearch?: (riotId: string) => void;
  onOpenCommandPalette: () => void;
  /** /news is open: the "Bài viết" item is highlighted (it is not a tab). */
  newsActive?: boolean;
  onOpenNews?: () => void;
  onPreloadNews?: () => void;
  /** /set-19 is open: the "Mùa 19" item is highlighted (it is not a tab). */
  set19Active?: boolean;
  onOpenSet19?: () => void;
  /** /bai-di is open: the "Bài Dị" item is highlighted. */
  offbeatActive?: boolean;
  onOpenOffbeat?: () => void;
  onPreloadSet19?: () => void;
  /** Opens a tab, optionally on a database hub or the ladder (dropdown items). */
  onNavigate?: (tab: PageTab, extra?: { hub?: EntityHub; leaderboard?: boolean }) => void;
  /** Database hub currently shown (highlights its dropdown item). */
  dbHub?: EntityHub | null;
  /** Smeech's page is open: the menu highlights "Mở Khóa Smeech" instead of "Tướng". */
  smeechActive?: boolean;
  /** The players tab is in ladder view (/leaderboards). */
  leaderboardActive?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onTabChange,
  onPreloadTab,
  region,
  onOpenCommandPalette,
  newsActive = false,
  onOpenNews,
  onPreloadNews,
  set19Active = false,
  onOpenSet19,
  offbeatActive = false,
  onOpenOffbeat,
  onPreloadSet19,
  onNavigate,
  dbHub = null,
  smeechActive = false,
  leaderboardActive = false,
}) => {
  const { locale, setLocale, switchingLocale, t } = useLanguage();
  const setNumber = useActiveSetNumber();
  const emblemLabAvailable = supportsEmblemLab(setNumber);
  const [syncingManual, setSyncingManual] = useState(false);

  const isAdmin = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('admin') === '1';
  }, []);

  const handleAdminSync = async () => {
    if (syncingManual) return;
    setSyncingManual(true);
    try {
      await triggerMetaSync({ region: toServerRegion(region), sampleSize: 16 });
    } catch {
      // ignore admin sync errors
    } finally {
      setSyncingManual(false);
    }
  };

  // Grouped like the big TFT sites: a few top-level entries, the rest in dropdowns.
  type NavLink = {
    key: string;
    label: string;
    /** Small solid "New" tag after the label. */
    isNew?: boolean;
    /** What is new (tooltip + screen readers), e.g. the mid-patch date on Tin tức */
    newNote?: string;
    /** Game glyph before the label in a dropdown row */
    icon?: React.ReactNode;
    route: Omit<SiteRoute, 'lang'>;
    active: boolean;
    open: () => void;
    preload?: () => void;
  };
  type NavGroup = { key: string; label: string; links: NavLink[] };
  const go = (tab: PageTab, extra?: { hub?: EntityHub; leaderboard?: boolean }) => () =>
    onNavigate ? onNavigate(tab, extra) : onTabChange(tab);
  const onPage = !newsActive && !set19Active;
  const rollAcademyNew = isNewBadgeActive(ROLL_ACADEMY_NEW_UNTIL);
  const smeechNew = isNewBadgeActive(SMEECH_NAV_NEW_UNTIL);
  const emblemLabNew = isNewBadgeActive(EMBLEM_LAB_NEW_UNTIL);
  const cheatSheetNew = isNewBadgeActive(CHEAT_SHEET_NEW_UNTIL);
  const specialItemsNew = isNewBadgeActive(SPECIAL_ITEMS_NEW_UNTIL);
  // "Bài Dị" is tagged Mới while a comp added in the last 3 days is on it (Định 10/12/2026)
  const offbeatNew = OFFBEAT_COMPS.some((c) => isOffbeatNew(c));
  // A new patch or mid-patch marks Tin tức "Mới" until the reader opens its notes (max 3 days)
  // (Định 09/12/2026: the site had the notes, players never noticed)
  const patchUpdate = usePatchUpdate();
  const midPatchNote = patchUpdate.unread && patchUpdate.update ? patchUpdateCopy(patchUpdate.update, locale).note : undefined;
  const isPhone = useIsPhone();
  const inlineNav = INLINE_NAV_LOCALES.has(locale);
  const showShop = useShopAccVisible();
  const navEntries: Array<NavLink | NavGroup> = useMemo(
    () => [
      {
        key: 'comps',
        label: tx('Comps', 'Đội Hình'),
        route: { tab: 'comps', detail: null },
        active: onPage && activeTab === 'comps',
        open: go('comps'),
        preload: () => onPreloadTab?.('comps'),
      },
      // Off-meta comps with our guide videos, their own page since 09/12/2026 (Định: "bài dị nên để 1 page khác")
      {
        key: 'offbeat',
        label: tx('Offbeat', 'Bài Dị'),
        isNew: offbeatNew,
        route: { tab: 'comps', detail: null, offbeat: true },
        active: offbeatActive,
        open: () => (onOpenOffbeat ? onOpenOffbeat() : go('comps')()),
        preload: () => onPreloadTab?.('comps'),
      },
      // Stats explorer is a top-level entry (like Blitz's "Statistics"), not buried in the database menu
      {
        key: 'explorer',
        label: tx('Stats', 'Thống Kê'),
        route: { tab: 'explorer', detail: null },
        active: onPage && activeTab === 'explorer',
        open: go('explorer'),
        preload: () => onPreloadTab?.('explorer'),
      },
      {
        key: 'data',
        label: tx('Database', 'Dữ Liệu'),
        links: [
          { key: 'champions', label: tx('Champions', 'Tướng'), icon: <ContentIcon kind="champion" className="size-4" />, route: { tab: 'database', detail: null, hub: 'champions' }, active: onPage && activeTab === 'database' && (dbHub ?? 'champions') === 'champions', open: go('database', { hub: 'champions' }), preload: () => onPreloadTab?.('database') },
          { key: 'items', label: tx('Items', 'Trang Bị'), icon: <ContentIcon kind="item" className="size-4" />, route: { tab: 'database', detail: null, hub: 'items' }, active: onPage && activeTab === 'database' && dbHub === 'items', open: go('database', { hub: 'items' }), preload: () => onPreloadTab?.('database') },
          { key: 'traits', label: tx('Traits', 'Tộc/Hệ'), icon: <ContentIcon kind="trait" className="size-4" />, route: { tab: 'database', detail: null, hub: 'traits' }, active: onPage && activeTab === 'database' && dbHub === 'traits', open: go('database', { hub: 'traits' }), preload: () => onPreloadTab?.('database') },
          { key: 'augments', label: tx('Augments', 'Lõi Nâng Cấp'), icon: <ContentIcon kind="augment" className="size-4" />, route: { tab: 'database', detail: null, hub: 'augments' }, active: onPage && activeTab === 'database' && dbHub === 'augments', open: go('database', { hub: 'augments' }), preload: () => onPreloadTab?.('database') },
          { key: 'artifacts', label: tx('Artifacts & radiants', 'Tạo Tác & Ánh Sáng'), isNew: specialItemsNew, icon: <RankingIcon className="size-4" />, route: { tab: 'database', detail: null, hub: 'artifacts' }, active: onPage && activeTab === 'database' && (dbHub === 'artifacts' || dbHub === 'radiant-items'), open: go('database', { hub: 'artifacts' }), preload: () => onPreloadTab?.('database') },
          { key: 'cheat-sheet', label: tx('Cheat sheet', 'Sổ Tay'), isNew: cheatSheetNew, icon: <GridIcon className="size-4" />, route: { tab: 'database', detail: null, hub: 'cheat-sheet' }, active: onPage && activeTab === 'database' && dbHub === 'cheat-sheet', open: go('database', { hub: 'cheat-sheet' }), preload: () => onPreloadTab?.('database') },
          // MetaTFT lists its Tacticians page in the menu too (owner 21/12/2026: "sao ko có chỗ vào từ header?")
          { key: 'universe', label: tx('Universe', 'Vũ Trụ ĐTCL'), icon: <ContentIcon kind="tactician" className="size-4" />, route: { tab: 'database', detail: null, hub: 'universe' }, active: onPage && activeTab === 'database' && dbHub === 'universe', open: go('database', { hub: 'universe' }), preload: () => onPreloadTab?.('database') },
        ],
      },
      {
        key: 'tools',
        label: tx('Tools', 'Công Cụ'),
        links: [
          { key: 'builder', label: tx('Team builder', 'Xếp Đội Hình'), icon: <ContentIcon kind="builder" className="size-4" />, route: { tab: 'builder', detail: null }, active: onPage && activeTab === 'builder', open: go('builder'), preload: () => onPreloadTab?.('builder') },
          // "Tỉ Lệ Roll & Chọn Nâng Cấp" and "Tổng Quan Mùa N" removed from the menu (Định 08/12/2026); both
          // pages still open by URL, the set overview also from the "Mùa N" chip in the header
          ...(emblemLabAvailable ? [{ key: 'emblemLab', label: EMBLEM_LAB_NAV_LABEL[locale], isNew: emblemLabNew, icon: <ContentIcon kind="emblem" className="size-4" />, route: { tab: 'emblemLab', detail: null }, active: onPage && activeTab === 'emblemLab', open: go('emblemLab'), preload: () => onPreloadTab?.('emblemLab') } satisfies NavLink] : []),
          // Tools = pages where the player does something; pages to read (Sổ Tay) stay under Database (owner 28/12/2026)
          // Boards that open Smeech, first block on his page (owner 28/12/2026: a menu entry of its own)
          ...(setNumber === 19 ? [{ key: 'smeech', label: tx('Unlock Smeech', 'Mở Khóa Smeech'), isNew: smeechNew, icon: <UnlockBadge className="size-4" />, route: { tab: 'database', detail: { kind: 'unit', id: SMEECH_ID } }, active: smeechActive, open: () => openEntityDetail('unit', SMEECH_ID), preload: () => onPreloadTab?.('database') } satisfies NavLink] : []),
          // Roll Academy is desktop-only: no entry on phones
          ...(isPhone ? [] : [{ key: 'rollAcademy', label: tx('Roll Academy', 'Luyện roll'), isNew: rollAcademyNew, icon: <ContentIcon kind="reroll" className="size-4" />, route: { tab: 'rollAcademy', detail: null }, active: onPage && activeTab === 'rollAcademy', open: go('rollAcademy'), preload: () => onPreloadTab?.('rollAcademy') } satisfies NavLink]),
        ],
      },
      {
        key: 'players',
        label: tx('Players', 'Người Chơi'),
        links: [
          { key: 'lookup', label: tx('Match history', 'Lịch Sử Đấu'), icon: <ContentIcon kind="history" className="size-4" />, route: { tab: 'players', detail: null }, active: onPage && activeTab === 'players' && !leaderboardActive, open: go('players'), preload: () => onPreloadTab?.('players') },
          { key: 'ladder', label: tx('Leaderboard', 'Bảng Xếp Hạng'), icon: <ContentIcon kind="leaderboard" className="size-4" />, route: { tab: 'players', detail: null, leaderboard: true }, active: onPage && activeTab === 'players' && leaderboardActive, open: go('players', { leaderboard: true }), preload: () => onPreloadTab?.('players') },
        ],
      },
      {
        key: 'news',
        label: tx('News', 'Tin Tức'),
        route: { tab: 'comps', detail: null, news: { slug: null } },
        active: newsActive,
        isNew: Boolean(midPatchNote),
        newNote: midPatchNote,
        open: () => onOpenNews?.(),
        preload: onPreloadNews,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, activeTab, dbHub, leaderboardActive, newsActive, set19Active, offbeatActive, onNavigate, onOpenSet19, onOpenNews, onOpenOffbeat, rollAcademyNew, offbeatNew, isPhone, midPatchNote, emblemLabAvailable, setNumber, smeechActive, smeechNew]
  );
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ left: number; top: number } | null>(null);
  // Disclosure-pattern keyboard support: remember the trigger, focus the first link when opened by key
  const menuTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const focusFirstLinkRef = React.useRef(false);
  const menuPanelRef = React.useRef<HTMLDivElement | null>(null);
  // Hover intent (mouse only): a short delay before opening so sweeping across the bar opens nothing, a grace
  // period before closing so the pointer can cross the gap into the panel. Touch and keyboard keep click-to-open.
  const reduceMotion = useReducedMotion();
  const hoverTimer = React.useRef<number | undefined>(undefined);
  const openedByHover = React.useRef(false);
  const [slideDir, setSlideDir] = useState(0);
  const [hoverLink, setHoverLink] = useState<string | null>(null);
  const clearHoverTimer = () => window.clearTimeout(hoverTimer.current);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);
  const groupKeys = navEntries.filter((e): e is NavGroup => 'links' in e).map((e) => e.key);
  const showGroup = (trigger: HTMLElement, key: string) => {
    const r = trigger.getBoundingClientRect();
    menuTriggerRef.current = trigger as HTMLButtonElement;
    setMenuPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - 248)), top: r.bottom + 4 });
    setSlideDir(openGroup ? Math.sign(groupKeys.indexOf(key) - groupKeys.indexOf(openGroup)) : 0);
    setOpenGroup(key);
    setHoverLink(null);
  };
  const hoverOpen = (trigger: HTMLElement, group: NavGroup) => {
    clearHoverTimer();
    group.links.forEach((l) => l.preload?.());
    // Moving between triggers while a panel is up switches at once; a fresh open waits a beat
    if (openGroup) { openedByHover.current = true; showGroup(trigger, group.key); return; }
    hoverTimer.current = window.setTimeout(() => { openedByHover.current = true; showGroup(trigger, group.key); }, 90);
  };
  const hoverClose = () => {
    clearHoverTimer();
    if (!openedByHover.current) return;
    hoverTimer.current = window.setTimeout(() => { openedByHover.current = false; setOpenGroup(null); }, 180);
  };
  useEffect(() => {
    if (!openGroup || !focusFirstLinkRef.current) return;
    focusFirstLinkRef.current = false;
    menuPanelRef.current?.querySelector<HTMLAnchorElement>('a')?.focus();
  }, [openGroup]);
  // Arrow keys move between the panel's links. Unhandled, they scrolled the page, the scroll closed the
  // panel and focus fell back to <body> (audit P3-30). Home/End jump to the ends; Tab keeps its default.
  const onMenuKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const links = [...(menuPanelRef.current?.querySelectorAll<HTMLAnchorElement>('a[href]') ?? [])];
    if (!links.length) return;
    e.preventDefault();
    const at = links.indexOf(document.activeElement as HTMLAnchorElement);
    const next =
      e.key === 'Home' ? 0 : e.key === 'End' ? links.length - 1 : e.key === 'ArrowDown' ? (at + 1) % links.length : (at - 1 + links.length) % links.length;
    links[next].focus();
  };
  useEffect(() => {
    if (!openGroup) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== 'Escape') return;
      if (e.type === 'pointerdown' && (e.target as Element | null)?.closest?.('[data-nav-menu]')) return;
      setOpenGroup(null);
      // Escape returns focus to the button that opened the menu
      if (e instanceof KeyboardEvent) menuTriggerRef.current?.focus();
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', close);
    window.addEventListener('scroll', close, { passive: true });
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', close);
      window.removeEventListener('scroll', close);
      window.removeEventListener('resize', close);
    };
  }, [openGroup]);





  // Transparent over the season art at the top; solid once the page scrolls.
  const [scrolled, setScrolled] = useState(() => typeof window !== 'undefined' && window.scrollY > 8);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    // Next frame: read here, scrollY makes the browser lay the whole new page out on the spot, once more than needed
    const first = requestAnimationFrame(onScroll);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(first);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  // The links live in their own row under the brand/filter bar at every width. Inline, they
  // collided with the search box in long locales (es, pt-br) even at 1536px; on phones the row
  // scrolls sideways instead of squeezing.
  // Keep the active tab in view in the scrolling second row (e.g. "Dữ liệu" on a phone).
  const rowNavRef = React.useRef<HTMLElement>(null);
  useEffect(() => {
    const row = rowNavRef.current;
    const el = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row || !el || row.scrollWidth <= row.clientWidth) return;
    const left = el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2;
    row.scrollTo({ left: Math.max(0, left), behavior: scrollBehavior() });
  }, [activeTab, newsActive, set19Active]);

  const linkHref = (route: Omit<SiteRoute, 'lang'>) => route.tab === 'emblemLab'
    ? emblemLabHref(locale, setNumber, typeof window === 'undefined' ? '' : window.location.search)
    : buildSitePath({ ...route, lang: locale } as SiteRoute).pathname;
  const plainClick = (e: React.MouseEvent) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);
  // Shared with the database page's tab rows (common/nav-tab-style.tsx)
  const itemClass = navTabClass;
  const indicator = (indicatorId: string) => <NavTabIndicator layoutId={indicatorId} />;
  const bottomNavEntries: BottomNavEntry[] = navEntries.map((e) =>
    'links' in e
      ? { key: e.key, label: e.label, links: e.links.map((l) => ({ ...l, href: linkHref(l.route) })) }
      : { ...e, href: linkHref(e.route) }
  );
  const activeGroup = navEntries.find((e): e is NavGroup => 'links' in e && e.key === openGroup);

  const renderNav = (className: string, indicatorId: string, ref?: React.Ref<HTMLElement>) => (
    <nav ref={ref} className={className} aria-label={tx('Main', 'Điều hướng chính')}>
      {navEntries.map((entry) => {
        if (!('links' in entry)) {
          return (
            <a
              key={entry.key}
              href={linkHref(entry.route)}
              aria-current={entry.active ? 'page' : undefined}
              onClick={(e) => {
                // Real <a href> so crawlers can follow; plain clicks stay client-side
                if (!plainClick(e)) return;
                e.preventDefault();
                setOpenGroup(null);
                entry.open();
              }}
              onMouseEnter={entry.preload}
              onFocus={entry.preload}
              className={itemClass(entry.active)}
              title={entry.isNew ? entry.newNote : undefined}
            >
              <span>{entry.label}</span>
              {entry.isNew && (
                <span className="ml-0.5 inline-flex items-center h-[17px] px-1.5 rounded-[4px] bg-[#E9C86F] text-[#191409] text-[10px] font-bold leading-none">
                  {tx('New', 'Mới')}
                  {entry.newNote && <span className="sr-only">: {entry.newNote}</span>}
                </span>
              )}
              {entry.active && indicator(indicatorId)}
            </a>
          );
        }
        const groupActive = entry.links.some((l) => l.active);
        const expanded = openGroup === entry.key;
        return (
          <button
            key={entry.key}
            type="button"
            data-nav-menu
            aria-expanded={expanded}
            aria-controls="nav-menu-panel"
            aria-current={groupActive ? 'page' : undefined}
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') hoverOpen(e.currentTarget, entry); }}
            onPointerLeave={(e) => { if (e.pointerType === 'mouse') hoverClose(); }}
            onKeyDown={(e) => {
              // Down arrow on the trigger opens the panel on its first link (or moves into an open one)
              if (e.key !== 'ArrowDown') return;
              e.preventDefault();
              clearHoverTimer();
              openedByHover.current = false;
              if (expanded) {
                menuPanelRef.current?.querySelector<HTMLAnchorElement>('a[href]')?.focus();
                return;
              }
              focusFirstLinkRef.current = true;
              showGroup(e.currentTarget, entry.key);
              entry.links.forEach((l) => l.preload?.());
            }}
            onClick={(e) => {
              clearHoverTimer();
              // A click on a menu the pointer already opened pins it instead of closing it under the cursor
              if (expanded && openedByHover.current && e.detail > 0) { openedByHover.current = false; return; }
              openedByHover.current = false;
              // Opened from the keyboard (Enter/Space report detail 0): move focus into the list
              focusFirstLinkRef.current = !expanded && e.detail === 0;
              if (expanded) setOpenGroup(null);
              else showGroup(e.currentTarget, entry.key);
              entry.links.forEach((l) => l.preload?.());
            }}
            className={itemClass(groupActive || expanded)}
          >
            <span>{entry.label}</span>
            {/* A menu holding a new page says so on the menu itself (owner 22/12/2026: "thêm nhãn mới vào công cụ") */}
            {entry.links.some((l) => l.isNew) && (
              <span className="ml-0.5 inline-flex items-center h-[17px] px-1.5 rounded-[4px] bg-[#E9C86F] text-[#191409] text-[10px] font-bold leading-none">
                {tx('New', 'Mới')}
              </span>
            )}
            <svg aria-hidden viewBox="0 0 12 12" className={`w-2.5 h-2.5 transition-transform duration-200 ease-out ${expanded ? 'rotate-180' : ''}`}>
              <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {groupActive && indicator(indicatorId)}
          </button>
        );
      })}
    </nav>
  );

  // One dropdown panel, fixed-positioned so the horizontally scrolling nav row can't clip it. Game-menu feel:
  // it drops in on a spring, slides across and resizes when the pointer moves to another group, the rows rise
  // in one after another and a fill glides behind the row under the pointer. Flat: fill only, no border/shadow.
  const ROW_H = 40;
  const PAD_Y = 6;
  const spring = { type: 'spring', stiffness: 520, damping: 40, mass: 0.8 } as const;
  const navMenu = (
    <AnimatePresence>
      {activeGroup && menuPos && (
        // Navigation disclosure (a list of links), not an ARIA menu: role=menu promised arrow-key handling
        // that never existed.
        <motion.div
          key="nav-menu"
          ref={menuPanelRef}
          id="nav-menu-panel"
          data-nav-menu
          aria-label={activeGroup.label}
          style={{ position: 'fixed', top: menuPos.top, transformOrigin: 'top left' }}
          initial={reduceMotion ? { opacity: 0, left: menuPos.left } : { opacity: 0, y: -8, scale: 0.96, left: menuPos.left }}
          animate={{ opacity: 1, y: 0, scale: 1, left: menuPos.left, height: activeGroup.links.length * ROW_H + PAD_Y * 2 }}
          exit={reduceMotion ? { opacity: 0, transition: { duration: 0.1 } } : { opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12, ease: 'easeIn' } }}
          transition={reduceMotion ? { duration: 0 } : { ...spring, opacity: { duration: 0.16 } }}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') clearHoverTimer(); }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') { setHoverLink(null); hoverClose(); } }}
          onKeyDown={onMenuKeyDown}
          className="z-50 w-60 rounded-lg bg-[#1A1D25] overflow-hidden"
        >
          <AnimatePresence initial={false} mode="popLayout" custom={slideDir}>
            <motion.div
              key={activeGroup.key}
              custom={slideDir}
              className="absolute inset-x-0 top-0"
              style={{ paddingBlock: PAD_Y }}
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: slideDir * 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: slideDir * -18, transition: { duration: 0.12 } }}
              transition={reduceMotion ? { duration: 0.1 } : { ...spring, opacity: { duration: 0.14 } }}
            >
              {activeGroup.links.map((l, index) => (
                <motion.a
                  key={l.key}
                  href={linkHref(l.route)}
                  aria-current={l.active ? 'page' : undefined}
                  initial={reduceMotion ? false : { opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={reduceMotion ? { duration: 0 } : { ...spring, delay: 0.03 + index * 0.028, opacity: { duration: 0.16, delay: 0.03 + index * 0.028 } }}
                  onClick={(e) => {
                    if (!plainClick(e)) return;
                    e.preventDefault();
                    openedByHover.current = false;
                    setOpenGroup(null);
                    l.open();
                  }}
                  onPointerEnter={() => { setHoverLink(l.key); l.preload?.(); }}
                  onFocus={() => setHoverLink(l.key)}
                  className={`relative flex items-center px-3.5 h-10 font-tft-display text-[15px] font-medium transition-colors duration-150 ${
                    l.active ? 'text-[#F5D388]' : hoverLink === l.key ? 'text-[#F8FAFC]' : 'text-[#C9CDD4]'
                  }`}
                >
                  {/* The fill that glides from row to row; the current page keeps a faint one of its own */}
                  {hoverLink === l.key && (
                    <motion.span
                      layoutId="nav-menu-hover"
                      aria-hidden
                      className="absolute inset-x-1.5 inset-y-0.5 rounded-md bg-white/[0.07]"
                      transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 640, damping: 44 }}
                    />
                  )}
                  {l.active && hoverLink !== l.key && <span aria-hidden className="absolute inset-x-1.5 inset-y-0.5 rounded-md bg-white/[0.04]" />}
                  {l.icon && <span className="relative mr-2.5 inline-flex opacity-80">{l.icon}</span>}
                  <span className="relative">{l.label}</span>
                  {l.isNew && (
                    <span className="relative ml-2 inline-flex items-center h-[17px] px-1.5 rounded-[4px] bg-[#E9C86F] text-[#191409] text-[10px] font-bold leading-none">
                      {tx('New', 'Mới')}
                    </span>
                  )}
                </motion.a>
              ))}
            </motion.div>
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );

  // Skip link target: the page's <main>, made focusable on demand (App renders it without a tabindex)
  const skipToContent = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const main = document.getElementById('main-content') ?? document.querySelector('main');
    if (!main) return;
    e.preventDefault();
    if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
    main.focus({ preventScroll: true });
    main.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
  };

  return (
    <header
      style={{ position: 'sticky', top: 0 }}
      className={`sticky top-0 z-40 transition-[background-color,border-color,backdrop-filter] duration-200 ${
        // Solid once the page scrolls (DESIGN.md: the header is a solid band): at 80% + blur the comp
        // rows' bright tier strips and labels showed through it
        scrolled
          ? 'bg-[#0B0C10]'
          : 'bg-transparent border-transparent'
      }`}
    >
      {/* First Tab stop: jump past the header (it took 11 Tabs to reach the content, audit P3-30) */}
      <a
        href="#main-content"
        onClick={skipToContent}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-2 focus:z-[60] focus:rounded-[8px] focus:bg-[#F3F4F6] focus:px-3 focus:py-2 focus:text-[13px] focus:font-semibold focus:text-[#0B0C10]"
      >
        {tx('Skip to content', 'Bỏ qua tới nội dung')}
      </a>
      <div className="max-w-[1200px] mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
        {/* Left: Commanding Esports Brand Lockup + Primary Navigation */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 lg:gap-3.5 h-full min-w-0">
          {/* A real link home (audit 16/12): a <button> could not be opened in a new tab; plain clicks stay client-side */}
          <a
            href={linkHref({ tab: 'comps', detail: null })}
            onClick={(e) => {
              if (!plainClick(e)) return;
              e.preventDefault();
              onTabChange('comps');
            }}
            className="inline-flex items-center gap-2.5 sm:pr-1 shrink-0 whitespace-nowrap cursor-pointer group"
            // The site's own name is "MetaTFT.cc": metatft.com is a different site (audit P2-27)
            aria-label="MetaTFT.cc"
          >
            {/* Horizontal brand logo (transparent PNG/WebP cut from the brand file, 96px tall for 3x) */}
            {/* Square mark on phones, where the horizontal logo would crowd the filters */}
            {/* Idle motion (index.css .brand-logo): every few seconds a light glint, clipped to the
                logo's own shape, sweeps across it while the logo lifts a hair. Purely decorative. */}
            <span className="brand-logo relative inline-flex shrink-0">
              <picture className="shrink-0">
                <source media="(max-width: 639px)" srcSet="/brand/metatft-mark-96.webp" type="image/webp" />
                <source media="(max-width: 639px)" srcSet="/brand/metatft-mark-96.png" />
                <source srcSet="/brand/metatft-logo-horizontal.webp" type="image/webp" />
                <img
                  src="/brand/metatft-logo-horizontal.png"
                  alt="MetaTFT.cc"
                  width={264}
                  height={96}
                  decoding="async"
                  fetchPriority="high"
                  className="h-8 sm:h-9 w-8 sm:w-auto object-contain select-none"
                />
              </picture>
              <span aria-hidden="true" className="brand-logo-glint" />
            </span>
          </a>

          {/* Season badge (no picker: the site only carries the live set): small flat pill "Mùa 19 · 19.1".
              Opens the season overview; hover only lifts the fill. */}
          {(() => {
            const label = (
              <>
                {tx('Set {n}', 'Mùa {n}', { n: ACTIVE_SET.setNumber })}
                <span className="font-mono-num text-[#E9C86F]">{ACTIVE_SET.patch}</span>
              </>
            );
            const cls =
              'shrink-0 inline-flex items-center gap-1.5 h-[22px] px-2 rounded-[6px] bg-white/[0.08] text-[12px] font-semibold leading-none text-[#E5E7EB] whitespace-nowrap';
            return onOpenSet19 ? (
              <button
                type="button"
                onClick={onOpenSet19}
                onPointerEnter={onPreloadSet19}
                onFocus={onPreloadSet19}
                aria-label={tx('Set {n} overview', 'Tổng quan Mùa {n}', { n: ACTIVE_SET.setNumber })}
                className={`${cls} cursor-pointer transition-colors duration-150 hover:bg-white/[0.13] focus-ring-brand`}
              >
                {label}
              </button>
            ) : (
              <span className={cls}>{label}</span>
            );
          })()}

          {/* One-row header on wide screens: the links sit inline after the set picker. Long
              locales (ja, es, pt-br, th, id) keep them in the second row, where they never collide
              with the search box. With the shop button in the row, tighter tabs and a shorter search box make its
              room (also on days Tin Tức carries "Mới"). */}
          {inlineNav && renderNav(`hidden xl:flex h-full items-center gap-0.5 ml-1 ${showShop ? '[&>*]:px-1.5' : ''}`, 'nav-active-indicator-inline')}
        </div>

        {/* Right: search, language (region and rank pickers live in each page's filter bar) */}
        <div className="inline-flex items-center gap-1 xl:gap-1.5 shrink-0 whitespace-nowrap [&_button[aria-haspopup]]:max-sm:!pl-2 [&_button[aria-haspopup]]:max-sm:!pr-1.5 [&_button[aria-haspopup]]:max-sm:!gap-1">

          {/* Admin-Only Sync Trigger (?admin=1) */}
          {isAdmin && (
            <button
              type="button"
              onClick={handleAdminSync}
              disabled={syncingManual}
              title="Admin: Trigger Riot Match Sync"
              className="inline-flex items-center gap-1 h-8 px-2 rounded-[6px] bg-[#1F222B] hover:bg-[#262A34] border border-[#D4A853]/55 text-[11.5px] font-mono-num font-bold text-[#F5D388] whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <TftRerollIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">{syncingManual ? '...' : 'Sync'}</span>
            </button>
          )}

          {showShop && <ShopAccHeaderLink />}
          {/* Below 768px: icon-only search */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label={tx('Search', 'Tìm kiếm')}
            className="touch-hit md:hidden grid place-items-center size-8 shrink-0 rounded-[8px] bg-[#181B22] text-[#C9CDD4] hover:bg-[#1D2028] hover:text-white cursor-pointer transition-colors"
          >
            <SearchGlyph className="w-4 h-4" />
          </button>
          {/* Search first in the right group, shaped like an input so people see it at a glance */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            title={`${t('nav.quickSearch')} (${IS_APPLE_PLATFORM ? 'Cmd' : 'Ctrl'}+K)`}
            // Same look as TftSearchInput size="sm" (fill, padding, glyph, text colors) so both searches match
            className={`hidden md:inline-flex items-center shrink-0 gap-2.5 h-8 w-[168px] lg:w-[240px] ${showShop ? 'xl:w-[118px]' : 'xl:w-[200px]'} pl-3 pr-2 rounded-[8px] bg-[#181B22] hover:bg-[#1F222B] text-[12px] text-[#848B98] cursor-pointer transition-colors focus-ring-brand`}
          >
            <SearchGlyph className="w-3.5 h-3.5 shrink-0" />
            <span className="flex-1 text-left truncate">{tx('Search', 'Tìm kiếm')}</span>
            <span className={showShop ? 'inline-flex xl:hidden' : 'inline-flex'}><Keycap>{MOD_KEY_LABEL} K</Keycap></span>
          </button>

          {/* Locale picker (9 languages; the URL prefix follows the selection) */}
          <TftSelect<SiteLang>
            ariaLabel={t('nav.langSwitchTitle')}
            value={locale}
            onChange={setLocale}
            busy={switchingLocale}
            className="max-[379px]:!hidden"
            size="sm"
            align="end"
            menuMinWidth={190}
            options={SITE_LANGS.map((l) => ({
              value: l,
              label: <span className="max-sm:sr-only">{LOCALES[l].shortLabel}</span>,
              textLabel: LOCALES[l].nativeName,
              menuLabel: <span lang={LOCALES[l].htmlLang}>{LOCALES[l].nativeName}</span>,
              icon: <LangFlag lang={l} />,
            }))}
          />

        </div>
      </div>
      {renderNav(
        `relative max-w-[1200px] mx-auto px-1 sm:px-3 h-10 max-md:hidden flex items-center gap-0.5 scroll-row ${inlineNav ? 'xl:hidden' : ''}`,
        'nav-active-indicator-row',
        rowNavRef
      )}
      {navMenu}
      {/* Phones: the same entries as an app-style tab bar at the bottom edge (portal to <body>) */}
      <MobileBottomNav entries={bottomNavEntries} />
    </header>
  );
};
