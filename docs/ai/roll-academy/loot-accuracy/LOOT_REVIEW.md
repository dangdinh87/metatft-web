# Roll Academy Set 19 loot review

The visual correction after `f319b74` is documented in [Authentic loot visual review](AUTHENTIC_LOOT_REVIEW.md). The results below describe the earlier nine-variant build.

## Local preview

- [Practice build](http://127.0.0.1:5238/roll-academy) · Choose **4-2 roll & loot** for waves and **Loot management** for all four scripted choice categories.
- [Development gallery](http://127.0.0.1:5239/roll-academy?loot-gallery=1) · Use **Replay** for the ground trajectory, bounce, activation or pickup. For a fresh local server use `npm run dev -- --host 127.0.0.1 --port 5239 --strictPort`. The gallery is gated by Vite DEV and imported only there.

## Implemented scope

- Original 2D ground illustrations for Silver, Blue, Gold and Prismatic orbs, Component, Completed and Artifact anvils, and Lucky and Radiant Lucky chests. The inventory/reference marks are separate, high-contrast illustrations. The ground forms add material, a shadow, light, and moving lids for choice nodes. The gallery covers all nine. Current presets exercise Silver, Blue and Gold visuals, a neutral practice crate, Component, Completed and Artifact anvils, and the Radiant chest visual on the scenario's existing Radiant choice. Prismatic and regular Lucky chest visuals are available in the gallery.
- Ground display uses the existing seeded position, parabolic flight and settle time. The renderer adds a launch turn, bounce squash, grounded glow, and a short pickup burst. The effects flag, Performance mode and reduced motion continue controlling decorative movement. Existing drop and pickup eligibility functions drive the result regardless of the paint.
- An orb or supply crate gives the scripted reward on eligible proximity pickup or accessible direct pickup. Reaching a choice drop or activating it in direct mode opens the Foundry tray. The tray lists item names, displays item details on hover or focus, and awards only the chosen item. Choice drops do not consume an inventory slot themselves in this simulator. The precise TFT inventory-token activation sequence remains unverified here.
- Riot's older gameplay frame confirms the broad interaction of picking one item with the board still visible. The current Set 19 open-tray presentation could not be established from a sourced frame. Academy uses its own Foundry tray with all choices still defined by the exercise. [Visual reference and source limits](SOURCE_AUDIT.md#tham-chiếu-màn-chọn-trang-bị)
- Trainer pools, weights, item rules, RNG, input and movement code are unchanged. Gallery-only art and presentation colors carry no promise of the reward value or any ranked table. The audited special sources are documented for reference. Their encounter/combat triggers and drop tables were excluded from the practice engine. [Source and asset audit](SOURCE_AUDIT.md)

## Build and repository checks

| Check | Result |
| --- | --- |
| `npm run check` | Pass. Typecheck, lint and build completed. Four existing lint warnings. |
| `npm run test:roll-academy` | 101 passed, 2 cancelled. The new asset taxonomy and preset mapping test passed. The archive case cancels the next SSR case in the combined run. The SSR/sitemap case passed separately, so 102/103 cases were individually verified. |
| `npm run test:champion-assets` | 5/6. Same archive fixture failure as the baseline. |
| Article Markdown, translator, S+ and SEO | Pass 11/11, 6/6, 7/7 and 5/5. |
| `npm run verify-set` | 21 checks passed before Windows `EBUSY` while deleting the temporary SQLite file. Command exit 1. |
| `npm run validate-set19` | Exit 0. The Wiki comparison covered 94 units and 47 traits, with the same 14 pre-existing differences. |

Baseline review uses the exact local `9a5142b` build. Browser evidence, benchmark results and video stay in the ignored `.cache/roll-academy-loot-accuracy/` folder. No production server or credentials are part of the test.

## Gallery and interactions

- The development browser showed all nine entries, each with a ground SVG and a flat mark. Replays sampled falling, bouncing, resting, collecting and collected phases on representative orb, anvil and chest art. Reduced motion keeps the samples at rest and disables their replay. The build preview renders the ordinary setup even when given the gallery query. The gallery module is absent from the output build.
- In the 1920×1080 practice run, every one of the seven drops was observed at positive height, after landing, and during collection. Bounces were sampled on five of the seven live drops and explicitly exercised in the gallery. All seven ground anchors matched the baseline positions. Rolling during movement, collecting gold once, crafting, equipping and resolving the first three-option tray and the following armory all passed through live controls.
- A keyboard run opened two choice trays through Direct pickup. Space focused the first option in each tray. Resolving a choice returned focus to the remaining tray and then to the inventory. A separate full-rack run preserved the delayed reward behavior at 20/20.
- The English practice reduced-motion case had zero visual elevation, while movement continued and gold was granted once. Shared-pool totals remained conserved for all 62 eligible champions after a purchase and a roll. The gallery displayed all nine labels in Vietnamese and English.
- Chromium verified playback of the 1920×1080 gameplay WebM. The 61-second run collected seven rewards, resolved both armories, crafted and equipped an item, and moved a unit while preserving normal shop input. The recording ended with zero rejected actions or JavaScript errors.

Key local evidence includes `loot-before-after.webp`, `gallery/vi-1920-gallery-nine.png`, `after/vi-1920-loot-mixed-ground.png`, and `after/vi-1920-loot-armory-choice.png`. The comparison uses Academy screenshots from the same exercise and viewport. Equipment textures may show Academy abbreviations in this isolated browser, which blocks requests to external hosts.

## Performance

Headless Chromium used a paired 1366×768 test, the same scenario seed and 30 real D key events per build. Input time is measured from event arrival to the authoritative gold DOM update. p50 was 14.7 ms Before and 15.4 ms After. p95 was 23.0 ms Before and 24.7 ms After. The p95 `requestAnimationFrame` interval was 13.9 ms on both runs. The final p95 stayed under 50 ms in this sample. This does not measure GPU presentation latency or establish frame rate on a physical device.
