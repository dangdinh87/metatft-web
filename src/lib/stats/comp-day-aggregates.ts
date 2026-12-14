/**
 * Recency-weighted comp totals over EVERY stored match of the live set.
 *
 * The tier list used to read the newest ~12,000 boards on each rebuild, so a server never counted more
 * than ~1,500 matches. Instead, each cron tick folds newly ingested matches into per-day totals
 * (comp_day_stats: games + placement histogram per region / day / patch / rank level / comp). The tier
 * list then sums those rows with a weight that halves every HALF_LIFE_DAYS (and again for each patch
 * behind the newest), so recent games count most while older ones still add sample.
 *
 * Cost: a fold reads only the new matches' boards and writes one row per touched (day, comp) bucket; a
 * read is a few thousand small rows. Matches are never counted twice: the comp_day_folded ledger rows are
 * written in the same transaction as the totals they stand for (see foldNewMatchesIntoDayStats).
 */
import { getMatchBoards, MAX_ATOMIC_BATCH, RANKED_TFT_QUEUE_ID, type DbAdapter, type DbStatement } from '../db/adapter';
import { readApiSnapshotStrict } from '../db/api-snapshots';
import { regionKeyFilter } from './region-key-filter';

const DAY_MS = 86_400_000;
/**
 * A game's weight halves every this many days: today 1, yesterday ½, the day before ¼, three days ago ⅛.
 * 12/12/2026, Định: "càng gần điểm càng cao" then "ưu tiên data 3 ngày gần nhất" — 21 days / 3 → 7 / 1.5 →
 * 3 days / 1. On the stored days of 01–11/12 the 3-day window still held ~736k boards (smallest listed
 * comp ~770) and changed two base tiers against 7 / 1.5 (Beach Pop Ashe A → S, Heartsteel Ahri B → C).
 */
export const HALF_LIFE_DAYS = 1;
/** ...and halves again for each patch it is behind the newest one seen */
const PATCH_DECAY = 0.5;
/**
 * ...and counts a quarter for each balance mid-patch (B/C patch) it was played before. Riot's set-19 match
 * payload has no version ("TFT Unreal Version ?.?.?.?", patch always "19.1"), so PATCH_DECAY never sees a
 * mid-patch: the days come from the Riot notes the news cron already reads (midpatchBalanceDays).
 */
export const BALANCE_DECAY = 0.25;
/** Only games of the last this many days count (a day's row by its midpoint). The headline tier-list numbers cover this many days. */
export const MAX_AGE_DAYS = 3;
/** Matches folded per call (boards read ≈ 8×) */
const FOLD_BATCH = 800;
/** D1 allows 100 bound parameters per statement */
const IN_CHUNK = 90;
const WATERMARK_KEY = 'agg:comp-day:watermark';

