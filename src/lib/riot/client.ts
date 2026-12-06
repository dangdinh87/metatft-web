import type { RegionCode, StatsRegion } from '../../types/tft';
import { decodeRawMatch } from '../db/raw-match-codec';
import { getExistingMatchIds, type DbAdapter } from '../db/adapter';

export interface RiotRegionRouting {
  region: RegionCode;
  platform: string;
  accountRegional: 'asia.api.riotgames.com' | 'americas.api.riotgames.com' | 'europe.api.riotgames.com';
  matchRegional:
    | 'sea.api.riotgames.com'
    | 'asia.api.riotgames.com'
    | 'americas.api.riotgames.com'
    | 'europe.api.riotgames.com';
}

export const RIOT_REGION_ROUTING: Record<RegionCode, RiotRegionRouting> = {
  VN2: {
    region: 'VN2',
    platform: 'vn2.api.riotgames.com',
    accountRegional: 'asia.api.riotgames.com',
    matchRegional: 'sea.api.riotgames.com',
  },
  KR: {
    region: 'KR',
    platform: 'kr.api.riotgames.com',
    accountRegional: 'asia.api.riotgames.com',
    matchRegional: 'asia.api.riotgames.com',
  },
  NA1: {
    region: 'NA1',
    platform: 'na1.api.riotgames.com',
    accountRegional: 'americas.api.riotgames.com',
    matchRegional: 'americas.api.riotgames.com',
  },
  EUW1: {
    region: 'EUW1',
    platform: 'euw1.api.riotgames.com',
    accountRegional: 'europe.api.riotgames.com',
    matchRegional: 'europe.api.riotgames.com',
  },
  OC1: {
    region: 'OC1',
    platform: 'oc1.api.riotgames.com',
    accountRegional: 'asia.api.riotgames.com',
    matchRegional: 'sea.api.riotgames.com',
  },
  JP1: {
    region: 'JP1',
    platform: 'jp1.api.riotgames.com',
    accountRegional: 'asia.api.riotgames.com',
    matchRegional: 'asia.api.riotgames.com',
  },
};

export const SUPPORTED_REGIONS: RegionCode[] = ['VN2', 'KR', 'NA1', 'EUW1', 'OC1', 'JP1'];

/** Region for aggregated stats endpoints: a server code or GLOBAL (default) */
export function parseStatsRegion(raw: unknown, fallback: StatsRegion = 'GLOBAL'): StatsRegion | null {
  const upper = String(raw ?? '').trim().toUpperCase();
  if (!upper) return fallback;
  // `all` is the page-URL spelling of GLOBAL (see regionToUrlParam)
  if (upper === 'GLOBAL' || upper === 'ALL') return 'GLOBAL';
  return parseRegionCode(upper, 'VN2');
}

export function parseRegionCode(raw: unknown, fallback: RegionCode = 'VN2'): RegionCode | null {
  if (raw === null || raw === undefined || raw === '') return fallback;
  const upper = String(raw).trim().toUpperCase();
  if (!upper) return fallback;
  if (
    upper === 'VN2' ||
    upper === 'KR' ||
    upper === 'NA1' ||
    upper === 'EUW1' ||
    upper === 'OC1' ||
    upper === 'JP1'
  ) {
    return upper;
  }
  return null;
}

export function redactRiotSecrets(input: string): string {
  return String(input || '')
    .replace(/RGAPI-[A-Za-z0-9-]+/gi, 'RGAPI-***REDACTED***')
    .replace(/AIza[A-Za-z0-9_-]{12,}/g, 'AIza***REDACTED***');
}

export function sanitizeRiotKey(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\r\n\t\x00-\x1f\x7f"']/g, '').trim();
  if (!/^RGAPI-[0-9a-fA-F-]{32,48}$/.test(cleaned)) return '';
  return cleaned;
}

/** Retries for transient Riot failures (5xx, network), on top of the 429 handling below. */
const RIOT_TRANSIENT_RETRIES = 2;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Exponential backoff with jitter: ~400ms, then ~1.2s. */
const backoffMs = (attempt: number) => Math.round(400 * 3 ** attempt * (0.8 + Math.random() * 0.4));

