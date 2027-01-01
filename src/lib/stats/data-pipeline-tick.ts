/**
 * Per-cron-tick data upkeep, sized to stay inside the Workers Paid D1 allowance
 * (25B rows read, 50M rows written, 5 GB stored per month):
 *
 * - Crawl pacing: a daily match cap spread evenly over the day's ticks and split by server share
 *   (crawlBudgetsForTick). Each stored match costs ~18 written rows (migrations/0011) and ~16 more when
 *   retention deletes it.
 * - Rebuilds on a schedule instead of after every crawl: each server's default tier list about hourly,
 *   the other rank brackets every ~3 h (VN2, GLOBAL) or daily (the other servers), at most MAX_REBUILDS_PER_TICK a tick (runRebuildSchedule). Rebuilding all 10
 *   brackets of 3–4 servers every tick was ~1.7M written rows a day on its own.
 * - Retention: a match's raw Riot payload is cleared after RAW_KEEP_DAYS and the match itself deleted
 *   after RETENTION_DAYS (pruneOldMatches), keeping D1 well under its 5 GB allowance. Tier-list totals live on in comp_day_stats.
 */
import { getMatchBoards, getMetaClustersWrittenAt, GLOBAL_REGION, type DbAdapter, type DbStatement } from '../db/adapter';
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

/** Per-UTC-day crawl counter; its updated_at is also /api/health's crawl liveness mark (worker/health-check.ts) */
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
/**
 * Vietnam's rank brackets (Gold+, Master+…) rebuild once they are this old. 24 h (until 14/12/2026) left the rank picker
 * showing "Cập nhật 11 giờ trước" while matches kept coming in every 10 min (owner: "phải update sớm cho
 * user"). A rebuild reads ~1 M D1 rows in ~0.2 s of D1 time. Reads are NOT free at this pace (~560 rebuilds a
 * day): the day this went to 3 h, each rebuild also re-summed GLOBAL comp_day_details by a full-table scan
 * (2.5–3M rows) and D1 reads jumped to ~2B rows a day, past the 25B/month allowance. A query a rebuild runs
 * must walk an index, not scan a table (global-detail-pool.ts, detailTotalsQuery).
 */
const OTHER_REBUILD_EVERY_MS = 3 * 3_600_000;
/**
 * Only Vietnam's rank brackets keep the 3 h pace: it is 90% of page views (RUM, 25/12/2026). The other five servers'
 * brackets were about half of all rebuilds for almost no reader, so they rebuild daily (owner: "các phần ko quan trọng,
 * ít người vào thì ko cần làm quá tốt"). GLOBAL's rebuild every 12 h (owner's pick, 01/01/2027: they were 72 rebuilds a
 * day for 65 views of all GLOBAL lists together); thin servers borrow details from them for up to GLOBAL_POOL_MAX_AGE_MS
 * (48 h). Every server's default list still rebuilds about hourly.
 */
const GLOBAL_BRACKET_REBUILD_EVERY_MS = 12 * 3_600_000;
const QUIET_REGION_REBUILD_EVERY_MS = 24 * 3_600_000;
const bracketRebuildEveryMs = (region: StatsRegion) => {
  if (region === 'VN2') return OTHER_REBUILD_EVERY_MS;
  return region === GLOBAL_REGION ? GLOBAL_BRACKET_REBUILD_EVERY_MS : QUIET_REGION_REBUILD_EVERY_MS;
};
const DEFAULT_REBUILDS_PER_TICK = 2;
/**
 * Rebuilds per tick in all: the default lists go first, rank brackets take the slots left (2–4). The
 * defaults need ~1.3 a tick on average (7 lists / 55 min), so there is room for ~390 bracket rebuilds a day;
 * the schedule asks for ~135 (9 brackets every 3 h, 9 every 12 h, 45 daily). Was 2 defaults + 1 bracket.
 */
export const MAX_REBUILDS_PER_TICK = 4;
/**
 * No rank-bracket rebuild starts once the schedule has run this long: the extra slots must not push a slow
 * tick (heavy GLOBAL brackets, a D1 overload wait) into the Worker's limits and get it cut off. Default
 * lists are never held back by it.
 */
export const BRACKET_REBUILD_TIME_BUDGET_MS = 90_000;

