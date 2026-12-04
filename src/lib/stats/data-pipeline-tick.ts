/**
 * Per-cron-tick data upkeep, sized to stay inside the Workers Paid D1 allowance
 * (25B rows read, 50M rows written, 5 GB stored per month):
 *
 * - Crawl pacing: a daily match cap spread evenly over the day's ticks and split by server share
 *   (crawlBudgetsForTick). Each stored match costs ~18 written rows (migrations/0011) and ~16 more when
 *   retention deletes it.
 * - Rebuilds on a schedule instead of after every crawl: each server's default tier list about hourly,
 *   the other rank brackets daily, one pair per tick (runRebuildSchedule). Rebuilding all 10
 *   brackets of 3–4 servers every tick was ~1.7M written rows a day on its own.
 * - Retention: a match's raw Riot payload is cleared after RAW_KEEP_DAYS and the match itself deleted
 *   after RETENTION_DAYS (pruneOldMatches), keeping D1 under 5 GB. Tier-list totals live on in comp_day_stats.
 */
import { getMatchBoards, type DbAdapter, type DbStatement } from '../db/adapter';
import { readApiSnapshot, writeApiSnapshot } from '../db/api-snapshots';
import { DEFAULT_RANK_BRACKET, RANK_BRACKETS, type RankBracket } from '../rank-brackets';
import type { RegionCode, StatsRegion } from '../../types/tft';

const DAY_MS = 86_400_000;

/** Server shares of the daily match cap (Vietnam first; the rest by audience / ladder size) */
export const REGION_SHARE: Record<RegionCode, number> = {
  VN2: 0.3,
  KR: 0.15,
  NA1: 0.17,
  EUW1: 0.16,
  JP1: 0.12,
  OC1: 0.1,
};
/** Riot requests per stored match (match-id lookups + ladder paging on top of the match fetch) */
const REQUESTS_PER_MATCH = 1.4;
/** Never more than this per server per tick: one dev-key 2-minute window, minus room for live lookups */
const MAX_REQUESTS_PER_REGION_TICK = 70;

const crawlDayKey = (nowMs: number) => `crawl-day:${new Date(nowMs).toISOString().slice(0, 10)}`;

/** Riot request budget per server for this tick, from what is left of today's match cap */
export async function crawlBudgetsForTick(
  db: DbAdapter,
  nowMs: number,
  dailyCap: number,
  tickMs: number
): Promise<{ budgets: [RegionCode, number][]; today: number }> {
  const today = (await readApiSnapshot<{ matches: number }>(db, crawlDayKey(nowMs)))?.body.matches ?? 0;
  const dayEnd = (Math.floor(nowMs / DAY_MS) + 1) * DAY_MS;
  const ticksLeft = Math.max(1, Math.ceil((dayEnd - nowMs) / tickMs));
  const perTick = Math.max(0, dailyCap - today) / ticksLeft;
  const budgets: [RegionCode, number][] = [];
  for (const [region, share] of Object.entries(REGION_SHARE) as [RegionCode, number][]) {
    const requests = Math.min(MAX_REQUESTS_PER_REGION_TICK, Math.round(perTick * share * REQUESTS_PER_MATCH));
    if (requests >= 6) budgets.push([region, requests]);
  }
  return { budgets, today };
}

export async function recordCrawledMatches(db: DbAdapter, nowMs: number, added: number, before: number): Promise<void> {
  if (added <= 0) return;
  await writeApiSnapshot(db, crawlDayKey(nowMs), { matches: before + added });
}

const REBUILD_STATE_KEY = 'rebuild-state';
const DEFAULT_REBUILD_EVERY_MS = 55 * 60_000;
const OTHER_REBUILD_EVERY_MS = 24 * 3_600_000;
const DEFAULT_REBUILDS_PER_TICK = 2;

/**
 * Pick this tick's rebuilds: up to two servers' default bracket (oldest first, once an hour) and one
 * other (server, bracket) pair older than a day. Returns what was rebuilt.
 */