export interface WeightedCompStats {
  /** Raw boards in the read window (unweighted) */
  games: number;
  /** Σ weight — the sample size the tier shrinkage trusts */
  effGames: number;
  avgPlace: number;
  top4Rate: number;
  winRate: number;
  pickRate: number;
  /** % per placement 1..8 (weighted) */
  placeHist: number[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

function chunks<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/**
 * Fold matches ingested since the watermark into comp_day_stats, oldest first. The work is written in
 * groups of at most MAX_ATOMIC_BATCH statements, each group = its matches' totals + their ledger rows +
 * the watermark moved past them, sent as ONE db.batch (one D1 transaction): a failure leaves either all
 * of a group or none of it, so no match is ever counted twice. (The fold used to send ~600 statements in
 * one call, which the D1 adapter splits into 80-statement transactions: a failure half way committed
 * totals without their ledger rows, and the next fold counted those matches again.)
 *
 * The watermark is read strictly (a failed read stops the fold instead of restarting it from 0) and only
 * ever moves forward, also against an overlapping tick that read it earlier. Returns how many matches
 * were folded.
 */
export async function foldNewMatchesIntoDayStats(db: DbAdapter, limit = FOLD_BATCH): Promise<number> {
  await db.ensureInitialized();
  const prev = (await readApiSnapshotStrict<{ at: number; caughtUp?: boolean }>(db, WATERMARK_KEY))?.body;
  const wm = Number(prev?.at) || 0;
  const matches = await db.queryAll<{
    match_id: string;
    region: string;
    game_datetime: number | null;
    patch: string | null;
    queue_id: number | null;
    tft_set_number: number | null;
    ingested_at: number;
  }>(
    `SELECT match_id, region, game_datetime, patch, queue_id, tft_set_number, ingested_at
     FROM matches WHERE ingested_at >= ? ORDER BY ingested_at LIMIT ?`,
    [wm, limit]
  );
  if (matches.length === 0) return 0;
  // Once a fold sees fewer than a full batch, every stored match has been counted: counts can trust it
  const caughtUp = Boolean(prev?.caughtUp) || matches.length < limit;

  const ids = matches.map((m) => m.match_id);
  const already = new Set<string>();
  for (const part of chunks(ids, IN_CHUNK)) {
    const rows = await db.queryAll<{ match_id: string }>(
      `SELECT match_id FROM comp_day_folded WHERE match_id IN (${part.map(() => '?').join(',')})`,
      part
    );
    for (const r of rows) already.add(r.match_id);
  }
  const counted = matches.filter(
    (m) => !already.has(m.match_id) && m.queue_id === RANKED_TFT_QUEUE_ID && (m.tft_set_number ?? 0) > 0 && m.game_datetime
  );
  const byId = new Map(counted.map((m) => [m.match_id, m]));

  const rank = new Map<string, number>();
  for (const part of chunks([...byId.keys()], IN_CHUNK)) {
    const rk = await db.queryAll<{ match_id: string; rank_level: number }>(
      `SELECT match_id, rank_level FROM match_rank WHERE match_id IN (${part.map(() => '?').join(',')})`,
      part
    );
    for (const r of rk) rank.set(r.match_id, Number(r.rank_level) || 0);
  }
  const boardsOf = new Map<string, Awaited<ReturnType<typeof getMatchBoards>>>();
  for (const b of await getMatchBoards(db, [...byId.keys()])) {
    const list = boardsOf.get(b.match_id) ?? [];
    list.push(b);
    boardsOf.set(b.match_id, list);
  }

  type Bucket = { key: [string, number, number, string, number, string]; hist: number[] };
  let group: { buckets: Map<string, Bucket>; ledger: string[]; lastAt: number } = { buckets: new Map(), ledger: [], lastAt: wm };
  // Totals + ledger chunks + the watermark
  const statementsOf = (g: typeof group) => g.buckets.size + Math.ceil(g.ledger.length / IN_CHUNK) + 1;
  const flush = async (final: boolean) => {
    const statements: DbStatement[] = [];
    for (const { key, hist } of group.buckets.values()) {
      statements.push({
        sql: `INSERT INTO comp_day_stats (region, set_number, day, patch, rank_level, cluster_id, games, p1, p2, p3, p4, p5, p6, p7, p8)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(region, set_number, day, patch, rank_level, cluster_id) DO UPDATE SET
                games = games + excluded.games,
                p1 = p1 + excluded.p1, p2 = p2 + excluded.p2, p3 = p3 + excluded.p3, p4 = p4 + excluded.p4,
                p5 = p5 + excluded.p5, p6 = p6 + excluded.p6, p7 = p7 + excluded.p7, p8 = p8 + excluded.p8`,
        params: [...key, hist.reduce((s, n) => s + n, 0), ...hist],
      });
    }
    for (const part of chunks(group.ledger, IN_CHUNK)) {
      statements.push({
        sql: `INSERT OR IGNORE INTO comp_day_folded (match_id) VALUES ${part.map(() => '(?)').join(',')}`,
        params: part,
      });
    }
    // Never backwards: neither below what this fold read, nor below what a later tick already wrote
    const at = Math.max(wm, group.lastAt);
    statements.push({
      sql: `INSERT INTO api_snapshots (key, body_json, updated_at) VALUES (?, ?, ?)
            ON CONFLICT(key) DO UPDATE SET body_json = excluded.body_json, updated_at = excluded.updated_at
            WHERE COALESCE(CASE WHEN json_valid(api_snapshots.body_json) THEN json_extract(api_snapshots.body_json, '$.at') END, 0)
                  <= json_extract(excluded.body_json, '$.at')`,
      params: [WATERMARK_KEY, JSON.stringify({ at, caughtUp: final ? caughtUp : Boolean(prev?.caughtUp) }), Date.now()],
    });
    await db.batch(statements);
    group = { buckets: new Map(), ledger: [], lastAt: at };
  };

  let folded = 0;
  for (const m of matches) {
    // region|set|day|patch|rank|cluster → games + histogram, for this match alone
    const mine = new Map<string, Bucket>();
    const fresh = !already.has(m.match_id);
    if (fresh && byId.has(m.match_id)) {
      for (const b of boardsOf.get(m.match_id) ?? []) {
        const place = Math.max(1, Math.min(8, Math.round(Number(b.placement) || 8)));
        const key: Bucket['key'] = [
          m.region,
          Number(m.tft_set_number),
          Math.floor(Number(m.game_datetime) / DAY_MS),
          m.patch || '',
          rank.get(m.match_id) ?? 0,
          b.cluster_id || 'live-flex',
        ];
        const k = key.join('|');
        const cur = mine.get(k) ?? { key, hist: [0, 0, 0, 0, 0, 0, 0, 0] };
        cur.hist[place - 1] += 1;
        mine.set(k, cur);
      }
    }
    const newBuckets = [...mine.keys()].filter((k) => !group.buckets.has(k)).length;
    const ledgerAfter = group.ledger.length + (fresh ? 1 : 0);
    const after = group.buckets.size + newBuckets + Math.ceil(ledgerAfter / IN_CHUNK) + 1;
    if (after > MAX_ATOMIC_BATCH && statementsOf(group) > 1) await flush(false);
    for (const [k, b] of mine) {
      const cur = group.buckets.get(k);
      if (!cur) group.buckets.set(k, b);
      else for (let i = 0; i < 8; i++) cur.hist[i] += b.hist[i];
    }
    if (fresh) {
      group.ledger.push(m.match_id);
      folded += 1;
    }
    group.lastAt = Math.max(group.lastAt, Number(m.ingested_at) || 0);
  }
  await flush(true);
  return folded;
}

/** Days read + the weight's half-life */
export interface ReadWindow {
  maxAgeDays: number;
  halfLifeDays: number;
}
export const DEFAULT_WINDOW: ReadWindow = { maxAgeDays: MAX_AGE_DAYS, halfLifeDays: HALF_LIFE_DAYS };
/**
 * A server / rank with fewer matches than this in the default window reads THIN_WINDOW instead (owner 13/12/2026:
 * "số liệu website quá nhỏ"): a dead Riot key or a small server must not leave the tier list on a few hundred games.
 */
export const THIN_WINDOW_MATCHES = 3000;
export const THIN_WINDOW: ReadWindow = { maxAgeDays: 7, halfLifeDays: 2 };

/** The default 3-day window, or THIN_WINDOW when it holds fewer than THIN_WINDOW_MATCHES matches */
export async function chooseReadWindow(
  db: DbAdapter,
  region: string,
  setNumber: number,
  minRankLevel: number | readonly number[],
  nowMs = Date.now()
): Promise<ReadWindow> {
  const today = Math.floor(nowMs / DAY_MS);
  const rank = rankLevelFilter(minRankLevel);
  const regionKey = regionKeyFilter(region);
  const params: (string | number)[] = [...regionKey.params, setNumber, today - DEFAULT_WINDOW.maxAgeDays, ...rank.params];
  const where = `${regionKey.sql} AND set_number = ? AND day >= ? AND ${rank.sql}`;
  const row = await db.queryFirst<{ boards: number | null }>(`SELECT SUM(games) AS boards FROM comp_day_stats WHERE ${where}`, params);
  const matches = (Number(row?.boards) || 0) / 8;
  return matches >= THIN_WINDOW_MATCHES ? DEFAULT_WINDOW : THIN_WINDOW;
}

/** `rank_level >= ?` for a minimum level, `rank_level IN (…)` for an exact set of levels */
function rankLevelFilter(rank: number | readonly number[]): { sql: string; params: number[] } {
  if (typeof rank === 'number') return { sql: 'rank_level >= ?', params: [rank] };
  const levels = rank.length > 0 ? [...rank] : [0];
  return { sql: `rank_level IN (${levels.map(() => '?').join(',')})`, params: levels };
}

/** Compare "19.1" < "19.2" < "19.10" */
function patchOrder(p: string): number {
  const [a, b] = p.split('.').map((x) => Number(x) || 0);
  return a * 1000 + b;
}

/**
 * Recency-weighted totals per comp for a server (GLOBAL = all servers) and a minimum rank level, or an exact set
 * of rank levels (a free rank pick, src/lib/rank-set.ts).
 * Empty map when nothing has been folded yet (callers keep their sampled numbers). A failed read throws:
 * it used to come back as "nothing folded", and the rebuild then published the 2,000-match sample as the
 * headline numbers without a word (and kept them up to a day in the other rank brackets).
 *
 * `groupOf` maps a stored cluster id to the comp it is shown as (a discovered comp folds sibling clusters):
 * their weighted totals are summed before any rate is divided out. Unmapped clusters stay on their own.
 */
export async function readWeightedCompStats(
  db: DbAdapter,
  region: string,
  setNumber: number,
  minRankLevel: number | readonly number[],
  nowMs = Date.now(),
  groupOf?: (clusterId: string) => string | undefined,
  /** UTC day numbers (ms / DAY_MS) of the balance mid-patches; a row's games count BALANCE_DECAY per later one */
  balanceDays: readonly number[] = [],
  /** Read window + half-life (chooseReadWindow: longer for a thin server) */
  window: ReadWindow = DEFAULT_WINDOW
): Promise<Map<string, WeightedCompStats>> {
  const today = Math.floor(nowMs / DAY_MS);
  const rank = rankLevelFilter(minRankLevel);
  const regionKey = regionKeyFilter(region);
  const params: (string | number)[] = [...regionKey.params, setNumber, today - window.maxAgeDays, ...rank.params];
  const where = `${regionKey.sql} AND set_number = ? AND day >= ? AND ${rank.sql}`;
  const rows = await db.queryAll<{
    day: number;
    patch: string;
    cluster_id: string;
    games: number;
    p1: number; p2: number; p3: number; p4: number; p5: number; p6: number; p7: number; p8: number;
  }>(
    `SELECT day, patch, cluster_id, SUM(games) games, SUM(p1) p1, SUM(p2) p2, SUM(p3) p3, SUM(p4) p4,
            SUM(p5) p5, SUM(p6) p6, SUM(p7) p7, SUM(p8) p8
     FROM comp_day_stats WHERE ${where}
     GROUP BY day, patch, cluster_id`,
    params
  );
  const out = new Map<string, WeightedCompStats>();
  if (rows.length === 0) return out;

  const patches = [...new Set(rows.map((r) => r.patch).filter(Boolean))].sort((a, b) => patchOrder(b) - patchOrder(a));
  const patchRank = new Map(patches.map((p, i) => [p, i]));

  const acc = new Map<string, { games: number; w: number; hist: number[] }>();
  let totalW = 0;
  for (const r of rows) {
    const ageDays = Math.max(0, (nowMs - (Number(r.day) + 0.5) * DAY_MS) / DAY_MS);
    // The SQL reads whole days back to today - MAX_AGE_DAYS; the oldest of them is past the window by now
    if (ageDays > MAX_AGE_DAYS) continue;
    // Mid-patches land during their day: that day's rows already count as after it
    const balancesSince = balanceDays.filter((d) => Number(r.day) < d).length;
    const w =
      Math.pow(0.5, ageDays / window.halfLifeDays) *
      Math.pow(PATCH_DECAY, patchRank.get(r.patch) ?? 0) *
      Math.pow(BALANCE_DECAY, balancesSince);
    const hist = [r.p1, r.p2, r.p3, r.p4, r.p5, r.p6, r.p7, r.p8].map((n) => Number(n) || 0);
    const id = groupOf?.(r.cluster_id) ?? r.cluster_id;
    const cur = acc.get(id) ?? { games: 0, w: 0, hist: [0, 0, 0, 0, 0, 0, 0, 0] };
    cur.games += Number(r.games) || 0;
    for (let i = 0; i < 8; i++) cur.hist[i] += hist[i] * w;
    cur.w += (Number(r.games) || 0) * w;
    totalW += (Number(r.games) || 0) * w;
    acc.set(id, cur);
  }

  for (const [id, a] of acc) {
    if (a.w <= 0) continue;
    const placeSum = a.hist.reduce((s, n, i) => s + n * (i + 1), 0);
    out.set(id, {
      games: a.games,
      effGames: round1(a.w),
      avgPlace: round2(placeSum / a.w),
      top4Rate: round1(((a.hist[0] + a.hist[1] + a.hist[2] + a.hist[3]) / a.w) * 100),
      winRate: round1((a.hist[0] / a.w) * 100),
      pickRate: round2(totalW > 0 ? (a.w / totalW) * 100 : 0),
      placeHist: a.hist.map((n) => round1((n / a.w) * 100)),
    });
  }
  return out;
}

/**
 * Match / board counts from the running totals (a few thousand small rows) instead of counting the
 * participants table, whose cost grows with every stored match. null until the fold has caught up with
 * every stored match — callers then fall back to the exact count.
 */
export async function readAggregateCounts(
  db: DbAdapter,
  region: string,
  scope: { setNumber?: number; sinceMs?: number | null; minRankLevel?: number; rankLevels?: readonly number[] }
): Promise<{ matchesCount: number; participantsCount: number } | null> {
  // Strict: a failed read is not "not caught up yet" (that fell back to counting every stored match,
  // the query an overloaded D1 can least afford)
  const state = (await readApiSnapshotStrict<{ caughtUp?: boolean }>(db, WATERMARK_KEY))?.body;
  if (!state?.caughtUp) return null;
  const where: string[] = [];
  const params: (string | number)[] = [];
  const regionKey = regionKeyFilter(region);
  where.push(regionKey.sql);
  params.push(...regionKey.params);
  if (scope.setNumber != null) {
    where.push('set_number = ?');
    params.push(scope.setNumber);
  }
  if (scope.sinceMs) {
    where.push('day >= ?');
    params.push(Math.floor(scope.sinceMs / DAY_MS));
  }
  if (scope.rankLevels?.length || scope.minRankLevel != null) {
    const rank = rankLevelFilter(scope.rankLevels?.length ? scope.rankLevels : (scope.minRankLevel as number));
    where.push(rank.sql);
    params.push(...rank.params);
  }
  const row = await db
    .queryFirst<{ boards: number | null }>(
      `SELECT SUM(games) AS boards FROM comp_day_stats${where.length ? ` WHERE ${where.join(' AND ')}` : ''}`,
      params
    )
    .catch(() => null);
  if (!row) return null;
  const boards = Number(row.boards) || 0;
  return { matchesCount: Math.round(boards / 8), participantsCount: boards };
}