/** A rebuild that failed waits this long before it is tried again, so it can't hold the queue */
const FAILED_REBUILD_RETRY_MS = 30 * 60_000;
/**
 * Wait after the 1st, 2nd, 3rd and 4th+ failure in a row (count kept in the state as `fails:<key>`).
 * A flat 30 minutes kept retrying GLOBAL|GRANDMASTER forever: its 17 s scan failed ~112 times a day on
 * an overloaded D1 (≈ 32 minutes of the single-threaded database a day) and never once succeeded.
 */
export const REBUILD_BACKOFF_MS = [FAILED_REBUILD_RETRY_MS, 2 * 3_600_000, 6 * 3_600_000, 24 * 3_600_000] as const;
/** A key whose rebuild has failed this long in a row (or that never rebuilt at all) is reported to the owner */
export const STUCK_REBUILD_MS = 24 * 3_600_000;
/**
 * A rebuild marked started (`start:<key>`) but not finished this long after is taken as cut off: the
 * Worker was stopped mid-rebuild (time or query limit), so nothing after it ran. It waits KILLED_RETRY_MS.
 */
const CUT_OFF_AFTER_MS = 20 * 60_000;
const KILLED_RETRY_MS = 6 * 3_600_000;
const CUT_OFF_MESSAGE = 'cut off mid-rebuild (Worker stopped: time or query limit)';
/** A default tier list older than this is reported to the owner (cron alert) */
export const STALE_DEFAULT_REBUILD_MS = 3 * 3_600_000;

/**
 * Pick this tick's rebuilds: up to two servers' default bracket (oldest first, once an hour), then rank
 * brackets older than their server's pace (bracketRebuildEveryMs), most overdue first, in the slots left (MAX_REBUILDS_PER_TICK in all, none started
 * after BRACKET_REBUILD_TIME_BUDGET_MS). Returns what was rebuilt, what failed (with the error) and which
 * default tier lists are stale.
 *
 * A failed key used to keep its old timestamp and so stay "oldest" forever: GLOBAL failed on every tick
 * from 04/12 (D1 "overloaded" on a full-scan query) and, being picked first each time, starved every other
 * server — the whole site's tier list froze for four days with no error anywhere. Failures are now stored
 * (`fail:<key>` → time, `err:<key>` → message), wait REBUILD_BACKOFF_MS (longer with every failure in a
 * row), and surface in the cron alert. A key that never rebuilt and keeps failing goes after every other
 * due key, and a key failing for over STUCK_REBUILD_MS (or that never rebuilt) is reported in `stale`.
 */
/** D1's "overloaded … within a 10 second window": passes once that window has gone by */
const D1_OVERLOAD_RE = /overloaded|too many resources/i;
const OVERLOAD_WAIT_MS = 11_000;
const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Runs `fn`; on a D1 overload error waits out the 10 s window and tries once more */
async function withOverloadRetry<T>(fn: () => Promise<T>, sleep: (ms: number) => Promise<void>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (!D1_OVERLOAD_RE.test(err instanceof Error ? err.message : String(err))) throw err;
    await sleep(OVERLOAD_WAIT_MS);
    return fn();
  }
}

