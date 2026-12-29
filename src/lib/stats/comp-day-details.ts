/**
 * Per-day running totals of a comp's DETAIL blocks (stars, item builds, items, who holds them) over every
 * stored match, like comp_day_stats does for the headline numbers.
 *
 * Owner 13/12/2026: "số liệu website quá nhỏ" → "làm hết phần code đi". The detail blocks were computed on
 * each rebuild from the newest 16,000 boards only (Worker memory), i.e. ~2,000 matches for a whole server:
 * a comp got 30–46 boards and most item builds read "Chưa đủ ván để thống kê". With these totals a comp's
 * details come from every match of the read window (thousands of boards for the common comps).
 *
 * comp_day_details rows: (region, set, UTC day, rank level, cluster, kind, unit, key) → games + Σ placement
 *   b  board of the cluster              unit ''      key ''
 *   s  unit fielded at a star level      unit champ   key '1' | '2' | '3'
 *   c  unit's full items (≥ 1)           unit champ   key 'itemA(+itemB+itemC)' sorted
 * Who holds an item and how a comp does with an item are read back from the `c` rows (a unit holding X = its
 * builds containing X; boards with X ≈ Σ those, off only when two units of one board wear the same item):
 * separate rows for them were 60% of the rows written (measured on 300 VN2 matches: 121 → ~50 per match).
 *
 * The fold has its own watermark + ledger (comp_detail_folded), so it backfills the boards still stored
 * (BACKFILL_DAYS) on its first runs and never counts a match twice (same transaction rules as
 * foldNewMatchesIntoDayStats). Rows older than KEEP_DAYS are deleted as it goes: the table stays a few days deep.
 */
import { itemById, resolveCanonicalItemId } from '../../data/gameData';
import { getMatchBoards, MAX_ATOMIC_BATCH, RANKED_TFT_QUEUE_ID, type DbAdapter, type DbStatement } from '../db/adapter';
import { SUPPORTED_REGIONS } from '../riot/client';
import { readApiSnapshotStrict } from '../db/api-snapshots';
import { regionKeyFilter } from './region-key-filter';
import { chosenItems } from '../three-slot-items';

const DAY_MS = 86_400_000;
/** First run starts this far back (detailed boards are kept ~5 days, see RAW/board retention) */
export const BACKFILL_DAYS = 5;
/** Rows older than this many days are dropped (the longest read window is 7 days) */
export const KEEP_DAYS = 8;
/** Matches folded per call (cron every 10 min: ~86k a day, ahead of the crawl, so the backfill catches up) */
const FOLD_BATCH = 600;
/** D1: 100 bound parameters per statement → 10 rows of 10 columns per upsert */
const ROWS_PER_UPSERT = 10;
const IN_CHUNK = 90;
const WATERMARK_KEY = 'agg:comp-details:watermark';
/**
 * Details come from one match in this many (picked by match id, so a match is always in or always out).
 * 14/12/2026: every match cost ~128 D1 rows written (9M rows/day with the backfill, ~$80–160/month over the
 * Workers Paid allowance). Detail blocks are shares (star mix, builds, holders, item deltas) that a sample
 * keeps. 1 in 5 (d07e661) still wrote ~117 rows per sampled match: ~0.63M rows a day on a ~27k-match crawl,
 * on top of ~1.1M for the crawl itself = ~53M a month, over the 50M allowance. 1 in 10 (owner 14/12: "không
 * quá giới hạn") is ~0.32M a day (~44M a month in all); its ~2.7k matches (~21k boards) a day are still
 * ~4× the 16,000 boards the details had before 13/12 over a 3-day window. 10 is a multiple of 5, so the
 * 1-in-10 matches are a subset of the 1-in-5 ones already folded.
 */
export const DETAIL_SAMPLE_EVERY = 10;

