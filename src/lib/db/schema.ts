export type DbParam = string | number | null;

export interface MatchRow {
  match_id: string;
  region: string;
  game_datetime: number | null;
  game_length: number | null;
  game_version: string | null;
  patch: string | null;
  queue_id: number | null;
  tft_set_number: number | null;
  raw_json: string;
  ingested_at: number;
}

export interface StoredParticipantUnit {
  champId: string;
  rawId?: string;
  stars: 1 | 2 | 3;
  cost: number;
  items: string[];
  isSummon?: boolean;
  luxElement?: string;
  row: number;
  col: number;
}

export interface StoredParticipantTrait {
  apiName: string;
  name: string;
  numUnits: number;
  style: number;
  tierCurrent: number;
}

export interface ParticipantRow {
  match_id: string;
  puuid: string;
  riot_id: string | null;
  region: string;
  placement: number;
  level: number | null;
  gold_left: number | null;
  damage_dealt: number | null;
  cluster_id: string | null;
  augments_json: string | null;
  traits_json: string | null;
  units_json: string | null;
}

export interface MetaClusterRow {
  region: string;
  cluster_id: string;
  tier_filter: string;
  payload_json: string;
  games_sampled: number;
  avg_place: number;
  updated_at: number;
}

export interface EntityStatDbRow {
  region: string;
  entity_type: string;
  entity_id: string;
  payload_json: string;
  games: number;
  avg_place: number;
  updated_at: number;
}

export interface PlayerCacheRow {
  region: string;
  riot_id_lower: string;
  puuid: string | null;
  riot_id: string | null;
  tier: string | null;
  lp: number | null;
  profile_json: string;
  updated_at: number;
}

export interface SyncStateRow {
  region: string;
  last_sync_at: string | null;
  matches_count: number;
  participants_count: number;
  is_syncing: number;
  last_error: string | null;
}

export interface CrawlPlayerRow {
  region: string;
  puuid: string;
  tier: string;
  lp: number;
  last_crawled_at: number;
  updated_at: number;
}

