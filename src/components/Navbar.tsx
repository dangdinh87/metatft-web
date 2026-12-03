import { motion } from 'framer-motion';
import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../lib/i18n/LanguageContext';
import { tx } from '../lib/i18n/tx';
import { LOCALES, SITE_LANGS, type SiteLang } from '../lib/seo/site-config';
import { buildSitePath, type EntityHub, type SiteRoute } from '../lib/seo/site-routes';
import { toServerRegion, type StatsRegion } from '../types/tft';
import { triggerMetaSync } from '../utils/apiClient';
import { SearchGlyph, TftRerollIcon } from './common/TftIcons';
import { Keycap } from './primitives/TftSearchInput';
import { TftSelect } from './primitives/TftSelect';
import { ACTIVE_SET, SETS, switchActiveSet } from '../data/set-registry';
import { loadSetBundle } from '../data/set-datasets';
import { liveSetArt, preloadSetBackdrop } from './common/SetBackdrop';
import { scrollBehavior } from '../lib/ui/scroll-behavior';
import { isNewBadgeActive } from '../lib/ui/new-badge';
import { useIsPhone } from '../lib/ui/use-is-phone';
import { PenguMascot } from './assistant/pengu-mascot';
import { openAssistant, preloadAssistantPanel } from './assistant/assistant-events';

let otherSetArtWarmed = false;
function preloadOtherSetArt(): void {
  if (otherSetArtWarmed) return;
  otherSetArtWarmed = true;
  for (const set of SETS) {
    if (set.setNumber === ACTIVE_SET.setNumber) continue;
    void preloadSetBackdrop(set.setNumber);
  }
}

let otherSetDataWarmed = false;
/** The other set's data chunk (~780 KB) only on real intent (press / key on the picker), not when the
 *  pointer merely crosses the logo area: still early enough for an instant switch. */
function preloadOtherSetData(): void {
  if (otherSetDataWarmed) return;
  otherSetDataWarmed = true;
  for (const set of SETS) {
    if (set.setNumber === ACTIVE_SET.setNumber) continue;
    void loadSetBundle(set.setNumber).catch(() => undefined);
  }
}

export type PageTab = 'comps' | 'explorer' | 'builder' | 'players' | 'database' | 'tools' | 'rollAcademy';

/**
 * Rank bracket in the URL (`?tier=`). AUTO = the default "all ranks" view (same data as ALL); every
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
  | 'ALL';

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
  'ALL',
];

/** What the rank selector offers, all ranks first (AUTO stands for "all ranks", the default) */
export const RANK_SELECT_OPTIONS: readonly RankFilter[] = [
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
];

/** Flag per site language (public/icons/flags, from flagcdn). Spain ships as a small PNG. */
/** The "New" tag on the Roll Academy link hides itself after this UTC day. */
const ROLL_ACADEMY_NEW_UNTIL = '2026-12-31';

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

/** "Việt Nam (VN2)" → "Việt Nam": people know the country, not Riot's server code. */
export const regionName = (label: string) => label.replace(/\s*\([^)]*\)\s*$/, '');

/** Rank scope for subtitles: "all ranks", "Challenger", or "<tier>+". */
export function rankScopeLabel(rank: RankFilter | string | undefined, t: (key: string) => string): string {
  const key = String(rank || 'AUTO').toUpperCase();
  if (key === 'AUTO' || key === 'ALL' || !(RANK_FILTER_OPTIONS as readonly string[]).includes(key)) {
    return t('rank.ALL');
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

/** "All ranks" mark: low, mid and top crests fanned together */
export const AllRanksCrest: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`inline-flex items-center shrink-0 ${className}`} aria-hidden="true">
    {['iron', 'gold', 'challenger'].map((tier, i) => (
      <img
        key={tier}
        src={`/icons/ranks/${tier}.svg`}
        alt=""
        className={`w-3.5 h-3.5 object-contain ${i > 0 ? '-ml-1.5' : ''}`}
        style={{ zIndex: i }}
      />
    ))}
  </span>
);

