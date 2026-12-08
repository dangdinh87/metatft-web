import { META_COMPS } from '../data/metaComps';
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

export interface ApiStatusPayload {
  ok: boolean;
  liveRiot: boolean;
  patchLabel: string;
  sync?: MetaSyncStatus;
}

const inflightClient = new Map<string, Promise<unknown>>();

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
      const res = await fetch('/api/status');
      if (!res.ok) return null;
      return await safeParseJson<ApiStatusPayload>(res);
    } catch {
      return null;
    }
  });
}

type MetaCompsParams = { region?: StatsRegion; tier?: string; lang?: 'vi' | 'en' };
type MetaCompsPayload = { comps: MetaComp[]; sync: MetaSyncStatus };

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
      const qs = new URLSearchParams({ region, tier, lang });
      const res = await fetch(`/api/tft/comps?${qs.toString()}`);
      const data = await safeParseJson<{ comps?: MetaComp[]; sync?: MetaSyncStatus }>(res);
      if (res.ok && data && Array.isArray(data.comps)) {
        const payload = {
          // ko/ja/…: the API answers in English; swap in the locale's official trait/champion names
          comps: data.comps.map((c) => ({
            ...c,
            // Lineups built before the Emo rule (cached rebuilds) still put allies next to Amumu
            units: keepLoneUnitsApart(c.units),
            nameEn: c.nameEn ? localizeCompText(c.nameEn) : c.nameEn,
            subtitleEn: c.subtitleEn ? localizeCompText(c.subtitleEn) : c.subtitleEn,
          })),
          sync: data.sync || makeBootstrapSyncStatus(region),
        };
        compsCache.set(key, { at: Date.now(), payload });
        return payload;
      }
    } catch {
      // Fall through to the seeded baseline for the active set
    }
    return {
      comps: META_COMPS,
      sync: makeBootstrapSyncStatus(region),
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
}): Promise<{ rows: EntityStatRow[]; sync: MetaSyncStatus }> {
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
      if (tier !== 'AUTO') qs.set('tier', tier);

      const res = await fetch(`/api/tft/stats?${qs.toString()}`);
      const data = await safeParseJson<{ rows?: EntityStatRow[]; sync?: MetaSyncStatus }>(res);
      if (res.ok && data && Array.isArray(data.rows)) {
        return {
          rows: data.rows,
          sync: data.sync || makeBootstrapSyncStatus(region),
        };
      }
    } catch {
      // Fall through to empty fallback
    }
    return {
      rows: [],
      sync: makeBootstrapSyncStatus(region),
    };
  });
}

export async function fetchTftPlayer(
  region: RegionCode,
  riotId: string,
  lang?: 'vi' | 'en'
): Promise<{ mode: 'live' | 'demo' | 'error'; profile?: PlayerProfile; error?: string }> {
  const cleanRegion = region.trim().toUpperCase() as RegionCode;
  const resolvedLang = resolveClientLang(lang);
  const key = `tft-player:${cleanRegion}:${riotId.trim().toLowerCase()}:${resolvedLang}`;
  return dedupeClient(key, async () => {
    try {
      const res = await fetch(
        `/api/tft/player/${encodeURIComponent(cleanRegion)}/${encodeURIComponent(riotId.trim())}?lang=${resolvedLang}`
      );
      const data = await safeParseJson<{
        mode?: 'live' | 'demo' | 'error';
        profile?: PlayerProfile;
        error?: string;
        retryAfterSec?: number;
      }>(res);

      if (res.status === 429 || !res.ok) {
        return {
          mode: 'error',
          error: extractApiErrorMessage(
            res,
            data,
            resolvedLang === 'en'
              ? 'Unable to load this player profile.'
              : 'Không thể tải hồ sơ kỳ thủ này.',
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
              ? 'Player not found on the selected server.'
              : 'Không tìm thấy kỳ thủ này trên máy chủ đã chọn.'),
        };
      }
      return {
        mode: data.mode || 'demo',
        profile: data.profile,
        error: data.error,
      };
    } catch {
      return { mode: 'demo' };
    }
  });
}

export async function fetchSyncStatus(region?: StatsRegion): Promise<MetaSyncStatus | null> {
  const cleanRegion: StatsRegion = region || 'GLOBAL';
  if (!viewingLiveSet()) return null;
  return dedupeClient(`sync-status:${cleanRegion}`, async () => {
    try {
      const res = await fetch(`/api/tft/sync?region=${encodeURIComponent(cleanRegion)}`);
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
  const res = await fetch('/api/tft/sync', {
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
  patch?: string;
  build?: string;
  compId?: string;
}): string {
  const qs = new URLSearchParams();
  if (params.compId) qs.set('compId', params.compId);
  if (params.build) qs.set('build', params.build);
  if (params.title) qs.set('title', params.title);
  if (params.tier && params.tier.toUpperCase() !== 'AUTO') qs.set('tier', params.tier);
  if (params.region) qs.set('region', params.region);
  if (params.patch) qs.set('patch', params.patch);
  const query = qs.toString();
  return query ? `/api/og?${query}` : '/api/og';
}

export async function fetchRiotProfile(
  riotId: string,
  region: string,
  lang?: 'vi' | 'en'
): Promise<{ mode: 'live' | 'demo' | 'error'; profile?: PlayerProfile; error?: string }> {
  const resolvedLang = resolveClientLang(lang);
  const key = `profile:${region.trim().toUpperCase()}:${riotId.trim().toLowerCase()}:${resolvedLang}`;
  return dedupeClient(key, async () => {
    try {
      const res = await fetch(
        `/api/riot/profile?riotId=${encodeURIComponent(riotId)}&region=${encodeURIComponent(region)}&lang=${resolvedLang}`
      );
      const data = await safeParseJson<{
        mode?: 'live' | 'demo' | 'error';
        profile?: PlayerProfile;
        error?: string;
        retryAfterSec?: number;
      }>(res);

      if (res.status === 429 || !res.ok) {
        return {
          mode: 'error',
          error: extractApiErrorMessage(
            res,
            data,
            resolvedLang === 'en'
              ? 'Unable to load this player profile.'
              : 'Không thể tải hồ sơ kỳ thủ này.',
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
              ? 'Player not found on the selected server.'
              : 'Không tìm thấy kỳ thủ này trên máy chủ đã chọn.'),
        };
      }
      return {
        mode: data.mode || 'demo',
        profile: data.profile,
        error: data.error,
      };
    } catch {
      return { mode: 'demo' };
    }
  });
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
}> {
  const resolvedLang = resolveClientLang(lang);
  const key = `lb:${region.trim().toUpperCase()}:${resolvedLang}`;
  return dedupeClient(key, async () => {
    try {
      const res = await fetch(
        `/api/riot/leaderboard?region=${encodeURIComponent(region)}&lang=${resolvedLang}`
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
  const res = await fetch(`/api/ai/spot-analyze?lang=${resolvedLang}`, {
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
    const res = await fetch(`/api/ai/leak-finder?lang=${resolvedLang}`, {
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
