/**
 * Player profile data for server-rendered /players/{region}/{name-tag} pages and the sitemap.
 * Reads only the site's own database (Challenger lobbies ingested by the sync cron + profiles
 * cached from lookups) — never calls the Riot API, so crawlers cannot burn the rate limit.
 */
import { tftData } from '../../data/gameData';
import type { DbAdapter } from '../db/adapter';
import { readApiSnapshot, writeApiSnapshot } from '../db/api-snapshots';
import { resolveMatchUnitId } from '../cdragon/sync';
import { PLAYER_INDEX_LIMIT, PLAYER_INDEX_MIN_GAMES } from './site-config';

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
    if (r.units_json) {
      try {
        const units = JSON.parse(r.units_json) as Array<{ champId?: string; isSummon?: boolean }>;
        const seen = new Set<string>();
        for (const u of units) {
          if (!u.champId || u.isSummon) continue;
          const id = resolveMatchUnitId(u.champId, tftData);
          if (seen.has(id)) continue;
          seen.add(id);
          unitCounts.set(id, (unitCounts.get(id) ?? 0) + 1);
        }
      } catch {
        // skip malformed rows
      }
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
 * The list is shared through one api_snapshots row for an hour: it groups all of player_games (~700k rows
 * read a run) and was recomputed in each Worker isolate, 243 times a day (08/12), since a per-isolate memo
 * barely lives across the thousands of isolates a day spins up.
 */
const INDEXABLE_SNAPSHOT_KEY = 'indexable-players';
const INDEXABLE_SNAPSHOT_TTL_MS = 3_600_000;

/** Players with enough games to deserve an indexable page, most active first (the sitemap's player set). */
export async function listIndexablePlayers(
  db: DbAdapter,
  limit = PLAYER_INDEX_LIMIT
): Promise<Array<{ region: string; riotId: string }>> {
  const want = Math.max(limit, PLAYER_INDEX_LIMIT);
  const snap = await readApiSnapshot<{ limit: number; players: Array<{ region: string; riotId: string }> }>(db, INDEXABLE_SNAPSHOT_KEY);
  if (snap && Date.now() - snap.updatedAt < INDEXABLE_SNAPSHOT_TTL_MS && snap.body.limit >= want) {
    return snap.body.players.slice(0, limit);
  }
  await db.ensureInitialized();
  const rows = await db.queryAll<{ region: string; riot_id: string }>(
    `SELECT region, MAX(riot_id) AS riot_id
       FROM player_games
      WHERE riot_id LIKE '%#%'
      GROUP BY region, riot_id_lower
     HAVING COUNT(*) >= ?
      ORDER BY COUNT(*) DESC
      LIMIT ?`,
    [PLAYER_INDEX_MIN_GAMES, want]
  );
  const players = rows.map((r) => ({ region: r.region, riotId: r.riot_id }));
  await writeApiSnapshot(db, INDEXABLE_SNAPSHOT_KEY, { limit: want, players });
  return players.slice(0, limit);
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