export class RiotApiRateLimitError extends Error {
  public readonly retryAfterSec: number;
  constructor(retryAfterSec: number) {
    super(`Đang chạm ngưỡng giới hạn Riot API. Vui lòng thử lại sau ${retryAfterSec} giây.`);
    this.name = 'RiotApiRateLimitError';
    this.retryAfterSec = retryAfterSec;
  }
}

export class RiotApiHttpError extends Error {
  public readonly status: number;
  public readonly retryAfterSec?: number;
  constructor(status: number, message: string, retryAfterSec?: number) {
    super(redactRiotSecrets(message));
    this.name = 'RiotApiHttpError';
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
}

export interface RiotAccountDto {
  puuid: string;
  gameName: string;
  tagLine: string;
}

export interface RiotSummonerDto {
  id?: string;
  accountId?: string;
  puuid: string;
  profileIconId: number;
  revisionDate?: number;
  summonerLevel: number;
}

export interface RiotLeagueItemDto {
  puuid?: string;
  summonerId?: string;
  leaguePoints: number;
  rank?: string;
  wins: number;
  losses: number;
  veteran?: boolean;
  inactive?: boolean;
  freshBlood?: boolean;
  hotStreak?: boolean;
}

export interface RiotLeagueListDto {
  tier: string;
  leagueId?: string;
  queue?: string;
  name?: string;
  entries: RiotLeagueItemDto[];
}

/** tft-status-v1 platform-data (only the fields the site reads) */
export interface RiotStatusDto {
  id: number;
  maintenance_status?: 'scheduled' | 'in_progress' | 'complete' | null;
  incident_severity?: 'info' | 'warning' | 'critical' | null;
  titles?: Array<{ locale: string; content: string }>;
  updates?: Array<{ translations?: Array<{ locale: string; content: string }>; updated_at?: string; created_at?: string }>;
  archive_at?: string | null;
  updated_at?: string | null;
  created_at?: string;
}

export interface RiotPlatformStatusDto {
  id: string;
  name: string;
  maintenances: RiotStatusDto[];
  incidents: RiotStatusDto[];
}

export interface RiotLeagueEntryDto {
  puuid?: string;
  leagueId?: string;
  summonerId?: string;
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
}

export interface RiotMatchUnitDto {
  character_id: string;
  itemNames?: string[];
  name?: string;
  rarity?: number;
  tier: number;
}

export interface RiotMatchTraitDto {
  name: string;
  num_units: number;
  style: number;
  tier_current: number;
  tier_total?: number;
}

export interface RiotMatchParticipantDto {
  puuid: string;
  riotIdGameName?: string;
  riotIdTagline?: string;
  riotIdTagLine?: string;
  placement: number;
  level?: number;
  gold_left?: number;
  last_round?: number;
  time_eliminated?: number;
  total_damage_to_players?: number;
  players_eliminated?: number;
  augments?: string[];
  companion?: {
    content_ID?: string;
    item_ID?: number;
    skin_ID?: number;
    species?: string;
  };
  traits?: RiotMatchTraitDto[];
  units?: RiotMatchUnitDto[];
}

export interface RiotMatchDto {
  metadata?: {
    data_version?: string;
    match_id: string;
    participants?: string[];
  };
  info?: {
    game_datetime?: number;
    game_length?: number;
    game_version?: string;
    queue_id?: number;
    queueId?: number;
    tft_game_type?: string;
    tft_set_core_name?: string;
    tft_set_number?: number;
    participants?: RiotMatchParticipantDto[];
  };
}

interface BucketHostState {
  shortTimestamps: number[];
  longTimestamps: number[];
  inFlight: number;
  cooldownUntil: number;
}

/**
 * Token-Bucket + Header-Aware Rate Limiter for Riot API
 * Enforces safe margin below 20 req/1s and 100 req/120s (18/1s & 90/120s on dev tier),
 * parses X-App-Rate-Limit-Count to stay synchronized with Riot's edge counters,
 * and respects Retry-After on HTTP 429.
 */
export class RiotTokenBucketLimiter {
  private readonly hosts = new Map<string, BucketHostState>();
  private readonly shortLimit: number;
  private readonly shortWindowMs: number;
  private readonly longLimit: number;
  private readonly longWindowMs: number;
  private readonly maxConcurrent: number;