export async function runRebuildSchedule(
  db: DbAdapter,
  regions: readonly StatsRegion[],
  nowMs: number,
  rebuild: (region: StatsRegion, bracket: RankBracket) => Promise<unknown>,
  opts: {
    sleep?: (ms: number) => Promise<void>;
    bracketBudgetMs?: number;
    /** When the stored tier list was last written (ms, 0 if unknown): default reads meta_clusters_by_rank */
    writtenAt?: (region: StatsRegion, bracket: RankBracket) => Promise<number>;
  } = {}
): Promise<{
  done: string[];
  failed: string[];
  /** Default tier lists older than STALE_DEFAULT_REBUILD_MS, plus every key stuck failing (see STUCK_REBUILD_MS) */
  stale: string[];
}> {
  const sleep = opts.sleep ?? realSleep;
  // Read with errors surfaced: readApiSnapshot turns a failed read into "no state", and writing that back
  // erased every server's rebuild time (08/12: an overloaded read left 8 of ~70 keys, stale alerts went quiet)
  let raw: Record<string, number | string>;
  try {
    const row = await withOverloadRetry(
      () => db.queryFirst<{ body_json: string }>('SELECT body_json FROM api_snapshots WHERE key = ? LIMIT 1', [REBUILD_STATE_KEY]),
      sleep
    );
    raw = row ? (JSON.parse(row.body_json) as Record<string, number | string>) : {};
  } catch (err) {
    const msg = (err instanceof Error ? err.message : String(err)).slice(0, 160);
    return { done: [], failed: [`rebuild-state: not read (${msg}), tick skipped`], stale: [] };
  }
  const state: Record<string, number | string> = { ...raw };
  const num = (k: string) => (typeof state[k] === 'number' ? (state[k] as number) : 0);
  const age = (key: string) => nowMs - num(key);
  const done: string[] = [];
  const failed: string[] = [];
  // A failure in a row: older states only have `fail:` (one failure counted), never `fails:` / `since:`
  const failsInARow = (key: string) => num(`fails:${key}`) || (num(`fail:${key}`) > 0 ? 1 : 0);
  const failing = (key: string) => failsInARow(key) > 0;
  const recordFailure = (key: string, at: number, message: string, minWaitMs = 0) => {
    const n = failsInARow(key) + 1;
    if (!num(`since:${key}`)) state[`since:${key}`] = num(`fail:${key}`) || at;
    state[`fails:${key}`] = n;
    state[`fail:${key}`] = at;
    state[`retry:${key}`] = Math.max(minWaitMs, REBUILD_BACKOFF_MS[Math.min(n, REBUILD_BACKOFF_MS.length) - 1]);
    state[`err:${key}`] = message.slice(0, 200);
  };

  // The state can say "started, never finished" for a rebuild that did finish: Cloudflare ran the 00:10 tick
  // twice on 15/12/2026, both runs saved their own copy of this state, and the copy left `start:KR|ALL`
  // behind although KR's tier list was written at 00:13 — reported as cut off, held back 6 h. The stored
  // tier list's own write time settles it (one primary-key read, only for such keys).
  const writtenAt = opts.writtenAt ?? ((region: StatsRegion, bracket: RankBracket) => getMetaClustersWrittenAt(db, region, bracket));
  const writtenSince = async (key: string, since: number) => {
    const [region, bracket] = key.split('|') as [StatsRegion, RankBracket];
    const at = await writtenAt(region, bracket).catch(() => 0);
    return at >= since;
  };
  const markBuilt = (key: string, at: number) => {
    state[key] = Math.max(num(key), at);
    for (const f of ['fail', 'err', 'retry', 'fails', 'since']) delete state[`${f}:${key}`];
  };
  let changed = false;
  // Rebuilds a previous tick started and never finished were cut off with the Worker: record them as
  // failed (with a long wait) instead of starting them again first thing and losing the tick the same way
  for (const k of Object.keys(state)) {
    if (!k.startsWith('start:')) continue;
    const key = k.slice('start:'.length);
    const started = num(k);
    if (num(key) >= started) {
      delete state[k];
      changed = true;
    } else if (nowMs - started >= CUT_OFF_AFTER_MS) {
      delete state[k];
      changed = true;
      if (await writtenSince(key, started)) {
        markBuilt(key, started);
        continue;
      }
      recordFailure(key, started, CUT_OFF_MESSAGE, KILLED_RETRY_MS);
      failed.push(`${key}: ${state[`err:${key}`]}`);
    }
  }
  // A key already marked cut off whose tier list was written after all (the state before this check existed)
  for (const k of Object.keys(state)) {
    if (!k.startsWith('err:') || state[k] !== CUT_OFF_MESSAGE) continue;
    const key = k.slice('err:'.length);
    const at = num(`fail:${key}`);
    if (at > 0 && (await writtenSince(key, at))) {
      markBuilt(key, at);
      changed = true;
    }
  }
  const retryAfter = (key: string) => (typeof state[`retry:${key}`] === 'number' ? (state[`retry:${key}`] as number) : FAILED_REBUILD_RETRY_MS);
  const coolingDown = (key: string) => nowMs - num(`fail:${key}`) < retryAfter(key);
  // Started by a tick that may still be running (ticks overlap when a crawl is slow): not started twice,
  // and its start time is kept so a real cut-off is still seen
  const inFlight = (key: string) => typeof state[`start:${key}`] === 'number';
  // Saved after every step: the Worker can be stopped at any point, and an end-of-tick write was then lost
  // with all the tick's rebuilds (08/12: the state froze 10 hours, only VN2 and GLOBAL kept rebuilding)
  // writeApiSnapshot swallows errors (an overloaded write was silently lost every tick from 21:45 on 07/12):
  // this one retries once and says when it still failed, so the tick stops instead of rebuilding blind
  const save = async (): Promise<boolean> => {
    try {
      await withOverloadRetry(
        () =>
          db.execute(
            `INSERT INTO api_snapshots (key, body_json, updated_at) VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET body_json = excluded.body_json, updated_at = excluded.updated_at`,
            [REBUILD_STATE_KEY, JSON.stringify(state), Date.now()]
          ),
        sleep
      );
      return true;
    } catch (err) {
      failed.push(`rebuild-state: not saved (${(err instanceof Error ? err.message : String(err)).slice(0, 160)}), tick stopped`);
      return false;
    }
  };
  if (changed && !(await save())) return { done, failed, stale: [] };

  // Oldest first, except a key that has never been built and keeps failing: its age is "since 1970", so it
  // headed every tick and held a slot the others needed. It now only takes a slot no other key wants.
  const stuckUnbuilt = (k: string) => num(k) === 0 && failing(k);
  const byTurn = (a: string, b: string) => Number(stuckUnbuilt(a)) - Number(stuckUnbuilt(b)) || age(b) - age(a);
  const defaults = regions
    .map((r) => `${r}|${DEFAULT_RANK_BRACKET}`)
    .filter((k) => age(k) >= DEFAULT_REBUILD_EVERY_MS && !coolingDown(k) && !inFlight(k))
    .sort(byTurn)
    .slice(0, DEFAULT_REBUILDS_PER_TICK);
  // Age against the server's own pace, not plain age: a day-old quiet bracket must not push a 4 h old VN2 one back
  const overdue = (key: string) => age(key) / bracketRebuildEveryMs(key.split('|')[0] as StatsRegion);
  const other = regions
    .flatMap((r) => RANK_BRACKETS.filter((b) => b !== DEFAULT_RANK_BRACKET).map((b) => `${r}|${b}`))
    .filter((k) => overdue(k) >= 1 && !coolingDown(k) && !inFlight(k))
    .sort((a, b) => Number(stuckUnbuilt(a)) - Number(stuckUnbuilt(b)) || overdue(b) - overdue(a))
    .slice(0, MAX_REBUILDS_PER_TICK - defaults.length);

  const scheduleStart = Date.now();
  for (const key of [...defaults, ...other]) {
    const [region, bracket] = key.split('|') as [StatsRegion, RankBracket];
    if (bracket !== DEFAULT_RANK_BRACKET && Date.now() - scheduleStart > (opts.bracketBudgetMs ?? BRACKET_REBUILD_TIME_BUDGET_MS)) break;
    state[`start:${key}`] = nowMs;
    if (!(await save())) break;
    try {
      // The overload retry re-runs the whole rebuild: only for a key that has not been failing already
      await (failing(key) ? rebuild(region, bracket) : withOverloadRetry(() => rebuild(region, bracket), sleep));
      state[key] = nowMs;
      for (const f of ['fail', 'err', 'retry', 'fails', 'since']) delete state[`${f}:${key}`];
      done.push(key);
    } catch (err) {
      recordFailure(key, nowMs, err instanceof Error ? err.message : String(err));
      failed.push(`${key}: ${state[`err:${key}`]}`);
    }
    delete state[`start:${key}`];
    if (!(await save())) break;
  }

  const errOf = (k: string) => (typeof state[`err:${k}`] === 'string' ? ` — ${state[`err:${k}`]}` : '');
  const staleDefaults = regions
    .map((r) => `${r}|${DEFAULT_RANK_BRACKET}`)
    .filter((k) => num(k) > 0 && !done.includes(k) && age(k) >= STALE_DEFAULT_REBUILD_MS);
  const stale = staleDefaults.map((k) => `${k} tier list ${Math.round(age(k) / 3_600_000)}h old${errOf(k)}`);
  // Any (server, rank) failing for a day, or failing with no success on record (GLOBAL|GRANDMASTER
  // 03–10/12: stale 6.8 days, no alert because only the default lists with a success were checked)
  for (const k of regions.flatMap((r) => RANK_BRACKETS.map((b) => `${r}|${b}`))) {
    if (done.includes(k) || !failing(k) || staleDefaults.includes(k)) continue;
    const since = num(`since:${k}`) || num(`fail:${k}`);
    const never = num(k) === 0;
    if (!never && nowMs - since < STUCK_REBUILD_MS) continue;
    const hours = Math.max(0, Math.round((nowMs - since) / 3_600_000));
    const next = Math.max(0, Math.round((num(`fail:${k}`) + retryAfter(k) - nowMs) / 3_600_000));
    stale.push(
      `${k} ${never ? 'never rebuilt' : 'rebuild stuck'}: failing ${hours}h, ${failsInARow(k)} tries in a row, next try in ~${next}h${errOf(k)}`
    );
  }
  return { done, failed, stale };
}

