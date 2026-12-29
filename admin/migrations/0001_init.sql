-- The admin's own store. One row per number per Vietnamese day; `metric` says what it counts, `key` which one.
CREATE TABLE IF NOT EXISTS daily (
  metric TEXT NOT NULL,           -- "rum.visits.source"
  day TEXT NOT NULL,              -- "2026-12-28", Vietnamese day
  key TEXT NOT NULL,              -- "Facebook"; '' for a total
  value REAL NOT NULL,
  PRIMARY KEY (metric, day, key)
) WITHOUT ROWID;

-- Whether a source gave a whole day. A missing or failed day is shown as "Chưa đọc được", never as 0
CREATE TABLE IF NOT EXISTS days (
  source TEXT NOT NULL,           -- rum | ga | own | video | gsc
  day TEXT NOT NULL,
  state TEXT NOT NULL,            -- full | partial | failed
  at INTEGER NOT NULL,
  PRIMARY KEY (source, day)
) WITHOUT ROWID;

-- Latest answer of everything that is a state, not a count. A failed read keeps the last good body and adds `error`
CREATE TABLE IF NOT EXISTS snapshots (
  name TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  at INTEGER NOT NULL,
  error TEXT,
  error_at INTEGER
);
