# Roll Academy lead review response

PR [#3](https://github.com/dangdinh87/metatft-web/pull/3) head `1696419` is the reference for this correction. GitHub's public review endpoints did not expose a separately recorded review commit. The feedback and three-size smoke results came from the Lead notes supplied with the request.

| Feedback | Cause and resolution | Files |
| --- | --- | --- |
| Trait names broke inside a word at compact sizes | Restored the existing text fitting and word-boundary wrapping. The tally has an independent grid track. The row exposes the full localized name and description. | `ImmersiveRound.tsx`, `immersive-round.css`, `academy-layout.css` |
| Observatory background was unused | Removed the retired 70,870-byte WebP after checking runtime, styles, configuration, catalog and preload paths. Historical documentation points to its original commit or describes it as retired. | `public/art/roll-academy/observatory-stage.webp` and historical reports |
| Default background size referred to Observatory | Basalt Foundry is the current default at 145,984 bytes (145.984 kB, 142.56 KiB). The historical session numbers and the distinction between the two assets are preserved. | `phase4/PERFORMANCE_REPORT.md` and related notes |
| Start new players in Training | Changed the fallback to Training. Both explicit stored values remain valid in the current and legacy settings. The existing menu toggle still persists the selected mode. | `academy-storage.ts`, settings tests |
| Immersive suppressed target highlighting | Removed the layout-dependent gate. The setting, run-level option and existing difficulty rules still control highlights. | `ImmersiveRound.tsx`, settings tests |
| Direct pickup was hard to discover | Added a labeled toggle in the top HUD. The round button and menu entry share the same state. Its hint explains direct click and right-click movement. | `RollAcademyPage.tsx`, `ImmersiveRound.tsx`, `academy-layout.css` |
| Capacity number was too large and loot crossed it | Moved the smaller Immersive indicator to the top edge of the board container. Its pointer events remain disabled. The Training banner keeps its own readout. | `academy-perspective.css` |
| Estimated shop odds crowded XP | Added spacing in the desktop Training economy row. Odds stay on one line and keep the estimated label. | `academy-layout.css` |
| Icon-only shop actions needed keyboard help | Added localized hover and keyboard-focus hints for lock, sell and deploy. Sell and deploy read the active shortcut mappings. | `AcademyShopBand.tsx`, `academy-layout.css` |

The reviewed Blue Orb code and reward mechanics are unchanged by this follow-up. The local checkpoint `checkpoint/roll-academy-lead-1696419` preserves the reviewed PR head.

The follow-up changes seven Academy source files listed above, the preferences coverage in `scripts/test-roll-academy.ts`, and removes the single retired background. Documentation also updates `layout-review/{QA_REPORT,REFERENCE_AUDIT}.md` and `phase4/{ASSET_LICENSE_REGISTRY,DESIGN_SPEC,FINAL_REPORT,KNOWN_LIMITATIONS,PERFORMANCE_REPORT,TEST_RESULTS}.md`. Source media and local QA captures are excluded from the commit.

## Regression record

| Check | Local result |
| --- | --- |
| `npm run check` | PASS. TypeScript and Vite build completed. Lint reported the four existing warnings. |
| Academy engine, movement, projection, item scenarios and integration | 103 pass, 0 failed assertions and 2 cancellations in the combined suite. The existing Set 18 archive case holds a pending promise. A separate run passed the VI/EN SSR and sitemap case after it, for 104 of 105 cases individually verified. |
| Preferences | PASS. New, current and legacy profiles, both modes and highlight values, mode updates and unrelated preferences are covered by five storage tests. |
| Trait names | PASS. Chrome rendered the trait JSX and HUD CSS with all 47 Set 19 trait names in two locales at all four review widths. Across 376 cases, no word broke and counts stayed within their own cells. The fixture deliberately used the wide tally `2/10`. |
| Champion Assets | 5 of 6 pass. The inherited Set 18 archive champion test fails. |
| Article Markdown, translation, patch watcher, composition signals, S+ consensus, SEO and role items | PASS. 11/11, 6/6, 12/12, 3/3, 7/7, 5/5 and 4/4, respectively. |
| Set verification and local SQLite | 21 checks pass including Set 19-only aggregation with fixture data. Windows cleanup exits with `EBUSY` when deleting the temporary SQLite file. |
| Set 19 catalog | PASS. The Wiki comparison covered 94 units and 47 traits. It reported the same 14 documented differences. |
| Homepage and Academy SSR | PASS. The VI and EN homepage and Academy routes return 200 on the local build. Home uses the existing composition implementation. Live Ranked Featured and D1 were not tested. |
| Item Lab | NOT TESTED. Neither PR #3 nor upstream main contains the Item Lab route. The implementation is on a separate local feature branch. |

The local terminal logs are under `.cache/roll-academy-lead-fix/regression/`. The trait fixture report is under `.cache/roll-academy-lead-review/traits/`.

## Browser evidence

- [Final local preview](http://127.0.0.1:5253/roll-academy) uses the built Academy bundle `RollAcademyPage-gcAPuu4U.js`. The baseline bundle is `RollAcademyPage-BHY69c2z.js`.
- The matched browser runs used the official exercise UI on the published PR build and local review build. They covered VI and EN at 1920×1080, 1600×900, 1366×768 and 1280×720. In Training the estimated odds label stayed on one line with a separate XP gap. The HUD and menu pickup toggles stayed synchronized. Clicking a landed gold orb with direct pickup enabled awarded six gold.
- At 1280×720 the measured XP-to-odds gap increased from 5.1 px to 13.4 px in both locales. The Immersive capacity font went from 38.2 px to 15.1 px.
- Capacity passed 0/8, 1/8, 8/8 and 8/9. In the crowded check, the indicator intersected zero portraits or resting loot. Native fullscreen exit retained state. Resize kept the tactician's logical position and all 37 board and bench targets. The final preview served Basalt Foundry with HTTP 200 and `image/webp`. No runtime reference to the retired Observatory file remains. The Academy controls run recorded zero HTTP errors for the Academy artwork.
- The focused exercise collected all seven drops, rolled while moving, selected both armories, crafted and equipped an item, and checked against duplicate claims. The full-rack check kept a two-item reward pending until two slots were free, then applied it once. The review screenshots and browser JSON are under `.cache/roll-academy-lead-fix/`.
- The final build showed the three shop hints on hover and the sell hint on keyboard focus at 1280×720 in both locales. The English browser test kept Katarina highlighted after switching to Immersive, then kept highlight off across both modes, replay and reload. It also displayed the configured S and A shortcuts after remapping. The QA composite is `lead-review-qa.webp`. The full-size highlight frame is `after/en-1366-immersive-highlight.png`.

## Performance investigation

The matched local Chromium 158 headless run used 1920×1080 at DPR 1, the same seed, quality and 90-second exercise, and warm-up before four timed windows in Training, Immersive, Immersive and Training order. Each build completed more than five active minutes. The same harness issued D, real unit drags, right-click movement and proximity pickups. The two runs were serial. Some unrelated local QA overlapped the early windows. The workload schedule matched, while actual input counts differed.

| Metric | PR #3 head `1696419` | Review fix | Status |
| --- | ---: | ---: | --- |
| Active time | 307.94 s | 307.84 s | PASS |
| rAF p50 / p95 / p99 | 8.0 / 16.4 / 34.6 ms | 8.0 / 16.3 / 37.5 ms | PASS for the 16.7 ms p95 budget |
| Roll-to-gold DOM p50 / p95 / p99 | 40.3 / 61.2 / 133.4 ms | 36.3 / 103.7 / 122.5 ms | FAIL for the 50 ms p95 target |
| Training rAF / roll p95 | 16.7 / 55.1 ms | 16.4 / 76.4 ms | Roll target FAIL |
| Immersive rAF / roll p95 | 16.2 / 76.6 ms | 16.2 / 106.3 ms | Roll target FAIL |
| Mean callback cadence | 104.06/s | 101.01/s | Headless callbacks |
| Long tasks | 39 / 2.552 s | 51 / 3.867 s | Higher in this run |
| Mean renderer-thread CPU | 42.34% | 47.25% | Higher in this run |
| Mean style / layout time per window | 9.45 / 1.15 s | 9.67 / 1.24 s | Higher in this run |
| Heap after final GC | 11.04 MB | 11.10 MB | Measured |
| DOM nodes at window ends | 1,837–1,929 | 1,820–1,936 | Measured |
| React root commits | 2,680 | 2,809 | Production root hook |
| Roll samples / drags / rewards | 129 / 44 / 28 | 145 / 50 / 28 | All four reward waves completed |

In the matching Immersive endpoint samples there were 18→17 filter nodes, zero backdrop filters, 17 shadow nodes and 21 particle elements in each build. Both builds use the identical Basalt Foundry file. The new FitName observers perform a fit read on mount, text change and resize, and add word spans in the rail. These are candidates for a component-level trace. The aggregate counters do not isolate their contribution or attribute the input tail to a specific component. The higher p95 is visible in both layout summaries. Matching the first N inputs in each corresponding window to 129 per build still gave 61.2→105.4 ms p95. Contention and actual input timing limit attribution. A headed trace with a fixed count of accepted input events is still needed for the release performance gate.

The measurement, per-window data and harness are under `.cache/roll-academy-lead-fix/performance/`. Both earlier 30-input reviews at 1366×768 report the same 7.2→13.8 ms callback p95. The Phase 4 pair was `a67e6c4`→`231f50e`. The Blue Orb pair was `0fb66c4`→`b4ddcc5` before rebasing. The review note did not identify which short sample it cited. Neither period serves as the baseline for this report.

Short headless smoke pairs exercised both modes at the other two performance viewports. These samples are around 30 seconds per build and contain 11–12 rolls, so the reported p95 is the maximum roll sample. They are supplemental to the long 1920×1080 run.

| Viewport | Samples before / after | rAF p95 before / after | Roll p95 before / after |
| --- | ---: | ---: | ---: |
| 1366×768 | 11 / 11 | 23.8 / 17.2 ms | 161.7 / 42.0 ms |
| 1280×720 | 11 / 12 | 17.2 / 18.7 ms | 50.0 / 101.7 ms |

### Hardware follow-up

Use Chrome headed at 1920×1080, 1366×768 and 1280×720 with zoom reset, the same power mode, graphics preference, locale and exercise seed for both builds. Select the Intel UHD or RTX 2050 adapter in Windows Graphics settings, restart Chrome and verify the active renderer in `chrome://gpu`. After warming up the board and assets, record at least five minutes of the same roll, drag, move and pickup sequence in Training and Immersive. Save the Chrome Performance timeline, inter-frame percentiles, D-to-gold DOM latency, memory and the selected renderer. Browser callback cadence alone does not establish presented FPS.
