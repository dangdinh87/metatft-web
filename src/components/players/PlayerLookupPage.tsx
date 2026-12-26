import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RegionFlag, regionName } from '../Navbar';
import {
  calculateSynergies,
  champById,
  getRegaliaUrl,
  resolveCanonicalItemId,
  tftData,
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
  RegionCode,
} from '../../types/tft';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { formatTimeAgo } from '../../utils/timeAgo';
import { buildSitePath } from '../../lib/seo/site-routes';
import { langFromPathname } from '../../lib/seo/site-config';
import { LadderNotOpenYet } from './ladder-not-open-yet';
import { challengerState, readChallengerFailed } from './ladder-challenger-state';
import { hasRiotTag, lookupErrorKind, triedRiotId, type LookupErrorKind } from './player-lookup-error';
import { LadderHero } from './ladder-hero';
import { profileIconUrl } from '../../lib/riot/profile-icon-url';
import {
  fetchRiotLeaderboard,
  fetchTftPlayer,
  requestLeakFinder,
  retryWhenOnline,
  type LoadFailure,
} from '../../utils/apiClient';
import { TacticalStateView } from '../primitives/TacticalStateView';
import { TftSelect } from '../primitives/TftSelect';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSegmented } from '../primitives/TftSegmented';
import { PlayerLink } from '../common/PlayerLink';
import { ComparePlayers } from './ComparePlayers';
import { ProfileView } from './player-profile/ProfileView';
import type { MatchListHelpers } from './player-profile/ProfileMatchList';
import { readCompareIds } from '../../lib/players/compare';
import { LeaderboardSkeletonRows, PlayerProfileSkeleton } from '../common/page-skeletons';
import { ButtonSpinner, DelayedReveal, FrameProgressBar, LoadingStatus } from '../primitives/loading-states';
import { useDelayedLoading } from '../../lib/use-delayed-loading';
import { useBusyUntilDataLands } from '../../lib/use-busy-until-data-lands';
import { scrollBehavior } from '../../lib/ui/scroll-behavior';
import { track } from '../../lib/track';
import { orderTraits } from '../../lib/trait-order';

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
 * Localizes relative timestamps on the client: the server or a cached/demo profile may send either
 * Vietnamese ("3 giờ trước") or English ("3h ago"); both are re-read and shown in the page's locale.
 */
