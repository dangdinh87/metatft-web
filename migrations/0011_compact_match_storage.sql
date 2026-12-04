-- Compact match storage (2026-12-04). D1 bills every written row plus each index entry: a match cost
-- ~40 written rows (8 participants × row + PK + puuid + riot_id indexes). Now:
--   match_boards — one row per match holding its 8 boards (analysis sample, running totals)
--   player_games — one row per player per match, clustered on (region, riot id, time): player pages,
--                  search and the sitemap read it in key order; WITHOUT ROWID, no secondary index
-- ≈ 18 written rows per match. `participants` is no longer written; it stays (read by nothing) so a
-- rollback to the previous Worker still finds its old rows. Drop it in a later migration.

CREATE TABLE IF NOT EXISTS match_boards (
  match_id TEXT PRIMARY KEY,
  boards_json TEXT NOT NULL
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS player_games (
  region TEXT NOT NULL,
  riot_id_lower TEXT NOT NULL,
  game_datetime INTEGER NOT NULL,
  match_id TEXT NOT NULL,
  puuid TEXT NOT NULL,
  riot_id TEXT NOT NULL,
  placement INTEGER NOT NULL,
  cluster_id TEXT,
  units_json TEXT,
  PRIMARY KEY (region, riot_id_lower, game_datetime, match_id)
) WITHOUT ROWID;

-- Backfill from participants (one-time)
INSERT OR IGNORE INTO match_boards (match_id, boards_json)
SELECT match_id, json_group_array(json_object(
  'puuid', puuid, 'riot_id', riot_id, 'placement', placement, 'level', level,
  'gold_left', gold_left, 'damage_dealt', damage_dealt, 'cluster_id', cluster_id,
  'augments_json', augments_json, 'traits_json', traits_json, 'units_json', units_json))
FROM participants GROUP BY match_id;

INSERT OR IGNORE INTO player_games (region, riot_id_lower, game_datetime, match_id, puuid, riot_id, placement, cluster_id, units_json)
SELECT p.region, LOWER(p.riot_id), COALESCE(m.game_datetime, 0), p.match_id, p.puuid, p.riot_id, p.placement, p.cluster_id, p.units_json
FROM participants p JOIN matches m ON m.match_id = p.match_id
WHERE p.riot_id IS NOT NULL AND p.riot_id <> '';

-- Unused: every reader now goes through match_boards / player_games
DROP INDEX IF EXISTS idx_participants_puuid;
DROP INDEX IF EXISTS idx_participants_region_riot_id_lower;