/** FNV-1a of the match id: stable across runs and Workers, spread evenly over ids like "VN2_1234567" */
export function inDetailSample(matchId: string, every = DETAIL_SAMPLE_EVERY): boolean {
  if (every <= 1) return true;
  let h = 0x811c9dc5;
  for (let i = 0; i < matchId.length; i++) {
    h ^= matchId.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % every === 0;
}

export type DetailKind = 'b' | 's' | 'c';

function chunks<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/** Full (non-component) items a player put on a unit, canonical ids (Thief's Gloves alone, never their random items) */
export function fullItemsOf(items: readonly string[]): string[] {
  return chosenItems(
    items
      .map((id) => resolveCanonicalItemId(id))
      .filter((id) => {
        const it = itemById.get(id);
        return Boolean(it && it.category !== 'component');
      })
  );
}

/** Detail rows of one board: [kind, unit, key] (games 1, Σ placement = the board's placement each) */
export function boardDetailRows(units: readonly { champId: string; stars: number; items: readonly string[]; isSummon?: boolean }[]): Array<[DetailKind, string, string]> {
  const rows: Array<[DetailKind, string, string]> = [['b', '', '']];
  const seenUnits = new Set<string>();
  for (const u of units) {
    if (u.isSummon || seenUnits.has(u.champId)) continue;
    seenUnits.add(u.champId);
    rows.push(['s', u.champId, String(u.stars)]);
    const full = fullItemsOf(u.items);
    if (full.length >= 1) rows.push(['c', u.champId, [...full].sort().join('+')]);
  }
  return rows;
}

type Bucket = { key: [string, number, number, number, string, DetailKind, string, string]; games: number; placeSum: number };

/**
 * Fold matches ingested since the watermark into comp_day_details (oldest first), in atomic groups of at
 * most MAX_ATOMIC_BATCH statements (totals + ledger + watermark), and drop rows older than KEEP_DAYS.
 * Returns how many matches were folded.
 */
export async function foldNewMatchesIntoDetails(
  db: DbAdapter,
  limit = FOLD_BATCH,
  nowMs = Date.now(),
  sampleEvery = DETAIL_SAMPLE_EVERY
): Promise<number> {
  await db.ensureInitialized();
  const prev = (await readApiSnapshotStrict<{ at: number }>(db, WATERMARK_KEY))?.body;
  // First run: start with the boards still stored instead of every match ever ingested
  const wm = Number(prev?.at) || nowMs - BACKFILL_DAYS * DAY_MS;
  const today = Math.floor(nowMs / DAY_MS);
  // Per (region, set): a range on the primary key's prefix, so the delete reads only the old rows (no extra
  // index on day: every upsert would write it too, doubling the D1 rows written)
  // The sets are found by stepping along that same key: SELECT DISTINCT set_number read the whole table every time
  for (const region of SUPPORTED_REGIONS) {
    for (let after = -1; ; ) {
      const next = await db.queryFirst<{ set_number: number | null }>('SELECT MIN(set_number) AS set_number FROM comp_day_details WHERE region = ? AND set_number > ?', [region, after]);
      if (next?.set_number == null) break;
      after = next.set_number;
      await db.execute('DELETE FROM comp_day_details WHERE region = ? AND set_number = ? AND day < ?', [region, after, today - KEEP_DAYS]);
    }
  }

  const matches = await db.queryAll<{
    match_id: string;
    region: string;
    game_datetime: number | null;
    queue_id: number | null;
    tft_set_number: number | null;
    ingested_at: number;
  }>(
    `SELECT match_id, region, game_datetime, queue_id, tft_set_number, ingested_at
     FROM matches WHERE ingested_at >= ? ORDER BY ingested_at LIMIT ?`,
    [wm, limit]
  );
  if (matches.length === 0) return 0;

  const ids = matches.map((m) => m.match_id);
  const already = new Set<string>();
  for (const part of chunks(ids, IN_CHUNK)) {
    const rows = await db.queryAll<{ match_id: string }>(
      `SELECT match_id FROM comp_detail_folded WHERE match_id IN (${part.map(() => '?').join(',')})`,
      part
    );
    for (const r of rows) already.add(r.match_id);
  }
  const counted = matches.filter(
    (m) =>
      !already.has(m.match_id) &&
      inDetailSample(m.match_id, sampleEvery) &&
      m.queue_id === RANKED_TFT_QUEUE_ID &&
      (m.tft_set_number ?? 0) > 0 &&
      m.game_datetime &&
      // older than the kept window: nothing to add (it would be pruned at once)
      Math.floor(Number(m.game_datetime) / DAY_MS) >= today - KEEP_DAYS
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
  for (const b of byId.size > 0 ? await getMatchBoards(db, [...byId.keys()]) : []) {
    const list = boardsOf.get(b.match_id) ?? [];
    list.push(b);
    boardsOf.set(b.match_id, list);
  }

  let group: { buckets: Map<string, Bucket>; ledger: string[]; lastAt: number } = { buckets: new Map(), ledger: [], lastAt: wm };
  const statementsOf = (buckets: number, ledger: number) =>
    Math.ceil(buckets / ROWS_PER_UPSERT) + Math.ceil(ledger / IN_CHUNK) + 1;
  const flush = async () => {
    const statements: DbStatement[] = [];
    for (const part of chunks([...group.buckets.values()], ROWS_PER_UPSERT)) {
      statements.push({
        sql: `INSERT INTO comp_day_details (region, set_number, day, rank_level, cluster_id, kind, unit_id, item_key, games, place_sum)
              VALUES ${part.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}
              ON CONFLICT(region, set_number, day, rank_level, cluster_id, kind, unit_id, item_key) DO UPDATE SET
                games = games + excluded.games, place_sum = place_sum + excluded.place_sum`,
        params: part.flatMap((b) => [...b.key, b.games, b.placeSum]),
      });
    }
    for (const part of chunks(group.ledger, IN_CHUNK)) {
      statements.push({
        sql: `INSERT OR IGNORE INTO comp_detail_folded (match_id) VALUES ${part.map(() => '(?)').join(',')}`,
        params: part,
      });
    }
    const at = Math.max(wm, group.lastAt);
    statements.push({
      sql: `INSERT INTO api_snapshots (key, body_json, updated_at) VALUES (?, ?, ?)
            ON CONFLICT(key) DO UPDATE SET body_json = excluded.body_json, updated_at = excluded.updated_at
            WHERE COALESCE(CASE WHEN json_valid(api_snapshots.body_json) THEN json_extract(api_snapshots.body_json, '$.at') END, 0)
                  <= json_extract(excluded.body_json, '$.at')`,
      params: [WATERMARK_KEY, JSON.stringify({ at }), Date.now()],
    });
    await db.batch(statements);
    group = { buckets: new Map(), ledger: [], lastAt: at };
  };

  let folded = 0;
  for (const m of matches) {
    const mine = new Map<string, Bucket>();
    const match = byId.get(m.match_id);
    // Only counted matches go in the ledger: a skipped one (sample, queue, too old) adds nothing to recount
    const fresh = Boolean(match);
    if (match) {
      const day = Math.floor(Number(match.game_datetime) / DAY_MS);
      for (const b of boardsOf.get(m.match_id) ?? []) {
        const place = Math.max(1, Math.min(8, Math.round(Number(b.placement) || 8)));
        for (const [kind, unit, key] of boardDetailRows(b.units ?? [])) {
          const bk: Bucket['key'] = [m.region, Number(match.tft_set_number), day, rank.get(m.match_id) ?? 0, b.cluster_id || 'live-flex', kind, unit, key];
          const k = bk.join('|');
          const cur = mine.get(k) ?? { key: bk, games: 0, placeSum: 0 };
          cur.games += 1;
          cur.placeSum += place;
          mine.set(k, cur);
        }
      }
    }
    const newBuckets = [...mine.keys()].filter((k) => !group.buckets.has(k)).length;
    const after = statementsOf(group.buckets.size + newBuckets, group.ledger.length + (fresh ? 1 : 0));
    if (after > MAX_ATOMIC_BATCH && group.buckets.size + group.ledger.length > 0) await flush();
    for (const [k, b] of mine) {
      const cur = group.buckets.get(k);
      if (!cur) group.buckets.set(k, b);
      else {
        cur.games += b.games;
        cur.placeSum += b.placeSum;
      }
    }
    if (fresh) {
      group.ledger.push(m.match_id);
      folded += 1;
    }
    group.lastAt = Math.max(group.lastAt, Number(m.ingested_at) || 0);
  }
  await flush();
  return folded;
}

/** Summed detail totals of one comp in the read window */
export interface CompDetailTotals {
  boards: number;
  placeSum: number;
  /** unit → star level → [games, Σ placement] */
  stars: Map<string, Map<number, [number, number]>>;
  /** unit → build key (≥ 1 full item) → [games, Σ placement] */
  combos: Map<string, Map<string, [number, number]>>;
  /** unit → item → games (from its builds) */
  held: Map<string, Map<string, number>>;
  /** item → [games, Σ placement] of boards carrying it (from the builds; see the header) */
  items: Map<string, [number, number]>;
}

const emptyTotals = (): CompDetailTotals => ({ boards: 0, placeSum: 0, stars: new Map(), combos: new Map(), held: new Map(), items: new Map() });

function addPair<K>(m: Map<K, [number, number]>, k: K, g: number, p: number) {
  const cur = m.get(k);
  if (cur) {
    cur[0] += g;
    cur[1] += p;
  } else m.set(k, [g, p]);
}

/**
 * The detail-totals read. Every server, GLOBAL too, names its region(s) so D1 walks the primary key
 * (region, set_number, day, …) over the read window only. GLOBAL used to leave the region out: SQLite then
 * scanned the WHOLE table (every day kept, every set) on each read. 14/12/2026: 2.5–3M rows a read, ~560
 * reads a day (each thin comp on a small server borrowed GLOBAL), ~2B rows a day = 84% of all D1 reads and
 * ~$2 a day past the 25B allowance. Same rows out with `region IN (…)`: 3.03M → 0.26M rows read
 * (prod, Gold+, 3 days). scripts/test-comp-day-details.ts checks the plan uses the key.
 */
export function detailTotalsQuery(
  region: string,
  setNumber: number,
  rank: number | readonly number[],
  maxAgeDays: number,
  nowMs = Date.now()
): { sql: string; params: (string | number)[] } {
  const today = Math.floor(nowMs / DAY_MS);
  const levels = typeof rank === 'number' ? null : rank.length > 0 ? [...rank] : [0];
  const regionKey = regionKeyFilter(region);
  const params: (string | number)[] = [...regionKey.params, setNumber, today - maxAgeDays, ...(levels ?? [rank as number])];
  const where =
    `${regionKey.sql} AND set_number = ? AND day >= ? AND ` +
    (levels ? `rank_level IN (${levels.map(() => '?').join(',')})` : 'rank_level >= ?');
  return {
    sql: `SELECT cluster_id, kind, unit_id, item_key, SUM(games) games, SUM(place_sum) place_sum
     FROM comp_day_details WHERE ${where}
     GROUP BY cluster_id, kind, unit_id, item_key`,
    params,
  };
}

/**
 * Detail totals per comp for a server (GLOBAL = all) over the last `maxAgeDays`, for a minimum rank level or an
 * exact set of levels. `groupOf` folds stored clusters into the comp they are shown as (like the headline read).
 */
export async function readCompDetailTotals(
  db: DbAdapter,
  region: string,
  setNumber: number,
  rank: number | readonly number[],
  maxAgeDays: number,
  groupOf: (clusterId: string) => string | undefined,
  nowMs = Date.now()
): Promise<Map<string, CompDetailTotals>> {
  const { sql, params } = detailTotalsQuery(region, setNumber, rank, maxAgeDays, nowMs);
  const rows = await db.queryAll<{ cluster_id: string; kind: DetailKind; unit_id: string; item_key: string; games: number; place_sum: number }>(
    sql,
    params
  );
  const out = new Map<string, CompDetailTotals>();
  for (const r of rows) {
    const id = groupOf(r.cluster_id);
    if (!id) continue;
    const t = out.get(id) ?? emptyTotals();
    out.set(id, t);
    const g = Number(r.games) || 0;
    const p = Number(r.place_sum) || 0;
    if (r.kind === 'b') {
      t.boards += g;
      t.placeSum += p;
    } else if (r.kind === 's') {
      const m = t.stars.get(r.unit_id) ?? new Map<number, [number, number]>();
      t.stars.set(r.unit_id, m);
      addPair(m, Number(r.item_key), g, p);
    } else if (r.kind === 'c') {
      const m = t.combos.get(r.unit_id) ?? new Map<string, [number, number]>();
      t.combos.set(r.unit_id, m);
      // Rows stored before 28/12/2026 still list the gloves' random items
      const items = chosenItems(r.item_key.split('+'));
      addPair(m, items.join('+'), g, p);
      const held = t.held.get(r.unit_id) ?? new Map<string, number>();
      t.held.set(r.unit_id, held);
      for (const item of new Set(items)) {
        held.set(item, (held.get(item) ?? 0) + g);
        addPair(t.items, item, g, p);
      }
    }
  }
  return out;
}
