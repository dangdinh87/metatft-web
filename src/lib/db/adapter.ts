import { readApiSnapshot, writeApiSnapshot } from './api-snapshots';
import { trackedPlayerGames } from './tracked-player-games';
import { decodeBoards, encodeBoards, encodePlayerUnits, type DecodedBoard } from './board-codec';
import type {
  CrawlPlayerRow,
  DbParam,
  EntityStatDbRow,
  MatchRow,
  MetaClusterRow,
  ParticipantRow,
  PlayerCacheRow,
  SyncStateRow,
} from './schema';

export interface DbStatement {
  sql: string;
  params?: DbParam[];
}

/**
 * Statements one `batch()` call commits as a single transaction. D1 runs each `d1.batch()` as one SQL
 * transaction; CloudflareD1Adapter.batch sends longer lists as several calls of this size, so a list
 * longer than this is NOT all-or-nothing: a failure part way leaves the earlier chunks committed.
 */
export const MAX_ATOMIC_BATCH = 80;

export interface DbAdapter {
  readonly kind: 'node-sqlite' | 'cloudflare-d1';
  ensureInitialized(): Promise<void>;
  queryAll<T = Record<string, unknown>>(sql: string, params?: DbParam[]): Promise<T[]>;
  queryFirst<T = Record<string, unknown>>(sql: string, params?: DbParam[]): Promise<T | null>;
  execute(sql: string, params?: DbParam[]): Promise<{ changes: number }>;
  /** Atomic only up to MAX_ATOMIC_BATCH statements (see there) */
  batch(statements: DbStatement[]): Promise<void>;
}

/** A board read back from match_boards (see board-codec.ts), with its match id and region */
export type StoredBoardRow = DecodedBoard & { match_id: string; region: string };

function expandBoards(matchId: string, region: string, boardsJson: string): StoredBoardRow[] {
  return decodeBoards(boardsJson).map((b) => ({ ...b, match_id: matchId, region }));
}

/** Boards of the given matches (any order). D1 allows 100 bound parameters per statement. */
export async function getMatchBoards(db: DbAdapter, matchIds: string[]): Promise<StoredBoardRow[]> {
  await db.ensureInitialized();
  const out: StoredBoardRow[] = [];
  for (let i = 0; i < matchIds.length; i += 90) {
    const part = matchIds.slice(i, i + 90);
    const rows = await db.queryAll<{ match_id: string; region: string; boards_json: string }>(
      `SELECT b.match_id, m.region, b.boards_json FROM match_boards b JOIN matches m ON m.match_id = b.match_id
       WHERE b.match_id IN (${part.map(() => '?').join(',')})`,
      part
    );
    for (const r of rows) out.push(...expandBoards(r.match_id, r.region, r.boards_json));
  }
  return out;
}

export async function getExistingMatchIds(
  db: DbAdapter,
  candidateIds: string[]
): Promise<Set<string>> {
  if (candidateIds.length === 0) return new Set();
  await db.ensureInitialized();
  const existing = new Set<string>();
  const chunkSize = 80;
  for (let i = 0; i < candidateIds.length; i += chunkSize) {
    const chunk = candidateIds.slice(i, i + chunkSize);
    const placeholders = chunk.map(() => '?').join(', ');
    const rows = await db.queryAll<{ match_id: string }>(
      `SELECT match_id FROM matches WHERE match_id IN (${placeholders})`,
      chunk
    );
    for (const r of rows) {
      if (r.match_id) existing.add(r.match_id);
    }
  }
  return existing;
}

export async function hasStoredMatch(db: DbAdapter, matchId: string): Promise<boolean> {
  await db.ensureInitialized();
  const row = await db.queryFirst<{ match_id: string }>(
    'SELECT match_id FROM matches WHERE match_id = ? LIMIT 1',
    [matchId]
  );
  return Boolean(row?.match_id);
}

