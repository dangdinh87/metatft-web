/**
 * Player profile data for server-rendered /players/{region}/{name-tag} pages and the sitemap.
 * Reads only the site's own database (Challenger lobbies ingested by the sync cron + profiles
 * cached from lookups) — never calls the Riot API, so crawlers cannot burn the rate limit.
 */
import { tftData } from '../../data/gameData';
import type { DbAdapter } from '../db/adapter';
import { readApiSnapshotStrict, writeApiSnapshot } from '../db/api-snapshots';
import { decodePlayerUnits } from '../db/board-codec';
import { resolveMatchUnitId } from '../cdragon/sync';
import { PLAYER_INDEX_LIMIT, PLAYER_INDEX_MIN_GAMES } from './site-config';
import { REGION_CODES } from '../../types/tft';

export interface PlayerSeoData {
  riotId: string;
  region: string;
  games: number;
  avgPlace: number;
  top4Rate: number;
  winRate: number;
  /** Most recent first, up to 20 */
  recentPlacements: number[];
  /** Comp cluster ids by play count, up to 5 */
  topComps: Array<{ id: string; games: number; avgPlace: number }>;
  /** Champion apiNames by play count, up to 8 */
  topUnits: Array<{ apiName: string; games: number }>;
  /** From the lookup cache, when someone searched this player */
  tierName?: string;
  lp?: number;
}

interface ParticipantRow {
  riot_id: string | null;
  placement: number;
  cluster_id: string | null;
  units_json: string | null;
}

export async function loadPlayerSeoData(
  db: DbAdapter,
  region: string,
  riotId: string
): Promise<PlayerSeoData | null> {
  await db.ensureInitialized();
  const rows = await db.queryAll<ParticipantRow>(
    // player_games is clustered on (region, riot id, time): a key-order range read, newest first
    `SELECT riot_id, placement, cluster_id, units_json
       FROM player_games
      WHERE region = ? AND riot_id_lower = ?
      ORDER BY game_datetime DESC
      LIMIT 200`,
    [region, riotId.toLowerCase()]
  );
  const cached = await db.queryFirst<{ riot_id: string | null; profile_json: string }>(
    'SELECT riot_id, profile_json FROM players_cache WHERE region = ? AND riot_id_lower = ? LIMIT 1',
    [region, riotId.toLowerCase()]
  );
  let tierName: string | undefined;
  let lp: number | undefined;
  if (cached?.profile_json) {
    try {
      const profile = JSON.parse(cached.profile_json) as { tierName?: string; lp?: number };
      tierName = profile.tierName;
      lp = typeof profile.lp === 'number' ? profile.lp : undefined;
    } catch {
      // ignore malformed cache rows
    }
  }
  if (rows.length === 0 && !cached) return null;

  const games = rows.length;
  const placements = rows.map((r) => r.placement);
  const sum = placements.reduce((a, b) => a + b, 0);

  const compStats = new Map<string, { games: number; sum: number }>();
  const unitCounts = new Map<string, number>();
  for (const r of rows) {
    if (r.cluster_id) {
      const s = compStats.get(r.cluster_id) ?? { games: 0, sum: 0 };
      s.games++;
      s.sum += r.placement;
      compStats.set(r.cluster_id, s);
    }
    const seen = new Set<string>();
    for (const champId of decodePlayerUnits(r.units_json)) {
      const id = resolveMatchUnitId(champId, tftData);
      if (seen.has(id)) continue;
      seen.add(id);
      unitCounts.set(id, (unitCounts.get(id) ?? 0) + 1);
    }
  }

  return {
    riotId: rows[0]?.riot_id || cached?.riot_id || riotId,
    region,
    games,
    avgPlace: games ? sum / games : 0,
    top4Rate: games ? (placements.filter((p) => p <= 4).length / games) * 100 : 0,
    winRate: games ? (placements.filter((p) => p === 1).length / games) * 100 : 0,
    recentPlacements: placements.slice(0, 20),
    topComps: [...compStats.entries()]
      .sort((a, b) => b[1].games - a[1].games || a[1].sum / a[1].games - b[1].sum / b[1].games)
      .slice(0, 5)
      .map(([id, s]) => ({ id, games: s.games, avgPlace: s.sum / s.games })),
    topUnits: [...unitCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([apiName, n]) => ({ apiName, games: n })),
    tierName,
    lp,
  };
}

/**
 * The sitemap's player set lives in one api_snapshots row that the cron rebuilds (refreshIndexablePlayers).
 * Building it groups all of player_games (~985k rows, 9.4 s of D1 time on 10/12, audit P2-29): it used to
 * run inside whichever page request found the copy over an hour old, holding that request (and D1) for
 * the whole scan, and a failed read dropped the old copy so sitemaps and profiles answered 503.
 */
