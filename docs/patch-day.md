# Patch day

What to do when a new patch of the live set comes out (19.2 → 19.3). A new set is a different job: [set-cutover-runbook.md](set-cutover-runbook.md).

```bash
npm run patch:check -- 19.3      # what is done, what is not, and the next command or file for each step
npm run patch:prepare -- 19.3    # the part a script can do; refuses to start before the game runs the patch
```

Without a number both take the patch at hand from `src/data/tft-schedule.json`. `patch:check` only reads. It judges from file contents, the dates in them, Riot's files and the live site, and exits with 1 until every step is done. `npm run -s patch:check -- 19.3 --json` gives the same as JSON; step ids never change.

## Before anything: is the patch live?

Games of Set 19 report no patch number, so the site files each one under its own label. **Ship the label too early and 19.2 games count as 19.3; ship it late and 19.3 games count as 19.2.** Neither is corrected later. The live build's number is in CommunityDragon's `export.json` (`game-live`). Data Dragon's number does not help: 16.24.1 was TFT 19.2, and the next year starts at 17.1.

## The day itself, in order

| Step | What to do | If skipped |
|---|---|---|
| `notes` | Read Riot's notes, usually out a day early. | Every number below comes from them. |
| `game-live`, `patch-label` | Once the game is on the patch, run `patch:prepare`. It sets the label in 3 files, starts the numbers file, and refreshes role items and augment text. | Games go to the wrong patch. |
| `site-label` | Run `npm run test:all` and deploy this first. Do not wait for the numbers. | Same, for every hour of delay. |
| `augment-text` | Paste the lines `patch:check` prints into `RIOT_TEXT` (`scripts/fix-set19-from-riot.mjs`), then `npm run fix:set19-riot -- --refresh`. New augments also go in `addedAugments`; ones Riot dropped go in `AUGMENTS_NOT_IN_RIOT_DATA` (`page-seo.ts`). | Augment pages show old numbers; new augments have no page. |
| `balance-numbers` | Write each changed number in `scripts/data/set19-patch-19-3-corrections.json` (19.2's file is the model), then `npm run fix:set19-riot`. What the site shows nowhere goes in `notApplied` with the reason. | Unit, trait and item pages, and Choncc, quote old numbers. |
| `locale-text` | After any change to the English numbers or texts: `npm run i18n:set19 -- --refresh` puts Riot's texts with our numbers into the 7 other languages and counts the lines Riot lacks; `npm run i18n:set19:translate` translates those (Claude Max plan, no API bill), then run the first command again. An off-meta comp added later takes the same two commands. Google indexes the champion, item, trait and augment pages in ko, ja, zh-tw, pt-br and es (`test:locale-indexing`), so an English line there shows in search. | The 7 languages quote old numbers; `test:set19-locale-text` stops the deploy. |
| `roster` | Add, remove or rename units, traits and items. To keep one Riot dropped, put its `apiName` in `notApplied`. | Pieces the site does not know disappear from comps. |
| `icons` | `npm run icons:set19 -- --channel latest --apply`, then look at the review sheet it writes. | Placeholder icons. |
| `role-items` | Done by `patch:prepare`. Run it again if the League client updates later. | Unit pages suggest the last patch's builds. |
| `game-rules` | Compare shop odds, XP and pool sizes with the notes, then set `SET19_RULES_REVIEWED_PATCH`. | The roll trainer warns that its rules are unchecked. |
| `cheat-sheet` | Compare every table with the notes, then set `CHEAT_SHEET_PATCH`. | The page and its Google title name the old patch. |
| `cheat-sheet-pictures` | `npx vite --port 5199`, then `node scripts/build-cheat-sheet-images.mjs`. Look at all 4. | Broken download buttons; `test:cheat-sheet` stops the deploy. |
| `patch-article` | The site writes one from Riot's Vietnamese notes. If none appears within hours, write it ([articles-guide.md](articles-guide.md)) and translate it. | Readers get no notice of the new patch, and the tier list links the old notes. |
| `augment-groups` | Say what each new augment gives in `src/data/augment-gives-set19.json`. | `test:augment-fit` stops the deploy. |
| `cosmetics` | `node scripts/build-tft-cosmetics.mjs` | New Tacticians and arenas are missing. |
| `next-date` | Put the next patch's date in the schedule with `"sure": true`. | The next check runs on a guess. |

## About four days later

These read recent games, so running them earlier mixes two patches.

| Step | What to do | If skipped |
|---|---|---|
| `augment-comps` | Go through `src/data/augment-comps-set19.json`, changed augments first. | A comp that left the site silently drops out of the suggestions. |
| `openers` | `node scripts/build-openers.mjs`, then `npm run test:comp-stage-boards`. | Early boards follow the last patch. |
| `match-lineups` | `node scripts/build-comp-match-lineups.mjs` lists how far each comp has moved. Update only the ones that did, never all at once. | Games are counted for the wrong comp. |
| `climb-guide` | Rewrite the guide from the new tier list, update the links that name the patch, translate. | Google shows a guide for the old patch. |

## What the check cannot see

- `test:set19-data` holds some 19.2 numbers on purpose (Yone, Vayne, Zeri, Sona). If the notes change one, update the test too.
- `augment-comps` goes by the date the file last changed, not by whether each pick was looked at again.
- A mid-patch update has no number of its own: add its changes to the patch's numbers file and run the refresh again.
- After the deploy: submit the changed pages to IndexNow, and ask for `/` to be indexed in Search Console.

"New" badges expire by date and need nothing.
