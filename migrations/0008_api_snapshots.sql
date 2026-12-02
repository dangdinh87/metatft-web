-- Last good answer of an endpoint that needs the Riot key (e.g. 'leaderboard:VN2'), served with
-- stale: true when Riot can't be reached (expired dev key, rate limit, outage).
CREATE TABLE IF NOT EXISTS api_snapshots (
  key TEXT PRIMARY KEY,
  body_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
