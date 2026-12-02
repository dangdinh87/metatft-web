import React, { useEffect, useMemo, useRef, useState } from 'react';
import { regionName } from '../Navbar';
import { AnimatePresence, motion } from 'framer-motion';
import {
  augmentById,
  calculateSynergies,
  champById,
  getRegaliaUrl,
  resolveCanonicalItemId,
  tftData,
  traitByName,
} from '../../data/gameData';
import {
  LIVE_SET_NUMBER,
  LIVE_SET_RANKED_START_MS,
  SETS,
  onActiveSetChange,
  switchActiveSet,
} from '../../data/set-registry';
import { META_COMPS } from '../../data/metaComps';
import type {
  BoardUnit,
  LeaderboardEntry,
  LeakFinderResult,
  MatchParticipant,
  PlayerProfile,
  RadarScores,
  RegionCode,
} from '../../types/tft';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { formatTimeAgo } from '../../utils/timeAgo';
import { buildSitePath } from '../../lib/seo/site-routes';
import { langFromPathname } from '../../lib/seo/site-config';
import { LadderNotOpenYet } from './ladder-not-open-yet';
import { LadderHero } from './ladder-hero';
import { LadderPodium } from './ladder-podium';
import {
  fetchRiotLeaderboard,
  fetchTftPlayer,
  requestLeakFinder,
} from '../../utils/apiClient';
import { calculateBoardGoldCost } from '../../utils/tftGold';
import { EntityLink } from '../common/EntityLink';
import { TacticalStateView } from '../primitives/TacticalStateView';
import { ChampPortrait } from '../common/ChampPortrait';
import { TraitBadge } from '../common/TraitBadge';
import { AugmentTooltipTrigger, TraitTooltipTrigger } from '../common/TftTooltip';
import { TftGoldCoinIcon } from '../common/TftIcons';
import { ChevronIcon } from '../common/ui-icons';
import { TftSelect } from '../primitives/TftSelect';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSegmented } from '../primitives/TftSegmented';
import { PlayerLink } from '../common/PlayerLink';
import { ComparePlayers } from './ComparePlayers';
import { RankHistoryChart } from './RankHistoryChart';
import { readCompareIds } from '../../lib/players/compare';
import { LeaderboardSkeletonRows, LeakSkeleton, PlayerProfileSkeleton } from '../common/page-skeletons';
import { ButtonSpinner, DelayedReveal, FrameProgressBar, LoadingStatus } from '../primitives/loading-states';
import { useDelayedLoading } from '../../lib/use-delayed-loading';
import { useBusyUntilDataLands } from '../../lib/use-busy-until-data-lands';
import { scrollBehavior } from '../../lib/ui/scroll-behavior';

export interface PlayerLookupPageProps {
  initialQuery?: string;
  region?: RegionCode;
  onRegionChange?: (r: RegionCode) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
  /** Called after a real (live) profile loads, so the app can reflect it in the URL. */
  onPlayerLoaded?: (riotId: string, region: RegionCode) => void;
  /** 'leaderboard' when the page opens on /leaderboards */
  initialView?: 'profile' | 'leaderboard';
  /** Called when the user switches between profile search and the ladder. */
  onViewModeChange?: (mode: 'profile' | 'leaderboard') => void;
}

const REGIONS: RegionCode[] = ['VN2', 'KR', 'NA1', 'EUW1', 'OC1', 'JP1'];

/** How long after a set's ranked start the ladder note stays up */
const LADDER_RESET_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * App.tsx still seeds the player search with this personal Riot ID.
 * Treat it as "no query" so the page opens empty and never auto-searches it.
 * TODO: remove once App.tsx defaults `playerSearchQuery` to ''.
 */