function localizeTimeAgo(raw: string): string {
  if (!raw) return '';
  const s = raw.trim();
  if (/^(vừa xong|just now)$/i.test(s)) return tx('Just now', 'Vừa xong');
  if (/^(hôm qua|yesterday)$/i.test(s)) return tx('Yesterday', 'Hôm qua');
  const m = s.match(/^(\d+)\s*(phút|giờ|ngày|tuần|m|h|d|w)(?:\s*(?:trước|ago))?$/i);
  if (!m) return s;
  const n = m[1];
  switch (m[2].toLowerCase()) {
    case 'phút':
    case 'm':
      return tx('{n}m ago', '{n} phút trước', { n });
    case 'giờ':
    case 'h':
      return tx('{n}h ago', '{n} giờ trước', { n });
    case 'ngày':
    case 'd':
      return tx('{n}d ago', '{n} ngày trước', { n });
    default:
      return tx('{n}w ago', '{n} tuần trước', { n });
  }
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
    const syns = orderTraits(calculateSynergies(units)).filter((s) => s.style > 0);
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
  const { lang, t } = useLanguage();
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
  /** 'missing': no such player (or a malformed Riot ID); 'unavailable': the lookup failed, retry later */
  const [apiError, setApiError] = useState<{ failure: LoadFailure; kind: LookupErrorKind; message: string } | null>(null);
  /** The lookup a retry repeats (the search box may have been edited since) */
  const lastLookupRef = useRef<{ riotId: string; reg: RegionCode } | null>(null);

  const [leakResult, setLeakResult] = useState<LeakFinderResult | null>(null);
  const [, setLoadingLeak] = useState(false);

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardIsDemo, setLeaderboardIsDemo] = useState(false);
  /** Set when the server answered with its saved ladder because Riot was unreachable */
  const [leaderboardSavedAt, setLeaderboardSavedAt] = useState<number | null>(null);
  /** 'division' = early season: nobody Master+ yet, rows come from the highest populated divisions */
  const [leaderboardScope, setLeaderboardScope] = useState<'apex' | 'division'>('apex');
  /** Riot answered, nobody is ranked yet (first hours of a set): an empty state, not an error */
  const [leaderboardEmpty, setLeaderboardEmpty] = useState(false);
  /** The server's word on the Challenger call (ladder-challenger-state.ts); undefined = it did not say */
  const [challengerFailed, setChallengerFailed] = useState<boolean | undefined>(undefined);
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
      setApiError(null);
      return;
    }

    const seq = ++reqSeqRef.current;
    lastLookupRef.current = { riotId: trimmed, reg };
    setLoadingProfile(true);
    setApiError(null);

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
      } else if (res.failure === 'missing') {
        // The server said so (404, or a Riot ID it cannot read): the only case that may say "not found".
        // Keep what it tried: typed without #TAG, the server guessed the region's default tag (audit P2-17)
        setProfile(null);
        const kind = lookupErrorKind({ failure: 'missing', status: statusOf(res), code: res.code, error: res.error, online: isOnline() });
        setApiError({
          failure: 'missing',
          kind,
          message: notFoundMessage(kind, trimmed, res.riotIdTried ?? triedRiotId(res.error), res.tagAssumed === true),
        });
      } else if (res.profile) {
        setProfile(normalizeProfileItems(res.profile, reg));
      } else {
        // 5xx, rate limit, offline, timeout, or nothing stored: a load failure, never "not found" and
        // never a sample player in its place. The title says which (lookup-error kinds).
        setProfile(null);
        const kind = lookupErrorKind({ failure: 'unavailable', status: statusOf(res), code: res.code, error: res.error, online: isOnline() });
        setApiError({ failure: 'unavailable', kind, message: unavailableMessage(kind, t('players.errorRateLimit')) });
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
      const cf = readChallengerFailed(res);
      setChallengerFailed(cf);
      if (res.entries && res.entries.length > 0) {
        setLeaderboard(res.entries);
        setLeaderboardIsDemo(res.mode !== 'live');
        // The ladder is the server's saved copy (cron / background refresh): always say how fresh it is
        setLeaderboardSavedAt(res.dataUpdatedAt ?? null);
        setLeaderboardScope(res.scope ?? 'apex');
      } else {
        // Riot unreachable (e.g. the dev key expired): say so, never show a made-up ladder.
        // Riot reachable but nobody ranked yet: the empty state instead.
        setLeaderboard([]);
        setLeaderboardIsDemo(false);
        // "Not open yet" only when Riot answered every apex call: a failed Challenger call is a load failure
        const reallyEmpty = res.mode === 'live' && Boolean(res.empty) && cf !== true;
        setLeaderboardEmpty(reallyEmpty);
        setLbFailed(!reallyEmpty);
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

  const retryLookup = () => {
    const last = lastLookupRef.current;
    if (last) loadPlayer(last.riotId, last.reg, lang);
  };
  // A lookup that failed while offline runs again once the connection is back
  const lookupUnavailable = apiError?.failure === 'unavailable';
  useEffect(() => {
    if (!lookupUnavailable) return;
    return retryWhenOnline(retryLookup);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- retryLookup is re-created every render; it reads the lookup to repeat from a ref
  }, [lookupUnavailable]);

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
    track('player_search'); // never the Riot ID
    setViewMode('profile');
    loadPlayer(query, activeRegion, lang);
  };

  const lpUnit = tx('LP', 'ĐNG');

  /** Secondary action at full size (empty / error states) */
  const quietActionBtn =
    'h-9 px-3.5 rounded-[8px] text-[13px] font-medium bg-[#1F222B] hover:bg-[#262A34] text-[#E5E7EB] inline-flex items-center cursor-pointer transition-colors';

  const earlySeasonLadder = leaderboardScope === 'division' && leaderboard.length > 0;
  /** Riot answered, nobody ranked yet: the locked-ladder splash replaces header and table */
  const showLadderSplash = leaderboard.length === 0 && !loadingLb && leaderboardEmpty;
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
  // Early in a set the top populated tier can be GM, Master or lower: never title that "Thách Đấu". But a
  // ladder that starts lower only says "nobody is Challenger yet" when Riot answered the Challenger call
  // (audit 10/12/2026 P2-18): a failed call is said as such, an unknown one claims nothing.
  const challenger = challengerState(leaderboard, challengerFailed);
  const challengerNotOpen = challenger === 'not-open';
  const topNotChallenger = challenger !== 'present' && leaderboard.length > 0;
  // Riot's ladder keeps the last set's standings for a while after a launch
  const [ladderMayBeStale] = useState(
    () => LIVE_SET_RANKED_START_MS > 0 && Date.now() < LIVE_SET_RANKED_START_MS + LADDER_RESET_GRACE_MS
  );

  const leaderboardCard = (
    // Full content width, like the other ranking pages (owner, 03/12)
    <div className="space-y-3">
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
              topNotChallenger
                ? tx('Top {region}', 'Top {region}', { region: activeRegionName })
                : tx('Challenger {region}', 'Thách Đấu {region}', { region: activeRegionName })
            }
            subtitle={
              challenger === 'failed'
                ? tx(
                    'The Challenger tier did not load: the ladder starts at the highest tier that did.',
                    'Chưa tải được bậc Thách Đấu: bảng bắt đầu từ bậc cao nhất tải được.'
                  )
                : earlySeasonLadder && challengerNotOpen
                ? tx(
                    'Nobody is Master yet: ranked by the highest tiers so far.',
                    'Chưa ai lên Cao Thủ, bảng xếp theo bậc cao nhất hiện có.'
                  )
                : challengerNotOpen
                  ? tx(
                      'Nobody is Challenger yet: ranked by the highest tiers so far.',
                      'Chưa ai lên Thách Đấu, bảng xếp theo bậc cao nhất hiện có.'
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
              topNotChallenger
                ? [
                    ...(challengerNotOpen
                      ? [{ icon: getRegaliaUrl('Challenger'), label: tx('Challenger · not open yet', 'Thách Đấu · chưa mở') }]
                      : challenger === 'failed'
                        ? [{ icon: getRegaliaUrl('Challenger'), label: tx('Challenger · did not load', 'Thách Đấu · chưa tải được') }]
                        : []),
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

        {/* Region switch with a ladder on screen: keep it, thin bar on top until the new one lands */}
        <div className={`relative overflow-x-auto mt-2 ${showLadderSplash ? 'hidden' : ''}`}>
          <FrameProgressBar
            active={loadingLb && leaderboard.length > 0}
            label={tx('Loading the ladder', 'Đang tải bảng xếp hạng')}
          />
          {/* One line per cell. Phones: #, name, LP and top 4 rate fill the screen; the tier word goes (the crest sits
              beside the LP) and so does the win/loss count, which used to hide the LP past the right edge */}
          <table className="w-full sm:min-w-[600px] whitespace-nowrap text-left border-collapse text-[13px]">
            <thead>
              <tr className="text-[11px] text-[#8B919C]">
                <th className="py-2 pl-2 pr-2 w-10 sm:w-12 font-medium">#</th>
                <th className="py-2 px-2 font-medium">Riot ID</th>
                {/* Always shown: early in a set the ladder mixes Master, Diamond I, II… (owner, 05/12) */}
                <th className="max-sm:hidden py-2 px-2 w-40 font-medium">{tx('Tier', 'Bậc')}</th>
                <th className="py-2 px-2 w-20 text-right font-medium">{lpUnit}</th>
                {/* TFT league entries: wins = top-4 finishes, losses = bottom 4 (live ladder: ~60% for
                    Challengers, impossible as a 1st-place rate) */}
                <th className="max-sm:hidden py-2 px-2 w-28 text-right font-medium">
                  {tx('Top 4 / bottom 4', 'Top 4 / Bot 4')}
                </th>
                <th className="py-2 pl-2 pr-2 w-14 sm:w-20 text-right font-medium">Top 4</th>
              </tr>
            </thead>
            <tbody className="">
              {showLbSkeleton && leaderboard.length === 0 && <LeaderboardSkeletonRows rows={12} />}
              {leaderboard.map((row, i) => {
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
                    {/* Poster rank number (Oswald), gold for #1 */}
                    <td
                      className={`pl-3 pr-2 font-['Oswald','Be_Vietnam_Pro',sans-serif] font-bold text-[16px] ${
                        row.rank === 1 ? 'text-[#E9C86F]' : 'text-[#8B919C]'
                      }`}
                    >
                      {row.rank}
                    </td>
                    <td className="px-2 max-sm:w-full max-w-0 sm:max-w-[360px]">
                      <span className="flex items-center gap-2.5 min-w-0">
                        {/* The player's Riot profile icon (empty fill while it has none yet) */}
                        {row.profileIconId !== undefined ? (
                          <img
                            src={profileIconUrl(row.profileIconId)}
                            alt=""
                            loading="lazy"
                            className="w-7 h-7 rounded-[8px] object-cover bg-[#111318] shrink-0"
                          />
                        ) : (
                          <span className="w-7 h-7 rounded-[8px] bg-[#1F222B] shrink-0" />
                        )}
                        {unresolved ? (
                          <span className="truncate text-[#848B98]">{tx('Name not loaded', 'Chưa có tên')}</span>
                        ) : (
                          <PlayerLink
                            region={activeRegion}
                            riotId={row.riotId}
                            onOpen={open}
                            className="block min-w-0 truncate font-medium text-[#F3F4F6] hover:underline"
                          >
                            {row.riotId}
                          </PlayerLink>
                        )}
                      </span>
                    </td>
                    <td className="max-sm:hidden px-2">
                      <span className="inline-flex items-center gap-1.5 text-[#D1D5DB]">
                        {getRegaliaUrl(row.tierKey) && (
                          <img src={getRegaliaUrl(row.tierKey)} alt="" className="w-5 h-5 object-contain" />
                        )}
                        {ladderTierLabel(row)}
                      </span>
                    </td>
                    <td className="px-2 text-right font-mono-num text-[#F3F4F6]">
                      <span className="inline-flex items-center justify-end gap-1.5 align-middle">
                        {getRegaliaUrl(row.tierKey) && (
                          <img src={getRegaliaUrl(row.tierKey)} alt={ladderTierLabel(row)} className="sm:hidden w-5 h-5 object-contain" />
                        )}
                        {row.lp}
                      </span>
                    </td>
                    <td className="max-sm:hidden px-2 text-right font-mono-num text-[#9CA3AF]">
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

  const profileHelpers: MatchListHelpers = {
    normalizeUnits,
    matchSetNumber,
    compName: (raw, units) => localizeMatchCompName(raw, units, lang),
    timeAgo: (raw) => localizeTimeAgo(raw),
    handle: (riotId) => localizeParticipantHandle(riotId, lang),
    setKnown: (set) => SETS.some((st) => st.setNumber === set),
    switchSet: switchActiveSet,
  };

  const renderProfile = (profile: PlayerProfile) => {
    // Only real weaknesses from the server analysis; the "good" items say nothing actionable
    const leaks = (localizedLeak?.leaks ?? [])
      .filter((lk) => !/^(TỐT|GOOD)$/i.test((lk.severity || '').trim()))
      .map((lk) => ({ title: cleanCopy(lk.title), evidence: cleanCopy(lk.evidence), fix: cleanCopy(lk.fix) }));
    const noteParts: string[] = [];
    if (switchedFromRegion)
      noteParts.push(
        tx('Found on this server, not {from}', 'Tự chuyển từ {from}', {
          from: regionName(t(`region.${switchedFromRegion}`)),
        })
      );
    // Riot unreachable: this is the last copy the site holds
    if (profile.stale && profile.dataUpdatedAt)
      noteParts.push(
        tx('Updated {ago}', 'Cập nhật {ago}', {
          ago: formatTimeAgo(new Date(profile.dataUpdatedAt).toISOString(), 'vi') ?? '',
        })
      );

    return (
      // Loading another player while one is shown: keep it readable (no fade), thin bar on top
      <div className="relative space-y-3" aria-busy={loadingProfile}>
        <FrameProgressBar active={loadingProfile} label={tx('Loading profile', 'Đang tải hồ sơ')} />
        {profile.source === 'demo' && (
          <SampleNotice text={tx('Sample data, not a real profile', 'Dữ liệu mẫu, không phải hồ sơ thật')} />
        )}
        <ProfileView
          key={`${profile.region}:${profile.riotId}`}
          profile={profile}
          helpers={profileHelpers}
          leaks={leaks}
          note={noteParts.join(' · ') || undefined}
          onInspect={handleInspectParticipant}
          onOpenInBuilder={onOpenInBuilder}
        />
      </div>
    );
  };

  let content: React.ReactNode;
  if (viewMode === 'leaderboard') {
    content = leaderboardCard;
  } else if (apiError?.failure === 'unavailable') {
    content = (
      <TacticalStateView
        variant="unavailable"
        title={unavailableTitle(apiError.kind)}
        subtitle={apiError.message}
        actionLabel={tx('Retry', 'Thử lại')}
        onAction={retryLookup}
      />
    );
  } else if (apiError) {
    content = (
      <TacticalStateView
        variant="error"
        title={
          apiError.kind === 'invalid'
            ? tx('That Riot ID is not valid', 'Riot ID chưa đúng định dạng')
            : tx('Player not found on {region}', 'Không tìm thấy kỳ thủ trên máy chủ {region}', {
                region: activeRegion,
              })
        }
        subtitle={apiError.message}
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
      {/* The lookup screen has no visible title (the ladder and profile bring their own h1) */}
      {viewMode !== 'leaderboard' && !profile && (
        <h1 className="sr-only">{tx('TFT player lookup', 'Tra cứu kỳ thủ ĐTCL')}</h1>
      )}
      <div className="flex flex-col lg:flex-row gap-2 lg:items-center justify-between">
        {/* Phones: search on the first line, then server · Tra cứu · So sánh on the second (four full-width rows
            pushed the profile and the ladder below the middle of the screen) */}
        <form onSubmit={handleSearch} className="flex flex-wrap sm:flex-nowrap gap-2 flex-1 lg:max-w-2xl">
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
              icon: <RegionFlag region={r} />,
              menuLabel: (
                <span className="inline-flex items-baseline gap-2">
                  <span>{regionName(t(`region.${r}`))}</span>
                  <span className="font-mono-num text-[11px] text-[#848B98]">{r}</span>
                </span>
              ),
            }))}
            className="max-sm:flex-1 max-sm:min-w-0 sm:w-44 justify-between"
          />

          <TftSearchInput
            value={query}
            onChange={setQuery}
            placeholder={tx('Riot ID, e.g. Name#TAG', 'Riot ID, ví dụ Tên#TAG')}
            aria-label="Riot ID"
            wrapperClassName="max-sm:order-first max-sm:basis-full flex-1"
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
              // Fixed label: the ladder scope (apex vs early-season division) only loads when
              // the tab opens, so a data-driven label flipped under the user's cursor. No region
              // either: the server picker sits in this same row, and the hero title names it.
              label: tx('Ladder', 'Bảng xếp hạng'),
            },
          ]}
        />
      </div>

      {content}
    </div>
  );
};

