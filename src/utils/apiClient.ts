import { META_COMPS } from '../data/metaComps';
import { rankQuery } from '../lib/rank-set';
import { fetchReadWithRetry, fetchWithTimeout, READ_TIMEOUT_MS } from './fetch-with-timeout';
import { tftData } from '../data/gameData';
import { ACTIVE_SET_NUMBER, LIVE_SET_NUMBER } from '../data/set-registry';
import { tx } from '../lib/i18n/tx';
import { contentLangOf, langFromPathname } from '../lib/seo/site-config';

/**
 * The server only holds matches for the live set. When the user browses another set (PBE),
 * skip live endpoints and serve that set's static data so numbers never mix across sets.
 */
function viewingLiveSet(): boolean {
  return ACTIVE_SET_NUMBER === LIVE_SET_NUMBER;
}
import type {
  EntityStatRow,
  LeaderboardEntry,
  LeakFinderResult,
  MetaComp,
  MetaSyncStatus,
  PlayerProfile,
  RegionCode,
  StatsRegion,
  SpotAnalysisRequest,
  SpotAnalysisResult,
  StatsEntityType,
} from '../types/tft';
import { localizeCompText } from '../lib/i18n/entity-locale';
import { keepLoneUnitsApart } from '../lib/lone-unit-positioning';
import { dropForeignLevelLineups } from '../lib/clustering/level-boards';

export interface ApiStatusPayload {
  ok: boolean;
  liveRiot: boolean;
  patchLabel: string;
  sync?: MetaSyncStatus;
}

const inflightClient = new Map<string, Promise<unknown>>();

/**
 * Why a live read came back without data. 'missing': the server answered that the thing does not
 * exist (404, or a 4xx on bad input: asking again changes nothing). 'unavailable': 5xx, 429, offline,
 * timeout or an unreadable body; worth a retry, and never to be shown as "not found" / "not enough
 * games" (10/12/2026: Googlebot, blocked from /api, indexed exactly those texts as page content).
 */
export type LoadFailure = 'missing' | 'unavailable';

export function failureOfStatus(status: number): LoadFailure {
  return status >= 400 && status < 500 && status !== 408 && status !== 429 ? 'missing' : 'unavailable';
}

/** A fresh player lookup reads up to 16 matches from Riot one by one, each with its own retries */
const PLAYER_TIMEOUT_MS = 30_000;
/** Manual sync: the server samples new matches from Riot before it answers */
const SYNC_TIMEOUT_MS = 60_000;

export { fetchWithTimeout };

/**
 * Runs `retry` once when the browser comes back online, so a page that failed while offline fills
 * itself in. Returns the cleanup for an effect.
 */
export function retryWhenOnline(retry: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('online', retry, { once: true });
  return () => window.removeEventListener('online', retry);
}

function resolveClientLang(explicitLang?: 'vi' | 'en' | string | null): 'vi' | 'en' {
  if (explicitLang === 'en' || explicitLang === 'vi') return explicitLang;
  // The URL prefix decides the locale (/ko/… → English content, unprefixed → Vietnamese)
  if (typeof window !== 'undefined') return contentLangOf(langFromPathname(window.location.pathname));
  return 'vi';
}

/**
 * Data requests in flight (comps, stats, ladder, profiles). Background polling (status, sync status)
 * is left out, so a filter control can spin exactly until the data for its new value has landed.
 */
let pendingDataRequests = 0;
const pendingListeners = new Set<() => void>();
const isBackgroundPoll = (key: string) => key === 'status' || key.startsWith('sync-status:');

function changePending(delta: number): void {
  pendingDataRequests += delta;
  for (const listener of pendingListeners) listener();
}

export function subscribePendingDataRequests(listener: () => void): () => void {
  pendingListeners.add(listener);
  return () => pendingListeners.delete(listener);
}

export function getPendingDataRequests(): number {
  return pendingDataRequests;
}

/**
 * Runs `run` once no data request has been out for `quietMs`: for downloads the page on screen does not need
 * (other routes' chunks), which raced the tier list for a slow phone's bandwidth. Returns the cleanup.
 */
export function afterDataSettled(run: () => void, quietMs = 600): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    clearTimeout(timer);
    if (pendingDataRequests > 0) return;
    timer = setTimeout(() => {
      stop();
      run();
    }, quietMs);
  };
  const unsubscribe = subscribePendingDataRequests(check);
  const stop = () => {
    clearTimeout(timer);
    unsubscribe();
  };
  check();
  return stop;
}