export async function upsertMatchBundle(
  db: DbAdapter,
  match: MatchRow,
  participants: ParticipantRow[],
  /** Ladder level the match was found through; omitted = untagged (excluded from meta stats) */
  rankLevel?: number | null
): Promise<void> {
  await db.ensureInitialized();
  const statements: DbStatement[] = [
    {
      sql: `INSERT INTO matches (
        match_id, region, game_datetime, game_length, game_version, patch, queue_id, tft_set_number, raw_json, ingested_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(match_id) DO UPDATE SET
        region = excluded.region,
        game_datetime = excluded.game_datetime,
        game_length = excluded.game_length,
        game_version = excluded.game_version,
        patch = excluded.patch,
        queue_id = excluded.queue_id,
        tft_set_number = excluded.tft_set_number,
        raw_json = excluded.raw_json,
        ingested_at = excluded.ingested_at`,
      params: [
        match.match_id,
        match.region,
        match.game_datetime,
        match.game_length,
        match.game_version,
        match.patch,
        match.queue_id,
        match.tft_set_number,
        match.raw_json,
        match.ingested_at,
      ],
    },
  ];

  // One row holding all 8 boards (analysis) + one clustered row per TRACKED named player (player pages:
  // ladder players and players someone looked up, tracked-player-games.ts; every row is also a delete 5 days on).
  // See migrations/0011: ~18 billed writes per match instead of ~40 with per-board rows + indexes.
  statements.push({
    sql: 'INSERT OR REPLACE INTO match_boards (match_id, boards_json) VALUES (?, ?)',
    params: [match.match_id, encodeBoards(participants)],
  });
  for (const p of await trackedPlayerGames(db, match.region, participants)) {
    if (!p.riot_id) continue;
    statements.push({
      sql: `INSERT OR REPLACE INTO player_games (
        region, riot_id_lower, game_datetime, match_id, puuid, riot_id, placement, cluster_id, units_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        p.region,
        p.riot_id.toLowerCase(),
        match.game_datetime ?? 0,
        p.match_id,
        p.puuid,
        p.riot_id,
        p.placement,
        p.cluster_id,
        // Champion ids only: the player page counts them; the full board is in match_boards
        encodePlayerUnits(p.units_json),
      ],
    });
  }
  if (rankLevel != null) {
    // First tag wins: a match reached again through another player keeps its original level
    statements.push({
      sql: 'INSERT OR IGNORE INTO match_rank (match_id, rank_level) VALUES (?, ?)',
      params: [match.match_id, rankLevel],
    });
  }

  await db.batch(statements);
}

/** Riot queue ID of Ranked TFT — the only queue the meta stats are built from */
export const RANKED_TFT_QUEUE_ID = 1100;

/**
 * Which stored matches feed the stats: ranked only, rank-tagged at or above `minRankLevel`, optionally
 * narrowed to one TFT set and a recent time window (the UE5 client reports `game_version` as "?.?.?.?",
 * so patch can't be read per match). Other rows stay stored but are hidden from every count and aggregate.
 */
export interface MatchScope {
  setNumber?: number;
  /** Epoch ms — only matches played at or after this time */
  sinceMs?: number | null;
  /** Only matches tagged with this rank level or higher (1 = all tagged matches) */
  minRankLevel?: number;
}

function buildScopeFilter(scope?: MatchScope): { join: string; sql: string; params: DbParam[] } {
  // INNER JOIN: untagged matches (e.g. pulled by a player lookup of unknown rank) never reach the meta
  const join = ' JOIN match_rank r ON r.match_id = m.match_id';
  let sql = ` AND m.queue_id = ${RANKED_TFT_QUEUE_ID} AND r.rank_level >= ?`;
  const params: DbParam[] = [scope?.minRankLevel ?? 1];
  // Bare columns, never COALESCE(...): a wrapped column can't use idx_matches_set_queue_time, and the
  // GLOBAL board query fell back to a full scan + temp sort (9 s), tripping D1's "DB is overloaded" limit
  // and stalling every tier-list rebuild from 04/12 to 08/12. Same rows: stored matches always carry both.
  if (scope?.setNumber != null) {
    sql += scope.setNumber === 0 ? ' AND COALESCE(m.tft_set_number, 0) = ?' : ' AND m.tft_set_number = ?';
    params.push(scope.setNumber);
  }
  if (scope?.sinceMs) {
    sql += ' AND m.game_datetime >= ?';
    params.push(Math.floor(scope.sinceMs));
  }
  return { join, sql, params };
}

/** Stats region 'GLOBAL' pools every server: no region predicate */
export const GLOBAL_REGION = 'GLOBAL';

function regionPredicate(alias: 'm' | 'p', region: string): { sql: string; params: DbParam[] } {
  return region === GLOBAL_REGION ? { sql: '1 = 1', params: [] } : { sql: `${alias}.region = ?`, params: [region] };
}

export async function getRegionCounts(
  db: DbAdapter,
  region: string,
  scope?: MatchScope
): Promise<{ matchesCount: number; participantsCount: number }> {
  await db.ensureInitialized();
  const f = buildScopeFilter(scope);
  const rm = regionPredicate('m', region);
  const mRow = await db.queryFirst<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM matches m${f.join} WHERE ${rm.sql}${f.sql}`,
    [...rm.params, ...f.params]
  );
  const matchesCount = Number(mRow?.cnt ?? 0);
  // Every ranked TFT match has 8 boards (boards live packed in match_boards, not as rows)
  return { matchesCount, participantsCount: matchesCount * 8 };
}

/** Patch ("18.8") of the newest ranked game of a set, read from Riot's game_version; null when none. */
export async function getLatestPatch(db: DbAdapter, region: string, setNumber: number): Promise<string | null> {
  await db.ensureInitialized();
  const rm = regionPredicate('m', region);
  const row = await db.queryFirst<{ patch: string | null }>(
    `SELECT m.patch FROM matches m
     WHERE ${rm.sql} AND m.queue_id = ${RANKED_TFT_QUEUE_ID} AND m.tft_set_number = ?
     ORDER BY m.game_datetime DESC
     LIMIT 1`,
    [...rm.params, setNumber]
  );
  return row?.patch ?? null;
}

/** A stored board plus the patch of its match (the patch-impact stats group boards by it). */
export type ParticipantWithPatch = StoredBoardRow & { patch?: string | null };

/** Matches whose boards are read per D1 query: ≤ 90 bound parameters, ≤ 20 KB of boards_json each ≈ 2 MB */
const BOARD_PAGE_MATCHES = 90;

/**
 * Which way the pooled (GLOBAL) id query should walk, from rows-read weights measured on D1 prod 10/12/2026.
 *
 * Newest-first walks idx_matches_set_queue_time and probes match_boards + match_rank per match (~3 row
 * reads, ~0.055 ms each) until `limitMatches` qualify: about stored × limit / qualifying matches, the whole
 * store when fewer than `limitMatches` qualify. Grandmaster+ (1,071 of 132,708) read ~355k rows in ~19.5 s,
 * over D1's "overloaded … 10 second window" limit, and the crawl + retention of the same tick failed with it.
 * Rank-first scans the narrow match_rank rows (~0.07 of a probe each) and probes only qualifying matches
 * (matches + match_boards): 0.5 s for the same Grandmaster+ sample.
 */
export function rankFirstIsCheaper(stored: number, qualifying: number, limitMatches: number): boolean {
  const newestFirst = 3 * stored * Math.min(1, limitMatches / Math.max(qualifying, 1));
  const rankFirst = 0.07 * stored + 2 * qualifying;
  return rankFirst < newestFirst;
}

/**
 * The ordered id query of iterateRegionBoardPages. `rankFirst` pins match_rank as the outer loop
 * (CROSS JOIN: SQLite keeps the written order) for selective brackets; see rankFirstIsCheaper.
 */
export function boardIdQuery(
  region: string,
  scope: MatchScope | undefined,
  limitMatches: number,
  rankFirst: boolean
): { sql: string; params: DbParam[] } {
  const f = buildScopeFilter(scope);
  const rm = regionPredicate('m', region);
  const from = rankFirst
    ? 'FROM match_rank r CROSS JOIN matches m ON m.match_id = r.match_id JOIN match_boards b ON b.match_id = m.match_id'
    : `FROM matches m JOIN match_boards b ON b.match_id = m.match_id${f.join}`;
  return {
    sql: `SELECT m.match_id, m.region, m.patch ${from} WHERE ${rm.sql}${f.sql} ORDER BY m.game_datetime DESC LIMIT ?`,
    params: [...rm.params, ...f.params, limitMatches],
  };
}

/**
 * GLOBAL above "all ranks" only: a server's scan stays on its region index (VN2 ~41k matches), while the
 * pooled store is every server at once. One pass over match_rank (~50 ms on 132k rows) picks the plan.
 */
async function globalScanIsRankFirst(db: DbAdapter, region: string, scope: MatchScope | undefined, limitMatches: number) {
  const minRankLevel = scope?.minRankLevel ?? 1;
  if (region !== GLOBAL_REGION || minRankLevel <= 1) return false;
  const row = await db.queryFirst<{ stored: number; qualifying: number | null }>(
    'SELECT COUNT(*) AS stored, SUM(rank_level >= ?) AS qualifying FROM match_rank',
    [minRankLevel]
  );
  return rankFirstIsCheaper(Number(row?.stored ?? 0), Number(row?.qualifying ?? 0), limitMatches);
}

/**
 * Newest boards of a region, yielded one page (≤ 90 matches) at a time, at most `limit` boards in all.
 *
 * One query returning every boards_json broke once the sample grew: 6,000 matches × ~20 KB is ~118 MB,
 * past D1's 50 MB result cap ("D1 query result exceeded the maximum response size limit", VN2 07/12).
 * So: one small ordered query for the ids, then the boards by primary key in pages. The caller parses
 * each page before asking for the next, so the raw JSON of the whole sample is never held at once.
 */
export async function* iterateRegionBoardPages(
  db: DbAdapter,
  region: string,
  limit = 4000,
  scope?: MatchScope
): AsyncGenerator<ParticipantWithPatch[]> {
  await db.ensureInitialized();
  // Newest matches first, 8 boards each
  const limitMatches = Math.ceil(limit / 8);
  const rankFirst = await globalScanIsRankFirst(db, region, scope, limitMatches);
  const q = boardIdQuery(region, scope, limitMatches, rankFirst);
  const ids = await db.queryAll<{ match_id: string; region: string; patch: string | null }>(q.sql, q.params);
  let left = limit;
  for (let i = 0; i < ids.length && left > 0; i += BOARD_PAGE_MATCHES) {
    const part = ids.slice(i, i + BOARD_PAGE_MATCHES);
    const rows = await db.queryAll<{ match_id: string; boards_json: string }>(
      `SELECT match_id, boards_json FROM match_boards WHERE match_id IN (${part.map(() => '?').join(',')})`,
      part.map((r) => r.match_id)
    );
    const json = new Map(rows.map((r) => [r.match_id, r.boards_json]));
    const page: ParticipantWithPatch[] = [];
    // Keep the newest-first order of the id query
    for (const m of part) {
      const boardsJson = json.get(m.match_id);
      if (!boardsJson) continue;
      for (const b of expandBoards(m.match_id, m.region, boardsJson)) page.push({ ...b, patch: m.patch });
    }
    if (page.length > left) page.length = left;
    left -= page.length;
    if (page.length > 0) yield page;
  }
}

/* ==================== FULL-LADDER CRAWLER STATE ==================== */

export const HIGH_ELO_TIERS = ['CHALLENGER', 'GRANDMASTER', 'MASTER'] as const;

/** Replace a region's Master+ roster: upsert current entries (keeping crawl cursors), drop players who left it */
/** How often an unchanged crawl_players row is re-stamped (see upsertCrawlPlayerStatement) */
const CRAWL_PLAYER_RESTAMP_MS = 24 * 3_600_000;

export async function replaceHighEloCrawlPlayers(
  db: DbAdapter,
  region: string,
  players: Array<{ puuid: string; tier: string; lp: number }>,
  nowMs: number
): Promise<void> {
  await db.ensureInitialized();
  const statements: DbStatement[] = players.map((p) => upsertCrawlPlayerStatement(region, p, nowMs));
  // Unchanged players are only re-stamped daily (upsertCrawlPlayerStatement), so "left the ladder" means
  // not re-stamped for a day plus a margin (the 6-hourly refresh re-stamps everyone still listed in time)
  statements.push({
    sql: `DELETE FROM crawl_players WHERE region = ? AND updated_at < ?
      AND tier IN ('CHALLENGER', 'GRANDMASTER', 'MASTER')`,
    params: [region, nowMs - CRAWL_PLAYER_RESTAMP_MS - 3_600_000],
  });
  await db.batch(statements);
}

/** Add / refresh lower-tier players found by ladder paging (rows age out via pruneStaleCrawlPlayers) */
export async function upsertCrawlPlayers(
  db: DbAdapter,
  region: string,
  players: Array<{ puuid: string; tier: string; lp: number }>,
  nowMs: number
): Promise<void> {
  if (players.length === 0) return;
  await db.ensureInitialized();
  await db.batch(players.map((p) => upsertCrawlPlayerStatement(region, p, nowMs)));
}

function upsertCrawlPlayerStatement(
  region: string,
  p: { puuid: string; tier: string; lp: number },
  nowMs: number
): DbStatement {
  return {
    sql: `INSERT INTO crawl_players (region, puuid, tier, lp, last_crawled_at, updated_at)
      VALUES (?, ?, ?, ?, 0, ?)
      ON CONFLICT(region, puuid) DO UPDATE SET
        tier = excluded.tier,
        lp = excluded.lp,
        updated_at = excluded.updated_at
      -- An unchanged player is re-stamped at most once a day: every D1 row write is billed
      WHERE crawl_players.tier IS NOT excluded.tier
         OR crawl_players.lp IS NOT excluded.lp
         OR crawl_players.updated_at < excluded.updated_at - ${CRAWL_PLAYER_RESTAMP_MS}`,
    params: [region, p.puuid, p.tier, p.lp, nowMs],
  };
}

/** Lower-tier players not seen in ladder paging for `maxAgeMs` may have changed rank — forget them */
export async function pruneStaleCrawlPlayers(db: DbAdapter, region: string, olderThanMs: number): Promise<void> {
  await db.ensureInitialized();
  await db.execute(
    `DELETE FROM crawl_players WHERE region = ? AND updated_at < ?
      AND tier NOT IN ('CHALLENGER', 'GRANDMASTER', 'MASTER')`,
    [region, olderThanMs]
  );
}

/** Master+ roster size and when it was last refreshed */
export async function getHighEloRosterInfo(
  db: DbAdapter,
  region: string
): Promise<{ players: number; refreshedAt: number }> {
  await db.ensureInitialized();
  const row = await db.queryFirst<{ cnt: number; refreshed: number | null }>(
    `SELECT COUNT(*) AS cnt, MAX(updated_at) AS refreshed FROM crawl_players
     WHERE region = ? AND tier IN ('CHALLENGER', 'GRANDMASTER', 'MASTER')`,
    [region]
  );
  return { players: Number(row?.cnt ?? 0), refreshedAt: Number(row?.refreshed ?? 0) };
}

export async function countCrawlPlayers(db: DbAdapter, region: string): Promise<number> {
  await db.ensureInitialized();
  const row =
    region === GLOBAL_REGION
      ? await db.queryFirst<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM crawl_players')
      : await db.queryFirst<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM crawl_players WHERE region = ?', [region]);
  return Number(row?.cnt ?? 0);
}

/** After a server's first game of the set, Riot's league endpoints can still serve the old ladder a while */
const SEASON_LADDER_GRACE_MS = 3_600_000;

/**
 * When each server's ladder started this set: its first stored ranked game of the set plus a grace hour.
 * Servers launch a set hours apart (VN/OCE first, NA last) and the league endpoints keep answering with
 * last season's ladder until then, so a roster tier recorded before this time is last season's.
 */
export async function getSeasonLadderStarts(db: DbAdapter, setNumber: number): Promise<Map<string, number>> {
  // Kept in api_snapshots and only ever moved earlier: the scan over matches (~160k rows) ran 839 times a
  // day (08/12), and with 7-day retention a fresh MIN() drifts later every day while the real start does not
  const key = `season-ladder-starts:${setNumber}`;
  const snap = await readApiSnapshot<Record<string, number>>(db, key);
  const known = new Map(Object.entries(snap?.body ?? {}).filter(([, v]) => Number.isFinite(v) && v > 0));
  if (snap && Date.now() - snap.updatedAt < SEASON_STARTS_TTL_MS && known.size > 0) return known;

  await db.ensureInitialized();
  const rows = await db.queryAll<{ region: string; first_game: number | null }>(
    `SELECT region, MIN(game_datetime) AS first_game FROM matches
     WHERE tft_set_number = ? AND queue_id = ${RANKED_TFT_QUEUE_ID} GROUP BY region`,
    [setNumber]
  );
  const starts = new Map(known);
  for (const r of rows) {
    const first = Number(r.first_game);
    if (!Number.isFinite(first) || first <= 0) continue;
    const start = first + SEASON_LADDER_GRACE_MS;
    starts.set(r.region, Math.min(starts.get(r.region) ?? start, start));
  }
  await writeApiSnapshot(db, key, Object.fromEntries(starts));
  return starts;
}

/** Season starts are re-read from matches at most this often (a new server's first games, a new set) */
const SEASON_STARTS_TTL_MS = 6 * 3_600_000;

/**
 * Ladder tiers seen this season: roster rows refreshed after their server's season ladder start
 * (see getSeasonLadderStarts). GLOBAL pools every server.
 */
export async function listSeasonRosterTiers(db: DbAdapter, region: string, setNumber: number): Promise<string[]> {
  // Season starts from the cached map (getSeasonLadderStarts), not a MIN() over matches joined in each run
  const starts = await getSeasonLadderStarts(db, setNumber);
  const pairs = [...starts.entries()].filter(([r]) => region === GLOBAL_REGION || r === region);
  if (pairs.length === 0) return [];
  await db.ensureInitialized();
  const rows = await db.queryAll<{ tier: string }>(
    `SELECT DISTINCT p.tier AS tier FROM crawl_players p
     WHERE ${pairs.map(() => '(p.region = ? AND p.updated_at >= ?)').join(' OR ')}`,
    pairs.flatMap(([r, start]) => [r, start])
  );
  return rows.map((r) => String(r.tier || '').toUpperCase()).filter(Boolean);
}

/** Next players of the given tiers to crawl: least recently crawled first, higher LP breaks ties */
export async function pickCrawlPlayers(
  db: DbAdapter,
  region: string,
  tiers: readonly string[],
  limit: number
): Promise<CrawlPlayerRow[]> {
  if (tiers.length === 0 || limit <= 0) return [];
  await db.ensureInitialized();
  const placeholders = tiers.map(() => '?').join(', ');
  return db.queryAll<CrawlPlayerRow>(
    `SELECT * FROM crawl_players WHERE region = ? AND tier IN (${placeholders})
     ORDER BY last_crawled_at ASC, lp DESC
     LIMIT ?`,
    [region, ...tiers, limit]
  );
}

export async function markCrawlPlayerCrawled(
  db: DbAdapter,
  region: string,
  puuid: string,
  nowMs: number
): Promise<void> {
  await db.ensureInitialized();
  await db.execute(
    'UPDATE crawl_players SET last_crawled_at = ? WHERE region = ? AND puuid = ?',
    [nowMs, region, puuid]
  );
}

export async function getLadderCursor(db: DbAdapter, region: string): Promise<number> {
  return (await getLadderCursorState(db, region)).step;
}

/** Cursor step and when the lower ladders were last paged (0 = never) */
export async function getLadderCursorState(db: DbAdapter, region: string): Promise<{ step: number; updatedAt: number }> {
  await db.ensureInitialized();
  const row = await db.queryFirst<{ step: number; updated_at: number }>(
    'SELECT step, updated_at FROM crawl_ladder_cursor WHERE region = ? LIMIT 1',
    [region]
  );
  return { step: Number(row?.step ?? 0), updatedAt: Number(row?.updated_at ?? 0) };
}

export async function setLadderCursor(db: DbAdapter, region: string, step: number, nowMs: number): Promise<void> {
  await db.ensureInitialized();
  await db.execute(
    `INSERT INTO crawl_ladder_cursor (region, step, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(region) DO UPDATE SET step = excluded.step, updated_at = excluded.updated_at`,
    [region, step, nowMs]
  );
}

/** Queue match IDs that are neither stored nor already queued, tagged with the finder's rank level */
export async function enqueueMatchIds(
  db: DbAdapter,
  region: string,
  matchIds: string[],
  rankLevel: number,
  nowMs: number
): Promise<void> {
  const unique = Array.from(new Set(matchIds.filter(Boolean)));
  if (unique.length === 0) return;
  const stored = await getExistingMatchIds(db, unique);
  const fresh = unique.filter((id) => !stored.has(id));
  if (fresh.length === 0) return;
  await db.batch(
    fresh.map((id) => ({
      sql: `INSERT OR IGNORE INTO crawl_match_queue (match_id, region, rank_level, status, discovered_at)
        VALUES (?, ?, ?, 0, ?)`,
      params: [id, region, rankLevel, nowMs],
    }))
  );
}

/** Newest discovered first, so the stats follow the live patch rather than a stale backlog */
export async function takePendingMatchIds(
  db: DbAdapter,
  region: string,
  limit: number
): Promise<Array<{ matchId: string; rankLevel: number }>> {
  await db.ensureInitialized();
  const rows = await db.queryAll<{ match_id: string; rank_level: number }>(
    `SELECT match_id, rank_level FROM crawl_match_queue WHERE region = ? AND status = 0
     ORDER BY discovered_at DESC, match_id DESC LIMIT ?`,
    [region, limit]
  );
  return rows.map((r) => ({ matchId: r.match_id, rankLevel: Number(r.rank_level) || 1 }));
}

/** Ingested matches leave the queue; skipped ones (non-ranked, old set, 404) stay as status 1 so they are never refetched */
export async function resolveQueuedMatch(
  db: DbAdapter,
  matchId: string,
  outcome: 'ingested' | 'skipped'
): Promise<void> {
  await db.ensureInitialized();
  if (outcome === 'ingested') {
    await db.execute('DELETE FROM crawl_match_queue WHERE match_id = ?', [matchId]);
  } else {
    await db.execute('UPDATE crawl_match_queue SET status = 1 WHERE match_id = ?', [matchId]);
  }
}

/** Mark still-pending IDs discovered before `beforeMs` as skipped (they belong to the previous set) */
export async function skipQueuedMatchesBefore(db: DbAdapter, region: string, beforeMs: number): Promise<void> {
  await db.ensureInitialized();
  await db.execute('UPDATE crawl_match_queue SET status = 1 WHERE region = ? AND status = 0 AND discovered_at < ?', [
    region,
    beforeMs,
  ]);
}

/** Keep the queue bounded: forget skipped IDs and stale pending IDs older than `maxAgeMs` */
export async function pruneCrawlQueue(db: DbAdapter, region: string, nowMs: number, maxAgeMs: number): Promise<void> {
  await db.ensureInitialized();
  await db.execute('DELETE FROM crawl_match_queue WHERE region = ? AND discovered_at < ?', [
    region,
    nowMs - maxAgeMs,
  ]);
}

/**
 * A server/bracket's whole tier list (or a whole entity-stat type) is stored as ONE row under this id.
 * D1 bills every written row plus its index entries: rewriting ~60 cluster rows or ~150 entity rows on
 * each rebuild (after deleting the old ones) was ~1.7M rows written a day. One row is ~4.
 * Readers fall back to the legacy one-row-per-item layout until the first rebuild rewrites it.
 */
export const PACKED_ID = '~all';

export async function replaceRegionMetaClusters(
  db: DbAdapter,
  region: string,
  bracket: string,
  rows: MetaClusterRow[]
): Promise<void> {
  await db.ensureInitialized();
  const packed = rows.map((r) => [r.cluster_id, r.payload_json, r.games_sampled, r.avg_place, r.updated_at]);
  await db.batch([
    // Legacy per-cluster rows (no-op once gone)
    { sql: 'DELETE FROM meta_clusters_by_rank WHERE region = ? AND bracket = ? AND cluster_id <> ?', params: [region, bracket, PACKED_ID] },
    {
      sql: `INSERT OR REPLACE INTO meta_clusters_by_rank (
        region, bracket, cluster_id, payload_json, games_sampled, avg_place, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      params: [region, bracket, PACKED_ID, JSON.stringify(packed), rows.length, 0, Math.max(0, ...rows.map((r) => r.updated_at))],
    },
  ]);
}

/**
 * When the stored tier list of (region, bracket) was last written (ms, 0 if none): one primary-key read of
 * its packed row. The rebuild scheduler checks it before calling a rebuild "cut off", since its own state can
 * miss a finished rebuild (two cron runs of one tick overwrote each other's state on 15/12/2026).
 */
export async function getMetaClustersWrittenAt(db: DbAdapter, region: string, bracket: string): Promise<number> {
  const row = await db.queryFirst<{ updated_at: number }>(
    'SELECT updated_at FROM meta_clusters_by_rank WHERE region = ? AND bracket = ? AND cluster_id = ? LIMIT 1',
    [region, bracket, PACKED_ID]
  );
  return Number(row?.updated_at) || 0;
}

export async function getRegionMetaClusters(
  db: DbAdapter,
  region: string,
  bracket: string
): Promise<MetaClusterRow[]> {
  await db.ensureInitialized();
  const packed = await db.queryFirst<{ payload_json: string }>(
    'SELECT payload_json FROM meta_clusters_by_rank WHERE region = ? AND bracket = ? AND cluster_id = ?',
    [region, bracket, PACKED_ID]
  );
  if (packed) {
    const list = JSON.parse(packed.payload_json) as [string, string, number, number, number][];
    return list
      .map(([cluster_id, payload_json, games_sampled, avg_place, updated_at]) => ({
        region,
        cluster_id,
        tier_filter: bracket,
        payload_json,
        games_sampled,
        avg_place,
        updated_at,
      }))
      .sort((a, b) => a.avg_place - b.avg_place);
  }
  return db.queryAll<MetaClusterRow>(
    `SELECT region, cluster_id, ? AS tier_filter, payload_json, games_sampled, avg_place, updated_at
     FROM meta_clusters_by_rank WHERE region = ? AND bracket = ? ORDER BY avg_place ASC`,
    [bracket, region, bracket]
  );
}

export async function replaceRegionEntityStats(
  db: DbAdapter,
  region: string,
  bracket: string,
  entityType: string,
  rows: EntityStatDbRow[]
): Promise<void> {
  await db.ensureInitialized();
  const packed = rows.map((r) => [r.entity_id, r.payload_json, r.games, r.avg_place, r.updated_at]);
  await db.batch([
    {
      sql: 'DELETE FROM entity_stats_by_rank WHERE region = ? AND bracket = ? AND entity_type = ? AND entity_id <> ?',
      params: [region, bracket, entityType, PACKED_ID],
    },
    {
      sql: `INSERT OR REPLACE INTO entity_stats_by_rank (
        region, bracket, entity_type, entity_id, payload_json, games, avg_place, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [region, bracket, entityType, PACKED_ID, JSON.stringify(packed), rows.length, 0, Math.max(0, ...rows.map((r) => r.updated_at))],
    },
  ]);
}

/** A type's rows from its packed row; null when the type is still in the legacy layout (or never stored) */
async function readPackedEntityStats(
  db: DbAdapter,
  region: string,
  bracket: string,
  entityType: string
): Promise<EntityStatDbRow[] | null> {
  const packed = await db.queryFirst<{ payload_json: string }>(
    'SELECT payload_json FROM entity_stats_by_rank WHERE region = ? AND bracket = ? AND entity_type = ? AND entity_id = ?',
    [region, bracket, entityType, PACKED_ID]
  );
  if (!packed) return null;
  const list = JSON.parse(packed.payload_json) as [string, string, number, number, number][];
  return list.map(([entity_id, payload_json, games, avg_place, updated_at]) => ({
    region,
    entity_type: entityType,
    entity_id,
    payload_json,
    games,
    avg_place,
    updated_at,
  }));
}

export async function getRegionEntityStats(
  db: DbAdapter,
  region: string,
  bracket: string,
  entityType: string
): Promise<EntityStatDbRow[]> {
  await db.ensureInitialized();
  const packed = await readPackedEntityStats(db, region, bracket, entityType);
  if (packed) return packed.sort((a, b) => a.avg_place - b.avg_place);
  return db.queryAll<EntityStatDbRow>(
    `SELECT region, entity_type, entity_id, payload_json, games, avg_place, updated_at
     FROM entity_stats_by_rank WHERE region = ? AND bracket = ? AND entity_type = ?
     ORDER BY avg_place ASC`,
    [region, bracket, entityType]
  );
}

/** True once the post-sync rebuild has stored any entity stats for this region and rank bracket. */
export async function hasRegionEntityStats(db: DbAdapter, region: string, bracket: string): Promise<boolean> {
  await db.ensureInitialized();
  const row = await db.queryFirst<{ one: number }>(
    'SELECT 1 AS one FROM entity_stats_by_rank WHERE region = ? AND bracket = ? LIMIT 1',
    [region, bracket]
  );
  return row != null;
}

/** One precomputed stat row (e.g. a champion's item stats); null when it was never stored. */
export async function getRegionEntityStat(
  db: DbAdapter,
  region: string,
  bracket: string,
  entityType: string,
  entityId: string
): Promise<EntityStatDbRow | null> {
  await db.ensureInitialized();
  const packed = await readPackedEntityStats(db, region, bracket, entityType);
  if (packed) return packed.find((r) => r.entity_id === entityId) ?? null;
  return db.queryFirst<EntityStatDbRow>(
    `SELECT region, entity_type, entity_id, payload_json, games, avg_place, updated_at
     FROM entity_stats_by_rank WHERE region = ? AND bracket = ? AND entity_type = ? AND entity_id = ?`,
    [region, bracket, entityType, entityId]
  );
}

/** The most recently written rows of a type (patch snapshots: newest patch first). */
export async function getRecentRegionEntityStats(
  db: DbAdapter,
  region: string,
  bracket: string,
  entityType: string,
  limit: number
): Promise<EntityStatDbRow[]> {
  await db.ensureInitialized();
  const packed = await readPackedEntityStats(db, region, bracket, entityType);
  if (packed) return packed.sort((a, b) => b.updated_at - a.updated_at).slice(0, limit);
  return db.queryAll<EntityStatDbRow>(
    `SELECT region, entity_type, entity_id, payload_json, games, avg_place, updated_at
     FROM entity_stats_by_rank WHERE region = ? AND bracket = ? AND entity_type = ?
     ORDER BY updated_at DESC LIMIT ?`,
    [region, bracket, entityType, limit]
  );
}

/** Write rows without clearing the rest of their type (replaceRegionEntityStats wipes it first). */
export async function upsertRegionEntityStats(
  db: DbAdapter,
  region: string,
  bracket: string,
  rows: EntityStatDbRow[]
): Promise<void> {
  if (rows.length === 0) return;
  await db.ensureInitialized();
  await db.batch(
    rows.map((r) => ({
      sql: `INSERT OR REPLACE INTO entity_stats_by_rank (
        region, bracket, entity_type, entity_id, payload_json, games, avg_place, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [region, bracket, r.entity_type, r.entity_id, r.payload_json, r.games, r.avg_place, r.updated_at],
    }))
  );
}

export async function getSyncStateRow(
  db: DbAdapter,
  region: string
): Promise<SyncStateRow | null> {
  await db.ensureInitialized();
  if (region === GLOBAL_REGION) {
    // Pooled view: freshest server sync stands for the whole
    return db.queryFirst<SyncStateRow>(
      `SELECT 'GLOBAL' AS region, MAX(last_sync_at) AS last_sync_at, SUM(matches_count) AS matches_count,
         SUM(participants_count) AS participants_count, MAX(is_syncing) AS is_syncing, NULL AS last_error
       FROM sync_state`
    );
  }
  return db.queryFirst<SyncStateRow>('SELECT * FROM sync_state WHERE region = ? LIMIT 1', [region]);
}

export async function upsertSyncStateRow(
  db: DbAdapter,
  state: SyncStateRow
): Promise<void> {
  await db.ensureInitialized();
  await db.execute(
    `INSERT INTO sync_state (
      region, last_sync_at, matches_count, participants_count, is_syncing, last_error
    ) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(region) DO UPDATE SET
      last_sync_at = COALESCE(excluded.last_sync_at, sync_state.last_sync_at),
      matches_count = excluded.matches_count,
      participants_count = excluded.participants_count,
      is_syncing = excluded.is_syncing,
      last_error = excluded.last_error`,
    [
      state.region,
      state.last_sync_at,
      state.matches_count,
      state.participants_count,
      state.is_syncing,
      state.last_error,
    ]
  );
}

export async function getCachedPlayerRow(
  db: DbAdapter,
  region: string,
  riotIdLower: string
): Promise<PlayerCacheRow | null> {
  await db.ensureInitialized();
  return db.queryFirst<PlayerCacheRow>(
    'SELECT * FROM players_cache WHERE region = ? AND riot_id_lower = ? LIMIT 1',
    [region, riotIdLower]
  );
}

export async function upsertCachedPlayerRow(
  db: DbAdapter,
  row: PlayerCacheRow
): Promise<void> {
  await db.ensureInitialized();
  await db.execute(
    `INSERT INTO players_cache (
      region, riot_id_lower, puuid, riot_id, tier, lp, profile_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(region, riot_id_lower) DO UPDATE SET
      puuid = COALESCE(excluded.puuid, players_cache.puuid),
      riot_id = excluded.riot_id,
      tier = excluded.tier,
      lp = excluded.lp,
      profile_json = excluded.profile_json,
      updated_at = excluded.updated_at`,
    [
      row.region,
      row.riot_id_lower,
      row.puuid,
      row.riot_id,
      row.tier,
      row.lp,
      row.profile_json,
      row.updated_at,
    ]
  );
}