/** Server copy prefixes avg place with "#" and uses em dashes. Normalize for display. */
function cleanCopy(text: string): string {
  return text.replace(/\.?\s[—–]\s/g, '. ').replace(/#(\d+\.\d+)/g, '$1');
}

const fetchPlayerWithLang = fetchTftPlayer as (
  region: RegionCode,
  riotId: string,
  lang?: Language
) => ReturnType<typeof fetchTftPlayer>;

const requestLeakWithLang = requestLeakFinder as (
  profile: PlayerProfile,
  lang?: Language
) => ReturnType<typeof requestLeakFinder>;

function normalizeUnits(units: BoardUnit[]): BoardUnit[] {
  return (units || []).map((u) => ({
    ...u,
    items: (u.items || []).map((iid) => resolveCanonicalItemId(iid)),
  }));
}

/**
 * Set a game was played in: the payload's own number, else read off its unit ids (profiles cached
 * before the number was stored). Ids of the shown set count for it; others carry their set number
 * (DA_18_Camille, DA_Ahri19, TFT18_Camille).
 */
function matchSetNumber(m: MatchParticipant): number {
  if (typeof m.setNumber === 'number' && m.setNumber > 0) return m.setNumber;
  const votes = new Map<number, number>();
  for (const u of m.units ?? []) {
    const hit = champById.has(u.champId)
      ? tftData.setNumber
      : Number((/^(?:TFT|DA_)(\d{1,2})_/i.exec(u.champId) ?? /[A-Za-z](\d{2})$/.exec(u.champId))?.[1] ?? 0);
    if (hit > 0) votes.set(hit, (votes.get(hit) ?? 0) + 1);
  }
  let best = tftData.setNumber;
  let bestVotes = 0;
  for (const [set, n] of votes) {
    if (n > bestVotes) {
      best = set;
      bestVotes = n;
    }
  }
  return best;
}

function normalizeProfileItems(raw: PlayerProfile, fallbackRegion: RegionCode): PlayerProfile {
  return {
    ...raw,
    region: raw.region || fallbackRegion,
    matches: (raw.matches || []).map((m) => ({
      ...m,
      units: normalizeUnits(m.units),
      lobby: m.lobby
        ? m.lobby.map((lp) => ({
            ...lp,
            units: normalizeUnits(lp.units),
          }))
        : undefined,
    })),
  };
}

/**
 * Localizes relative timestamps on the client in case a cached/demo profile contains VI strings.
 */
function localizeTimeAgo(raw: string, lang: Language): string {
  if (!raw) return '';
  const s = raw.trim();
  if (lang === 'en') {
    if (/^vừa xong$/i.test(s)) return 'Just now';
    if (/^hôm qua$/i.test(s)) return 'Yesterday';
    const minMatch = s.match(/^(\d+)\s*phút(?:\s*trước)?$/i);
    if (minMatch) return `${minMatch[1]}m ago`;
    const hrMatch = s.match(/^(\d+)\s*giờ(?:\s*trước)?$/i);
    if (hrMatch) return `${hrMatch[1]}h ago`;
    const dayMatch = s.match(/^(\d+)\s*ngày(?:\s*trước)?$/i);
    if (dayMatch) return `${dayMatch[1]}d ago`;
    const wkMatch = s.match(/^(\d+)\s*tuần(?:\s*trước)?$/i);
    if (wkMatch) return `${wkMatch[1]}w ago`;
    return s;
  }
  if (/^just now$/i.test(s)) return 'Vừa xong';
  if (/^yesterday$/i.test(s)) return 'Hôm qua';
  const mEn = s.match(/^(\d+)m\s*ago$/i);
  if (mEn) return `${mEn[1]} phút trước`;
  const hEn = s.match(/^(\d+)h\s*ago$/i);
  if (hEn) return `${hEn[1]} giờ trước`;
  const dEn = s.match(/^(\d+)d\s*ago$/i);
  if (dEn) return `${dEn[1]} ngày trước`;
  const wEn = s.match(/^(\d+)w\s*ago$/i);
  if (wEn) return `${wEn[1]} tuần trước`;
  return s;
}

const COMP_WORD_EN_REPLACEMENTS: Array<[RegExp, string]> = [
  [/Đội hình linh hoạt/gi, 'Flex board'],
  [/Flex Mùa (\d+)/gi, 'Set $1 Flex'],
  [/Mùa (\d+)/gi, 'Set $1'],
  [/Song Chủ Lực/gi, 'Dual carry'],
  [/Chủ Lực/gi, 'Carry'],
  [/Thách Đấu/gi, 'Challenger'],
  [/Đại Cao Thủ/gi, 'Grandmaster'],
  [/Cao Thủ/gi, 'Master'],
  [/Kim Cương/gi, 'Diamond'],
  [/Lục Bảo/gi, 'Emerald'],
  [/Bạch Kim/gi, 'Platinum'],
  [/Ngũ Hoàng/gi, '5-Cost Cap'],
  [/Thế Thần/gi, 'Avatar'],
  [/Ấn Đại Ngàn/gi, 'Emblem'],
  [/Ấn Hủy Diệt/gi, 'Emblem'],
  [/Ấn/g, 'Emblem'],
];

const sortedTraitsForReplace = () => [...tftData.traits].sort((a, b) => b.name.length - a.name.length);
let SORTED_TRAITS_FOR_REPLACE = sortedTraitsForReplace();
onActiveSetChange(() => {
  SORTED_TRAITS_FOR_REPLACE = sortedTraitsForReplace();
});

/**
 * Localizes match compName cleanly into English via META_COMPS lookup or trait/unit translation.
 */
function localizeMatchCompName(rawName: string, units: BoardUnit[], lang: Language): string {
  if (!rawName) return tx('Set {set} Flex', 'Đội hình Mùa {set}', { set: tftData.setNumber });
  const found = META_COMPS.find(
    (c) =>
      c.name.toLowerCase() === rawName.trim().toLowerCase() ||
      (c.nameEn && c.nameEn.toLowerCase() === rawName.trim().toLowerCase())
  );
  if (found) {
    return lang === 'en' ? found.nameEn || found.name : found.name;
  }
  if (lang !== 'en') return rawName;

  let translated = rawName;
  for (const tr of SORTED_TRAITS_FOR_REPLACE) {
    if (tr.nameEn && translated.includes(tr.name)) {
      translated = translated.split(tr.name).join(tr.nameEn);
    }
  }
  for (const [pattern, rep] of COMP_WORD_EN_REPLACEMENTS) {
    translated = translated.replace(pattern, rep);
  }
  translated = translated.replace(/\s+/g, ' ').trim();

  // If residual Vietnamese diacritics remain, synthesize idiomatic English board name from units
  if (/[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i.test(translated)) {
    const syns = calculateSynergies(units).filter((s) => s.style > 0);
    const topTraits = syns
      .slice(0, 2)
      .map((s) => `${s.count} ${s.trait.nameEn || s.trait.name}`)
      .join(' ');
    const topCarry = [...units]
      .sort((a, b) => b.items.length - a.items.length || (champById.get(b.champId)?.cost ?? 1) - (champById.get(a.champId)?.cost ?? 1))[0];
    const carryCh = topCarry ? champById.get(topCarry.champId) : undefined;
    const carryName = carryCh ? carryCh.nameEn || carryCh.name : '';
    if (topTraits && carryName) return `${topTraits} · ${carryName}`;
    if (topTraits) return topTraits;
    if (carryName) return `${carryName} Carry`;
    return `Set ${tftData.setNumber} Flex`;
  }

  return translated;
}

function localizeParticipantHandle(riotId: string, lang: Language): string {
  if (lang !== 'en') return riotId;
  return riotId.replace(/^Kỳ thủ Hạng #(\d+)$/i, 'Player #$1');
}

function formatLeakSeverity(sev: string): { label: string; textClass: string } {
  const s = (sev || '').toUpperCase();
  if (s === 'CAO' || s === 'HIGH') {
    return { label: tx('High', 'Cao'), textClass: 'text-[#FB7185]' };
  }
  if (s === 'TRUNG BÌNH' || s === 'MED' || s === 'MEDIUM') {
    return { label: tx('Medium', 'Trung bình'), textClass: 'text-[#F5A623]' };
  }
  return { label: tx('Good', 'Tốt'), textClass: 'text-[#10B981]' };
}

/**
 * Ensures LeakFinderResult is 100% English when lang === 'en' even if fallback/cached VI text was returned.
 */
function ensureLocalizedLeakResult(
  raw: LeakFinderResult,
  profile: PlayerProfile,
  lang: Language
): LeakFinderResult {
  if (lang !== 'en') return raw;
  const looksVi = /Hạng TB|Sở trường|vàng|trận|máu|trang bị/i.test(
    `${raw.headline} ${raw.leaks.map((l) => l.title).join(' ')}`
  );
  if (!looksVi) return raw;

  const matches = profile.matches || [];
  const total = Math.max(1, matches.length);
  const bot4 = matches.filter((m) => m.placement >= 5);
  const top4 = matches.filter((m) => m.placement <= 4);
  const avgGoldBot4 =
    bot4.length > 0
      ? Math.round(bot4.reduce((a, m) => a + m.goldLeft, 0) / bot4.length)
      : 10;

  const antiHealSet = new Set([
    'TFT_Item_RedBuff',
    'TFT_Item_Morellonomicon',
    'TFT_Item_SunfireCape',
    'TFT_Item_RapidFireCannon',
  ]);
  const shredSet = new Set([
    'TFT_Item_LastWhisper',
    'TFT_Item_SpectralGauntlet',
    'TFT_Item_IonicSpark',
    'TFT_Item_StatikkShiv',
  ]);
  let antiHealGames = 0;
  let shredGames = 0;
  for (const m of matches) {
    const allItems = m.units.flatMap((u) => u.items);
    if (allItems.some((id) => antiHealSet.has(id))) antiHealGames += 1;
    if (allItems.some((id) => shredSet.has(id))) shredGames += 1;
  }
  const antiHealPct = Math.round((antiHealGames / total) * 100);
  const shredPct = Math.round((shredGames / total) * 100);
  const uniqueComps = new Set(matches.map((m) => m.compName)).size;

  const topCompMatch = matches[0];
  const topStyleEn = topCompMatch
    ? localizeMatchCompName(raw.strongestStyle || topCompMatch.compName, topCompMatch.units, 'en')
    : `Set ${tftData.setNumber} Flex`;

  const leaks: LeakFinderResult['leaks'] = [
    avgGoldBot4 >= 20
      ? {
          severity: 'CAO',
          title: 'Dying with unspent gold in bottom-4 games',
          evidence: `Averaging ${avgGoldBot4}g left unspent in bottom-4 finishes.`,
          fix: 'Below 35 HP or on Stage 4-5, roll down to 0–10g for 2★ upgrades instead of saving for interest.',
        }
      : {
          severity: 'TỐT',
          title: 'Good rolldown timing',
          evidence: `Only ${avgGoldBot4}g left on average when eliminated.`,
          fix: 'Keep scouting the lobby at Stage 3-2 and roll one turn early when contested.',
        },
    antiHealPct < 45 || shredPct < 45
      ? {
          severity: 'CAO',
          title: 'Low anti-heal and armor/MR shred coverage',
          evidence: `Burn built in ${antiHealPct}% of games and Shred/Sunder in ${shredPct}% of games.`,
          fix: `Build Sunfire, Morellonomicon or Red Buff early, plus Last Whisper or Ionic Spark, against Set ${tftData.setNumber} frontlines.`,
        }
      : {
          severity: 'TỐT',
          title: 'Solid utility items',
          evidence: `${antiHealPct}% games with Anti-Heal and ${shredPct}% games with Shred/Sunder.`,
          fix: 'Keep slamming utility items at Stage 2-1 and 2-5 to protect early HP.',
        },
    uniqueComps <= 4 && total >= 8
      ? {
          severity: 'TRUNG BÌNH',
          title: 'Narrow comp pool',
          evidence: `Played only ${uniqueComps} distinct archetypes in recent ranked games.`,
          fix: 'Add one AD line and one AP line so you can pivot off any item opener.',
        }
      : {
          severity: 'TỐT',
          title: 'Flexible comp choices',
          evidence: `Piloted ${uniqueComps} distinct comps in recent games (${Math.round((top4.length / total) * 100)}% Top 4).`,
          fix: 'Work on Stage 5 positioning to turn more Top 4 finishes into wins.',
        },
  ];

  return {
    ...raw,
    headline: `${profile.riotId}: ${profile.avgPlace.toFixed(2)} avg place (${profile.top4Rate}% Top 4). Most played: "${topStyleEn}"`,
    leaks,
    strongestStyle: topStyleEn,
  };
}

export const PlayerLookupPage: React.FC<PlayerLookupPageProps> = ({
  initialQuery: initialQueryProp = '',
  region: regionProp,
  onRegionChange,
  onOpenInBuilder,
  onPlayerLoaded,
  initialView = 'profile',
  onViewModeChange,
}) => {
  const { lang, t, locName, locTierName } = useLanguage();
  const initialQuery = initialQueryProp;

  const [viewMode, setViewMode] = useState<'profile' | 'leaderboard'>(initialView);
  // Ladder view has its own URL (/leaderboards); the parent keeps the address bar in sync
  useEffect(() => {
    onViewModeChange?.(viewMode);
  }, [viewMode, onViewModeChange]);
  const [activeRegion, setActiveRegion] = useState<RegionCode>(regionProp ?? 'VN2');
  /** Set when the last lookup moved to the player's own server (the picked one was wrong) */
  const [switchedFromRegion, setSwitchedFromRegion] = useState<RegionCode | null>(null);
  // Compare mode (two Riot IDs); a shared link carries them as ?vs=A&vs=B. `ids` seeds the form.
  const [compare, setCompare] = useState<{ ids: [string, string] | null } | null>(() => {
    const ids = typeof window !== 'undefined' ? readCompareIds(window.location.search) : null;
    return ids ? { ids } : null;
  });
  const activeRegionName = regionName(t(`region.${activeRegion}`));
  const [query, setQuery] = useState(initialQuery);

  // No profile until the user searches. Never show a generated profile by default.
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [apiError, setApiError] = useState('');
  const [expandedMatchIdx, setExpandedMatchIdx] = useState<number | null>(null);

  const [leakResult, setLeakResult] = useState<LeakFinderResult | null>(null);
  const [loadingLeak, setLoadingLeak] = useState(false);

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardIsDemo, setLeaderboardIsDemo] = useState(false);
  /** Set when the server answered with its saved ladder because Riot was unreachable */
  const [leaderboardSavedAt, setLeaderboardSavedAt] = useState<number | null>(null);
  /** 'division' = early season: nobody Master+ yet, rows come from the highest populated divisions */
  const [leaderboardScope, setLeaderboardScope] = useState<'apex' | 'division'>('apex');
  /** Riot answered, nobody is ranked yet (first hours of a set): an empty state, not an error */
  const [leaderboardEmpty, setLeaderboardEmpty] = useState(false);
  const [loadingLb, setLoadingLb] = useState(false);
  const [lbFailed, setLbFailed] = useState(false);
  const lbSeqRef = useRef(0);
  const showLbSkeleton = useDelayedLoading(loadingLb && leaderboard.length === 0);
  const [regionBusy, markRegionBusy] = useBusyUntilDataLands();

  const reqSeqRef = useRef(0);
  const prevLangRef = useRef<Language>(lang);

  const changeRegion = (nextReg: RegionCode) => {
    setActiveRegion(nextReg);
    onRegionChange?.(nextReg);
  };

  const loadPlayer = async (riotId: string, reg: RegionCode, targetLang: Language = lang) => {
    const trimmed = riotId.trim();
    if (!trimmed) {
      setProfile(null);
      setApiError('');
      return;
    }

    const seq = ++reqSeqRef.current;
    setLoadingProfile(true);
    setApiError('');
    setExpandedMatchIdx(null);

    try {
      const res = await fetchPlayerWithLang(reg, trimmed, targetLang);
      if (seq !== reqSeqRef.current) return;

      if (res.mode === 'live' && res.profile) {
        // The server finds the player's own TFT server: follow it when the picked one was wrong
        const loadedRegion = res.profile.region && res.profile.region !== reg ? res.profile.region : reg;
        setSwitchedFromRegion(loadedRegion !== reg ? reg : null);
        if (loadedRegion !== reg) changeRegion(loadedRegion);
        setProfile(normalizeProfileItems(res.profile, loadedRegion));
        onPlayerLoaded?.(res.profile.riotId || trimmed, loadedRegion);
      } else if (res.mode === 'error') {
        setProfile(null);
        const rawErr = res.error || '';
        const isRateLimit = /quá nhanh|giới hạn|thử lại sau|429|rate|too many/i.test(rawErr);
        const isNotFound = /không tìm thấy|not found|404|không tồn tại/i.test(rawErr);
        setApiError(
          isRateLimit ? t('players.errorRateLimit') : isNotFound ? t('players.errorNotFound') : riotUnavailable()
        );
      } else if (res.profile) {
        setProfile(normalizeProfileItems(res.profile, reg));
      } else {
        // No profile and no error: the API is unreachable. Never invent a sample player in its place.
        setProfile(null);
        setApiError(riotUnavailable());
      }
    } finally {
      if (seq === reqSeqRef.current) {
        setLoadingProfile(false);
      }
    }
  };

  const loadLeaderboard = async (reg: RegionCode) => {
    // Latest request wins: a slow VN2 answer must not overwrite the KR ladder picked after it
    const seq = ++lbSeqRef.current;
    setLoadingLb(true);
    setLbFailed(false);
    setLeaderboardEmpty(false);
    try {
      const res = await fetchRiotLeaderboard(reg);
      if (seq !== lbSeqRef.current) return;
      if (res.entries && res.entries.length > 0) {
        setLeaderboard(res.entries);
        setLeaderboardIsDemo(res.mode !== 'live');
        setLeaderboardSavedAt(res.stale && res.dataUpdatedAt ? res.dataUpdatedAt : null);
        setLeaderboardScope(res.scope ?? 'apex');
      } else {
        // Riot unreachable (e.g. the dev key expired): say so, never show a made-up ladder.
        // Riot reachable but nobody ranked yet: the empty state instead.
        setLeaderboard([]);
        setLeaderboardIsDemo(false);
        setLeaderboardEmpty(res.mode === 'live' && Boolean(res.empty));
        setLbFailed(res.mode !== 'live' || !res.empty);
      }
    } catch {
      if (seq === lbSeqRef.current) {
        setLeaderboard([]);
        setLbFailed(true);
      }
    } finally {
      if (seq === lbSeqRef.current) setLoadingLb(false);
    }
  };

  // Sync external region prop 2-way with search bar <select>
  useEffect(() => {
    if (regionProp && regionProp !== activeRegion) {
      setActiveRegion(regionProp);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on mount / prop change only; re-running on every region or query edit would refetch while typing
  }, [regionProp]);

  // Initial & external query sync
  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      loadPlayer(initialQuery, activeRegion, lang);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on mount / prop change only; re-running on every region or query edit would refetch while typing
  }, [initialQuery]);

  // Reload profile when language switches
  useEffect(() => {
    if (prevLangRef.current === lang) return;
    prevLangRef.current = lang;
    if (viewMode === 'profile' && profile) {
      const targetId = profile.riotId || query;
      if (targetId.trim()) {
        loadPlayer(targetId, activeRegion, lang);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on mount / prop change only; re-running on every region or query edit would refetch while typing
  }, [lang]);

  // Reload leaderboard when in leaderboard mode or region changes
  useEffect(() => {
    if (viewMode !== 'leaderboard') return;
    loadLeaderboard(activeRegion);
  }, [viewMode, activeRegion]);

  // Analyze the loaded profile whenever it or the language changes
  useEffect(() => {
    if (!profile) {
      setLeakResult(null);
      return;
    }
    let active = true;
    setLoadingLeak(true);
    requestLeakWithLang(profile, lang)
      .then((res) => {
        if (active) setLeakResult(res);
      })
      .catch(() => {
        // ignore fallback
      })
      .finally(() => {
        if (active) setLoadingLeak(false);
      });
    return () => {
      active = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only reacts to the language switch; profile is read, not watched
  }, [profile?.riotId, profile?.region, profile?.source, lang]);

  const localizedLeak = useMemo(
    () => (leakResult && profile ? ensureLocalizedLeakResult(leakResult, profile, lang) : null),
    [leakResult, profile, lang]
  );

  const handleInspectParticipant = (participantRiotId: string) => {
    if (!participantRiotId.includes('#')) return;
    setQuery(participantRiotId);
    setViewMode('profile');
    loadPlayer(participantRiotId, activeRegion, lang);
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setViewMode('profile');
    loadPlayer(query, activeRegion, lang);
  };

  const placementCounts = useMemo(() => {
    const counts = Array<number>(8).fill(0);
    for (const p of profile?.recentPlacements ?? []) {
      if (p >= 1 && p <= 8) counts[p - 1] += 1;
    }
    return counts;
  }, [profile?.recentPlacements]);

  const maxPlacementBucket = Math.max(...placementCounts, 1);
  const placementTotal = Math.max(1, placementCounts.reduce((a, b) => a + b, 0));

  const topSignatures = useMemo(() => {
    const champStats = new Map<string, { games: number; sumPlace: number }>();
    const traitCounts = new Map<string, number>();

    // Units and traits are looked up in the shown set's data: games from another set would count nothing
    for (const m of (profile?.matches ?? []).filter((x) => matchSetNumber(x) === tftData.setNumber)) {
      for (const u of m.units) {
        const cur = champStats.get(u.champId) ?? { games: 0, sumPlace: 0 };
        cur.games += 1;
        cur.sumPlace += m.placement;
        champStats.set(u.champId, cur);
      }
      for (const syn of calculateSynergies(m.units).filter((s) => s.style > 0)) {
        traitCounts.set(syn.trait.name, (traitCounts.get(syn.trait.name) ?? 0) + 1);
      }
    }

    const topChamps = Array.from(champStats.entries())
      .map(([champId, st]) => ({
        champId,
        games: st.games,
        avgPlace: Number((st.sumPlace / st.games).toFixed(2)),
      }))
      .sort((a, b) => b.games - a.games || a.avgPlace - b.avgPlace)
      .slice(0, 5);

    const topTraits = Array.from(traitCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return { topChamps, topTraits };
  }, [profile?.matches]);




  // Placement color by meaning only: amber for 1st, neutral for top 4, dim for bottom 4.
  const placeText = (p: number) =>
    p === 1 ? 'text-[#F5A623]' : p <= 4 ? 'text-[#E5E7EB]' : 'text-[#848B98]';

  const placeChip = (p: number) =>
    p === 1
      ? 'bg-[#F5A623]/15 text-[#F5A623]'
      : p <= 4
        ? 'bg-white/[0.06] text-[#E5E7EB]'
        : 'bg-white/[0.03] text-[#848B98]';

  const placeBar = (rank: number) =>
    rank === 1 ? '#F5A623' : rank <= 4 ? '#9CA3AF' : '#3A3F4B';

  const lpUnit = tx('LP', 'ĐNG');
  const goldSuffix = tx('g', 'v');

  const sectionTitle = 'text-[13px] font-semibold text-[#F3F4F6]';
  /** Secondary action at full size (empty / error states) */
  const quietActionBtn =
    'h-9 px-3.5 rounded-[8px] text-[13px] font-medium bg-[#1F222B] hover:bg-[#262A34] text-[#E5E7EB] inline-flex items-center cursor-pointer transition-colors';
  const ghostBtn =
    'h-7 px-2.5 rounded-[8px] text-[11px] font-medium bg-[#1F222B] hover:bg-[#262A34] text-[#E5E7EB] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors';

  const radarLabels: Record<keyof RadarScores, string> = {
    economy: tx('Economy', 'Kinh tế'),
    itemization: tx('Items', 'Trang bị'),
    flexibility: tx('Flexibility', 'Linh hoạt'),
    tempo: tx('Tempo', 'Nhịp độ'),
    endgame: tx('Endgame', 'Cuối trận'),
  };

  const earlySeasonLadder = leaderboardScope === 'division' && leaderboard.length > 0;
  /** Riot answered, nobody ranked yet: the locked-ladder splash replaces header and table */
  const showLadderSplash = leaderboard.length === 0 && !loadingLb && leaderboardEmpty;
  const showPodium = leaderboard.length >= 3 && !leaderboardIsDemo;
  // Server falls back to "Kỳ Thủ #N (puuid)" when it could not resolve the Riot ID
  const isUnresolvedLadderRow = (row: LeaderboardEntry) => /^(Kỳ Thủ #\d+|Top #\d+)/.test(row.riotId);
  const openLadderRow = (row: LeaderboardEntry) => {
    if (isUnresolvedLadderRow(row)) return;
    setQuery(row.riotId);
    setViewMode('profile');
    loadPlayer(row.riotId, activeRegion, lang);
  };
  /** tierKey is the English tier name (Challenger, Emerald…): localized via rank.*, plus I–IV below Master */
  const ladderTierLabel = (row: LeaderboardEntry) =>
    `${t(`rank.${row.tierKey.toUpperCase()}`)}${row.division ? ` ${row.division}` : ''}`;
  // Early-season rows always carry a tier + division (Lục Bảo IV), even when they share one tier
  const mixedTiers = earlySeasonLadder || new Set(leaderboard.map((r) => r.tierKey)).size > 1;
  // Riot's ladder keeps the last set's standings for a while after a launch
  const [ladderMayBeStale] = useState(
    () => LIVE_SET_RANKED_START_MS > 0 && Date.now() < LIVE_SET_RANKED_START_MS + LADDER_RESET_GRACE_MS
  );

  const leaderboardCard = (
    // Narrow column: 4 numeric columns stay close to the player name instead of the far edge
    <div className="space-y-3 max-w-[860px]">
      {leaderboardIsDemo && leaderboard.length > 0 && (
        <SampleNotice
          text={tx('Sample data, not the real ladder', 'Dữ liệu mẫu, không phải bảng xếp hạng thật')}
        />
      )}
      <div>
        {/* In-game ranked-screen header: key art band, top tier crest, poster title */}
        {!showLadderSplash && (
          <LadderHero
            crest={getRegaliaUrl(leaderboard[0]?.tierKey ?? 'Challenger')}
            kicker={tx('SET {set} · RANKED', 'MÙA {set} · XẾP HẠNG', { set: LIVE_SET_NUMBER })}
            title={
              earlySeasonLadder
                ? tx('Top {region}', 'Top {region}', { region: activeRegionName })
                : tx('Challenger {region}', 'Thách Đấu {region}', { region: activeRegionName })
            }
            subtitle={
              earlySeasonLadder
                ? tx(
                    'Nobody is Master yet: ranked by the highest tiers so far.',
                    'Chưa ai lên Cao Thủ, bảng xếp theo bậc cao nhất hiện có.'
                  )
                : ladderMayBeStale && leaderboard.length > 0
                  ? tx(
                      "Set {set} just launched: until Riot resets the ladder, it may still show last set's standings.",
                      'Mùa {set} vừa ra mắt: bảng có thể vẫn hiện thứ hạng mùa trước cho tới khi Riot làm mới.',
                      { set: LIVE_SET_NUMBER }
                    )
                  : undefined
            }
            chips={
              earlySeasonLadder
                ? [
                    { icon: getRegaliaUrl('Challenger'), label: tx('Challenger · not open yet', 'Thách Đấu · chưa mở') },
                    {
                      icon: getRegaliaUrl(leaderboard[0].tierKey),
                      label: tx('Highest: {tier}', 'Cao nhất: {tier}', { tier: ladderTierLabel(leaderboard[0]) }),
                    },
                  ]
                : undefined
            }
            aside={
              leaderboardSavedAt !== null
                ? tx('Updated {ago}', 'Cập nhật {ago}', {
                    ago: formatTimeAgo(new Date(leaderboardSavedAt).toISOString(), 'vi') ?? '',
                  })
                : undefined
            }
          />
        )}
        {showLadderSplash && (
          <LadderNotOpenYet
            setNumber={LIVE_SET_NUMBER}
            regionName={activeRegionName}
            tierName={(key) => t(`rank.${key}`)}
            compsHref={buildSitePath({ lang: langFromPathname(window.location.pathname), tab: 'comps', detail: null }).pathname}
            onLookup={() => setViewMode('profile')}
          />
        )}
        {showPodium && (
          <div className="mt-2.5">
            <LadderPodium
              rows={leaderboard.slice(0, 3)}
              tierLabel={ladderTierLabel}
              lpUnit={lpUnit}
              isUnresolved={isUnresolvedLadderRow}
              unresolvedLabel={tx('Name not loaded', 'Chưa có tên')}
              onOpen={openLadderRow}
            />
          </div>
        )}

        {/* Region switch with a ladder on screen: keep it, thin bar on top until the new one lands */}
        <div className={`relative overflow-x-auto mt-2 ${showLadderSplash ? 'hidden' : ''}`}>
          <FrameProgressBar
            active={loadingLb && leaderboard.length > 0}
            label={tx('Loading the ladder', 'Đang tải bảng xếp hạng')}
          />
          {/* One line per cell; narrow screens scroll the table sideways instead of wrapping tier names */}
          <table className="w-full min-w-[600px] whitespace-nowrap text-left border-collapse text-[13px]">
            <thead>
              <tr className="text-[11px] text-[#8B919C]">
                <th className="py-2 pl-2 pr-2 w-12 font-medium">#</th>
                <th className="py-2 px-2 font-medium">Riot ID</th>
                {mixedTiers && <th className="py-2 px-2 w-40 font-medium">{tx('Tier', 'Bậc')}</th>}
                <th className="py-2 px-2 w-20 text-right font-medium">{lpUnit}</th>
                {/* TFT league entries: wins = top-4 finishes, losses = bottom 4 (live ladder: ~60% for
                    Challengers, impossible as a 1st-place rate) */}
                <th className="py-2 px-2 w-28 text-right font-medium">
                  {tx('Top 4 / bottom 4', 'Top 4 / Bot 4')}
                </th>
                <th className="py-2 pl-2 pr-2 w-20 text-right font-medium">Top 4</th>
              </tr>
            </thead>
            <tbody className="">
              {showLbSkeleton && leaderboard.length === 0 && <LeaderboardSkeletonRows rows={12} />}
              {(showPodium ? leaderboard.slice(3) : leaderboard).map((row, i) => {
                const unresolved = isUnresolvedLadderRow(row);
                const open = () => openLadderRow(row);
                const zebra = i % 2 === 0 ? 'bg-white/[0.02]' : '';
                return (
                  <tr
                    key={`${row.rank}-${row.riotId}`}
                    tabIndex={unresolved ? -1 : 0}
                    onClick={open}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') open();
                    }}
                    className={`h-[42px] outline-none transition-colors ${zebra} ${
                      unresolved ? '' : 'hover:bg-white/[0.05] focus-visible:bg-white/[0.06] cursor-pointer'
                    }`}
                  >
                    {/* Poster rank number (Oswald), gold for #1 when there is no podium */}
                    <td
                      className={`pl-3 pr-2 font-['Oswald','Be_Vietnam_Pro',sans-serif] font-bold text-[16px] ${
                        row.rank === 1 ? 'text-[#E9C86F]' : 'text-[#8B919C]'
                      }`}
                    >
                      {row.rank}
                    </td>
                    <td className="px-2 truncate max-w-[320px]">
                      {unresolved ? (
                        <span className="text-[#848B98]">{tx('Name not loaded', 'Chưa có tên')}</span>
                      ) : (
                        <PlayerLink
                          region={activeRegion}
                          riotId={row.riotId}
                          onOpen={open}
                          className="font-medium text-[#F3F4F6] hover:underline"
                        >
                          {row.riotId}
                        </PlayerLink>
                      )}
                    </td>
                    {mixedTiers && (
                      <td className="px-2">
                        <span className="inline-flex items-center gap-1.5 text-[#D1D5DB]">
                          {getRegaliaUrl(row.tierKey) && (
                            <img src={getRegaliaUrl(row.tierKey)} alt="" className="w-5 h-5 object-contain" />
                          )}
                          {ladderTierLabel(row)}
                        </span>
                      </td>
                    )}
                    <td className="px-2 text-right font-mono-num text-[#F3F4F6]">{row.lp}</td>
                    <td className="px-2 text-right font-mono-num text-[#9CA3AF]">
                      {row.wins} / {row.losses}
                    </td>
                    <td className="pl-2 pr-2 text-right font-mono-num text-[#E5E7EB]">{row.winRate}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {leaderboard.length === 0 && loadingLb && !showLbSkeleton && (
            // First 300ms: keep the space, no text (a fast load must not flash anything)
            <div className="h-[480px]" />
          )}
          {leaderboard.length === 0 && loadingLb && (
            <LoadingStatus label={tx('Loading the ladder', 'Đang tải bảng xếp hạng')} />
          )}
          {leaderboard.length === 0 && !loadingLb && !leaderboardEmpty && (
            <div className="px-2 pt-14 pb-10 text-center">
              <p className="text-[17px] font-semibold text-[#F3F4F6]">
                {lbFailed ? tx('Riot is not responding', 'Riot đang không phản hồi') : tx('No data yet', 'Chưa có dữ liệu')}
              </p>
              <p className="mt-1.5 mb-4 text-[13px] text-[#9CA3AF]">
                {tx(
                  'The ladder comes straight from Riot. Try again in a few minutes.',
                  'Bảng xếp hạng lấy trực tiếp từ Riot. Thử lại sau ít phút.'
                )}
              </p>
              <button type="button" className={quietActionBtn} onClick={() => loadLeaderboard(activeRegion)}>
                {tx('Try again', 'Thử lại')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderProfile = (profile: PlayerProfile) => {
    const regaliaUrl = getRegaliaUrl(profile.tierKey || profile.tierName);
    const recent = profile.recentPlacements.slice(0, 20);
    // No games fetched: show dashes, not the server's neutral placeholders
    const hasGames = profile.recentPlacements.length > 0;
    const recentAvg = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : null;
    const pctOf = (pred: (p: number) => boolean) =>
      recent.length ? Math.round((recent.filter(pred).length / recent.length) * 100) : 0;
    const recentTop4 = pctOf((p) => p <= 4);
    const recentWins = pctOf((p) => p === 1);
    // Sets of the listed games, newest first (Set 18 games stay in the history after the Set 19 launch)
    const historySets = [...new Set(profile.matches.slice(0, 20).map(matchSetNumber))].sort((a, b) => b - a);
    if (historySets.length === 0) historySets.push(tftData.setNumber);

    return (
      // Loading another player while one is shown: keep it readable (no fade), thin bar on top
      <div className="relative space-y-3" aria-busy={loadingProfile}>
        <FrameProgressBar active={loadingProfile} label={tx('Loading profile', 'Đang tải hồ sơ')} />
        {profile.source === 'demo' && (
          <SampleNotice
            text={tx('Sample data, not a real profile', 'Dữ liệu mẫu, không phải hồ sơ thật')}
          />
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-3 items-start">
          {/* Left summary rail */}
          <aside className="bg-[#181B22] rounded-[10px] [&>*]:p-4">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                {profile.profileIconUrl && (
                  <img
                    src={profile.profileIconUrl}
                    alt=""
                    className="w-12 h-12 rounded-[8px] bg-[#111318] object-cover shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <h1 className="text-[15px] font-semibold text-[#F3F4F6] truncate">
                    {profile.riotId}
                  </h1>
                  <div className="flex items-center gap-1.5 text-[12px] text-[#D1D5DB] mt-0.5">
                    {regaliaUrl && (
                      <img
                        src={regaliaUrl}
                        alt=""
                        className="w-5 h-5 object-contain shrink-0"
                      />
                    )}
                    <span>
                      {locTierName(profile.tierName)} · <Num>{profile.lp}</Num> {lpUnit}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#9CA3AF] mt-0.5">
                    {profile.region}
                    {switchedFromRegion &&
                      ` · ${tx('Found on this server, not {from}', 'Tự chuyển từ {from}', {
                        from: regionName(t(`region.${switchedFromRegion}`)),
                      })}`}
                    {/* Riot unreachable: this is the last copy the site holds */}
                    {profile.stale && profile.dataUpdatedAt
                      ? ` · ${tx('Updated {ago}', 'Cập nhật {ago}', {
                          ago: formatTimeAgo(new Date(profile.dataUpdatedAt).toISOString(), 'vi') ?? '',
                        })}`
                      : null}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-x-7 gap-y-2">
                <Stat
                  label={tx('Avg place', 'Hạng TB')}
                  value={hasGames ? profile.avgPlace.toFixed(2) : '—'}
                  color={hasGames && profile.avgPlace <= 4.15 ? '#2DD4BF' : undefined}
                />
                <Stat label="Top 4" value={hasGames ? `${profile.top4Rate}%` : '—'} />
                <Stat label={tx('Win rate', 'Top 1')} value={hasGames ? `${profile.winRate}%` : '—'} />
              </div>
            </div>

            {localizedLeak && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className={sectionTitle}>{tx('Play style', 'Phong cách chơi')}</h3>
                  <EstimateTag />
                </div>
                <RadarChart5 scores={localizedLeak.radar} labels={radarLabels} />
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className={sectionTitle}>
                  {tx('Recent placements', 'Hạng các trận gần nhất')}
                </h3>
              </div>

              <div className="flex flex-wrap gap-1">
                {recent.map((p, idx) => (
                  <span
                    key={idx}
                    title={tx('Game {game}: place {place}', 'Trận {game}: hạng {place}', { game: idx + 1, place: p })}
                    className={`w-[26px] h-[26px] rounded-[4px] inline-flex items-center justify-center font-mono-num text-[12px] ${placeChip(
                      p
                    )}`}
                  >
                    {p}
                  </span>
                ))}
              </div>

              {recent.length > 0 && (
                <p className="text-[11px] text-[#9CA3AF]">
                  {tx('Avg', 'TB')}{' '}
                  <Num
                    className={recentAvg !== null && recentAvg <= 4.15 ? 'text-[#2DD4BF]' : 'text-[#F3F4F6]'}
                  >
                    {recentAvg?.toFixed(1)}
                  </Num>
                  {' · Top 4 '}
                  <Num className="text-[#F3F4F6]">{recentTop4}%</Num>
                  {tx(' · 1st ', ' · Hạng 1 ')}
                  <Num className="text-[#F3F4F6]">{recentWins}%</Num>
                </p>
              )}

              <div className="flex items-end gap-1.5">
                {placementCounts.map((cnt, idx) => {
                  const rank = idx + 1;
                  const barH = cnt > 0 ? Math.max(4, Math.round((cnt / maxPlacementBucket) * 40)) : 1;
                  return (
                    <div
                      key={rank}
                      className="flex-1 flex flex-col items-center gap-1"
                      title={tx('Place {rank}: {pct}%', 'Hạng {rank}: {pct}%', {
                        rank,
                        pct: Math.round((cnt / placementTotal) * 100),
                      })}
                    >
                      <div className="w-full h-10 flex items-end">
                        <div
                          className="w-full rounded-t-[2px]"
                          style={{ height: barH, backgroundColor: placeBar(rank) }}
                        />
                      </div>
                      <span className="text-[10px] font-mono-num text-[#848B98]">{rank}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className={sectionTitle}>
                {tx('Most played units and traits', 'Tướng và tộc/hệ hay dùng')}
              </h3>
              <div className="flex flex-wrap gap-2">
                {topSignatures.topChamps.map((tc) => (
                  <div key={tc.champId} className="flex flex-col items-center">
                    <ChampPortrait champId={tc.champId} size="xs" />
                    <span className="text-[10px] text-[#9CA3AF] mt-0.5">
                      <Num>{tc.avgPlace.toFixed(2)}</Num>
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {topSignatures.topTraits.map(([tName]) => {
                  const trObj = traitByName.get(tName);
                  return (
                    <TraitTooltipTrigger key={tName} traitNameOrId={tName}>
                      <EntityLink
                        kind="trait"
                        id={trObj?.apiName ?? tName}
                        className="inline-block leading-6 h-6 px-2 rounded-[6px] bg-[#1F222B] hover:bg-[#262A34] text-[11px] text-[#D1D5DB] hover:text-white cursor-pointer transition-colors"
                      >
                        {locName(trObj) || tName}
                      </EntityLink>
                    </TraitTooltipTrigger>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Right: areas to improve + match history */}
          <div className="space-y-3 min-w-0">
            {profile.source !== 'demo' && <RankHistoryChart region={profile.region} riotId={profile.riotId} />}
            <section className="bg-[#181B22] rounded-[10px]">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 pt-3">
                <h2 className={sectionTitle}>
                  {tx('Areas to improve', 'Điểm cần cải thiện')}
                </h2>
              </div>

              {localizedLeak ? (
                <>
                  <p className="px-4 pt-2 pb-3 text-[12px] text-[#D1D5DB]">
                    {cleanCopy(localizedLeak.headline)}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3">
                    {localizedLeak.leaks.map((lk, i) => {
                      const sevUi = formatLeakSeverity(lk.severity);
                      return (
                        <div key={i} className="p-4 space-y-1.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[12px] font-semibold text-[#F3F4F6]">
                              {cleanCopy(lk.title)}
                            </span>
                            <span className={`text-[11px] font-semibold shrink-0 ${sevUi.textClass}`}>
                              {sevUi.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#9CA3AF]">{cleanCopy(lk.evidence)}</div>
                          <div className="text-[11px] text-[#D1D5DB]">
                            <span className="font-medium text-[#F3F4F6]">
                              {tx('How to fix: ', 'Cách sửa: ')}
                            </span>
                            {cleanCopy(lk.fix)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : loadingLeak ? (
                <DelayedReveal className="min-h-[132px]">
                  <LeakSkeleton />
                  <LoadingStatus label={tx('Analyzing recent games', 'Đang phân tích các trận gần nhất')} />
                </DelayedReveal>
              ) : (
                <p className="px-4 pt-2 pb-4 text-[12px] text-[#9CA3AF]">
                  {tx('No analysis for this profile yet.', 'Chưa có phân tích cho hồ sơ này.')}
                </p>
              )}
            </section>

            <section className="bg-[#181B22] rounded-[10px] overflow-hidden">
              <div className="px-4 pt-3 pb-2">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className={sectionTitle}>{tx('Match history', 'Lịch sử trận')}</h2>
                  <span className="text-[11px] text-[#9CA3AF]">
                    {/* Each game's own set: right after a set launch the history mixes both */}
                    {tx('Set {set} · Ranked · 8 players', 'Mùa {set} · Xếp hạng · 8 người chơi', {
                      set: historySets.join(' / '),
                    })}
                  </span>
                </div>
              </div>

              <div className="">
                {profile.matches.slice(0, 20).map((m, idx) => {
                  const matchSet = matchSetNumber(m);
                  // A game from another set (e.g. Set 18 games after the Set 19 launch): the shown set's
                  // data can't draw its board, so the row names its set and offers that set's view instead
                  const otherSet = matchSet !== tftData.setNumber;
                  const matchSetKnown = SETS.some((st) => st.setNumber === matchSet);
                  const normUnits = otherSet ? [] : normalizeUnits(m.units);
                  const boardGold = calculateBoardGoldCost(normUnits);
                  const syns = calculateSynergies(normUnits).filter((s) => s.style > 0);
                  const sortedLobby = m.lobby
                    ? [...m.lobby].sort((a, b) => a.placement - b.placement)
                    : [];
                  const hasLobby = !otherSet && sortedLobby.length > 0;
                  const isExpanded = expandedMatchIdx === idx;
                  const displayCompName = otherSet
                    ? tx('Set {set} game', 'Trận Mùa {set}', { set: matchSet })
                    : localizeMatchCompName(m.compName, normUnits, lang);
                  const displayTimeAgo = localizeTimeAgo(m.timeAgo, lang);
                  const toggleLobby = () => {
                    if (!hasLobby) return;
                    setExpandedMatchIdx((prev) => (prev === idx ? null : idx));
                  };

                  return (
                    <div key={m.matchId ?? idx}>
                      <div className="px-4 py-3 flex flex-col md:flex-row md:items-center gap-3 hover:bg-[#1D2028] transition-colors">
                        <div className="flex md:flex-col items-baseline md:items-start gap-x-3 gap-y-0.5 md:w-24 shrink-0">
                          <div
                            className={`text-[18px] leading-none font-semibold font-mono-num ${placeText(
                              m.placement
                            )}`}
                          >
                            {m.placement}
                          </div>
                          <div className="text-[11px] text-[#9CA3AF]">
                            <Num>{m.duration}</Num> · {displayTimeAgo}
                          </div>
                        </div>

                        <div className="space-y-2 min-w-0 flex-1">
                          <div className="flex items-center gap-x-3 gap-y-1 flex-wrap">
                            {m.tacticianIcon && (
                              <img
                                src={m.tacticianIcon}
                                alt=""
                                className="w-5 h-5 rounded-[4px] object-cover"
                              />
                            )}
                            {hasLobby ? (
                              <button
                                type="button"
                                onClick={toggleLobby}
                                className="text-[13px] font-semibold text-[#F3F4F6] hover:underline text-left cursor-pointer"
                              >
                                {displayCompName}
                              </button>
                            ) : (
                              <span className="text-[13px] font-semibold text-[#F3F4F6]">
                                {displayCompName}
                              </span>
                            )}
                            <span className="text-[11px] text-[#9CA3AF]">
                              {tx('Lv', 'Cấp')} <Num>{m.level}</Num>
                            </span>
                            {!otherSet && (
                              <span
                                className="inline-flex items-center gap-1 text-[11px] text-[#9CA3AF]"
                                title={tx('Board value: {gold} gold', 'Tổng giá đội hình: {gold} vàng', {
                                  gold: boardGold,
                                })}
                              >
                                <TftGoldCoinIcon className="w-3 h-3 shrink-0" />
                                <Num className="text-[#F5A623]">{boardGold}</Num>
                              </span>
                            )}
                            {m.damageDealt > 0 && (
                              <span className="text-[11px] text-[#9CA3AF]">
                                <Num>{m.damageDealt}</Num> {tx('damage', 'sát thương')}
                              </span>
                            )}
                            <span
                              className="text-[11px] text-[#9CA3AF]"
                              title={tx('Unspent gold at the end', 'Vàng dư cuối trận')}
                            >
                              <Num>
                                {m.goldLeft}
                                {goldSuffix}
                              </Num>{' '}
                              {tx('left', 'dư')}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {(otherSet ? [] : m.augments).map((aid) => {
                              const aug = augmentById.get(aid);
                              if (!aug) return null;
                              return (
                                <AugmentTooltipTrigger key={aid} augmentId={aid}>
                                  <EntityLink
                                    kind="augment"
                                    id={aid}
                                    aria-label={locName(aug)}
                                    className="inline-block w-5 h-5 rounded-[4px] bg-[#111318] overflow-hidden shrink-0 cursor-pointer hover:opacity-80"
                                  >
                                    <img
                                      src={aug.icon}
                                      alt=""
                                      className="w-full h-full object-cover"
                                    />
                                  </EntityLink>
                                </AugmentTooltipTrigger>
                              );
                            })}
                            {syns.slice(0, 5).map((s) => (
                              <EntityLink
                                key={s.trait.apiName}
                                kind="trait"
                                id={s.trait.apiName}
                                className="inline-flex"
                              >
                                <TraitBadge
                                  activeTrait={s}
                                  compact
                                  className="cursor-pointer hover:text-white"
                                />
                              </EntityLink>
                            ))}
                          </div>

                          {otherSet ? (
                            matchSetKnown ? (
                              <button
                                type="button"
                                onClick={() => switchActiveSet(matchSet)}
                                className="text-[11px] text-[#9CA3AF] hover:text-[#E5E7EB] hover:underline cursor-pointer"
                              >
                                {tx('View this board in Set {set}', 'Xem đội hình này ở Mùa {set}', { set: matchSet })}
                              </button>
                            ) : (
                              <p className="text-[11px] text-[#9CA3AF]">
                                {tx('No Set {set} data on this site', 'Trang chưa có dữ liệu Mùa {set}', { set: matchSet })}
                              </p>
                            )
                          ) : (
                            <div className="flex items-center gap-1 overflow-x-auto xl:overflow-visible py-1">
                              {normUnits.map((u, uIdx) => (
                                <ChampPortrait
                                  key={`${u.champId}-${uIdx}`}
                                  champId={u.champId}
                                  stars={u.stars}
                                  items={u.items}
                                  luxElement={u.luxElement}
                                  size="xs"
                                />
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 md:justify-end shrink-0">
                          {hasLobby && (
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={toggleLobby}
                              className={ghostBtn}
                            >
                              <span>
                                {isExpanded
                                  ? tx('Collapse', 'Thu gọn')
                                  : tx('View all 8', 'Xem 8 nhà')}
                              </span>
                              <ChevronIcon
                                direction={isExpanded ? 'up' : 'down'}
                                className="w-3 h-3"
                              />
                            </button>
                          )}
                          {!otherSet && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenInBuilder(normUnits, `${displayCompName} (${profile.riotId})`)
                              }
                              className={ghostBtn}
                            >
                              {tx('Open builder', 'Mở Xếp bài')}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Expanded 8-player lobby */}
                      <AnimatePresence initial={false}>
                        {isExpanded && hasLobby && (
                          <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.12 }}
                            className="bg-[#14161C]"
                          >
                            <p className="px-4 pt-3 pb-2 text-[11px] text-[#9CA3AF]">
                              {tx(
                                'Select a Riot ID to open that profile. Hover units, items and augments for details.',
                                'Nhấn Riot ID để mở hồ sơ. Di chuột lên tướng, trang bị và lõi để xem chi tiết.'
                              )}
                            </p>

                            <div className="">
                              {sortedLobby.map((p) => {
                                const pNormUnits = normalizeUnits(p.units);
                                const pBoardGold = calculateBoardGoldCost(pNormUnits);
                                const pSyns = calculateSynergies(pNormUnits)
                                  .filter((s) => s.style > 0)
                                  .slice(0, 4);
                                const canLookup = p.riotId.includes('#');
                                const displayHandle = localizeParticipantHandle(p.riotId, lang);

                                return (
                                  <div
                                    key={`${p.placement}-${p.puuid ?? p.riotId}`}
                                    className={`px-4 py-2 grid grid-cols-[32px_1fr_auto] xl:grid-cols-[32px_160px_172px_minmax(0,1fr)_104px] gap-x-2 gap-y-1.5 items-center ${
                                      p.isMe ? 'bg-white/[0.04]' : ''
                                    }`}
                                  >
                                    <div className="flex items-center">
                                      <span
                                        className={`w-7 h-6 rounded-[4px] font-mono-num font-semibold text-[12px] inline-flex items-center justify-center ${placeChip(
                                          p.placement
                                        )}`}
                                      >
                                        {p.placement}
                                      </span>
                                    </div>

                                    <div className="min-w-0">
                                      {canLookup ? (
                                        <PlayerLink
                                          region={activeRegion}
                                          riotId={p.riotId}
                                          onOpen={() => handleInspectParticipant(p.riotId)}
                                          className="max-w-full text-left text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer text-[#F3F4F6] hover:underline"
                                        >
                                          <span className="truncate">{displayHandle}</span>
                                          {p.isMe && (
                                            <span className="px-1.5 py-[1px] rounded-[4px] bg-white/[0.08] text-[10px] font-medium text-[#D1D5DB] shrink-0">
                                              {tx('You', 'Bạn')}
                                            </span>
                                          )}
                                        </PlayerLink>
                                      ) : (
                                        <div className="text-[12px] font-medium text-[#9CA3AF] truncate">
                                          {displayHandle}
                                        </div>
                                      )}
                                      <div className="text-[11px] text-[#9CA3AF] mt-0.5 flex items-center gap-1.5 truncate">
                                        <span>
                                          {tx('Lv', 'Cấp')} <Num>{p.level}</Num>
                                        </span>
                                        <span
                                          className="inline-flex items-center gap-0.5 shrink-0"
                                          title={tx('Board value: {gold} gold', 'Giá đội hình: {gold} vàng', {
                                            gold: pBoardGold,
                                          })}
                                        >
                                          <TftGoldCoinIcon className="w-3 h-3 shrink-0" />
                                          <Num className="text-[#F5A623]">{pBoardGold}</Num>
                                        </span>
                                        <span
                                          title={tx('Gold left', 'Vàng dư')}
                                          className="truncate"
                                        >
                                          <Num>
                                            {p.goldLeft}
                                            {goldSuffix}
                                          </Num>{' '}
                                          {tx('left', 'dư')}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="col-span-3 xl:col-span-1 flex flex-wrap items-center gap-1 min-w-0">
                                      {p.augments.map((aid) => {
                                        const aug = augmentById.get(aid);
                                        if (!aug) return null;
                                        return (
                                          <AugmentTooltipTrigger key={aid} augmentId={aid}>
                                            <EntityLink
                                              kind="augment"
                                              id={aid}
                                              aria-label={locName(aug)}
                                              className="inline-block w-4 h-4 rounded-[3px] bg-[#181B22] overflow-hidden shrink-0 cursor-pointer hover:opacity-80"
                                            >
                                              <img
                                                src={aug.icon}
                                                alt=""
                                                className="w-full h-full object-cover"
                                              />
                                            </EntityLink>
                                          </AugmentTooltipTrigger>
                                        );
                                      })}
                                      {pSyns.map((s) => (
                                        <EntityLink
                                          key={s.trait.apiName}
                                          kind="trait"
                                          id={s.trait.apiName}
                                          className="inline-flex"
                                        >
                                          <TraitBadge
                                            activeTrait={s}
                                            compact
                                            className="cursor-pointer hover:text-white"
                                          />
                                        </EntityLink>
                                      ))}
                                    </div>

                                    <div className="col-span-2 xl:col-span-1 min-w-0">
                                      <div className="flex items-center gap-1 overflow-x-auto xl:overflow-visible py-1">
                                        {pNormUnits.map((u, uIdx) => (
                                          <ChampPortrait
                                            key={`${u.champId}-${uIdx}`}
                                            champId={u.champId}
                                            stars={u.stars}
                                            items={u.items}
                                            luxElement={u.luxElement}
                                            size="xs"
                                          />
                                        ))}
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-end">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const traitSummary =
                                            pSyns
                                              .slice(0, 2)
                                              .map((s) => `${s.count} ${locName(s.trait)}`)
                                              .join(' ') || tx('Lv {level}', 'Cấp {level}', { level: p.level });
                                          onOpenInBuilder(
                                            pNormUnits,
                                            `${p.placement}. ${displayHandle} (${traitSummary})`
                                          );
                                        }}
                                        className={ghostBtn}
                                      >
                                        {tx('Open builder', 'Mở Xếp bài')}
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  };

  let content: React.ReactNode;
  if (viewMode === 'leaderboard') {
    content = leaderboardCard;
  } else if (apiError) {
    content = (
      <TacticalStateView
        variant="error"
        title={tx('Player not found on {region}', 'Không tìm thấy kỳ thủ trên máy chủ {region}', {
          region: activeRegion,
        })}
        subtitle={apiError}
        actionLabel={tx('Try again', 'Thử lại')}
        onAction={() => loadPlayer(query, activeRegion, lang)}
      />
    );
  } else if (!profile) {
    content = loadingProfile ? (
      <DelayedReveal className="min-h-[560px]">
        <PlayerProfileSkeleton />
        <LoadingStatus label={tx('Loading profile', 'Đang tải hồ sơ')} />
      </DelayedReveal>
    ) : (
      <TacticalStateView
        variant="empty-search"
        title={tx('Enter a Riot ID', 'Nhập Riot ID để tra cứu')}
        subtitle={tx(
          'For example Name#TAG. The server is found for you.',
          'Ví dụ Tên#TAG. Máy chủ được tự nhận.'
        )}
        actionLabel={tx('View {region} ladder', 'Xem bảng xếp hạng {region}', { region: activeRegionName })}
        onAction={() => setViewMode('leaderboard')}
      />
    );
  } else {
    content = renderProfile(profile);
  }

  if (compare) {
    return (
      <ComparePlayers
        region={activeRegion}
        onRegionChange={changeRegion}
        initialIds={compare.ids}
        onOpenProfile={(riotId) => {
          setCompare(null);
          setQuery(riotId);
          setViewMode('profile');
          loadPlayer(riotId, activeRegion, lang);
          window.scrollTo({ top: 0, behavior: scrollBehavior() });
        }}
        onExit={() => setCompare(null)}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col lg:flex-row gap-2 lg:items-center justify-between">
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2 flex-1 lg:max-w-2xl">
          <TftSelect<RegionCode>
            value={activeRegion}
            onChange={(next) => {
              markRegionBusy();
              changeRegion(next);
              if (viewMode === 'leaderboard') {
                loadLeaderboard(next);
              }
            }}
            busy={regionBusy}
            ariaLabel={tx('Select region', 'Chọn máy chủ')}
            options={REGIONS.map((r) => ({
              value: r,
              label: regionName(t(`region.${r}`)),
              menuLabel: (
                <span className="inline-flex items-baseline gap-2">
                  <span>{regionName(t(`region.${r}`))}</span>
                  <span className="font-mono-num text-[11px] text-[#848B98]">{r}</span>
                </span>
              ),
            }))}
            className="sm:w-44 justify-between"
          />

          <TftSearchInput
            value={query}
            onChange={setQuery}
            placeholder={tx('Riot ID, e.g. Name#TAG', 'Riot ID, ví dụ Tên#TAG')}
            aria-label="Riot ID"
            wrapperClassName="flex-1"
          />

          <button
            type="submit"
            disabled={loadingProfile}
            aria-busy={loadingProfile}
            className="btn-primary relative h-9 px-4 text-[13px] shrink-0"
          >
            {/* Spinner takes the label's place; the label stays (invisible) so the button keeps its width */}
            <span className={loadingProfile ? 'invisible' : undefined}>{t('players.searchBtn')}</span>
            {loadingProfile && (
              <span className="absolute inset-0 grid place-items-center">
                <ButtonSpinner />
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setCompare({ ids: profile && profile.source !== 'demo' ? [profile.riotId, ''] : null })}
            className="h-9 px-3 rounded-[8px] text-[13px] font-medium bg-[#1F222B] hover:bg-[#262A34] text-[#E5E7EB] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {tx('Compare', 'So sánh')}
          </button>
        </form>

        <TftSegmented<'profile' | 'leaderboard'>
          value={viewMode}
          onChange={setViewMode}
          size="md"
          ariaLabel={tx('View mode', 'Chế độ xem')}
          className="shrink-0 self-start lg:self-auto"
          options={[
            { value: 'profile', label: tx('Profile', 'Hồ sơ') },
            {
              value: 'leaderboard',
              label: earlySeasonLadder
                ? tx('Top {region}', 'Top {region}', { region: activeRegionName })
                : tx('Challenger {region}', 'Thách Đấu {region}', { region: activeRegionName }),
            },
          ]}
        />
      </div>

      {content}
    </div>
  );
};

/* ---------------- SMALL PARTS ---------------- */

const Num: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => <span className={`font-mono-num ${className}`}>{children}</span>;

const EstimateTag: React.FC = () => (
  <span className="px-1.5 py-[1px] rounded-[4px] bg-white/[0.06] text-[10px] font-medium text-[#9CA3AF] shrink-0">
    {tx('Estimate', 'Ước tính')}
  </span>
);

/** Riot's API is unreachable (expired dev key, outage): an honest message, never sample data. Copy names our system, not Riot (owner, 2026-12-02). */
function riotUnavailable(): string {
  return tx("The system couldn't load the data. Try again in a few minutes.", 'Hệ thống chưa lấy được dữ liệu. Thử lại sau ít phút.');
}

const SampleNotice: React.FC<{ text: string }> = ({ text }) => (
  <div
    role="status"
    className="px-3 py-2 rounded-[8px] bg-white/[0.05] text-[12px] text-[#D1D5DB]"
  >
    {text}
  </div>
);

const Stat: React.FC<{ label: string; value: string; color?: string }> = ({
  label,
  value,
  color,
}) => (
  <div>
    <div className="text-[11px] text-[#9CA3AF]">{label}</div>
    <div
      className="font-mono-num text-[16px] font-semibold text-[#F3F4F6] mt-0.5"
      style={color ? { color } : undefined}
    >
      {value}
    </div>
  </div>
);

/* ---------------- 5-AXIS RADAR CHART ---------------- */

const RadarChart5: React.FC<{
  scores: RadarScores;
  labels: Record<keyof RadarScores, string>;
}> = ({ scores, labels }) => {
  const axes: { key: keyof RadarScores; label: string }[] = [
    { key: 'economy', label: labels.economy },
    { key: 'itemization', label: labels.itemization },
    { key: 'flexibility', label: labels.flexibility },
    { key: 'tempo', label: labels.tempo },
    { key: 'endgame', label: labels.endgame },
  ];

  const cx = 144;
  const cy = 96;
  const maxR = 50;

  const pointAt = (idx: number, val01: number) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / axes.length;
    return [cx + Math.cos(angle) * maxR * val01, cy + Math.sin(angle) * maxR * val01];
  };

  const rings = [0.33, 0.66, 1.0];
  const dataPoints = axes
    .map((ax, idx) => pointAt(idx, Math.max(0.15, (scores[ax.key] || 50) / 100)).join(','))
    .join(' ');

  return (
    <svg viewBox="0 0 288 188" className="w-full h-44" role="img" aria-label="Radar">
      {rings.map((r) => {
        const poly = axes.map((_, i) => pointAt(i, r).join(',')).join(' ');
        return <polygon key={r} points={poly} fill="none" stroke="#262A34" strokeWidth="1" />;
      })}
      {axes.map((ax, idx) => {
        const [x, y] = pointAt(idx, 1);
        const [lx, ly] = pointAt(idx, idx === 0 ? 1.28 : 1.2);
        const anchor = Math.abs(lx - cx) < 4 ? 'middle' : lx > cx ? 'start' : 'end';
        return (
          <g key={ax.key}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="#262A34" strokeWidth="1" />
            <text
              x={lx}
              y={ly}
              textAnchor={anchor}
              dominantBaseline="middle"
              fill="#9CA3AF"
              fontSize="10"
              fontWeight="500"
            >
              {ax.label} ({scores[ax.key]})
            </text>
          </g>
        );
      })}
      <polygon
        points={dataPoints}
        fill="#D1D5DB"
        fillOpacity="0.12"
        stroke="#D1D5DB"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {axes.map((ax, idx) => {
        const [px, py] = pointAt(idx, Math.max(0.15, (scores[ax.key] || 50) / 100));
        return <circle key={ax.key} cx={px} cy={py} r="2.5" fill="#F3F4F6" />;
      })}
    </svg>
  );
};
