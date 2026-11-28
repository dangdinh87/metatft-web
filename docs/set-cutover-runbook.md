# Set cutover runbook (new live set)

How the live set changes, using Set 18 to Set 19 (launch 2 Dec 2026) as the worked example. The change
is one commit; everything below is what it contains, how to ship it and how to undo it.

## Before launch day

- Merge the WIP that holds `retiredDetailFallbackPath` / `canonicalRedirectPath` (`site-routes.ts`,
  `worker/index.ts`) first. Without it, old Set 18 champion / trait / augment / item URLs answer 404
  (noindex) instead of 301 to their hub, and indexed comps 404 instead of 302 to the tier list.
- `src/data/` is **gitignored** (the root `.gitignore` line `data/` also matches `src/data/`). The cutover
  commit force-adds only the files it changes there (`set-registry.ts`, `set-datasets.ts`, `tft-set19.json`,
  `meta-comps-set19.json`, `meta-comps-set19-coaching-en.json`), so they show as whole-file additions in the
  diff (the JSON change itself is 2 label strings plus the PBE suffix / tag on each of the 48 comps).
  The rest of `src/data/` is untracked.
  Fix it with `/data/` in `.gitignore` and commit `src/data/`; until then deploy from the checkout that has the
  files (a fresh clone cannot build).
- Do not deploy early. Until Riot's ranked queue is on Set 19, the crawler still sees Set 18 games, and the
  analysis is scoped to the live set, so an early deploy shows seed comps instead of real Set 18 stats.

## What the commit changes

1. `src/data/set-registry.ts`: Set 19 `status: 'live'`, Set 18 `status: 'archive'` (new status: reachable via
   `?set=18` and the set picker, lazy chunk, no SEO pages). No `pbe` entry, so `PBE_SET` is undefined and
   everything keyed on it switches off: the sitemap entry, `llms.txt` line, home FAQ entry, footer link.
   A saved localStorage choice only sticks for a PBE set, so visitors who once picked Set 18 land on Set 19.
2. `src/data/set-datasets.ts`: Set 19 is the static import (first bundle), Set 18 is a loader.
3. `index.html`: LCP preload points at `set19-*.webp`; the inline backdrop script has `LIVE` / `ARCHIVE` / `PBE`
   constants (keep them in step with `SETS`).
4. `/pbe` with no PBE set: 302 to the same locale's tier list (`retiredPbeRedirect` in `page-seo.ts`, used by
   `worker/index.ts` and the dev/preview server). 302 because the hub returns with the next PBE set and
   browsers cache a 301 for good.
5. Set 19 data without PBE wording: dataset `patchLabel` / `patchLabelEn`, comp subtitles and `PBE` tags,
   `build-set19-provisional.mjs` (so a regenerate keeps it), VI home description, the 7 locale dictionaries
   (`footer.tagline`, `sync.bootstrap`). `provisional: true` stays on the dataset: it is provenance, not a label.
6. `SetBackdrop.tsx` fallback art follows the live set; `meta-engine.ts` no longer defaults a match without
   `tft_set_number` to Set 18 (it becomes set 0 and is ignored); `sync.ts` resolves ids against the active
   dataset instead of a hardcoded JSON import; `TeamBuilderPage` download name uses the set number;
   `App.tsx` carries `?set=` for any non-live set and hides the live FAQ on the archive.
7. `public/brand/og-default.jpg`: share card on Riot's Set 19 key art (was Set 18 forest art).
8. Archive UI: Navbar "Archive" badge, comps header note, footer tagline, phrasebook entries (7 locales).
9. `npm run verify-set` (`scripts/verify-set-cutover.ts`): offline checks for the next cutover too.

## Ship

```bash
npm run check          # typecheck + lint + build
npm run verify-set     # registry, id resolution, comps, ingest + clustering on a temp DB
npm run deploy         # build + wrangler deploy (no D1 migration needed)
```

Then trigger a sync so Set 19 matches start landing (`POST /api/tft/sync` with the admin bearer token, body
`{"region":"VN2"}`; add `"rebuild": true` to re-cluster stored matches). Stored Set 18 matches and clusters stay
in D1 and are never served: every read is scoped to the live set number and stored cluster rows are skipped
while the live set has 0 matches (the site shows the seed comps until the first Set 19 games arrive).

Optional: IndexNow ping for `/`, `/en`, `/champions`, `/traits`, `/items`, `/augments`.

## Verify

- `curl -sI https://metatft.cc/pbe` gives 302 to `/`; `/en/pbe` to `/en`.
- `/`, `/en`, `/champions`, `/traits`, `/items`, `/augments`, a champion, a comp: 200, titles say Set 19 / 19.1.
- A Set 18 only champion (e.g. `/champions/karma`): 301 to `/champions`. A dead comp id: 302 to `/`.
- `/sitemaps/vi.xml` has no `/pbe`; `/llms.txt` says Set 19 and has no PBE line.
- `/?set=18` renders the archive (Archive badge, "Mùa 18" tier list); `/` shows Set 19 with no PBE text.
- After the first sync: do the raw ids Riot sends exist in `tft-set19.json`? Set 19 apiNames were built from
  Riot's overview and PBE data, not from live match payloads. List what the matches really contain and diff it
  with `jq -r '.champions[].apiName' src/data/tft-set19.json`:

  ```sql
  SELECT json_extract(u.value, '$.rawId') AS raw_id, COUNT(*) AS n
  FROM participants p JOIN matches m ON m.match_id = p.match_id, json_each(p.units_json) u
  WHERE m.tft_set_number = 19 GROUP BY raw_id ORDER BY n DESC;
  ```

  (`npx wrangler d1 execute metatft-db --remote --command "..."`). Same idea for traits (`traits_json`, `$.apiName`).
  Any id not in the dataset is dropped from boards and comps; fix with an alias, not by loosening the resolver.

## Not in the commit (files that only exist in the WIP tree)

After the WIP lands, also: Set 19 launch page (`src/components/set19/*`, `src/lib/set19/*`, `/set-19`): the
"Set 19 comps on the PBE" link points at `/pbe` (now a redirect) and the copy says "provisional, may change
before the set goes live" (`set19-copy.ts`, `UnlockTracker.tsx`); the home teaser removes itself on 9 Dec
(`SET19_TEASER_END_MS`). Articles (`src/content/articles/**`) are untouched.

## Roll back

`git revert <cutover commit>` and `npm run deploy`. Nothing in D1 changes either way: matches are tagged with
`tft_set_number`, so Set 18 reads work again at once and the Set 19 rows wait. Cloudflare edge HTML is keyed by
build, so the revert is not served stale. Visitors' saved choice is not an issue (only PBE choices persist).

## Next cutover (Set 20)

Same steps: add the Set 20 data + comps files, flip `SETS`, swap the static import and the loader in
`set-datasets.ts`, update `LIVE` / `ARCHIVE` / `PBE` in `index.html` and the preload links, add the
`set20-*.webp` art to `SetBackdrop.tsx`, run `npm run verify-set`. Archive more than one old set only if the
extra chunks are worth it (each is ~0.8 MB raw, fetched on demand).
