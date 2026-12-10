/**
 * Data health for GET /api/health and /api/status (audit P1-5).
 *
 * `/api/status` said `ok: true` whatever happened: on 09/12 the crawl stored nothing for 6 h 16 min and
 * GLOBAL·Grandmaster had not rebuilt for 6.8 days, both behind a green status. This reads a handful of
 * small rows (no table scan) and says whether data is still flowing:
 *
 * - the crawl's own mark (crawl-day counter, written only when a crawl tick stored matches): the crawl is
 *   alive. MAX(matches.ingested_at) is reported too, as information only: a visitor's profile lookup also
 *   stores matches, so it stayed fresh through a crawl-only outage;
 * - the aggregate watermark (comp_day_stats fold) against that match: the tier list totals keep up;
 * - every server's default tier list rebuild (rebuild-state): the pages show fresh numbers;
 * - crawl stops on a rejected Riot key (sync_state, one row per server).
 *
 * A check that cannot be read counts as failing: "couldn't look" is not "fine".
 */
import type { DbAdapter } from '../src/lib/db/adapter';
import { DEFAULT_RANK_BRACKET } from '../src/lib/rank-brackets';

/** api_snapshots keys written elsewhere (src/lib/stats/comp-day-aggregates.ts, data-pipeline-tick.ts) */
export const AGG_WATERMARK_KEY = 'agg:comp-day:watermark';
export const REBUILD_STATE_KEY = 'rebuild-state';
/** recordCrawledMatches' per-UTC-day counter (data-pipeline-tick.ts crawlDayKey); updated_at = last crawl that stored a match */
export const crawlDayKey = (ms: number) => `crawl-day:${new Date(ms).toISOString().slice(0, 10)}`;

/** The crawl stores ~170 matches a tick (25k/day over 144 ticks): two hours without one is an outage */
export const MAX_NEWEST_MATCH_AGE_MS = 2 * 3_600_000;
/** The fold takes up to 800 matches a tick, ~5× the crawl: three hours behind means it is failing */
export const MAX_AGGREGATE_LAG_MS = 3 * 3_600_000;
/** Same line as the cron's stale alert (data-pipeline-tick.ts STALE_DEFAULT_REBUILD_MS): rebuilt hourly */
export const MAX_DEFAULT_REBUILD_AGE_MS = 3 * 3_600_000;

interface CheckBase {
  ok: boolean;
  /** Set when the row(s) could not be read */
  error?: 'unreadable';
}

export interface HealthReport {
  ok: boolean;
  checkedAt: string;
  checks: {
    /** ok, crawlAt, crawlAgeMin: the crawl's own mark. at, ageMin: newest stored match (lookups included), information only */
    newestMatch: CheckBase & { at: string | null; ageMin: number | null; crawlAt: string | null; crawlAgeMin: number | null; maxAgeMin: number };
    aggregates: CheckBase & { watermarkAt: string | null; lagMin: number | null; maxLagMin: number };
    rebuilds: CheckBase & { oldest: string | null; oldestAgeMin: number | null; maxAgeMin: number; neverBuilt: string[] };
    riotKey: CheckBase & { rejected: string[] };
  };
}

const minutes = (ms: number) => Math.round(ms / 60_000);
const iso = (ms: number) => new Date(ms).toISOString();

async function readSnapshotBody<T>(db: DbAdapter, key: string): Promise<T | null> {
  const row = await db.queryFirst<{ body_json: string }>('SELECT body_json FROM api_snapshots WHERE key = ? LIMIT 1', [key]);
  if (!row) return null;
  try {
    return JSON.parse(row.body_json) as T;
  } catch {
    return null;
  }
}

/**
 * `regions`: the servers + GLOBAL whose default tier list the cron rebuilds. Every read is a primary-key
 * or index lookup (≤ 7 rows for sync_state).
 */