/**
 * When each rank bracket of `region` last rebuilt (ISO), from the scheduler's state: the rank picker marks
 * brackets whose numbers stopped moving (audit 10/12/2026 P1-6). A bracket with no success on record that
 * keeps failing reports when its failures began (`since:`, else `fail:`): whatever it serves was built
 * before that, so it is the latest possible build time. GLOBAL|GRANDMASTER 03–10/12 had only failures
 * on record and served 03/12 numbers with no mark in the picker. Brackets with neither are left out.
 */
export async function readBracketBuiltAt(db: DbAdapter, region: StatsRegion): Promise<Partial<Record<RankBracket, string>>> {
  const snap = await readApiSnapshot<Record<string, unknown>>(db, REBUILD_STATE_KEY);
  return bracketBuiltAtFromState(snap?.body ?? {}, region);
}

export function bracketBuiltAtFromState(state: Record<string, unknown>, region: StatsRegion): Partial<Record<RankBracket, string>> {
  const out: Partial<Record<RankBracket, string>> = {};
  const num = (k: string) => (typeof state[k] === 'number' && (state[k] as number) > 0 ? (state[k] as number) : 0);
  for (const b of RANK_BRACKETS) {
    const key = `${region}|${b}`;
    const at = num(key) || num(`since:${key}`) || num(`fail:${key}`);
    if (at > 0) out[b] = new Date(at).toISOString();
  }
  return out;
}

