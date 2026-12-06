-- Reader comments were removed from the site the same day they shipped (owner's call, 2026-12-06):
-- drop the table 0013 created. It never held a comment on production.
DROP INDEX IF EXISTS idx_comments_thread;
DROP INDEX IF EXISTS idx_comments_ip;
DROP TABLE IF EXISTS comments;
