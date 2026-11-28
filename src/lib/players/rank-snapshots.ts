/**
 * Rank / LP history (table rank_snapshots, migrations/0005).
 *
 * Nothing here calls Riot. Snapshots are copied from data the site already holds:
 *   - crawl_players: the Master+ ladder entries the crawler fetched (tier + LP), for players it visited
 *   - players_cache: the last profile lookup of a player (tier + division + LP)
 * and are written at most once per player per SNAPSHOT_GAP_MS. captured_at is the time the data was
 * fetched, not the time it was copied, so a stale source row can never fake a new point.
 *
 * Lower-tier ladder entries carry no division in crawl_players, so those players only get points
 * through profile lookups (a bare tier + LP cannot be plotted across promotions).
 */
import type { DbAdapter } from '../db/adapter';
import { divisionFromTierName, normalizeTierKey, isApexTier, type RankHistoryPoint } from './rank-score';

/** Minimum spacing between two snapshots of the same player. */
export const SNAPSHOT_GAP_MS = 6 * 3_600_000;
/** Newest rows served per player (about 2 months at one point per 6h). */
const HISTORY_LIMIT = 240;
/** Max rows written per run (hourly); a fresh ladder refresh drains over a few runs. */
const ROSTER_BATCH = 600;

/**
 * Copies Master+ ladder entries into history for crawler-visited players.
 * One INSERT ... SELECT: the guard against double writes lives in the WHERE clause.
 */
export async function snapshotCrawlRoster(db: DbAdapter, limit = ROSTER_BATCH): Promise<number> {
  await db.ensureInitialized();
  const res = await db.execute(
    `INSERT OR IGNORE INTO rank_snapshots (puuid, region, tier, rank, lp, captured_at)
     SELECT cp.puuid, cp.region, cp.tier, 'I', cp.lp, cp.updated_at
       FROM crawl_players cp
      WHERE cp.tier IN ('CHALLENGER', 'GRANDMASTER', 'MASTER')
        AND cp.last_crawled_at > 0
        AND NOT EXISTS (
          SELECT 1 FROM rank_snapshots s
           WHERE s.puuid = cp.puuid AND s.region = cp.region AND s.captured_at > cp.updated_at - ?
        )
      ORDER BY cp.last_crawled_at DESC
      LIMIT ?`,
    [SNAPSHOT_GAP_MS, Math.max(1, Math.floor(limit))]
  );
  return res.changes;
}

interface CachedStandingRow {
  puuid: string | null;
  tier: string | null;
  lp: number | null;
  updated_at: number;
  tier_name: string | null;
}

/** Records the standing from a player's last cached profile lookup. Returns whether a row was written. */
async function snapshotFromProfileCache(db: DbAdapter, region: string, riotIdLower: string): Promise<boolean> {
  // json_extract keeps the (large) profile_json inside SQLite instead of shipping it to the Worker
  const row = await db.queryFirst<CachedStandingRow>(
    `SELECT puuid, tier, lp, updated_at, json_extract(profile_json, '$.tierName') AS tier_name
       FROM players_cache WHERE region = ? AND riot_id_lower = ? LIMIT 1`,
    [region, riotIdLower]
  );
  const tier = normalizeTierKey(row?.tier);
  if (!row?.puuid || !tier) return false;
  const rank = isApexTier(tier) ? 'I' : divisionFromTierName(row.tier_name);
  if (!rank) return false;
  const res = await db.execute(
    `INSERT OR IGNORE INTO rank_snapshots (puuid, region, tier, rank, lp, captured_at)
     SELECT ?, ?, ?, ?, ?, ?
      WHERE NOT EXISTS (
        SELECT 1 FROM rank_snapshots s WHERE s.puuid = ? AND s.region = ? AND s.captured_at > ? - ?
      )`,
    [row.puuid, region, tier, rank, Math.max(0, Number(row.lp) || 0), row.updated_at, row.puuid, region, row.updated_at, SNAPSHOT_GAP_MS]
  );
  return res.changes > 0;
}

/** puuid of a Riot ID known to this site (lookup cache first, then ingested matches). */
async function resolvePuuid(db: DbAdapter, region: string, riotId: string): Promise<string | null> {
  const lower = riotId.trim().toLowerCase();
  const cached = await db.queryFirst<{ puuid: string | null }>(
    'SELECT puuid FROM players_cache WHERE region = ? AND riot_id_lower = ? LIMIT 1',
    [region, lower]
  );
  if (cached?.puuid) return cached.puuid;
  const seen = await db.queryFirst<{ puuid: string }>(
    'SELECT puuid FROM participants WHERE region = ? AND LOWER(riot_id) = ? LIMIT 1',
    [region, lower]
  );
  return seen?.puuid ?? null;
}

/**
 * History for the profile chart, oldest first. Folds in the player's latest lookup first, so a
 * profile that was just opened contributes its current standing.
 */
export async function getRankHistory(db: DbAdapter, region: string, riotId: string): Promise<RankHistoryPoint[]> {
  await db.ensureInitialized();
  const puuid = await resolvePuuid(db, region, riotId);
  if (!puuid) return [];
  await snapshotFromProfileCache(db, region, riotId.trim().toLowerCase()).catch(() => false);
  const rows = await db.queryAll<{ captured_at: number; tier: string; rank: string | null; lp: number }>(
    `SELECT captured_at, tier, rank, lp FROM rank_snapshots
      WHERE puuid = ? AND region = ?
      ORDER BY captured_at DESC LIMIT ?`,
    [puuid, region, HISTORY_LIMIT]
  );
  return rows
    .reverse()
    .map((r) => ({ t: Number(r.captured_at), tier: r.tier, rank: r.rank, lp: Number(r.lp) || 0 }));
}
