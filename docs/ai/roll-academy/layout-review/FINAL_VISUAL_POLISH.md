# Roll Academy final visual polish

## Local review

Open [Vietnamese](http://127.0.0.1:5236/roll-academy) or [English](http://127.0.0.1:5236/en/roll-academy). To restart the preview, run `npm run build` and `npm run preview -- --host 127.0.0.1 --port 5236 --strictPort` from the visual overhaul worktree. Choose a **Realistic Roll Down** exercise to see equipment, the tactician and loot. Use **Esc** to switch Training view or direct pickup.

The Basalt Foundry backdrop, two-dimensional rendering, 28 logical board cells, nine bench positions and the existing rules remain the basis of this review. The centered arena is narrower and its original projection scales with the visible field. Larger plinth faces, ground shadows and compact unit badges improve dense-board readability. Existing buy and merge events drive the arrival feedback. The gold, level and XP controls remain beside the lower dock, and the stage meter shows the existing time remaining. Performance Mode drops the optional atmospheric layer and skips decorative animation. Reduced motion and the effects setting are also respected.

## Reference and asset scope

- The supplied TFT still is 1285×723. A shop span of roughly 64% is visible from x220 to around x1045. The streaming overlays conceal part of the right and lower edges, so the exact dock width and offer strip width cannot be derived from this still. The Academy target uses approximately 66% for the dock at 1920 px, separated from the five-offer measurement. The reference overlay represents coarse bands with visible occlusions marked. Exact component and hitbox deltas are measured within the Academy.
- Riot announced the left equipment toolbar and its 20-item capacity in 14.23. The 19.1 notes confirm a full-bench anvil case, and the supplied image shows part of the column. These sources do not establish the full PC display arrangement for 20 occupied slots in Set 19. The Academy shows two columns of ten at standard desktop sizes, with a short-window arrangement to keep all twenty positions accessible. It retains the existing capacity, item identity, equip and combine rules. [Riot item bench announcement](https://teamfighttactics.leagueoflegends.com/en-us/news/dev/dev-quality-of-life-improvements/) · [Riot 19.1 notes](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/)
- The TFT Data Dragon documentation identifies champion splash and square icon exports. Review found no documented transparent, full-body Set 19 sprite set with verified reuse for this work. The polished views use the existing Academy portraits and original CSS effects. [Riot TFT data and assets](https://developer.riotgames.com/docs/tft) · [Riot developer policy](https://developer.riotgames.com/policies/general)

## Dense layout at 1920×1080

The same training preset started from 16 units and a full item rack. A normal player move deployed the eighth unit, and a real shop purchase filled the ninth bench slot. Both screenshots show 8 deployed units, 9 benched units, 20 item instances and 4 landed rewards. The browser hit test recognizes each of the 37 board and bench centers.

| Academy measurement | Before | After |
| --- | ---: | ---: |
| Whole shop dock | 1,320 px (68.8%) | 1,267 px (66.0%) |
| Five-card strip | 1,160 px | 1,108 px |
| Projected table wrapper | 1,500 × 659 px | 1,385 × 659 px |
| First painted bench face | 69 × 25 px | 78 × 30 px |
| First item slot | 35 × 35 px | 39 × 39 px |
| Entire item rack | 50 × 530 px | 90 × 431 px |
| Item positions visible at rest | 14 fully visible | 20 fully visible |
| Formation counter bounds | 114 × 44 px | 137 × 53 px |

All 28 board centers, 9 active bench centers and 3 sampled decorative platform centers lie within the corresponding painted surfaces of Basalt Foundry. The browser measurements preserve the normalized slot layout to CSS rounding precision. The final formation counter clears every portrait in the dense capture. The browser also exercises a tooltip and equip from the second column and verifies that all 12 visible trait names fit. The comparison table records each slot separately. The ignored `.cache/roll-academy-final-polish/` directory contains the supplied `tft-reference-user.png`, the region overlay, original-size captures, drag-state evidence and the geometry table.

## Regression suites

| Check | Result |
| --- | --- |
| `npm run check` | Typecheck, lint and Vite build pass. Lint reports four existing warnings. |
| `npm run test:roll-academy` | 100 passed and 2 cancelled in the full suite. Running the VI/EN SSR and sitemap case alone passed, leaving 101 of 102 cases individually verified. The remaining archive fixture is inherited. |
| `npm run test:champion-assets` | 5/6. The archive identity fixture still fails, as on `d0c830c`. |
| Article Markdown, Translator, S+ and SEO | Pass 11/11, 6/6, 7/7 and 5/5 respectively. |
| `npm run verify-set` | 21 checks passed before the Windows `EBUSY` cleanup failure when deleting a temporary SQLite file. |
| `npm run validate-set19` | Exit 0. It compared 94 champions and 47 traits and reported the same 14 Wiki differences. |

The exact `d0c830c` baseline already used the Basalt Foundry asset while an assertion still expected the old Observatory filename. The test now asserts the Basalt filename and retains the default ID and asset existence checks. Projection and movement inputs remain on the existing engine implementation.

The 61-second capture records a genuine browser practice run and the post-round report. It shows seven pickups, both Armory choices, one craft, one equip, and movement during shop input. The run ended with zero rejected actions. Chrome verified WebM playback at the beginning and end. The dense screenshots document an independent full-board and full-rack setup.

Native fullscreen, exit back to the same session and the D shortcut passed in Chromium. At 1366×768, all 20 item slots fit in the 296 px rack. A two-item drop remains pending until two slots are available, then grants once. A normal buy followed by D preserved the shared-pool copy totals for all 62 eligible champion rows.

The final browser review passed at 1366×768 EN, 1920×1080 VI and 2560×1440 VI, including resize, active play on all 37 cell centers, compact controls and keyboard equivalents, crafting, equipment, physical loot, movement while rolling and preference switching. The quality and reduced-motion views also passed. The review harness waits for the tactician's movement frame after resuming from the menu before testing arrival. Isolated browser runs block external asset hosts, so some equipment still displays its Academy fallback mark in screenshots.

## Performance

The paired headless Chromium run used the same seed at 1366×768, with 30 real D presses per build. Input latency measures key event arrival to the authoritative gold DOM update. The p50 was 34.4 ms Before and 37.2 ms After. The p95 was 48.3 ms Before and 44.0 ms After, below the 50 ms objective in this run. The p95 `requestAnimationFrame` interval was approximately 20.8 ms in both runs. The sample does not establish 60 FPS on a physical GPU or screen.