/* ---------------- SMALL PARTS ---------------- */

/** Riot's API is unreachable (expired dev key, outage): an honest message, never sample data. Copy names our system, not Riot (owner, 2026-12-02). */
function riotUnavailable(): string {
  return tx("The system couldn't load the data. Try again in a few minutes.", 'Hệ thống chưa lấy được dữ liệu. Thử lại sau ít phút.');
}

/** HTTP status of a lookup, when the API client passes it on (older builds leave it out). */
function statusOf(res: object): number | undefined {
  const status = (res as { status?: unknown }).status;
  return typeof status === 'number' ? status : undefined;
}

function isOnline(): boolean | undefined {
  return typeof navigator === 'undefined' ? undefined : navigator.onLine;
}

/** Title of a lookup that failed to load (not a "not found"): says which failure it was. */
function unavailableTitle(kind: LookupErrorKind): string {
  if (kind === 'busy') return tx('Too many lookups right now', 'Đang có nhiều lượt tra cứu');
  if (kind === 'server') return tx('The server had a problem', 'Máy chủ đang gặp lỗi');
  return isOnline() === false
    ? tx('You are offline', 'Bạn đang mất mạng')
    : tx('No answer from the server', 'Máy chủ chưa phản hồi');
}

function unavailableMessage(kind: LookupErrorKind, rateLimitText: string): string {
  if (kind === 'busy') return rateLimitText;
  if (kind === 'server') return riotUnavailable();
  return isOnline() === false
    ? tx('The lookup runs again once you are back online.', 'Trang tự tra cứu lại khi có mạng.')
    : tx('The server did not answer in time. Try again in a moment.', 'Máy chủ chưa phản hồi kịp. Thử lại sau giây lát.');
}