/**
 * One request per key while it is in flight. The entry leaves the map as soon as the request settles,
 * failed or timed out included (every runner fetches with a deadline), so a later visit asks again.
 */
function dedupeClient<T>(key: string, runner: () => Promise<T>): Promise<T> {
  const hit = inflightClient.get(key) as Promise<T> | undefined;
  if (hit) return hit;
  const counted = !isBackgroundPoll(key);
  if (counted) changePending(1);
  const promise = runner().finally(() => {
    inflightClient.delete(key);
    if (counted) changePending(-1);
  });
  inflightClient.set(key, promise);
  return promise;
}

async function safeParseJson<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function makeBootstrapSyncStatus(region: StatsRegion = 'GLOBAL'): MetaSyncStatus {
  return {
    region,
    matchesSampled: 0,
    participantsSampled: 0,
    lastSyncAt: null,
    patchLabel: tftData.patchLabel,
    setNumber: tftData.setNumber,
    isSyncing: false,
    source: 'bootstrap',
  };
}

function extractApiErrorMessage(
  res: Response,
  payload: unknown,
  fallback: string,
  _lang: 'vi' | 'en' = 'vi'
): string {
  const obj =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
  const rawError = typeof obj?.error === 'string' ? obj.error.trim() : '';
  const retryHeader = res.headers.get('Retry-After')?.trim() || '';
  const retryBody =
    typeof obj?.retryAfterSec === 'number' && Number.isFinite(obj.retryAfterSec)
      ? String(Math.max(1, Math.ceil(obj.retryAfterSec)))
      : '';
  const retrySec = retryHeader || retryBody;

  if (res.status === 429) {
    if (rawError) {
      if (retrySec && !/\d+\s*(s|sec|giây)/i.test(rawError)) {
        return tx('{error} (Retry in {sec}s.)', '{error} (Thử lại sau {sec} giây.)', {
          error: rawError,
          sec: retrySec,
        });
      }
      return rawError;
    }
    return tx(
      'High request volume. Please try again in {sec}s.',
      'Hệ thống đang xử lý nhiều yêu cầu. Vui lòng thử lại sau {sec} giây.',
      { sec: retrySec || '15' }
    );
  }

  if (rawError) return rawError;
  if (res.status === 413) {
    return tx(
      'Uploaded payload exceeds the maximum allowed size.',
      'Dữ liệu gửi lên vượt quá giới hạn dung lượng cho phép.'
    );
  }
  if (res.status === 403) {
    return tx('Invalid request or access denied.', 'Yêu cầu không hợp lệ hoặc bị từ chối truy cập.');
  }
  return fallback;
}

export async function fetchApiStatus(): Promise<ApiStatusPayload | null> {
  return dedupeClient('status', async () => {
    try {
      const res = await fetchWithTimeout('/api/status', READ_TIMEOUT_MS);
      if (!res.ok) return null;
      return await safeParseJson<ApiStatusPayload>(res);
    } catch {
      return null;
    }
  });
}

type MetaCompsParams = { region?: StatsRegion; tier?: string; lang?: 'vi' | 'en' };
type MetaCompsPayload = {
  comps: MetaComp[];
  sync: MetaSyncStatus;
  /** Set when the live request failed; `comps` is then the bundled META_COMPS array itself */
  failure?: LoadFailure;
};

/** Live comps by request key, kept briefly so remounts (e.g. switching sets back) render final data at once. */
const COMPS_CACHE_TTL_MS = 3 * 60_000;
const compsCache = new Map<string, { at: number; payload: MetaCompsPayload }>();

function metaCompsKey(params?: MetaCompsParams): string {
  const region: StatsRegion = params?.region || 'GLOBAL';
  const tier = (params?.tier || 'AUTO').toUpperCase();
  return `comps:${region}:${tier}:${resolveClientLang(params?.lang)}`;
}

/** Live comps already fetched for these params (fresh only), for a first render without a re-sort. */
export function peekMetaComps(params?: MetaCompsParams): MetaCompsPayload | null {
  if (!viewingLiveSet()) return null;
  const hit = compsCache.get(metaCompsKey(params));
  return hit && Date.now() - hit.at < COMPS_CACHE_TTL_MS ? hit.payload : null;
}

