# Roll Academy visual correction

## Preview

Open [VI](http://127.0.0.1:5234/roll-academy) or [EN](http://127.0.0.1:5234/en/roll-academy). To restart the local preview, run `npm run build` followed by `npm run preview -- --host 127.0.0.1 --port 5234 --strictPort` in the visual overhaul worktree. Use a **Realistic Roll Down** preset for the gear, armory and tactician. Press **Esc** for Training view and Direct pickup.

## Arena and HUD

- Basalt Foundry is the new default visual for the saved `season` ID. Its two ledges support nine active player platforms and nine decorative far-side platforms. The 28 usable cells, tactics input projection and loot contact logic use the existing gameplay coordinates. High and Balanced use the painted backdrop. Performance uses CSS color and geometric floor cues.
- The smaller shop stays centered at the bottom. A separate raised gold meter, compact XP and Roll buttons, and five cost-framed cards keep the existing controls visible. The right rail presents player name and HP before the avatar. Trait strips stay independent beside the larger item rack, which retains the existing 20-slot capacity.
- The stage strip contains the existing stage label, timer, progress and a symbol for the exercise. The formation counter appears on the upper part of the playable floor. The top-level view uses the menu for optional training and direct pickup.
- The comparison begins at commit `0bdc84f979329ab0efeefe696618a2041c766b81`. The supplied stream frame supports a coarse comparison of observable regions. Its original pixels stay out of the Academy and the overlay. The reference layer is a 50%-opacity schematic of visible regions, with uncertain or covered details marked. The Academy measurements use browser DOM geometry at 1920×1080 and are documented separately.

## 1920×1080 visual review

| Academy component | Before | Initial Foundry | Final Foundry |
| --- | ---: | ---: | ---: |
| Entire shop dock width | 1480 px (77.1%) | 1360 px (70.8%) | 1320 px (68.8%) |
| Five-card strip width | 1277 px (66.5%) | 1200 px (62.5%) | 1160 px (60.4%) |
| Dock clearance from bottom | 14 px | 4 px | 4 px |
| Bench total width | 1000 px | 840 px | 840 px |
| Bench vertical center | 794 px | 802 px | 770 px |
| Item rack top | 78 px | 201 px | 201 px |
| Item rack visible height | 593 px | 678 px | 530 px |
| First item slot side | 26 px | 35 px | 35 px |
| Formation counter center y | 702 px | 320 px | 309 px |

The first Foundry capture put the bench lower than the baseline and made the visible item rack longer. The second capture followed a raised bench and a shorter scroll viewport. In the final capture, all 28 board centers and all nine player bench centers lie inside digitized interior boundaries of the corresponding Academy surfaces. Three sampled decorative opponent platform centers also lie on their painted ledge.

The painted front bench faces and their hitboxes were measured separately. The first painted face moved from y817.30 to y770.36, and its width changed from 87.38 to 69.11 px. Both faces were 25 px tall. The 23 px shift in the table refers to the larger interactive bench bounds.

Local evidence is in `.cache/roll-academy-fidelity/`. `geometry-comparison.md` and `.csv` list component observations and measured Academy deltas. `slot-measurements.csv` contains cell centers. `reference-region-overlay.png` blends the two annotated region layers. `art-registration.json` records the independent floor/ledge check. The build and release exclude this cache.

## Repository regression checks

| Check | Result |
| --- | --- |
| `npm run check` | Typecheck, ESLint and Vite build pass. ESLint reports four pre-existing warnings. |
| `npm run test:roll-academy` | 100 pass and two cancellations in the full invocation. The archived Set 18 route fixture still cancels the file. The following SSR/sitemap case passes independently, so 101 of 102 cases are verified, matching the baseline. |
| `npm run test:champion-assets` | 5/6. The archived Set 18 identity case fails as on the baseline. |
| Article Markdown, translator, S+ and SEO | Pass 11/11, 6/6, 7/7 and 5/5 respectively. |
| `npm run verify-set` | 21 checks pass before a Windows `EBUSY` when deleting the temporary SQLite file. The command exits 1, matching the baseline failure. |
| `npm run validate-set19` | Exit 0. It compared 94 champions, 47 traits and reported 14 Wiki differences, matching the baseline. |

The browser captures use the local bundle with off-origin requests blocked. Available official art is shown through the existing loader. Unavailable gear textures use an Academy stat abbreviation for standard components or a neutral item mark. The exact item name and description remain in the tooltip and accessibility label.

The three desktop captures cover 1366×768 EN, 1920×1080 VI and 2560×1440 VI. At each size the browser exercised projected hit targets, unit movement, equipment tooltips, crafting, equipping, rolling while moving and proximity pickup. Changing view through the round menu preserves all units, shop offers, gold, inventory and the 37 cell centers. Opening the menu still clears an item selection or active drag, as it did before the controls moved there.

Native fullscreen passed in Chromium without viewport emulation. Exiting fullscreen preserves the active run and shortcut input. Full-tab fallback was exercised with emulated desktop sizes. At 390×844, the existing computer-screen requirement appeared in both VI and EN. Phone gameplay remains outside the test scope.

At 1366×768, the full 20-item rack scrolls 520 px of content within a 361 px viewport. A two-item drop stays on the floor while the rack is full, then grants exactly once after two slots are freed. This behavior was exercised through the normal browser controls.

The 69-second 1920×1080 gameplay capture shows a browser-driven practice round and its in-app report. That run records all seven ground drops, both armory choices, one craft and one equip, with zero rejected actions. Chromium verified WebM playback at the beginning and end.

## Performance

The paired 1366×768 test used the same seed and 30 real KeyD events per build, measured from the input event to the authoritative gold DOM update. Before p50/p95 were 13.2/16.6 ms, and After p50/p95 were 13.3/18.1 ms. The p95 increase was 1.5 ms and the final measurement stayed below 50 ms. The p95 interval between animation frame callbacks was 7.1 ms Before and 7.2 ms After. The headless test makes no claim about 60 FPS on a specific GPU or input-to-display latency.

## Backdrop provenance

[basalt-foundry.webp](../../../../public/art/roll-academy/basalt-foundry.webp) is a 1672×941 WebP, 145,984 bytes, SHA-256 `cf94d4384474fad07b13041c904fceb99e881a484e25cda3922065bce1eab83a`. OpenAI ImageGen built-in generated it from text without any input image. The project encoded the selected result as WebP. Existing art remains under the [Phase 4 asset register](../phase4/ASSET_LICENSE_REGISTRY.md).

<details>
<summary>Generation prompt</summary>

Create ONE original production environment painting as an opaque wide 16:9 game background for a browser practice arena, "The Basalt Foundry". The view is steep overhead, as if a camera is tilted approximately 67 degrees downward from horizontal, pointing north. No horizon, no sky and no distant scenery. A single complete low-contrast basalt sparring floor dominates the center. It is a perspective trapezoid, narrow at the back and wider at the near end. Its functional surface extends from about (29%,18%) to (71%,18%) at the far side and from about (14%,79%) to (86%,79%) at the near side. Provide a flat stone service ledge at about 84% height and a far ledge near 14% height, kept blank for code-rendered unit platforms. Floor is muted dark bluish basalt, fine broad stone wear and sparse embedded brass seams, free of tile grids, hexagons, symbols, slots, text or diagrams. The playfield must maintain legible low spatial contrast everywhere under units. Surround the platform with an enclosed industrial fantasy excavation, asymmetrical granite walls and brass casting channels. A small teal glass slag pool on the upper left, warm amber crucibles along the outer mid-right, black rock strata, tiny teal indicator lamps and interrupted brass conduits, arranged in distinctive non-mirror composition. The corners are dark and quiet for interface legibility. Dark vignette only around outer edges, preserve floor definition. Soft cool fill light from above and tungsten at the rim; cast shadows reveal significant wall depth. High-end hand-painted stylized 2D environment concept, grounded materials and confident perspective, warm bronze and saturated cyan accents used sparingly. The original environment is the only subject. No existing game, brand, or image reference. No characters, animals, models, text, logos, camera overlays, frames, boxes, UI, HUD, ornament imitating an existing game, foliage, mushrooms, or sky.

</details>
