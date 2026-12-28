/**
 * What the ladder's players play (owner 28/12/2026: "người ta quan trọng là các chỉ số và user top chơi bài gì").
 *
 * Read from player_games, which already keeps every crawled game of the ladder's players for 5 days: no Riot call and
 * no new row. 30 players are 30 key-range reads (~1,400 rows, 14 ms on VN2, 28/12); the answer sits at the edge for
 * 10 minutes. Each game is named by its own board, and games of one name are one
 * comp: 144 of 682 games on VN2 were listed under a champion they did not field ("Encore Heartsteel Ezreal", 28/12).
 * Names travel in Vietnamese and the page translates them, so one copy serves every language.
 */
import { champById, tftData } from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import { LIVE_SET_RANKED_START_MS } from '../../data/set-registry';
import type { CompNames } from '../clustering/comp-names-store';
import type { NameParts } from '../clustering/comp-name-tidy';
import { readCompName } from '../clustering/comp-name-words';
import type { DbAdapter } from '../db/adapter';
import { decodePlayerUnits } from '../db/board-codec';
import { heroCompBaseId, HERO_COMP_ID_PREFIX, isHeroCompId, traitKeyOf } from '../hero-comp-id';

/** player_games keeps 5 days (data-pipeline-tick.ts RETENTION_DAYS); pruning runs late, so older rows are cut here */
export const LADDER_COMPS_DAYS = 5;
/** Rows a player keeps on the ladder page */
const COMPS_PER_PLAYER = 3;
/** Comps of the whole ladder sent to the page */
const TOP_COMPS = 12;
/**
 * Boards no comp claimed count as games, not as a comp: "live-flex", and ids named after a one-unit trait
 * ("live-garen19_uniquetrait-ahri"), which only say that the unit was on a mixed board. Those the tier list shows have
 * a name there ("live-alistar19_uniquetrait-alistar" → "Đồng Quê Aurora").
 */
const NO_COMP = /^live-flex|_uniquetrait-/i;

export interface LadderComp {
  /** Vietnamese */
  name: string;
  /** Champion of the picture: the first one of the name */
  champId: string;
  /** Guide page of the comp, when the name is the one that page has */
  page?: string;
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
  /** Champion ids of the board (board-codec.ts) */
  units_json: string | null;
}

type CompLabel = Pick<LadderComp, 'name' | 'champId' | 'page'>;

const champKey = (apiName: string) => apiName.replace(/^(DA_\d+_|DA_)/i, '').replace(/\d+(_[A-Z]+)?$/i, '').toLowerCase();

/** Words of the cluster's own name: a seeded comp's, or those a found comp's id is made of ("live-kda-evelynn") */
function clusterWords(id: string): NameParts | null {
  const seed = META_COMPS.find((c) => c.id === id);
  if (seed) return readCompName(seed.name);
  const hero = isHeroCompId(id);
  const key = hero ? heroCompBaseId(id).slice(HERO_COMP_ID_PREFIX.length) : id.slice(id.lastIndexOf('-') + 1);
  const champion = tftData.champions.find((c) => champKey(c.apiName) === key);
  const traitKey = hero ? '' : id.replace(/^live-/, '').slice(0, -key.length - 1);
  const trait = traitKey ? tftData.traits.find((t) => traitKeyOf(t.apiName) === traitKey) : undefined;
  return champion ? { traits: trait ? [trait.name] : [], champions: [champion.name] } : null;
}

/** Trait + champion, the trait only when that champion has it: "Encore Ahri" is a comp, but Ahri is no Encore (owner 28/12/2026) */
const say = (traits: readonly string[], champId: string): string => {
  const c = champById.get(champId)!;
  return [...traits.filter((t) => c.traits.includes(t)), c.name].join(' ');
};

/**
 * What one stored board is called: the tier list's name of its comp while every champion of that name is on it, else the
 * trait of the comp with the first of its champions that is. Null when neither fits: the game counts, unnamed.
 */
