/**
 * Which players of a crawled match get a player_games row.
 *
 * Owner 15/12/2026 ("sửa player_games đi cho đỡ ghi"): a stored match wrote 8 player_games rows and,
 * 5 days later, 8 more deletes: ~0.4M of the ~1.35M D1 rows written a day (~30% of the Workers Paid
 * allowance) for the player pages, 0.9% of the site's page views (RUM, 7 days to 15/12). Those pages
 * read Riot live; player_games is their offline copy, their SEO data, the sitemap's player list (≥ 5
 * stored games) and the rank-history puuid lookup. All of these concern the ladder players the crawler
 * follows (crawl_players) or a player someone already looked up (players_cache); the other players of a
 * match are strangers met once. Prod sample (VN2, 15/12): 37.5% of the rows belonged to the ladder.
 *
 * match_boards still keeps every board: the tier list, comp stats and details do not read player_games.
 */
import type { DbAdapter } from './adapter';

/** Fail open: a failed lookup stores every named player (the old behaviour) rather than losing rows */
export async function trackedPlayerGames<P extends { puuid: string; riot_id: string | null }>(
  db: DbAdapter,
  region: string,
  participants: readonly P[]
): Promise<P[]> {
  const named = participants.filter((p) => Boolean(p.riot_id));
  if (named.length === 0) return [];
  try {
    const puuids = [...new Set(named.map((p) => p.puuid))];
    const riotIds = [...new Set(named.map((p) => (p.riot_id as string).toLowerCase()))];
    // Both on the tables' primary keys: (region, puuid) and (region, riot_id_lower), ≤ 8 rows read each
    const ladder = await db.queryAll<{ puuid: string }>(
      `SELECT puuid FROM crawl_players WHERE region = ? AND puuid IN (${puuids.map(() => '?').join(',')})`,
      [region, ...puuids]
    );
    const looked = await db.queryAll<{ riot_id_lower: string }>(
      `SELECT riot_id_lower FROM players_cache WHERE region = ? AND riot_id_lower IN (${riotIds.map(() => '?').join(',')})`,
      [region, ...riotIds]
    );
    const ladderSet = new Set(ladder.map((r) => r.puuid));
    const lookedSet = new Set(looked.map((r) => r.riot_id_lower));
    return named.filter((p) => ladderSet.has(p.puuid) || lookedSet.has((p.riot_id as string).toLowerCase()));
  } catch {
    return named;
  }
}
