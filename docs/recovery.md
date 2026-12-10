# Recovery runbook: D1 and bad deploys

Short on purpose. Database `metatft-db` (binding `DB`, about 6 GB), Worker `metatft-web`.

## A bad deploy (code, not data)

Roll the Worker back first, so bad code stops writing to D1:

```bash
npx wrangler versions list          # tag = commit SHA, message = commit subject (since 10/12/2026)
npx wrangler rollback               # back to the previous version; or: npx wrangler rollback <version-id>
```

Then fix forward on main. A rollback does not touch D1 or undo migrations.

## Restoring D1 (Time Travel)

What a restore does:

- It **overwrites the whole database in place** with its state at one minute in the past: every table, not
  one table. Every write after that point is gone (crawled matches, rebuilds, articles, translations,
  likes, chat logs).
- It cannot restore one table or one row. For that, export what you need first (below) and re-insert it.
- The window is limited (30 days on Workers Paid, 7 on Free); older points cannot be restored.

Steps:

1. Roll back the Worker if a deploy caused it (above).
2. Note the current point, so the restore itself can be undone:
   ```bash
   npx wrangler d1 time-travel info metatft-db              # prints the bookmark of "now": keep it
   ```
3. Optional, for rows you want to keep (small tables only; the full database is ~6 GB and a full export
   takes long and keeps D1 busy, so never during peak hours):
   ```bash
   npx wrangler d1 export metatft-db --remote --table=auto_articles --output=auto_articles.sql
   npx wrangler d1 export metatft-db --remote --table=api_snapshots --output=api_snapshots.sql
   ```
   Keep these files outside the repo: they hold production data (player ids, chat logs).
4. Find the bookmark of the time to go back to, then restore:
   ```bash
   npx wrangler d1 time-travel info metatft-db --timestamp=2026-12-10T01:00:00+07:00
   npx wrangler d1 time-travel restore metatft-db --bookmark=<bookmark>
   ```
   Undo: restore again with the bookmark from step 2.
5. Check: `curl -s https://metatft.cc/api/health` (and the tier list). The cron refills crawled data on its
   own; re-run anything else by hand (`POST /api/news/sync?patch=1` with the admin token for news).

## Migrations and CI

- CI applies D1 migrations only when `migrations/` changed since the commit of the last successful
  CI/CD run on main, i.e. what production runs (`scripts/ci-migrations-needed.sh`). A migration from a
  push whose run failed or was cancelled is still in the next run's range. When that commit cannot be
  looked up, CI applies.
- Migrations only move forward. Undoing one means a new migration, or a Time Travel restore (which also
  drops every write since).

## Monitoring

- Uptime monitors call `GET /api/health?strict=1`: 503 when data stops flowing (newest match over 2 h old,
  aggregate lag or a default tier list over 3 h, a rejected Riot key). Without `strict` it answers 200 with
  `ok: false`, which is what the CI smoke step reads (a stale tier list must not fail a deploy).
- Player lookups have their own limiter, `PLAYER_LOOKUP_RATE_LIMITER` (5 a minute per IP or IPv6 /64,
  `wrangler.jsonc`). Without the binding they fall back to `RIOT_RATE_LIMITER`.