const INDEXABLE_SNAPSHOT_KEY = 'indexable-players';
/** The cron rebuilds the list once it is this old: ~8 scans a day (the audit's 24 h of D1 insights had 12, in requests) */
export const INDEXABLE_REFRESH_MS = 3 * 3_600_000;

type PlayerRefRow = { region: string; riotId: string };
interface IndexableSnapshot {
  limit: number;
  players: PlayerRefRow[];
}

/**
 * Pause between two servers' scans on the cron path. One GROUP BY over all of player_games took 7–9 s:
 * nearly all of D1's 10-second budget, so the other cron steps of the tick failed with "D1 DB is
 * overloaded" (14/12/2026 19:00–20:00: the scan failed three slow ticks in a row and took the VN ladder
 * and patch notes with it). Per server it is ~1–1.5 s, and the pause lets other statements through.
 */
export const INDEXABLE_SCAN_PAUSE_MS = 1_500;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * One server at a time on the primary key's prefix (region, riot_id_lower, …), then the most active overall.
 * Same list as one GROUP BY over every server: the overall top `limit` is inside the union of each
 * server's top `limit`.
 */
async function scanIndexablePlayers(db: DbAdapter, limit: number, pauseMs = 0): Promise<PlayerRefRow[]> {
  await db.ensureInitialized();
  const all: Array<PlayerRefRow & { games: number; order: number }> = [];
  for (const [i, region] of REGION_CODES.entries()) {
    if (i > 0 && pauseMs > 0) await sleep(pauseMs);
    const rows = await db.queryAll<{ riot_id: string; games: number }>(
      `SELECT MAX(riot_id) AS riot_id, COUNT(*) AS games
         FROM player_games
        WHERE region = ? AND riot_id LIKE '%#%'
        GROUP BY riot_id_lower
       HAVING COUNT(*) >= ?
        ORDER BY COUNT(*) DESC
        LIMIT ?`,
      [region, PLAYER_INDEX_MIN_GAMES, limit]
    );
    for (const r of rows) all.push({ region, riotId: r.riot_id, games: Number(r.games) || 0, order: all.length });
  }
  return all
    .sort((a, b) => b.games - a.games || a.order - b.order)
    .slice(0, limit)
    .map(({ region, riotId }) => ({ region, riotId }));
}

/**
 * Players with enough games to deserve an indexable page, most active first (the sitemap's player set).
 * Request path: reads the cron's copy whatever its age, so a page never waits on the scan. A D1 error
 * throws (strict read): read as "no copy" it would start the very scan the overloaded database can't
 * afford. Only a database that never had a copy (fresh install, local dev) scans here, once.
 */
export async function listIndexablePlayers(db: DbAdapter, limit = PLAYER_INDEX_LIMIT): Promise<PlayerRefRow[]> {
  const snap = await readApiSnapshotStrict<IndexableSnapshot>(db, INDEXABLE_SNAPSHOT_KEY);
  if (snap && Array.isArray(snap.body.players) && snap.body.limit >= limit) return snap.body.players.slice(0, limit);
  const want = Math.max(limit, PLAYER_INDEX_LIMIT);
  const players = await scanIndexablePlayers(db, want);
  await writeApiSnapshot(db, INDEXABLE_SNAPSHOT_KEY, { limit: want, players } satisfies IndexableSnapshot);
  return players.slice(0, limit);
}

/**
 * Cron: rebuilds the copy when it is older than `maxAgeMs` (true = rebuilt). A failed scan throws and
 * leaves the previous copy in place, so requests keep reading it until a later tick succeeds.
 */
export async function refreshIndexablePlayers(
  db: DbAdapter,
  now = Date.now(),
  maxAgeMs = INDEXABLE_REFRESH_MS,
  pauseMs = INDEXABLE_SCAN_PAUSE_MS
): Promise<boolean> {
  const snap = await readApiSnapshotStrict<IndexableSnapshot>(db, INDEXABLE_SNAPSHOT_KEY);
  if (snap && Array.isArray(snap.body.players) && snap.body.limit >= PLAYER_INDEX_LIMIT && now - snap.updatedAt < maxAgeMs) {
    return false;
  }
  const players = await scanIndexablePlayers(db, PLAYER_INDEX_LIMIT, pauseMs);
  await writeApiSnapshot(db, INDEXABLE_SNAPSHOT_KEY, { limit: PLAYER_INDEX_LIMIT, players } satisfies IndexableSnapshot);
  return true;
}

/** True when the profile is one of the indexable players listed by listIndexablePlayers. */
export function isIndexablePlayer(
  indexable: ReadonlyArray<{ region: string; riotId: string }>,
  ref: { region: string; riotId: string }
): boolean {
  const id = ref.riotId.toLowerCase();
  const region = ref.region.toUpperCase();
  return indexable.some((p) => p.region.toUpperCase() === region && p.riotId.toLowerCase() === id);
}