export function labelLadderBoard(clusterId: string | null, units: readonly string[], names: CompNames): CompLabel | null {
  if (!clusterId) return null;
  /** K/DA Akali and Akali share a display name: the one on the board */
  const fielded = (name: string) => units.find((u) => champById.get(u)?.name === name);
  const listed = names[clusterId];
  const words = listed ? readCompName(listed.name) : null;
  if (listed && words?.champions.every(fielded)) {
    const page = META_COMPS.some((c) => c.id === listed.id) ? { page: listed.id } : {};
    const champId = fielded(words.champions[0])!;
    return { name: say(words.traits, champId), champId, ...page };
  }
  if (NO_COMP.test(clusterId)) return null;
  const own = clusterWords(clusterId);
  const champion = own?.champions.find(fielded);
  return own && champion ? { name: say(own.traits.slice(0, 1), fielded(champion)!), champId: fielded(champion)! } : null;
}

const byGames = (a: LadderComp, b: LadderComp) => b.games - a.games || a.avgPlace - b.avgPlace || a.name.localeCompare(b.name);

export function foldLadderGames(rows: readonly LadderGameRow[], names: CompNames = {}): LadderCompsAnswer {
  type Sum = CompLabel & { games: number; sum: number };
  const players = new Map<string, { games: number; sum: number; comps: Map<string, Sum> }>();
  const all = new Map<string, Sum & { players: Set<string> }>();
  for (const r of rows) {
    const p = players.get(r.riot_id_lower) ?? { games: 0, sum: 0, comps: new Map<string, Sum>() };
    p.games += 1;
    p.sum += r.placement;
    players.set(r.riot_id_lower, p);
    const label = labelLadderBoard(r.cluster_id, decodePlayerUnits(r.units_json), names);
    if (!label) continue;
    // Clusters of one name are one comp; the guide page comes from whichever of them has it
    const own = p.comps.get(label.name) ?? { ...label, games: 0, sum: 0 };
    own.games += 1;
    own.sum += r.placement;
    p.comps.set(label.name, { ...label, ...own });
    const total = all.get(label.name) ?? { ...label, games: 0, sum: 0, players: new Set<string>() };
    total.games += 1;
    total.sum += r.placement;
    total.players.add(r.riot_id_lower);
    all.set(label.name, { ...label, ...total });
  }
  const shown = ({ name, champId, page, games, sum }: Sum): LadderComp => ({ name, champId, ...(page ? { page } : {}), games, avgPlace: sum / games });
  const byPlayer: LadderCompsAnswer['byPlayer'] = {};
  for (const [riotId, p] of players) {
    byPlayer[riotId] = {
      games: p.games,
      avgPlace: p.sum / p.games,
      comps: [...p.comps.values()]
        .map(shown)
        .sort(byGames)
        .slice(0, COMPS_PER_PLAYER),
    };
  }
  return {
    days: LADDER_COMPS_DAYS,
    players: players.size,
    byPlayer,
    top: [...all.values()]
      .map((c) => ({ ...shown(c), players: c.players.size, share: (c.games / rows.length) * 100 }))
      .sort(byGames)
      .slice(0, TOP_COMPS),
  };
}

export async function loadLadderComps(
  db: DbAdapter,
  region: string,
  riotIds: readonly string[],
  nowMs: number,
  names: CompNames = {}
): Promise<LadderCompsAnswer> {
  // D1 binds at most 100 values; the ladder is 30 rows
  const ids = [...new Set(riotIds.map((id) => id.toLowerCase()).filter((id) => id.includes('#')))].slice(0, 90);
  if (ids.length === 0) return foldLadderGames([]);
  // The old set's games are other comps: never older than the live set's ranked start
  const since = Math.max(nowMs - LADDER_COMPS_DAYS * 24 * 60 * 60 * 1000, LIVE_SET_RANKED_START_MS);
  const rows = await db.queryAll<LadderGameRow>(
    // Primary key (region, riot_id_lower, game_datetime): one range per player, never a scan
    `SELECT riot_id_lower, placement, cluster_id, units_json
       FROM player_games
      WHERE region = ? AND riot_id_lower IN (${ids.map(() => '?').join(',')}) AND game_datetime >= ?`,
    [region, ...ids, since]
  );
  return foldLadderGames(rows, names);
}
