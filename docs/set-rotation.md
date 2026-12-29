# Set rotation and patches

How metatft.cc keeps working, and keeps its rankings, across patches and sets.

## What is automatic

| When | What happens | Where |
|---|---|---|
| New patch inside a set (18.7 → 18.8) | **Not in Set 19: follow [patch-day.md](patch-day.md).** Games of the Unreal client report no version, so the patch number has to be changed by hand. When games do report one (`game_version`), the live dataset adopts it in place, so titles, H1, FAQ and JSON-LD say "18.8" within one cron run (15 min), with no deploy. Only a newer patch is adopted. | `adoptObservedPatch` in `src/data/gameData.ts`, called from `getMetaSyncStatus` (server) and the comps fetch (browser) |
| New set released on live servers before our deploy | Ranked games of any set ≥ the live set are stored. Analytics stay scoped to the live set, so the new set's games wait in D1 and its tier list has data from the first hour after the switch deploy. | crawl loop in `src/lib/clustering/meta-engine.ts` |
| Champion / trait / augment leaves the game | Its old URL 301s to the hub (`/champions`, `/traits`…), so backlinks and rankings pass on instead of a 404. | `retiredDetailFallbackPath` in `src/lib/seo/site-routes.ts` |
| Comp drops out of the meta | Its URL 302s to the tier list (it can come back). | same |
| Every set | URLs never contain a set or patch number (`/`, `/champions/ahri`), so the same URLs collect links season after season. Slugs come from English names, so a returning champion gets its old URL back. | `src/lib/seo/entity-slugs.ts` |

## Switch checklist (new set goes live)

Do it on launch day. Freshness is the main ranking factor for meta queries.

1. Data: regenerate the new set's dataset from CommunityDragon. `scripts/extract-cdragon.mjs` is written for Set 18 (`OUT_PATH`, the `TFTSet18` mutator, set name, `patchLabel`), so copy or adjust it for the new set. Then run `npm run i18n:entities` and `node scripts/build-art-thumbs.mjs`.
2. `src/data/set-registry.ts`: mark the new set `live` and the old one as not live (or remove it).
3. `src/data/set-datasets.ts`: statically import the new live set, and turn the old one into a lazy loader or drop it.
4. `index.html`: point the two backdrop `preload` links at `/art/ambient/set{N}-*.webp`.
5. `npm run check`, then `npm run deploy`, then rebuild analytics: `POST /api/tft/sync` `{"region":"VN2","rebuild":true}` with the admin Bearer token.
6. Submit the changed hubs to IndexNow (`/`, `/champions`, `/traits`, `/augments`, `/items`) and request indexing of `/` in Search Console.

## Keep the Riot key valid

A dev key expires every 24 h. When it expires, the crawl stops, patch adoption stops and the data goes stale. Use a production key (`wrangler secret put RIOT_API_KEY`).