  constructor(tier: 'dev' | 'prod' = 'dev') {
    if (tier === 'prod') {
      this.shortLimit = 450;
      this.shortWindowMs = 10_000;
      this.longLimit = 28_000;
      this.longWindowMs = 600_000;
      this.maxConcurrent = 15;
    } else {
      this.shortLimit = 18;
      this.shortWindowMs = 1_000;
      this.longLimit = 90;
      this.longWindowMs = 120_000;
      this.maxConcurrent = 4;
    }
  }

  private getHostState(host: string): BucketHostState {
    let st = this.hosts.get(host);
    if (!st) {
      st = {
        shortTimestamps: [],
        longTimestamps: [],
        inFlight: 0,
        cooldownUntil: 0,
      };
      this.hosts.set(host, st);
    }
    return st;
  }

  markCooldown(host: string, retryAfterSec: number): void {
    const st = this.getHostState(host);
    const ms = Math.min(120_000, Math.max(1_000, Math.ceil(retryAfterSec) * 1000));
    st.cooldownUntil = Math.max(st.cooldownUntil, Date.now() + ms);
  }

  observeRateLimitHeaders(host: string, headers: Headers): void {
    const countHeader = headers.get('X-App-Rate-Limit-Count');
    if (!countHeader) return;
    const st = this.getHostState(host);
    const now = Date.now();
    // Format: "5:1,42:120"
    for (const part of countHeader.split(',')) {
      const [rawCount, rawWindow] = part.trim().split(':');
      const count = Number(rawCount);
      const windowSec = Number(rawWindow);
      if (!Number.isFinite(count) || !Number.isFinite(windowSec)) continue;

      if (windowSec === 1 && count >= this.shortLimit) {
        st.cooldownUntil = Math.max(st.cooldownUntil, now + 950);
      } else if (windowSec === 120 && count >= this.longLimit) {
        st.cooldownUntil = Math.max(st.cooldownUntil, now + 4_000);
      }
    }
  }

  async schedule<T>(
    host: string,
    maxWaitMs: number,
    task: () => Promise<T>
  ): Promise<T> {
    const st = this.getHostState(host);
    const start = Date.now();

    while (true) {
      const now = Date.now();
      if (st.cooldownUntil > now) {
        const remainMs = st.cooldownUntil - now;
        if (now - start + remainMs > maxWaitMs) {
          throw new RiotApiRateLimitError(Math.max(1, Math.ceil(remainMs / 1000)));
        }
        await new Promise((r) => setTimeout(r, Math.min(remainMs, 250)));
        continue;
      }

      st.shortTimestamps = st.shortTimestamps.filter((t) => t > now - this.shortWindowMs);
      st.longTimestamps = st.longTimestamps.filter((t) => t > now - this.longWindowMs);

      if (st.longTimestamps.length >= this.longLimit) {
        const oldestLong = st.longTimestamps[0] ?? now;
        const waitMs = Math.max(250, oldestLong + this.longWindowMs - now);
        if (now - start + waitMs > maxWaitMs) {
          throw new RiotApiRateLimitError(Math.max(1, Math.ceil(waitMs / 1000)));
        }
        await new Promise((r) => setTimeout(r, Math.min(waitMs, 400)));
        continue;
      }

      if (
        st.shortTimestamps.length < this.shortLimit &&
        st.inFlight < this.maxConcurrent
      ) {
        st.shortTimestamps.push(now);
        st.longTimestamps.push(now);
        st.inFlight += 1;
        break;
      }

      if (now - start >= maxWaitMs) {
        throw new RiotApiRateLimitError(2);
      }
      await new Promise((r) => setTimeout(r, 110));
    }

    try {
      return await task();
    } finally {
      st.inFlight = Math.max(0, st.inFlight - 1);
    }
  }
}

const defaultSharedLimiter = new RiotTokenBucketLimiter('dev');

export interface RiotClientOptions {
  apiKey: string;
  tier?: 'dev' | 'prod';
  limiter?: RiotTokenBucketLimiter;
  timeoutMs?: number;
  maxQueueWaitMs?: number;
}

export class RiotApiClient {
  private readonly apiKey: string;
  private readonly limiter: RiotTokenBucketLimiter;
  private readonly timeoutMs: number;
  private readonly maxQueueWaitMs: number;