/**
 * "Not found" detail: the Riot ID the server tried, and, when the reader typed no #TAG, that the tag was
 * guessed and is needed (30/30 top VN2 players have a tag other than VN2).
 */
function notFoundMessage(kind: LookupErrorKind, query: string, tried: string | null, tagAssumed = false): string {
  if (kind === 'invalid') {
    return tx('Type it as Name#TAG, the name and tag shown in the game.', 'Nhập theo dạng Tên#TAG, đúng tên và tag hiện trong game.');
  }
  if (tagAssumed || !hasRiotTag(query)) {
    return tried
      ? tx(
          'Tried {id}. A Riot ID needs its own #TAG: Name#TAG, the part after # under your name in the game.',
          'Đã thử {id}. Riot ID cần đúng #TAG: Tên#TAG, phần sau dấu # dưới tên trong game.',
          { id: tried }
        )
      : tx(
          'A Riot ID needs its own #TAG: Name#TAG, the part after # under your name in the game.',
          'Riot ID cần đúng #TAG: Tên#TAG, phần sau dấu # dưới tên trong game.'
        );
  }
  return tried
    ? tx('Tried {id}. Check the name, the #TAG and the server.', 'Đã thử {id}. Kiểm tra lại tên, #TAG và máy chủ.', { id: tried })
    : tx('Check the name, the #TAG and the server.', 'Kiểm tra lại tên, #TAG và máy chủ.');
}

const SampleNotice: React.FC<{ text: string }> = ({ text }) => (
  <div
    role="status"
    className="px-3 py-2 rounded-[8px] bg-white/[0.05] text-[12px] text-[#D1D5DB]"
  >
    {text}
  </div>
);