export async function computeHealth(db: DbAdapter, regions: readonly string[], nowMs = Date.now()): Promise<HealthReport> {
  const [newest, crawl, watermark, rebuildState, syncRows] = await Promise.allSettled([
    db.queryFirst<{ at: number | null }>('SELECT MAX(ingested_at) AS at FROM matches'),
    // Today's and yesterday's counter rows (UTC days): the first tick after midnight has not written today's yet
    db.queryFirst<{ at: number | null }>('SELECT MAX(updated_at) AS at FROM api_snapshots WHERE key IN (?, ?)', [
      crawlDayKey(nowMs),
      crawlDayKey(nowMs - 86_400_000),
    ]),
    readSnapshotBody<{ at?: number }>(db, AGG_WATERMARK_KEY),
    readSnapshotBody<Record<string, unknown>>(db, REBUILD_STATE_KEY),
    db.queryAll<{ region: string; last_error: string | null }>('SELECT region, last_error FROM sync_state'),
  ]);

  const newestAt = newest.status === 'fulfilled' ? Number(newest.value?.at) || null : null;
  const crawlAt = crawl.status === 'fulfilled' ? Number(crawl.value?.at) || null : null;
  const newestInfo = { at: newestAt ? iso(newestAt) : null, ageMin: newestAt ? minutes(nowMs - newestAt) : null };
  const newestMatch: HealthReport['checks']['newestMatch'] =
    crawl.status === 'rejected' || newest.status === 'rejected'
      ? { ok: false, error: 'unreadable', ...newestInfo, crawlAt: null, crawlAgeMin: null, maxAgeMin: minutes(MAX_NEWEST_MATCH_AGE_MS) }
      : {
          ok: crawlAt !== null && nowMs - crawlAt <= MAX_NEWEST_MATCH_AGE_MS,
          ...newestInfo,
          crawlAt: crawlAt ? iso(crawlAt) : null,
          crawlAgeMin: crawlAt ? minutes(nowMs - crawlAt) : null,
          maxAgeMin: minutes(MAX_NEWEST_MATCH_AGE_MS),
        };

  let aggregates: HealthReport['checks']['aggregates'];
  if (watermark.status === 'rejected') {
    aggregates = { ok: false, error: 'unreadable', watermarkAt: null, lagMin: null, maxLagMin: minutes(MAX_AGGREGATE_LAG_MS) };
  } else {
    const wm = Number(watermark.value?.at) || null;
    // Lag behind the newest stored match (not the clock): a dead crawl is newestMatch's failure, not this one's
    const lag = wm !== null && newestAt !== null ? Math.max(0, newestAt - wm) : null;
    aggregates = {
      ok: newestAt === null || (lag !== null && lag <= MAX_AGGREGATE_LAG_MS),
      watermarkAt: wm ? iso(wm) : null,
      lagMin: lag !== null ? minutes(lag) : null,
      maxLagMin: minutes(MAX_AGGREGATE_LAG_MS),
    };
  }

  let rebuilds: HealthReport['checks']['rebuilds'];
  if (rebuildState.status === 'rejected') {
    rebuilds = { ok: false, error: 'unreadable', oldest: null, oldestAgeMin: null, maxAgeMin: minutes(MAX_DEFAULT_REBUILD_AGE_MS), neverBuilt: [] };
  } else {
    const state = rebuildState.value ?? {};
    let oldest: string | null = null;
    let oldestAge = -1;
    const neverBuilt: string[] = [];
    for (const region of regions) {
      const key = `${region}|${DEFAULT_RANK_BRACKET}`;
      const at = typeof state[key] === 'number' ? (state[key] as number) : 0;
      if (at <= 0) {
        neverBuilt.push(key);
        continue;
      }
      if (nowMs - at > oldestAge) {
        oldestAge = nowMs - at;
        oldest = key;
      }
    }
    rebuilds = {
      ok: neverBuilt.length === 0 && oldestAge <= MAX_DEFAULT_REBUILD_AGE_MS,
      oldest,
      oldestAgeMin: oldestAge >= 0 ? minutes(oldestAge) : null,
      maxAgeMin: minutes(MAX_DEFAULT_REBUILD_AGE_MS),
      neverBuilt,
    };
  }

  const riotKey: HealthReport['checks']['riotKey'] =
    syncRows.status === 'rejected'
      ? { ok: false, error: 'unreadable', rejected: [] }
      : (() => {
          const rejected = syncRows.value.filter((r) => /key rejected/i.test(r.last_error ?? '')).map((r) => r.region).sort();
          return { ok: rejected.length === 0, rejected };
        })();

  const checks = { newestMatch, aggregates, rebuilds, riotKey };
  return { ok: Object.values(checks).every((c) => c.ok), checkedAt: iso(nowMs), checks };
}