  constructor(options: RiotClientOptions) {
    this.apiKey = sanitizeRiotKey(options.apiKey);
    this.limiter =
      options.limiter ??
      (options.tier === 'prod' ? new RiotTokenBucketLimiter('prod') : defaultSharedLimiter);
    this.timeoutMs = options.timeoutMs ?? 8_500;
    this.maxQueueWaitMs = options.maxQueueWaitMs ?? 8_000;
  }

  public get hasValidKey(): boolean {
    return Boolean(this.apiKey);
  }

  public getRouting(region: RegionCode): RiotRegionRouting {
    return RIOT_REGION_ROUTING[region] ?? RIOT_REGION_ROUTING.VN2;
  }

  private async getJson<T>(url: string, allowRetry429 = true, attempt = 0): Promise<T> {
    if (!this.apiKey) {
      throw new RiotApiHttpError(401, 'Missing server-side RIOT_API_KEY.');
    }

    const host = new URL(url).hostname;
    return this.limiter.schedule(host, this.maxQueueWaitMs, async () => {
      let res: Response;
      try {
        res = await fetch(url, {
          headers: {
            'X-Riot-Token': this.apiKey,
            Accept: 'application/json',
            'User-Agent': 'MetaTFT-EdgeEngine/2.0',
          },
          signal: AbortSignal.timeout(this.timeoutMs),
        });
      } catch (err) {
        // Network blip or timeout: retry with backoff, then surface the error
        if (attempt < RIOT_TRANSIENT_RETRIES) {
          await sleep(backoffMs(attempt));
          return this.getJson<T>(url, allowRetry429, attempt + 1);
        }
        throw err;
      }

      this.limiter.observeRateLimitHeaders(host, res.headers);

      if (res.status === 429) {
        const retrySec = Math.max(1, Number(res.headers.get('Retry-After') || 5));
        this.limiter.markCooldown(host, retrySec);
        if (allowRetry429 && retrySec <= 3) {
          await new Promise((r) => setTimeout(r, retrySec * 1000 + 80));
          return this.getJson<T>(url, false);
        }
        throw new RiotApiRateLimitError(retrySec);
      }

      // Riot edge hiccups (500/502/503/504) usually clear within a second or two
      if (res.status >= 500 && attempt < RIOT_TRANSIENT_RETRIES) {
        await sleep(backoffMs(attempt));
        return this.getJson<T>(url, allowRetry429, attempt + 1);
      }

      if (!res.ok) {
        throw new RiotApiHttpError(
          res.status,
          `Riot API HTTP ${res.status} on ${host}`
        );
      }

      return (await res.json()) as T;
    });
  }

  /** TFT server status: active maintenances and incidents (tft-status-v1) */
  async getPlatformStatus(region: RegionCode): Promise<RiotPlatformStatusDto> {
    const { platform } = this.getRouting(region);
    return this.getJson<RiotPlatformStatusDto>(`https://${platform}/tft/status/v1/platform-data`);
  }

  async getLeagueByTier(
    region: RegionCode,
    tier: 'challenger' | 'grandmaster' | 'master' = 'challenger'
  ): Promise<RiotLeagueListDto> {
    const { platform } = this.getRouting(region);
    return this.getJson<RiotLeagueListDto>(
      `https://${platform}/tft/league/v1/${tier}?queue=RANKED_TFT`
    );
  }

  /** One page (~200 players) of a sub-Master ladder division, e.g. DIAMOND / I / page 1 */
  async getLeagueEntriesPage(
    region: RegionCode,
    tier: string,
    division: 'I' | 'II' | 'III' | 'IV',
    page = 1
  ): Promise<RiotLeagueEntryDto[]> {
    const { platform } = this.getRouting(region);
    return this.getJson<RiotLeagueEntryDto[]>(
      `https://${platform}/tft/league/v1/entries/${encodeURIComponent(tier.toUpperCase())}/${division}?queue=RANKED_TFT&page=${Math.max(1, Math.floor(page))}`
    );
  }