/** Raw Riot payloads (stored player profiles read them; older games cost a Riot dev-key request) */
export const RAW_KEEP_DAYS = 3;
/**
 * Detailed boards kept this long (storage: ~22 KB a match; season totals live on in comp_day_stats).
 * 7 → 3 → 5 (09/12): the ALL tier list only reads the 2,000 latest matches a server, but the detail
 * blocks of the top brackets (Master 3.6k / GM 642 / Challenger 15 matches GLOBAL over 7 days) and
 * player pages + the player sitemap read every stored match, so 3 days cut them by ~55%. D1's file
 * never shrinks, so a shorter window saved no storage money.
 */
export const RETENTION_DAYS = 5;
/**
 * 1,000 a tick ≈ 144k a day against ~28k matches crossing the 3-day line. 300 (≈ 43k) left an 8k backlog
 * shrinking ~300 an hour on 08/12. Writes only happen for rows that still hold a payload.
 */
const RAW_CLEAR_PER_TICK = 1000;
/** ≤ 90 per batch so one IN list covers it (D1: 100 bound parameters per statement) */
const DELETE_BATCH = 90;
/**
 * Batches per tick: 4 × 90 × 144 ticks ≈ 52k matches a day. 2 (≈ 26k) was level with the crawl
 * (~28k a day on 07-08/12), so any skipped tick would have left the store growing.
 */
const DELETE_BATCHES_PER_TICK = 4;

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

const CRON_TICK_CLAIM_KEY = 'cron-tick';

/**
 * True for the first run of a cron tick, false for a second one. Cloudflare delivers a cron at least once:
 * on 15/12/2026 it ran the 00:10 tick twice at the same second. Both runs crawled, folded and rebuilt
 * the same lists, and both saved their own copy of the rebuild state, so one copy erased the other's
 * work (a finished rebuild was then reported as cut off). One conditional upsert decides atomically: it
 * changes the row only when the stored slot is older. If the claim itself fails, the tick runs anyway.
 */
export async function claimCronTick(db: DbAdapter, tickSlot: number, nowMs = Date.now()): Promise<boolean> {
  try {
    const { changes } = await db.execute(
      `INSERT INTO api_snapshots (key, body_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET body_json = excluded.body_json, updated_at = excluded.updated_at
       WHERE CAST(api_snapshots.body_json AS INTEGER) < CAST(excluded.body_json AS INTEGER)`,
      [CRON_TICK_CLAIM_KEY, String(tickSlot), nowMs]
    );
    return changes > 0;
  } catch {
    return true;
  }
}
