/**
 * What the ladder's players play (owner 28/12/2026: "người ta quan trọng là các chỉ số và user top chơi bài gì").
 *
 * Read from player_games, which already keeps every crawled game of the ladder's players for 5 days: no Riot call and
 * no new row. 30 players are 30 key-range reads (~1,400 rows, 14 ms on VN2, 28/12); the answer sits at the edge for
 * 10 minutes. Comps are stored cluster ids: the page names them, so one copy serves every language.
 */
import { LIVE_SET_RANKED_START_MS } from '../../data/set-registry';
import type { DbAdapter } from '../db/adapter';

/** player_games keeps 5 days (data-pipeline-tick.ts RETENTION_DAYS); pruning runs late, so older rows are cut here */
export const LADDER_COMPS_DAYS = 5;
/** Rows a player keeps on the ladder page */
const COMPS_PER_PLAYER = 3;
/** Comps of the whole ladder sent to the page */
const TOP_COMPS = 12;
/**
 * Boards no comp claimed count as games, never as a comp: "live-flex", and ids named after a one-unit trait
 * ("live-alistar19_uniquetrait-alistar"), which only say that the unit was on a mixed board.
 */
const NO_COMP = /^live-flex|_uniquetrait-/i;

export interface LadderComp {
  id: string;
  games: number;
  avgPlace: number;
}

export interface LadderPlayerComps {
  games: number;
  avgPlace: number;
  /** Most played first */
  comps: LadderComp[];
}

export interface LadderTopComp extends LadderComp {
  /** How many of the ladder's players played it */
  players: number;
  /** Share of the ladder's stored games, percent */
  share: number;
}

export interface LadderCompsAnswer {
  days: number;
  /** Ladder players with at least one stored game */
  players: number;
  /** Keyed by the lowercase Riot ID */
  byPlayer: Record<string, LadderPlayerComps>;
  top: LadderTopComp[];
}

export interface LadderGameRow {
  riot_id_lower: string;
  placement: number;
  cluster_id: string | null;
}

const byGames = (a: LadderComp, b: LadderComp) => b.games - a.games || a.avgPlace - b.avgPlace || a.id.localeCompare(b.id);

export function foldLadderGames(rows: readonly LadderGameRow[]): LadderCompsAnswer {
  const players = new Map<string, { games: number; sum: number; comps: Map<string, { games: number; sum: number }> }>();
  const all = new Map<string, { games: number; sum: number; players: Set<string> }>();
  for (const r of rows) {
    const p = players.get(r.riot_id_lower) ?? { games: 0, sum: 0, comps: new Map<string, { games: number; sum: number }>() };
    p.games += 1;
    p.sum += r.placement;
    players.set(r.riot_id_lower, p);
    const id = r.cluster_id;
    if (!id || NO_COMP.test(id)) continue;
    const own = p.comps.get(id) ?? { games: 0, sum: 0 };
    own.games += 1;
    own.sum += r.placement;
    p.comps.set(id, own);
    const total = all.get(id) ?? { games: 0, sum: 0, players: new Set<string>() };
    total.games += 1;
    total.sum += r.placement;
    total.players.add(r.riot_id_lower);
    all.set(id, total);
  }
  const byPlayer: LadderCompsAnswer['byPlayer'] = {};
  for (const [riotId, p] of players) {
    byPlayer[riotId] = {
      games: p.games,
      avgPlace: p.sum / p.games,
      comps: [...p.comps.entries()]
        .map(([id, c]) => ({ id, games: c.games, avgPlace: c.sum / c.games }))
        .sort(byGames)
        .slice(0, COMPS_PER_PLAYER),
    };
  }
  return {
    days: LADDER_COMPS_DAYS,
    players: players.size,
    byPlayer,
    top: [...all.entries()]
      .map(([id, c]) => ({
        id,
        games: c.games,
        avgPlace: c.sum / c.games,
        players: c.players.size,
        share: (c.games / rows.length) * 100,
      }))
      .sort(byGames)
      .slice(0, TOP_COMPS),
  };
}

export async function loadLadderComps(
  db: DbAdapter,
  region: string,
  riotIds: readonly string[],
  nowMs: number
): Promise<LadderCompsAnswer> {
  // D1 binds at most 100 values; the ladder is 30 rows
  const ids = [...new Set(riotIds.map((id) => id.toLowerCase()).filter((id) => id.includes('#')))].slice(0, 90);
  if (ids.length === 0) return foldLadderGames([]);
  // The old set's games are other comps: never older than the live set's ranked start
  const since = Math.max(nowMs - LADDER_COMPS_DAYS * 24 * 60 * 60 * 1000, LIVE_SET_RANKED_START_MS);
  const rows = await db.queryAll<LadderGameRow>(
    // Primary key (region, riot_id_lower, game_datetime): one range per player, never a scan
    `SELECT riot_id_lower, placement, cluster_id
       FROM player_games
      WHERE region = ? AND riot_id_lower IN (${ids.map(() => '?').join(',')}) AND game_datetime >= ?`,
    [region, ...ids, since]
  );
  return foldLadderGames(rows);
}
