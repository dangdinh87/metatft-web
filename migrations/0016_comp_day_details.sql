-- Per-day totals of comp detail blocks (stars, item builds, items and who holds them) over every stored
-- match, so a comp's details are not limited to the newest-boards sample (src/lib/stats/comp-day-details.ts).
CREATE TABLE IF NOT EXISTS comp_day_details (
  region TEXT NOT NULL,
  set_number INTEGER NOT NULL,
  day INTEGER NOT NULL,           -- UTC epoch day of game_datetime
  rank_level INTEGER NOT NULL,    -- match_rank level (0 = untagged)
  cluster_id TEXT NOT NULL,
  kind TEXT NOT NULL,             -- b board · s stars · c a unit's full items (holders / items read from these)
  unit_id TEXT NOT NULL,
  item_key TEXT NOT NULL,
  games INTEGER NOT NULL,
  place_sum INTEGER NOT NULL,
  PRIMARY KEY (region, set_number, day, rank_level, cluster_id, kind, unit_id, item_key)
);

-- Rows older than KEEP_DAYS are deleted per (region, set_number) on the primary key's prefix: no index on day
-- (every upsert would write it too)

-- Ledger of matches already counted into comp_day_details
CREATE TABLE IF NOT EXISTS comp_detail_folded (
  match_id TEXT PRIMARY KEY
);