/** index.html asked for the home page's comps before the bundle was in (`window.__earlyComps`). */
interface EarlyComps {
  url: string;
  at: number;
  res: Promise<Response>;
}

/** That answer, once and only for the very same URL; null = ask normally (none, too old, failed or too slow). */
function takeEarlyComps(url: string): Promise<Response | null> | null {
  const w = globalThis as typeof globalThis & { __earlyComps?: EarlyComps };
  const early = w.__earlyComps;
  if (!early || early.url !== url) return null;
  delete w.__earlyComps;
  if (Date.now() - early.at > COMPS_CACHE_TTL_MS) return null;
  return new Promise((done) => {
    const late = setTimeout(() => done(null), READ_TIMEOUT_MS);
    const settle = (res: Response | null) => {
      clearTimeout(late);
      done(res?.ok ? res : null);
    };
    early.res.then(settle, () => settle(null));
  });
}

export async function fetchMetaComps(params?: MetaCompsParams): Promise<MetaCompsPayload> {
  const region: StatsRegion = params?.region || 'GLOBAL';
  const tier = (params?.tier || 'AUTO').toUpperCase();
  const lang = resolveClientLang(params?.lang);
  const key = metaCompsKey(params);
  if (!viewingLiveSet()) return { comps: META_COMPS, sync: makeBootstrapSyncStatus(region) };
  const cached = peekMetaComps(params);
  if (cached) return cached;

  return dedupeClient(key, async () => {
    try {
      // A free rank pick (RANKS:4,7) goes out as its lowest bracket + `ranks` (src/lib/rank-set.ts)
      const rq = rankQuery(tier);
      const qs = new URLSearchParams({ region, tier: rq.tier, lang });
      if (rq.ranks) qs.set('ranks', rq.ranks);
      const url = `/api/tft/comps?${qs.toString()}`;
      const early = takeEarlyComps(url);
      const res = (early && (await early)) ?? (await fetchReadWithRetry(url, READ_TIMEOUT_MS));
      const data = await safeParseJson<{ comps?: MetaComp[]; sync?: MetaSyncStatus }>(res);
      if (res.ok && data && Array.isArray(data.comps)) {
        const payload = {
          // ko/ja/…: the API answers in English; swap in the locale's official trait/champion names
          comps: data.comps.map((c) => ({
            ...c,
            // Lineups built before the Emo rule (cached rebuilds) still put allies next to Amumu
            units: keepLoneUnitsApart(c.units),
            // …and payloads cached before level-boards' own-lineup rule list another comp's lineup under a level
            levelBoards: dropForeignLevelLineups(c.levelBoards, c.units),
            nameEn: c.nameEn ? localizeCompText(c.nameEn) : c.nameEn,
            subtitleEn: c.subtitleEn ? localizeCompText(c.subtitleEn) : c.subtitleEn,
          })),
          sync: data.sync || makeBootstrapSyncStatus(region),
        };
        compsCache.set(key, { at: Date.now(), payload });
        return payload;
      }
    } catch {
      // Offline / timed out: fall through to the seeded baseline for the active set
    }
    // Callers tell this apart from live data by identity (`comps === META_COMPS`) or by `failure`
    return {
      comps: META_COMPS,
      sync: makeBootstrapSyncStatus(region),
      failure: 'unavailable',
    };
  });
}