  async getLeagueEntriesByPuuid(
    region: RegionCode,
    puuid: string
  ): Promise<RiotLeagueEntryDto[]> {
    const { platform } = this.getRouting(region);
    return this.getJson<RiotLeagueEntryDto[]>(
      `https://${platform}/tft/league/v1/by-puuid/${encodeURIComponent(puuid)}`
    );
  }

  async getSummonerByPuuid(region: RegionCode, puuid: string): Promise<RiotSummonerDto> {
    const { platform } = this.getRouting(region);
    return this.getJson<RiotSummonerDto>(
      `https://${platform}/tft/summoner/v1/summoners/by-puuid/${encodeURIComponent(puuid)}`
    );
  }

  async getSummonerById(region: RegionCode, summonerId: string): Promise<RiotSummonerDto> {
    const { platform } = this.getRouting(region);
    return this.getJson<RiotSummonerDto>(
      `https://${platform}/tft/summoner/v1/summoners/${encodeURIComponent(summonerId)}`
    );
  }

  /**
   * The server a player plays TFT on (account-v1 region/by-game), as one of our region codes; null when
   * Riot names a server the site doesn't cover. Any regional cluster answers for every player.
   */
  async getActiveTftRegion(region: RegionCode, puuid: string): Promise<RegionCode | null> {
    const { accountRegional } = this.getRouting(region);
    const res = await this.getJson<{ region?: string }>(
      `https://${accountRegional}/riot/account/v1/region/by-game/tft/by-puuid/${encodeURIComponent(puuid)}`
    );
    return res.region ? parseRegionCode(res.region, 'VN2') : null;
  }

  async getAccountByRiotId(
    region: RegionCode,
    gameName: string,
    tagLine: string
  ): Promise<RiotAccountDto> {
    const { accountRegional } = this.getRouting(region);
    return this.getJson<RiotAccountDto>(
      `https://${accountRegional}/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(
        gameName
      )}/${encodeURIComponent(tagLine)}`
    );
  }

  async getAccountByPuuid(region: RegionCode, puuid: string): Promise<RiotAccountDto> {
    const { accountRegional } = this.getRouting(region);
    return this.getJson<RiotAccountDto>(
      `https://${accountRegional}/riot/account/v1/accounts/by-puuid/${encodeURIComponent(puuid)}`
    );
  }

  async getMatchIdsByPuuid(
    region: RegionCode,
    puuid: string,
    count = 20,
    /** Epoch seconds — only return matches that started after this time */
    startTimeSec?: number
  ): Promise<string[]> {
    const { matchRegional } = this.getRouting(region);
    const safeCount = Math.max(1, Math.min(200, Math.floor(count)));
    const since =
      startTimeSec && Number.isFinite(startTimeSec) && startTimeSec > 0
        ? `&startTime=${Math.floor(startTimeSec)}`
        : '';
    return this.getJson<string[]>(
      `https://${matchRegional}/tft/match/v1/matches/by-puuid/${encodeURIComponent(
        puuid
      )}/ids?count=${safeCount}${since}`
    );
  }

  async getMatchById(
    region: RegionCode,
    matchId: string,
    db?: DbAdapter
  ): Promise<{ match: RiotMatchDto; fromDb: boolean }> {
    if (db) {
      await db.ensureInitialized();
      const stored = await db.queryFirst<{ raw_json: string }>(
        'SELECT raw_json FROM matches WHERE match_id = ? LIMIT 1',
        [matchId]
      );
      if (stored?.raw_json) {
        try {
          return {
            match: await decodeRawMatch<RiotMatchDto>(stored.raw_json),
            fromDb: true,
          };
        } catch {
          // Fall through to live fetch if corrupted
        }
      }
    }

    const { matchRegional } = this.getRouting(region);
    const match = await this.getJson<RiotMatchDto>(
      `https://${matchRegional}/tft/match/v1/matches/${encodeURIComponent(matchId)}`
    );
    return { match, fromDb: false };
  }

  async filterUnseenMatchIds(
    candidateMatchIds: string[],
    db: DbAdapter,
    limit = 20
  ): Promise<string[]> {
    const unique = Array.from(new Set(candidateMatchIds.filter(Boolean)));
    if (unique.length === 0) return [];
    const existing = await getExistingMatchIds(db, unique);
    return unique.filter((id) => !existing.has(id)).slice(0, limit);
  }
}
