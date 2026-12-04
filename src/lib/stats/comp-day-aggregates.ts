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
 * read is a few thousand small rows. Matches are never counted twice (comp_day_folded ledger).
 */
import { GLOBAL_REGION, RANKED_TFT_QUEUE_ID, type DbAdapter, type DbStatement } from '../db/adapter';
import { readApiSnapshot } from '../db/api-snapshots';

const DAY_MS = 86_400_000;
/** A game's weight halves every this many days */
export const HALF_LIFE_DAYS = 3;
/** ...and halves again for each patch it is behind the newest one seen */
const PATCH_DECAY = 0.5;
/** Older days weigh < 1% — not read at all */
const MAX_AGE_DAYS = 21;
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
 * Fold matches ingested since the watermark into comp_day_stats. Ledger, totals and watermark are written
 * in one batch (atomic on D1), so a crash can't double count. Returns how many matches were folded.
 */
export async function foldNewMatchesIntoDayStats(db: DbAdapter, limit = FOLD_BATCH): Promise<number> {
  await db.ensureInitialized();
  const prev = (await readApiSnapshot<{ at: number; caughtUp?: boolean }>(db, WATERMARK_KEY))?.body;
  const wm = prev?.at ?? 0;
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
  const fresh = matches.filter((m) => !already.has(m.match_id));
  const counted = fresh.filter((m) => m.queue_id === RANKED_TFT_QUEUE_ID && (m.tft_set_number ?? 0) > 0 && m.game_datetime);
  const byId = new Map(counted.map((m) => [m.match_id, m]));

  const rank = new Map<string, number>();
  const boards: Array<{ match_id: string; cluster_id: string | null; placement: number }> = [];
  for (const part of chunks([...byId.keys()], IN_CHUNK)) {
    const ph = part.map(() => '?').join(',');
    const [rk, ps] = await Promise.all([
      db.queryAll<{ match_id: string; rank_level: number }>(`SELECT match_id, rank_level FROM match_rank WHERE match_id IN (${ph})`, part),
      db.queryAll<{ match_id: string; cluster_id: string | null; placement: number }>(
        `SELECT match_id, cluster_id, placement FROM participants WHERE match_id IN (${ph})`,
        part
      ),
    ]);
    for (const r of rk) rank.set(r.match_id, Number(r.rank_level) || 0);
    boards.push(...ps);
  }

  // region|set|day|patch|rank|cluster → games + histogram
  const buckets = new Map<string, { key: [string, number, number, string, number, string]; hist: number[] }>();
  for (const b of boards) {
    const m = byId.get(b.match_id);
    if (!m) continue;
    const place = Math.max(1, Math.min(8, Math.round(Number(b.placement) || 8)));
    const key: [string, number, number, string, number, string] = [
      m.region,
      Number(m.tft_set_number),
      Math.floor(Number(m.game_datetime) / DAY_MS),
      m.patch || '',
      rank.get(m.match_id) ?? 0,
      b.cluster_id || 'live-flex',
    ];
    const k = key.join('|');
    const cur = buckets.get(k) ?? { key, hist: [0, 0, 0, 0, 0, 0, 0, 0] };
    cur.hist[place - 1] += 1;
    buckets.set(k, cur);
  }

  const statements: DbStatement[] = [];
  for (const { key, hist } of buckets.values()) {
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
  for (const part of chunks(fresh.map((m) => m.match_id), IN_CHUNK)) {
    statements.push({
      sql: `INSERT OR IGNORE INTO comp_day_folded (match_id) VALUES ${part.map(() => '(?)').join(',')}`,
      params: part,
    });
  }
  statements.push({
    sql: `INSERT INTO api_snapshots (key, body_json, updated_at) VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET body_json = excluded.body_json, updated_at = excluded.updated_at`,
    params: [WATERMARK_KEY, JSON.stringify({ at: matches[matches.length - 1].ingested_at, caughtUp }), Date.now()],
  });
  await db.batch(statements);
  return fresh.length;
}

/** Compare "19.1" < "19.2" < "19.10" */
function patchOrder(p: string): number {
  const [a, b] = p.split('.').map((x) => Number(x) || 0);
  return a * 1000 + b;
}

/**
 * Recency-weighted totals per comp for a server (GLOBAL = all servers) and minimum rank level.
 * Empty map when nothing has been folded yet (callers keep their sampled numbers).
 */
export async function readWeightedCompStats(
  db: DbAdapter,
  region: string,
  setNumber: number,
  minRankLevel: number,
  nowMs = Date.now()
): Promise<Map<string, WeightedCompStats>> {
  const today = Math.floor(nowMs / DAY_MS);
  const params: (string | number)[] = [setNumber, today - MAX_AGE_DAYS, minRankLevel];
  let where = 'set_number = ? AND day >= ? AND rank_level >= ?';
  if (region !== GLOBAL_REGION) {
    where = `region = ? AND ${where}`;
    params.unshift(region);
  }
  const rows = await db
    .queryAll<{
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
    )
    .catch(() => []);
  const out = new Map<string, WeightedCompStats>();
  if (rows.length === 0) return out;

  const patches = [...new Set(rows.map((r) => r.patch).filter(Boolean))].sort((a, b) => patchOrder(b) - patchOrder(a));
  const patchRank = new Map(patches.map((p, i) => [p, i]));

  const acc = new Map<string, { games: number; w: number; hist: number[] }>();
  let totalW = 0;
  for (const r of rows) {
    const ageDays = Math.max(0, (nowMs - (Number(r.day) + 0.5) * DAY_MS) / DAY_MS);
    const w = Math.pow(0.5, ageDays / HALF_LIFE_DAYS) * Math.pow(PATCH_DECAY, patchRank.get(r.patch) ?? 0);
    const hist = [r.p1, r.p2, r.p3, r.p4, r.p5, r.p6, r.p7, r.p8].map((n) => Number(n) || 0);
    const cur = acc.get(r.cluster_id) ?? { games: 0, w: 0, hist: [0, 0, 0, 0, 0, 0, 0, 0] };
    cur.games += Number(r.games) || 0;
    for (let i = 0; i < 8; i++) cur.hist[i] += hist[i] * w;
    cur.w += (Number(r.games) || 0) * w;
    totalW += (Number(r.games) || 0) * w;
    acc.set(r.cluster_id, cur);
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
  scope: { setNumber?: number; sinceMs?: number | null; minRankLevel?: number }
): Promise<{ matchesCount: number; participantsCount: number } | null> {
  const state = (await readApiSnapshot<{ caughtUp?: boolean }>(db, WATERMARK_KEY))?.body;
  if (!state?.caughtUp) return null;
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (region !== GLOBAL_REGION) {
    where.push('region = ?');
    params.push(region);
  }
  if (scope.setNumber != null) {
    where.push('set_number = ?');
    params.push(scope.setNumber);
  }
  if (scope.sinceMs) {
    where.push('day >= ?');
    params.push(Math.floor(scope.sinceMs / DAY_MS));
  }
  if (scope.minRankLevel != null) {
    where.push('rank_level >= ?');
    params.push(scope.minRankLevel);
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
