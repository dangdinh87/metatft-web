-- No query filters participants by (region, cluster_id) — comp stats come from the newest-boards sample
-- and comp_day_stats. The index still cost 2 billed D1 row writes per board (insert + retention delete).
DROP INDEX IF EXISTS idx_participants_region_cluster;