/** Selector icon for a rank filter value */
export const RankFilterIcon: React.FC<{ rank: RankFilter }> = ({ rank }) =>
  rank === 'AUTO' || rank === 'ALL' ? <AllRanksCrest /> : <RankCrest tier={rank} className="w-4 h-4" />;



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
  onPreloadSet19?: () => void;
  /** Opens a tab, optionally on a database hub or the ladder (dropdown items). */
  onNavigate?: (tab: PageTab, extra?: { hub?: EntityHub; leaderboard?: boolean }) => void;
  /** Database hub currently shown (highlights its dropdown item). */
  dbHub?: EntityHub | null;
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
  onPreloadSet19,
  onNavigate,
  dbHub = null,
  leaderboardActive = false,
}) => {
  const { locale, setLocale, switchingLocale, t } = useLanguage();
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
  const isPhone = useIsPhone();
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
          { key: 'champions', label: tx('Champions', 'Tướng'), route: { tab: 'database', detail: null, hub: 'champions' }, active: onPage && activeTab === 'database' && (dbHub ?? 'champions') === 'champions', open: go('database', { hub: 'champions' }), preload: () => onPreloadTab?.('database') },
          { key: 'items', label: tx('Items', 'Trang Bị'), route: { tab: 'database', detail: null, hub: 'items' }, active: onPage && activeTab === 'database' && dbHub === 'items', open: go('database', { hub: 'items' }), preload: () => onPreloadTab?.('database') },
          { key: 'traits', label: tx('Traits', 'Tộc/Hệ'), route: { tab: 'database', detail: null, hub: 'traits' }, active: onPage && activeTab === 'database' && dbHub === 'traits', open: go('database', { hub: 'traits' }), preload: () => onPreloadTab?.('database') },
          { key: 'augments', label: tx('Augments', 'Nâng Cấp'), route: { tab: 'database', detail: null, hub: 'augments' }, active: onPage && activeTab === 'database' && dbHub === 'augments', open: go('database', { hub: 'augments' }), preload: () => onPreloadTab?.('database') },
        ],
      },
      {
        key: 'tools',
        label: tx('Tools', 'Công Cụ'),
        links: [
          { key: 'builder', label: tx('Team builder', 'Xếp Đội Hình'), route: { tab: 'builder', detail: null }, active: onPage && activeTab === 'builder', open: go('builder'), preload: () => onPreloadTab?.('builder') },
          { key: 'tools', label: tx('Roll odds & augment picker', 'Tỉ Lệ Roll & Chọn Nâng Cấp'), route: { tab: 'tools', detail: null }, active: onPage && activeTab === 'tools', open: go('tools'), preload: () => onPreloadTab?.('tools') },
          // Roll Academy is desktop-only: no entry on phones
          ...(isPhone ? [] : [{ key: 'rollAcademy', label: tx('Roll Academy', 'Luyện roll'), isNew: rollAcademyNew, route: { tab: 'rollAcademy', detail: null }, active: onPage && activeTab === 'rollAcademy', open: go('rollAcademy'), preload: () => onPreloadTab?.('rollAcademy') } satisfies NavLink]),
          ...(onOpenSet19
            ? [{ key: 'set19', label: tx('Set {n} overview', 'Tổng Quan Mùa {n}', { n: ACTIVE_SET.setNumber }), route: { tab: 'comps' as PageTab, detail: null, set19: true }, active: set19Active, open: onOpenSet19, preload: onPreloadSet19 }]
            : []),
        ],
      },
      {
        key: 'players',
        label: tx('Players', 'Người Chơi'),
        links: [
          { key: 'lookup', label: tx('Match history', 'Lịch Sử Đấu'), route: { tab: 'players', detail: null }, active: onPage && activeTab === 'players' && !leaderboardActive, open: go('players'), preload: () => onPreloadTab?.('players') },
          { key: 'ladder', label: tx('Leaderboard', 'Bảng Xếp Hạng'), route: { tab: 'players', detail: null, leaderboard: true }, active: onPage && activeTab === 'players' && leaderboardActive, open: go('players', { leaderboard: true }), preload: () => onPreloadTab?.('players') },
        ],
      },
      {
        key: 'news',
        label: tx('News', 'Tin Tức'),
        route: { tab: 'comps', detail: null, news: { slug: null } },
        active: newsActive,
        open: () => onOpenNews?.(),
        preload: onPreloadNews,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, activeTab, dbHub, leaderboardActive, newsActive, set19Active, onNavigate, onOpenSet19, onOpenNews, rollAcademyNew, isPhone]
  );
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ left: number; top: number } | null>(null);
  // Disclosure-pattern keyboard support: remember the trigger, focus the first link when opened by key
  const menuTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const focusFirstLinkRef = React.useRef(false);
  const menuPanelRef = React.useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!openGroup || !focusFirstLinkRef.current) return;
    focusFirstLinkRef.current = false;
    menuPanelRef.current?.querySelector<HTMLAnchorElement>('a')?.focus();
  }, [openGroup]);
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





  // The season band compacts once the page scrolls (72px → 56px).
  const bandArt = liveSetArt();
  const [scrolled, setScrolled] = useState(() => typeof window !== 'undefined' && window.scrollY > 8);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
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

  const linkHref = (route: Omit<SiteRoute, 'lang'>) => buildSitePath({ ...route, lang: locale } as SiteRoute).pathname;
  const plainClick = (e: React.MouseEvent) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);
  const itemClass = (active: boolean) =>
    `relative h-full px-2 inline-flex items-center gap-1 shrink-0 text-[13px] font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
      active ? 'text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#E4E7EC]'
    }`;
  const indicator = (indicatorId: string) => (
    <motion.span
      layoutId={indicatorId}
      transition={{ type: 'spring', stiffness: 480, damping: 36 }}
      className="absolute inset-x-1 bottom-0 h-[2px] bg-[#D4A853] pointer-events-none"
    />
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
            >
              <span>{entry.label}</span>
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
            onClick={(e) => {
              menuTriggerRef.current = e.currentTarget;
              // Opened from the keyboard (Enter/Space report detail 0): move focus into the list
              focusFirstLinkRef.current = !expanded && e.detail === 0;
              const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
              setMenuPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - 248)), top: r.bottom + 4 });
              setOpenGroup(expanded ? null : entry.key);
              entry.links.forEach((l) => l.preload?.());
            }}
            className={itemClass(groupActive || expanded)}
          >
            <span>{entry.label}</span>
            <svg aria-hidden viewBox="0 0 12 12" className={`w-2.5 h-2.5 transition-transform ${expanded ? 'rotate-180' : ''}`}>
              <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {groupActive && indicator(indicatorId)}
          </button>
        );
      })}
    </nav>
  );

  // One dropdown panel, fixed-positioned so the horizontally scrolling nav row can't clip it
  const navMenu =
    activeGroup && menuPos ? (
      // Navigation disclosure (a list of links), not an ARIA menu: role=menu promised arrow-key handling
      // that never existed. Flat panel: fill only, no border or shadow.
      <div
        ref={menuPanelRef}
        id="nav-menu-panel"
        data-nav-menu
        aria-label={activeGroup.label}
        style={{ position: 'fixed', left: menuPos.left, top: menuPos.top }}
        className="z-50 w-60 py-1.5 rounded-lg bg-[#1A1D25]"
      >
        {activeGroup.links.map((l) => (
          <a
            key={l.key}
            href={linkHref(l.route)}
            aria-current={l.active ? 'page' : undefined}
            onClick={(e) => {
              if (!plainClick(e)) return;
              e.preventDefault();
              setOpenGroup(null);
              l.open();
            }}
            onMouseEnter={l.preload}
            className={`flex items-center px-3.5 h-10 text-[13.5px] font-medium transition-colors ${
              l.active ? 'text-[#F5D388] bg-white/[0.04]' : 'text-[#C9CDD4] hover:text-[#F8FAFC] hover:bg-white/[0.05]'
            }`}
          >
            {l.label}
            {l.isNew && (
              <span className="ml-2 inline-flex items-center h-[17px] px-1.5 rounded-[4px] bg-[#E9C86F] text-[#191409] text-[10px] font-bold leading-none">
                {tx('New', 'Mới')}
              </span>
            )}
          </a>
        ))}
      </div>
    ) : null;

  return (
    <header style={{ position: 'sticky', top: 0 }} className="sticky top-0 z-40">
      {/* Season band: the live set's key art (same files as the page backdrop, already cached) under
          the logo and the season title. 72px at the top of the page, 56px once it scrolls, so the
          sticky header stays 96px tall (sticky sidebars use top-24). */}
      <div
        className={`relative overflow-hidden transition-[height] duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
          scrolled ? 'h-14' : 'h-14 sm:h-[72px]'
        }`}
      >
        <picture aria-hidden="true" className="absolute inset-0 pointer-events-none">
          <source media="(min-width: 1280px)" srcSet={bandArt.wide} />
          <img
            src={bandArt.narrow}
            alt=""
            decoding="async"
            className="w-full h-full object-cover object-[70%_32%] select-none"
          />
        </picture>
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none bg-[linear-gradient(90deg,#0B0C10_0%,rgba(11,12,16,0.92)_32%,rgba(11,12,16,0.4)_70%,rgba(11,12,16,0.65)_100%)]"
        />
      <div className="relative max-w-[1120px] mx-auto px-3 sm:px-5 h-full flex items-center justify-between gap-2">
        {/* Left: Commanding Esports Brand Lockup + Primary Navigation */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 lg:gap-3.5 h-full min-w-0">
          <button
            type="button"
            onClick={() => onTabChange('comps')}
            className="inline-flex items-center gap-2.5 sm:pr-1 shrink-0 whitespace-nowrap cursor-pointer group"
            aria-label="MetaTFT"
          >
            {/* Horizontal brand logo (transparent PNG/WebP cut from the brand file, 96px tall for 3x) */}
            {/* Square mark on phones, where the horizontal logo would crowd the filters */}
            <picture className="shrink-0">
              <source media="(max-width: 639px)" srcSet="/brand/metatft-mark-96.webp" type="image/webp" />
              <source media="(max-width: 639px)" srcSet="/brand/metatft-mark-96.png" />
              <source srcSet="/brand/metatft-logo-horizontal.webp" type="image/webp" />
              <img
                src="/brand/metatft-logo-horizontal.png"
                alt="MetaTFT"
                width={264}
                height={96}
                decoding="async"
                fetchPriority="high"
                className="h-8 sm:h-9 w-8 sm:w-auto object-contain select-none"
              />
            </picture>


          </button>

          {/* Set / patch switcher with live status. Hover/focus warms the other sets' season art so
              the in-place switch cross-fades onto a finished frame. */}
          <span
            className="contents"
            onPointerOver={preloadOtherSetArt}
            onFocus={preloadOtherSetArt}
            onPointerDown={preloadOtherSetData}
            onKeyDown={preloadOtherSetData}
          >
          <TftSelect<string>
            ariaLabel={tx('Set and patch', 'Mùa và bản')}
            value={String(ACTIVE_SET.setNumber)}
            // "overview" is not a set: it opens the current season's overview page (/set-19)
            onChange={(v) => (v === 'overview' ? onOpenSet19?.() : switchActiveSet(Number(v)))}
            size="sm"
            menuMinWidth={250}
            // Trigger = the season title in the band: name on top, "Set 19" + status under it. Once
            // the band compacts on scroll only the name stays; phones show "Set 19" + status alone.
            className={`!h-auto !py-1 !pl-2 !pr-1.5 !gap-1.5 !bg-transparent hover:!bg-white/[0.07] ${
              scrolled ? 'sm:[&_.set-sub]:hidden' : ''
            }`}
            options={[...SETS.map((set) => ({
              value: String(set.setNumber),
              textLabel: `${set.setNumber}`,
              label: (
                <span className="inline-flex flex-col items-start gap-1 leading-none">
                  <span className="max-sm:hidden font-tft-display text-[20px] leading-none text-[#F8FAFC] tracking-[0.2px]">
                    {tx(set.nameEn, set.nameVi)}
                  </span>
                  {/* Season and status only, never the patch next to it (19.1 already says Set 19) */}
                  <span className="set-sub inline-flex items-center gap-1.5 text-[12px] font-medium text-[#D1D5DB] max-sm:text-[13px] max-sm:font-semibold max-sm:text-[#F8FAFC]">
                    {tx('Set {n}', 'Mùa {n}', { n: set.setNumber })}
                    {set.status !== 'archive' && (
                      <span
                        className={`inline-flex items-center h-[18px] px-1.5 rounded-[4px] text-[12px] font-bold leading-none ${
                          set.status === 'live' ? 'bg-[#10B981] text-[#06281C]' : 'bg-[#F5A623] text-[#2B1A02]'
                        }`}
                      >
                        {set.status === 'live' ? 'Live' : 'PBE'}
                      </span>
                    )}
                  </span>
                </span>
              ),
              // In the menu each set is a small banner on its own key art (the trigger stays plain)
              menuLabel: (
                <span className="flex items-center gap-1.5 w-full">
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 rounded-[7px] bg-cover bg-[center_30%]"
                    style={{
                      backgroundImage: `linear-gradient(90deg, rgba(20,22,29,0.94) 0%, rgba(20,22,29,0.7) 55%, rgba(20,22,29,0.35) 100%), url(/art/ambient/set${set.setNumber}-640.webp)`,
                    }}
                  />
                  <span className="font-semibold text-white">{tx('Set {n}', 'Mùa {n}', { n: set.setNumber })}</span>
                  <span className="font-mono-num font-normal text-[#C9CDD4]">{set.patch}</span>
                  {/* Only Live / PBE get a badge; an older set needs none */}
                  {set.status !== 'archive' && (
                    <span
                      className={`inline-flex items-center h-[18px] px-1.5 rounded-[4px] text-[10px] font-semibold leading-none ${
                        set.status === 'live'
                          ? 'bg-[#10B981] text-[#06281C]'
                          : set.status === 'pbe'
                            ? 'bg-[#F5A623] text-[#2B1A02]'
                            : 'bg-black/50 text-[#C9CDD4]'
                      }`}
                    >
                      {set.status === 'live' ? 'Live' : set.status === 'pbe' ? 'PBE' : tx('Old set', 'Mùa cũ')}
                    </span>
                  )}
                </span>
              ),
            })),
            ...(onOpenSet19
              ? [
                  {
                    value: 'overview',
                    textLabel: tx('Set {n} overview', 'Tổng quan Mùa {n}', { n: ACTIVE_SET.setNumber }),
                    label: (
                      <span className="inline-flex items-center gap-1.5 text-[#F5D388]">
                        {tx('Set {n} overview', 'Tổng quan Mùa {n}', { n: ACTIVE_SET.setNumber })}
                        <span aria-hidden>→</span>
                      </span>
                    ),
                  },
                ]
              : [])]}
          />
          </span>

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

          {/* The mascot sits on the band's bottom edge and watches the cursor; a click opens MetaTFT AI.
              Phones skip it: the floating assistant button is already there. */}
          <button
            type="button"
            onClick={() => openAssistant()}
            onPointerEnter={preloadAssistantPanel}
            onFocus={preloadAssistantPanel}
            aria-label={tx('Ask MetaTFT AI', 'Hỏi MetaTFT AI')}
            title={tx('Ask MetaTFT AI', 'Hỏi MetaTFT AI')}
            className="hidden sm:block self-end shrink-0 mr-1 cursor-pointer rounded-[8px] focus-ring-brand"
          >
            <PenguMascot size={scrolled ? 48 : 60} interactive={false} className="block -mb-1 transition-[width,height] duration-300" />
          </button>
          {/* Below 768px: icon-only search */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label={tx('Search', 'Tìm kiếm')}
            className="touch-hit md:hidden grid place-items-center size-8 shrink-0 rounded-[8px] bg-[#0B0C10]/70 backdrop-blur-sm text-[#C9CDD4] hover:bg-[#1D2028] hover:text-white cursor-pointer transition-colors"
          >
            <SearchGlyph className="w-4 h-4" />
          </button>
          {/* Search first in the right group, shaped like an input so people see it at a glance */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            title={`${t('nav.quickSearch')} (Cmd+K / Ctrl+K)`}
            // Same look as TftSearchInput size="sm" (fill, padding, glyph, text colors) so both searches match
            className="hidden md:inline-flex items-center shrink-0 gap-2.5 h-8 w-[168px] lg:w-[240px] pl-3 pr-2 rounded-[8px] bg-[#0B0C10]/70 backdrop-blur-sm hover:bg-[#1F222B] text-[12px] text-[#9CA3AF] cursor-pointer transition-colors focus-ring-brand"
          >
            <SearchGlyph className="w-3.5 h-3.5 shrink-0" />
            <span className="flex-1 text-left truncate">{tx('Search', 'Tìm kiếm')}</span>
            <Keycap>⌘K</Keycap>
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
      </div>
      {/* Solid navigation row under the band */}
      <div className="bg-[#0B0C10]">
        {renderNav(
          'relative max-w-[1120px] mx-auto px-1 sm:px-3 h-10 flex items-center gap-0.5 scroll-row',
          'nav-active-indicator-row',
          rowNavRef
        )}
      </div>
      {navMenu}
    </header>
  );
};