export async function runRebuildSchedule(
  db: DbAdapter,
  regions: readonly StatsRegion[],
  nowMs: number,
  rebuild: (region: StatsRegion, bracket: RankBracket) => Promise<unknown>
): Promise<string[]> {
  const state = (await readApiSnapshot<Record<string, number>>(db, REBUILD_STATE_KEY))?.body ?? {};
  const age = (key: string) => nowMs - (state[key] ?? 0);
  const done: string[] = [];

  const defaults = regions
    .map((r) => `${r}|${DEFAULT_RANK_BRACKET}`)
    .filter((k) => age(k) >= DEFAULT_REBUILD_EVERY_MS)
    .sort((a, b) => age(b) - age(a))
    .slice(0, DEFAULT_REBUILDS_PER_TICK);
  const other = regions
    .flatMap((r) => RANK_BRACKETS.filter((b) => b !== DEFAULT_RANK_BRACKET).map((b) => `${r}|${b}`))
    .filter((k) => age(k) >= OTHER_REBUILD_EVERY_MS)
    .sort((a, b) => age(b) - age(a))
    .slice(0, 1);

  for (const key of [...defaults, ...other]) {
    const [region, bracket] = key.split('|') as [StatsRegion, RankBracket];
    try {
      await rebuild(region, bracket);
      state[key] = nowMs;
      done.push(key);
    } catch {
      // try again next tick
    }
  }
  if (done.length > 0) await writeApiSnapshot(db, REBUILD_STATE_KEY, state);
  return done;
}

export const RAW_KEEP_DAYS = 3;
/** Detailed boards kept this long (storage: ~22 KB a match; season totals live on in comp_day_stats) */
export const RETENTION_DAYS = 7;
const RAW_CLEAR_PER_TICK = 300;
/** ≤ 90 per batch so one IN list covers it (D1: 100 bound parameters per statement) */
const DELETE_BATCH = 90;
/** Batches per tick: 2 × 90 × 144 ticks ≈ 26k matches a day, ahead of the daily crawl cap */
const DELETE_BATCHES_PER_TICK = 2;

/**
 * Clear old raw payloads (profiles then ask Riot for those games) and delete matches past retention,
 * oldest first by ingest time (indexed). Bounded per tick so deletions stay inside the write budget.
 */
export async function pruneOldMatches(db: DbAdapter, nowMs: number): Promise<{ rawCleared: number; deleted: number }> {
  const raw = await db.execute(
    `UPDATE matches SET raw_json = '' WHERE match_id IN (
       SELECT match_id FROM matches WHERE ingested_at < ? AND raw_json <> '' ORDER BY ingested_at LIMIT ?)`,
    [nowMs - RAW_KEEP_DAYS * DAY_MS, RAW_CLEAR_PER_TICK]
  );
  let deleted = 0;
  for (let round = 0; round < DELETE_BATCHES_PER_TICK; round++) {
    const old = await db.queryAll<{ match_id: string }>(
      'SELECT match_id FROM matches WHERE ingested_at < ? ORDER BY ingested_at LIMIT ?',
      [nowMs - RETENTION_DAYS * DAY_MS, DELETE_BATCH]
    );
    if (old.length > 0) {
      const ids = old.map((r) => r.match_id);
      // player_games is keyed by (region, riot id, time, match): delete each named board by its exact key
      const boards = await getMatchBoards(db, ids);
      const times = new Map(
        (
          await db.queryAll<{ match_id: string; game_datetime: number | null }>(
            `SELECT match_id, game_datetime FROM matches WHERE match_id IN (${ids.slice(0, 90).map(() => '?').join(',')})`,
            ids.slice(0, 90)
          )
        ).map((r) => [r.match_id, r.game_datetime ?? 0])
      );
      const statements: DbStatement[] = [];
      for (const b of boards) {
        if (!b.riot_id) continue;
        statements.push({
          sql: 'DELETE FROM player_games WHERE region = ? AND riot_id_lower = ? AND game_datetime = ? AND match_id = ?',
          params: [b.region, b.riot_id.toLowerCase(), times.get(b.match_id) ?? 0, b.match_id],
        });
      }
      for (let i = 0; i < ids.length; i += 90) {
        const part = ids.slice(i, i + 90);
        const ph = part.map(() => '?').join(',');
        statements.push(
          { sql: `DELETE FROM match_boards WHERE match_id IN (${ph})`, params: part },
          // Rows written before compact storage (migrations/0011)
          { sql: `DELETE FROM participants WHERE match_id IN (${ph})`, params: part },
          { sql: `DELETE FROM match_rank WHERE match_id IN (${ph})`, params: part },
          { sql: `DELETE FROM matches WHERE match_id IN (${ph})`, params: part }
        );
      }
      await db.batch(statements);
    }
    deleted += old.length;
    if (old.length < DELETE_BATCH) break;
  }
  return { rawCleared: raw.changes, deleted };
}