export async function fetchEntityStats(params: {
  type: StatsEntityType;
  region?: StatsRegion;
  lang?: 'vi' | 'en';
  withUnit?: string;
  withTrait?: string;
  /** Only boards where a unit holds this item (apiName) */
  withItem?: string;
  /** Rank filter (URL `tier` value); omitted / AUTO = default bracket */
  tier?: string;
}): Promise<{
  rows: EntityStatRow[];
  sync: MetaSyncStatus;
  /** Set when the request failed: empty `rows` then mean "not loaded", not "not enough games" */
  failure?: LoadFailure;
}> {
  const region: StatsRegion = params.region || 'GLOBAL';
  const lang = resolveClientLang(params.lang);
  const withUnit = params.withUnit?.trim() || '';
  const withTrait = params.withTrait?.trim() || '';
  const withItem = params.withItem?.trim() || '';
  const tier = (params.tier || 'AUTO').toUpperCase();
  const key = `stats:${params.type}:${region}:${tier}:${lang}:${withUnit}:${withTrait}:${withItem}`;
  if (!viewingLiveSet()) return { rows: [], sync: makeBootstrapSyncStatus(region) };

  return dedupeClient(key, async () => {
    try {
      const qs = new URLSearchParams({
        type: params.type,
        region,
        lang,
      });
      if (withUnit) qs.set('withUnit', withUnit);
      if (withTrait) qs.set('withTrait', withTrait);
      if (withItem) qs.set('withItem', withItem);
      // Entity stats exist per bracket only: a free rank pick reads its lowest tier's bracket
      const statsTier = rankQuery(tier).tier;
      if (statsTier !== 'AUTO') qs.set('tier', statsTier);

      const res = await fetchReadWithRetry(`/api/tft/stats?${qs.toString()}`, READ_TIMEOUT_MS);
      // 400 (a with* filter the live set does not know) and 429 (too many filtered misses) are load
      // failures with their own kind, never "not enough games"
      if (!res.ok) return { rows: [], sync: makeBootstrapSyncStatus(region), failure: failureOfStatus(res.status) };
      const data = await safeParseJson<{ rows?: EntityStatRow[]; sync?: MetaSyncStatus }>(res);
      if (data && Array.isArray(data.rows)) {
        return {
          rows: data.rows,
          sync: data.sync || makeBootstrapSyncStatus(region),
        };
      }
    } catch {
      // Offline / timed out: fall through to the empty fallback
    }
    return {
      rows: [],
      sync: makeBootstrapSyncStatus(region),
      failure: 'unavailable',
    };
  });
}

export interface PlayerLookupResult {
  mode: 'live' | 'demo' | 'error';
  profile?: PlayerProfile;
  error?: string;
  /** Set when no profile came back: 'missing' = no such player / bad Riot ID, 'unavailable' = retry later */
  failure?: LoadFailure;
  /** HTTP status of a failed lookup (the page titles the error by it) */
  status?: number;
  /** The server's error code: invalid / not_found / rate_limited / riot_error / unavailable */
  code?: string;
  /** The Riot ID the server looked up (typed without #TAG, it tried the server's default tag) */
  riotIdTried?: string;
  /** No #TAG was typed: riotIdTried carries a guessed tag */
  tagAssumed?: boolean;
}

/** Shared by both player endpoints (same server handler behind them). */
function lookupPlayer(key: string, url: string, lang: 'vi' | 'en'): Promise<PlayerLookupResult> {
  return dedupeClient(key, async (): Promise<PlayerLookupResult> => {
    try {
      const res = await fetchWithTimeout(url, PLAYER_TIMEOUT_MS);
      const data = await safeParseJson<{
        mode?: 'live' | 'demo' | 'error';
        profile?: PlayerProfile;
        error?: string;
        retryAfterSec?: number;
        code?: unknown;
        riotIdTried?: unknown;
        tagAssumed?: unknown;
      }>(res);

      if (!res.ok) {
        return {
          mode: 'error',
          failure: failureOfStatus(res.status),
          status: res.status,
          ...(typeof data?.code === 'string' ? { code: data.code } : {}),
          ...(typeof data?.riotIdTried === 'string' && data.riotIdTried ? { riotIdTried: data.riotIdTried } : {}),
          ...(data?.tagAssumed === true ? { tagAssumed: true } : {}),
          error: extractApiErrorMessage(
            res,
            data,
            lang === 'en' ? 'Unable to load this player profile.' : 'Không thể tải hồ sơ kỳ thủ này.',
            lang
          ),
        };
      }
      if (!data) return { mode: 'demo', failure: 'unavailable' };
      if (data.mode === 'error') {
        return {
          mode: 'error',
          failure: 'missing',
          error:
            data.error ||
            (lang === 'en'
              ? 'Player not found on the selected server.'
              : 'Không tìm thấy kỳ thủ này trên máy chủ đã chọn.'),
        };
      }
      return {
        mode: data.mode || 'demo',
        profile: data.profile,
        error: data.error,
        // 200 without a profile: nothing stored and Riot not asked (crawlers) or unreachable. That is
        // no proof the player does not exist, so it reads as a load failure, never as "not found".
        ...(data.profile ? {} : { failure: 'unavailable' as const }),
      };
    } catch {
      // Offline, timed out or aborted
      return { mode: 'demo', failure: 'unavailable' };
    }
  });
}