export const INIT_SQL_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS matches (
    match_id TEXT PRIMARY KEY,
    region TEXT NOT NULL,
    game_datetime INTEGER,
    game_length REAL,
    game_version TEXT,
    patch TEXT,
    queue_id INTEGER,
    tft_set_number INTEGER,
    raw_json TEXT NOT NULL,
    ingested_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_matches_region_queue_time
    ON matches (region, queue_id, game_datetime DESC)`,
  `CREATE TABLE IF NOT EXISTS participants (
    match_id TEXT NOT NULL,
    puuid TEXT NOT NULL,
    riot_id TEXT,
    region TEXT NOT NULL,
    placement INTEGER NOT NULL,
    level INTEGER,
    gold_left INTEGER,
    damage_dealt INTEGER,
    cluster_id TEXT,
    augments_json TEXT,
    traits_json TEXT,
    units_json TEXT,
    PRIMARY KEY (match_id, puuid)
  )`,
  // (idx_participants_region_cluster dropped in migrations/0010: unused, 2 billed writes per board)
  `DROP INDEX IF EXISTS idx_participants_region_cluster`,
  `CREATE TABLE IF NOT EXISTS meta_clusters (
    region TEXT NOT NULL,
    cluster_id TEXT NOT NULL,
    tier_filter TEXT NOT NULL DEFAULT 'CHALLENGER',
    payload_json TEXT NOT NULL,
    games_sampled INTEGER NOT NULL,
    avg_place REAL NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (region, cluster_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_meta_clusters_region_tier
    ON meta_clusters (region, tier_filter, avg_place ASC)`,
  `CREATE TABLE IF NOT EXISTS entity_stats (
    region TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    games INTEGER NOT NULL,
    avg_place REAL NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (region, entity_type, entity_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_entity_stats_region_type
    ON entity_stats (region, entity_type, avg_place ASC)`,
  `CREATE TABLE IF NOT EXISTS players_cache (
    region TEXT NOT NULL,
    riot_id_lower TEXT NOT NULL,
    puuid TEXT,
    riot_id TEXT,
    tier TEXT,
    lp INTEGER,
    profile_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (region, riot_id_lower)
  )`,
  `CREATE TABLE IF NOT EXISTS sync_state (
    region TEXT PRIMARY KEY,
    last_sync_at TEXT,
    matches_count INTEGER NOT NULL DEFAULT 0,
    participants_count INTEGER NOT NULL DEFAULT 0,
    is_syncing INTEGER NOT NULL DEFAULT 0,
    last_error TEXT
  )`,
  // Ladder roster the crawler rotates through: all of Master+ plus a paged sample of every lower tier
  `CREATE TABLE IF NOT EXISTS crawl_players (
    region TEXT NOT NULL,
    puuid TEXT NOT NULL,
    tier TEXT NOT NULL,
    lp INTEGER NOT NULL DEFAULT 0,
    last_crawled_at INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (region, puuid)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_crawl_players_rotation
    ON crawl_players (region, tier, last_crawled_at ASC)`,
  // Where the lower-tier ladder paging left off (tier/division/page step index)
  `CREATE TABLE IF NOT EXISTS crawl_ladder_cursor (
    region TEXT PRIMARY KEY,
    step INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  )`,
  // Discovered match IDs waiting to be fetched (status 0) or known-irrelevant, e.g. non-ranked (status 1).
  // rank_level = ladder tier of the player the match was found through (see src/lib/rank-brackets.ts)
  `CREATE TABLE IF NOT EXISTS crawl_match_queue (
    match_id TEXT PRIMARY KEY,
    region TEXT NOT NULL,
    rank_level INTEGER NOT NULL,
    status INTEGER NOT NULL DEFAULT 0,
    discovered_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_crawl_match_queue_pending
    ON crawl_match_queue (region, status, discovered_at DESC)`,
  // Rank level of each stored match; matches without a row are left out of the meta stats
  `CREATE TABLE IF NOT EXISTS match_rank (
    match_id TEXT PRIMARY KEY,
    rank_level INTEGER NOT NULL
  )`,
  // (one-time backfill of pre-tagging matches lives in migrations/0002 — run it once on local DBs too)
  `CREATE INDEX IF NOT EXISTS idx_matches_region_set_queue
    ON matches (region, tft_set_number, queue_id, game_datetime DESC)`,
  // Precomputed analytics per rank bracket (supersede meta_clusters / entity_stats)
  `CREATE TABLE IF NOT EXISTS meta_clusters_by_rank (
    region TEXT NOT NULL,
    bracket TEXT NOT NULL,
    cluster_id TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    games_sampled INTEGER NOT NULL,
    avg_place REAL NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (region, bracket, cluster_id)
  )`,
  `CREATE TABLE IF NOT EXISTS entity_stats_by_rank (
    region TEXT NOT NULL,
    bracket TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    games INTEGER NOT NULL,
    avg_place REAL NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (region, bracket, entity_type, entity_id)
  )`,
  // Auto-written /news articles (migrations/0003); only status 'published' rows are shown
  `CREATE TABLE IF NOT EXISTS auto_articles (
    riot_key TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    meta_json TEXT,
    body_md TEXT,
    last_error TEXT,
    published_at TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_auto_articles_status
    ON auto_articles (status, published_at DESC)`,
  // Translations of auto-written articles, one row per slug + language (migrations/0007)
  `CREATE TABLE IF NOT EXISTS auto_article_translations (
    slug TEXT NOT NULL,
    lang TEXT NOT NULL,
    status TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    source_hash TEXT NOT NULL,
    meta_json TEXT,
    body_md TEXT,
    last_error TEXT,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (slug, lang)
  )`,
  // Rank / LP history per ladder player, one row per ~6h at most (migrations/0005)
  `CREATE TABLE IF NOT EXISTS rank_snapshots (
    puuid TEXT NOT NULL,
    region TEXT NOT NULL,
    tier TEXT NOT NULL,
    rank TEXT,
    lp INTEGER NOT NULL,
    captured_at INTEGER NOT NULL,
    PRIMARY KEY (puuid, region, captured_at)
  )`,
  // What the distribution cron already posted (new articles, weekly top comps); one row per post key (migrations/0005)
  `CREATE TABLE IF NOT EXISTS distribution_state (
    post_key TEXT PRIMARY KEY,
    posted_at INTEGER NOT NULL,
    channels TEXT
  )`,
  // Last good Riot-backed answer per endpoint key, served when Riot is unreachable (migrations/0008)
  `CREATE TABLE IF NOT EXISTS api_snapshots (
    key TEXT PRIMARY KEY,
    body_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  // Per-day comp totals for the recency-weighted tier list + ledger of folded matches (migrations/0009)
  `CREATE TABLE IF NOT EXISTS comp_day_stats (
    region TEXT NOT NULL,
    set_number INTEGER NOT NULL,
    day INTEGER NOT NULL,
    patch TEXT NOT NULL,
    rank_level INTEGER NOT NULL,
    cluster_id TEXT NOT NULL,
    games INTEGER NOT NULL,
    p1 INTEGER NOT NULL, p2 INTEGER NOT NULL, p3 INTEGER NOT NULL, p4 INTEGER NOT NULL,
    p5 INTEGER NOT NULL, p6 INTEGER NOT NULL, p7 INTEGER NOT NULL, p8 INTEGER NOT NULL,
    PRIMARY KEY (region, set_number, day, patch, rank_level, cluster_id)
  )`,
  `CREATE TABLE IF NOT EXISTS comp_day_folded (
    match_id TEXT PRIMARY KEY
  )`,
  // Per-day totals of comp detail blocks (stars, builds, items) + their own fold ledger (migrations/0016)
  `CREATE TABLE IF NOT EXISTS comp_day_details (
    region TEXT NOT NULL,
    set_number INTEGER NOT NULL,
    day INTEGER NOT NULL,
    rank_level INTEGER NOT NULL,
    cluster_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    unit_id TEXT NOT NULL,
    item_key TEXT NOT NULL,
    games INTEGER NOT NULL,
    place_sum INTEGER NOT NULL,
    PRIMARY KEY (region, set_number, day, rank_level, cluster_id, kind, unit_id, item_key)
  )`,
  `CREATE TABLE IF NOT EXISTS comp_detail_folded (
    match_id TEXT PRIMARY KEY
  )`,
  // Choncc chat log (migrations/0012_assistant_chats.sql)
  `CREATE TABLE IF NOT EXISTS assistant_chats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at INTEGER NOT NULL,
    conv TEXT NOT NULL,
    turn INTEGER NOT NULL,
    lang TEXT NOT NULL,
    region TEXT NOT NULL,
    path TEXT NOT NULL,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    source TEXT NOT NULL,
    focus TEXT,
    unclear TEXT,
    ms INTEGER NOT NULL,
    complete INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_assistant_chats_created ON assistant_chats (created_at)`,
  // Likes on /bai-di (migrations/0015_offbeat_likes.sql)
  `CREATE TABLE IF NOT EXISTS offbeat_likes (
    comp_id TEXT NOT NULL,
    voter TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (comp_id, voter)
  ) WITHOUT ROWID`,
  `CREATE INDEX IF NOT EXISTS idx_matches_ingested_at ON matches (ingested_at)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_set_queue_time ON matches (tft_set_number, queue_id, game_datetime DESC)`,
  // Compact match storage (migrations/0011): one row of boards per match + per-player game rows
  `CREATE TABLE IF NOT EXISTS match_boards (
    match_id TEXT PRIMARY KEY,
    boards_json TEXT NOT NULL
  ) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS player_games (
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
  ) WITHOUT ROWID`,
  `DROP INDEX IF EXISTS idx_participants_puuid`,
  `DROP INDEX IF EXISTS idx_participants_region_riot_id_lower`,
];

/**
 * One-time copy for local DBs created before migration 0011 (participants → match_boards / player_games).
 * Local SQLite only: D1 got these tables from its migrations. On D1 they ran in every isolate's init batch
 * (~9,500 times a day) and each run scanned all of participants whatever the NOT EXISTS guard said:
 * ~140k rows read a run, 1.3B of D1's 1.7B rows read a day (08/12), on track to pass the 25B monthly
 * allowance by the 13th.
 */
export const LOCAL_BACKFILL_SQL_STATEMENTS: string[] = [
  `INSERT OR IGNORE INTO match_boards (match_id, boards_json)
    SELECT match_id, json_group_array(json_object(
      'puuid', puuid, 'riot_id', riot_id, 'placement', placement, 'level', level,
      'gold_left', gold_left, 'damage_dealt', damage_dealt, 'cluster_id', cluster_id,
      'augments_json', augments_json, 'traits_json', traits_json, 'units_json', units_json))
    FROM participants
    WHERE NOT EXISTS (SELECT 1 FROM match_boards LIMIT 1)
    GROUP BY match_id`,
  `INSERT OR IGNORE INTO player_games (region, riot_id_lower, game_datetime, match_id, puuid, riot_id, placement, cluster_id, units_json)
    SELECT p.region, LOWER(p.riot_id), COALESCE(m.game_datetime, 0), p.match_id, p.puuid, p.riot_id, p.placement, p.cluster_id, p.units_json
    FROM participants p JOIN matches m ON m.match_id = p.match_id
    WHERE p.riot_id IS NOT NULL AND p.riot_id <> '' AND NOT EXISTS (SELECT 1 FROM player_games LIMIT 1)`,
];

export const INIT_SCHEMA_SQL = [...INIT_SQL_STATEMENTS, ...LOCAL_BACKFILL_SQL_STATEMENTS].map((s) => `${s};`).join('\n\n');
