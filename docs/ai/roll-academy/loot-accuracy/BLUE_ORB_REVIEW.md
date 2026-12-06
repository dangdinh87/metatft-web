# Blue orb approval

## Reference

The primary reference is the user-supplied 1295×720 TFT gameplay frame at stage 3-7. Pixel bounds below start at the upper-left corner, include the visible colored perimeter and exclude the diffuse bloom. The Blue orb under the nameplate was excluded because the label cuts through it.

| Sample | Native image bounds (inclusive) | Visible body | Blue/Silver width at similar depth |
| --- | --- | ---: | ---: |
| Upper Blue | x486–528, y223–265 | 43×43 px | ~1.30 |
| Upper-right Silver | x767–799, y205–236 | ~33×32 px | |
| Lower Blue | x490–539, y391–440 | 50×50 px | ~1.32 |
| Lower-right Silver | x809–846, y438–475 | ~38×38 px | |

The Blue mark is approximately 20×27 px on the upper orb and 24×31 px on the lower one. It occupies about 47–48% of the diameter across and 62–63% vertically, including the separate dot. Its bright strokes are cyan against a darker blue-violet body. Uneven cyan highlights and curved bands give the shell depth. At similar screen depth the 50 px orb is about 57% of the painted height of a nearby large champion, measured without the health bar. The tactician silhouette and hex boundaries are ambiguous in this frame. It cannot establish a world-size ratio, drop timing, or the exact client patch.

## Implementation

The ground Blue orb is a new inline SVG drawn for Roll Academy. It uses original geometry, a translucent shell, a prominent question mark, separate moving currents, and the existing perspective anchor and ground shadow. Its painted width including the outline is 55.8 SVG units versus about 41 for the current Silver. The SVG shares the existing projected button size and does not receive mouse events directly. Performance mode and reduced motion disable the additional current animation. The reference pixels stay in the local review artifacts. The build includes only the original vector.

The appearance lookup, loot poses and timers, travel target, collision radius, pickup logic, reward schedule and RNG remain unchanged. The screenshot provides a scale reference for the visual prototype. Fall and pickup timing follow the existing Academy exercise. The other ground forms and inventory marks continue to use their previous art.

## Local review

- [Practice](http://127.0.0.1:5244/roll-academy) · Select **4-2 roll & loot** and wait for the Blue orb in the wave.
- [Development gallery](http://127.0.0.1:5242/roll-academy?loot-gallery=1) · Find the Blue Orb card and use **Replay**. The image picker can display a copy of the user-provided reference alongside the prototype.
- The three-column review, independent crops, video and regression logs are kept under the ignored `.cache/roll-academy-blue-orb/` folder.

## Verification

- Academy before and after screenshots use the same seed, 1920×1080 viewport, and board placement. The Blue orb bounds increased from 22.9 to 31.7 px wide at the measured position. The visual widths are SVG geometry excluding glow. The ground anchor stayed at (1341.2, 258.6). The nearby Academy tactician pose is 31.9 px wide and the portrait is 63.3 px tall in both review frames.
- The practice test recorded the fall, bounce, rest, collection and removal. Right-click travel and a D press awarded exactly two items and charged two gold in both builds. Moving over the point again produced no additional item. The development Gallery independently passed all five replay phases and stopped the extra animation with reduced motion.
- Practice at 1600×900 in VI and at 1366×768 in EN showed all 28 board cells, nine bench slots, five shop offers and eight lobby entries. Right-click travel, D and single reward delivery passed at both sizes. Reduced motion stopped both elevation and the blue current. The Display menu's Performance setting stopped the blue current separately, with the same pickup result. The preview build hides the development Gallery. Chrome played the start and end of the 21-second, 1920×1080 WebM.
- `npm run check` passed with four existing lint warnings. The Academy suite reported 102 passes and two cancellations. As in the baseline, the Set 18 archive case cancelled the next test. The cancelled VI/EN SSR and sitemap test passed in isolation, bringing individual verification to 103 of 104. The new SVG test checked that multiple Blue drops resolve distinct gradient IDs. Static React rendering also compared all 27 non-blue forms and the Blue inventory mark byte for byte with the baseline.

## Performance

The exact preview build ran for 301.64 active seconds at 1366×768 under headless Chromium with network requests restricted to loopback. The run alternated right-click movement, roll input, pickup and replay after the timer expired. For 159 measured D presses, the key-to-gold-update latency was 18.2 ms p50 and 43.9 ms p95, within the 50 ms target. Animation-frame callback interval p95 was 7.2 ms. The run overlapped briefly with local capture and smoke tests. Callback cadence is not physical rendered FPS. Sustained 60 FPS on hardware, Intel UHD and RTX 2050 remain untested.

A separate serial same-seed comparison used 30 D presses per build at 1366×768. Input p95 moved from 18.7 ms to 18.2 ms. The corresponding callback interval p95 moved from 7.2 ms to 13.8 ms. Both are small headless samples.
