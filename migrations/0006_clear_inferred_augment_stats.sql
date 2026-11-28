-- Riot's match API does not report augments, and older builds filled in guessed ones (comp guide picks
-- plus a hash) before counting them. Those cached rows are fabricated, so clear them; the next rebuild
-- only stores augment stats that come from real board augments (none today).
DELETE FROM entity_stats_by_rank WHERE entity_type = 'augments';
DELETE FROM entity_stats WHERE entity_type = 'augments';