export async function fetchTftPlayer(
  region: RegionCode,
  riotId: string,
  lang?: 'vi' | 'en'
): Promise<PlayerLookupResult> {
  const cleanRegion = region.trim().toUpperCase() as RegionCode;
  const resolvedLang = resolveClientLang(lang);
  return lookupPlayer(
    `tft-player:${cleanRegion}:${riotId.trim().toLowerCase()}:${resolvedLang}`,
    `/api/tft/player/${encodeURIComponent(cleanRegion)}/${encodeURIComponent(riotId.trim())}?lang=${resolvedLang}`,
    resolvedLang
  );
}

export async function fetchSyncStatus(region?: StatsRegion): Promise<MetaSyncStatus | null> {
  const cleanRegion: StatsRegion = region || 'GLOBAL';
  if (!viewingLiveSet()) return null;
  return dedupeClient(`sync-status:${cleanRegion}`, async () => {
    try {
      const res = await fetchWithTimeout(`/api/tft/sync?region=${encodeURIComponent(cleanRegion)}`, READ_TIMEOUT_MS);
      if (!res.ok) return null;
      const data = await safeParseJson<{ sync?: MetaSyncStatus } | MetaSyncStatus>(res);
      if (!data) return null;
      if ('sync' in data && data.sync) return data.sync;
      if ('region' in data && typeof data.matchesSampled === 'number') return data;
      return null;
    } catch {
      return null;
    }
  });
}

export async function triggerMetaSync(params?: {
  region?: RegionCode;
  sampleSize?: number;
}): Promise<{ ok: boolean; addedMatches: number; sync: MetaSyncStatus }> {
  const region: RegionCode = params?.region || 'VN2';
  const sampleSize = params?.sampleSize ?? 16;
  const res = await fetchWithTimeout('/api/tft/sync', SYNC_TIMEOUT_MS, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ region, sampleSize }),
  });
  const data = await safeParseJson<{
    ok?: boolean;
    addedMatches?: number;
    sync?: MetaSyncStatus;
    error?: string;
    retryAfterSec?: number;
  }>(res);
  if (!res.ok || !data) {
    throw new Error(extractApiErrorMessage(res, data, 'Không thể đồng bộ dữ liệu trận đấu lúc này.'));
  }
  return {
    ok: Boolean(data.ok),
    addedMatches: Number(data.addedMatches ?? 0),
    sync: data.sync || makeBootstrapSyncStatus(region),
  };
}

export function buildOgImageUrl(params: {
  title?: string;
  tier?: string;
  region?: string;
  build?: string;
  compId?: string;
  /** The card is drawn in Vietnamese or English; every other language gets the English one */
  lang?: 'vi' | 'en';
}): string {
  const qs = new URLSearchParams();
  if (params.compId) qs.set('compId', params.compId);
  if (params.build) qs.set('build', params.build);
  if (params.title) qs.set('title', params.title);
  if (params.tier && params.tier.toUpperCase() !== 'AUTO') qs.set('tier', params.tier);
  if (params.region) qs.set('region', params.region);
  if (params.lang && params.lang !== 'vi') qs.set('lang', 'en');
  const query = qs.toString();
  return query ? `/api/og?${query}` : '/api/og';
}

export async function fetchRiotProfile(
  riotId: string,
  region: string,
  lang?: 'vi' | 'en'
): Promise<PlayerLookupResult> {
  const resolvedLang = resolveClientLang(lang);
  return lookupPlayer(
    `profile:${region.trim().toUpperCase()}:${riotId.trim().toLowerCase()}:${resolvedLang}`,
    `/api/riot/profile?riotId=${encodeURIComponent(riotId)}&region=${encodeURIComponent(region)}&lang=${resolvedLang}`,
    resolvedLang
  );
}

export async function fetchRiotLeaderboard(
  region: string,
  lang?: 'vi' | 'en'
): Promise<{
  mode: 'live' | 'demo' | 'error';
  entries?: LeaderboardEntry[];
  error?: string;
  /** Riot unreachable: the server's last saved ladder, taken at dataUpdatedAt (ms) */
  stale?: boolean;
  dataUpdatedAt?: number;
  /** 'division' = early season, nobody Master+ yet: top of the highest populated divisions */
  scope?: 'apex' | 'division';
  /** Riot answered but nobody is ranked high enough yet */
  empty?: boolean;
  /** true: Riot's Challenger call failed; false: it answered (P2-18). Absent from older servers / copies */
  challengerFailed?: boolean;
}> {
  const resolvedLang = resolveClientLang(lang);
  const key = `lb:${region.trim().toUpperCase()}:${resolvedLang}`;
  return dedupeClient(key, async () => {
    try {
      const res = await fetchWithTimeout(
        `/api/riot/leaderboard?region=${encodeURIComponent(region)}&lang=${resolvedLang}`,
        READ_TIMEOUT_MS
      );
      const data = await safeParseJson<{
        mode?: 'live' | 'demo' | 'error';
        entries?: LeaderboardEntry[];
        error?: string;
        retryAfterSec?: number;
        stale?: boolean;
        dataUpdatedAt?: number;
        scope?: 'apex' | 'division';
        empty?: boolean;
        challengerFailed?: unknown;
      }>(res);

      if (res.status === 429 || !res.ok) {
        return {
          mode: 'error',
          error: extractApiErrorMessage(
            res,
            data,
            resolvedLang === 'en'
              ? 'Unable to load leaderboard right now.'
              : 'Tạm thời chưa tải được Bảng xếp hạng.',
            resolvedLang
          ),
        };
      }
      if (!data) return { mode: 'demo' };
      if (data.mode === 'error') {
        return {
          mode: 'error',
          error:
            data.error ||
            (resolvedLang === 'en'
              ? 'Unable to load leaderboard right now.'
              : 'Tạm thời chưa tải được Bảng xếp hạng.'),
        };
      }
      return {
        mode: data.mode || 'demo',
        entries: data.entries,
        error: data.error,
        ...(data.stale ? { stale: true } : {}),
        ...(typeof data.dataUpdatedAt === 'number' ? { dataUpdatedAt: data.dataUpdatedAt } : {}),
        ...(data.scope ? { scope: data.scope } : {}),
        ...(data.empty ? { empty: true } : {}),
        ...(typeof data.challengerFailed === 'boolean' ? { challengerFailed: data.challengerFailed } : {}),
      };
    } catch {
      return { mode: 'demo' };
    }
  });
}

export async function requestSpotAnalysis(
  payload: SpotAnalysisRequest & { lang?: 'vi' | 'en' },
  lang?: 'vi' | 'en'
): Promise<SpotAnalysisResult> {
  const resolvedLang = resolveClientLang(lang ?? payload.lang);
  const res = await fetchWithTimeout(`/api/ai/spot-analyze?lang=${resolvedLang}`, READ_TIMEOUT_MS, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...payload, lang: resolvedLang }),
  });
  const data = await safeParseJson<SpotAnalysisResult & { error?: string; retryAfterSec?: number }>(
    res
  );
  if (!res.ok || !data) {
    throw new Error(
      extractApiErrorMessage(
        res,
        data,
        resolvedLang === 'en'
          ? 'Unable to analyze this game spot right now.'
          : 'Không thể phân tích tình huống lúc này.',
        resolvedLang
      )
    );
  }
  return data;
}

export async function requestLeakFinder(
  profile: PlayerProfile,
  lang?: 'vi' | 'en'
): Promise<LeakFinderResult> {
  const resolvedLang = resolveClientLang(lang);
  const key = `leak:${profile.region}:${profile.riotId.trim().toLowerCase()}:${profile.source || 'demo'}:${resolvedLang}`;
  return dedupeClient(key, async () => {
    const res = await fetchWithTimeout(`/api/ai/leak-finder?lang=${resolvedLang}`, READ_TIMEOUT_MS, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ profile, lang: resolvedLang }),
    });
    const data = await safeParseJson<LeakFinderResult & { error?: string; retryAfterSec?: number }>(
      res
    );
    if (!res.ok || !data) {
      throw new Error(
        extractApiErrorMessage(
          res,
          data,
          resolvedLang === 'en'
            ? 'Unable to analyze ranked leaks right now.'
            : 'Không thể phân tích hiệu suất lúc này.',
          resolvedLang
        )
      );
    }
    return data;
  });
}
