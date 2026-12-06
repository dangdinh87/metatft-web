# Authentic loot visual review

## Local review

- [Practice build](http://127.0.0.1:5241/roll-academy) · Choose **4-2 roll & loot** for sequential drops, or **Loot management** for scripted choice variants.
- [Development gallery](http://127.0.0.1:5242/roll-academy?loot-gallery=1) · Ten designs with replay and source links. **Choose reference image** displays a local image beside the selected Academy form. The reference stays in the browser and is cleared on reload. The build preview excludes the dev gallery.

## Evidence and scope

| Category | Evidence | Academy treatment |
| --- | --- | --- |
| Silver, Blue, Gold and Prismatic orbs | Set 19 community tables distinguish four tiers. Reviewed Live metadata does not bind ground sprite, emblem, GPU particles or timing to these files. | Light and dark layers, soft edge glow, curved reflections and independent tier marks. Silver, Blue and Gold appear in the wave exercise. Prismatic is shown in Gallery. |
| Generic loot chest | Warpath text describes a reward chest without exposing a generic Live ground model or an inventory ID. | Original neutral supply chest for existing scripted `box` events. Its label in the gallery reflects this scoped model. |
| Component, Completed and Artifact anvils | Pinned CommunityDragon PBE identifies separate named armory and actor texture roles. Rendered Live sprites and particles remain unresolved. | Compact forging block, stepped press, and tall forked anvil with independently drawn paths and opening parts. |
| Lucky and Radiant Lucky Item Chest | Riot Data Dragon verifies two item IDs and static inventory icons. Patch 19.1 names both. Live ground-form links remain unresolved. | Two separate curved and peaked vessel profiles. The regular Lucky chest is a gallery preview. The Radiant appearance is used by the existing Radiant training tray. |

The new art is authored 2D geometry with no external art embedded. Markings are Academy tier identifiers. Public Live VOD metadata identified two 19.1B recordings, but reviewable frame sequences for measuring time, throw arc and relative size were unavailable. [Live evidence and asset roles](LIVE_VISUAL_EVIDENCE.md) · [Riot 19.1 and hotfix](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) · [Riot TFT Data Dragon](https://developer.riotgames.com/docs/tft#data-dragon)

The existing Academy timing remains 380 ms for throw and fall, 180 ms for bounce and 240 ms for collection presentation. The same ground anchor, world projection, size scaling, hitbox, pickup radius and contact readiness remain in use. The orb hover, motes, approach glow, and opening flash are presentation only. The same item award and armory-selection paths still apply. Reduced motion skips animation, and Performance omits the extra glow and particles.

## Regression suite

| Check | Result |
| --- | --- |
| `npm run check` | Typecheck, lint and build pass. Four existing lint warnings. |
| `npm run test:roll-academy` | 101 passed, two baseline cancellations. The isolated SSR/sitemap case passed, bringing individual verification to 102/103. |
| Champion assets | 5/6, with the inherited archive fixture failure. |
| Article Markdown, translator, S+ and SEO | Passed 11/11, 6/6, 7/7 and 5/5. |
| `npm run verify-set` | 21 checks passed before Windows `EBUSY` during temporary SQLite cleanup. |
| `npm run validate-set19` | 94 units and 47 traits compared. Exit 0 with the same 14 Wiki differences. |

The `f319b74` comparison uses a frozen copy of the previous branch build. Captures, video, browser logs and performance evidence are saved in the ignored `.cache/roll-academy-authentic-loot/` folder.

## Browser evidence

- Development Gallery has 10 visual pairs in VI and EN. Chromium exercised replay on an orb, anvil, and chest, as well as the reduced-motion state. A chosen local reference decoded next to the artwork and could be cleared. The build preview returned the ordinary Academy page for the gallery query. There are no gallery controls in the output bundle.
- In the matched 1920×1080 wave exercise, all seven rewards fell and landed and were collected with the same resting coordinates. Every drop received an approach cue. A simultaneous D and gold pickup changed the balance by the expected net four gold. Collection, crafting, equip, both armory choices and keyboard focus hand-off passed. The Chrome trace and screenshots use normal game controls.
- The English reduced-motion run suppressed visual elevation and still awarded gold once. A two-item reward waited while the rack was full and applied once after two slots were freed. A real buy and roll preserved all 62 shared-pool totals.
- `loot-closeups.webp` compiles the ten closeups. Individual PNGs are under `gallery/variants/`. `loot-before-after.webp` compares the previous Academy render with the corrected local render. The published TFT references are indexed in the evidence audit and in the gallery links.
- Chrome decoded the beginning and end of the 61-second gameplay WebM. It records seven pickups, two completed armories, a crafted and equipped item, and rolling while moving. The other art variants are shown in the gallery rather than added to the scenario's reward table.
- With the same seed and 30 real D presses at 1366×768, p95 from the key event to the balance update was 21.9 ms before and 19.1 ms after. The p95 interval between animation-frame callbacks increased from 7.2 ms to 13.8 ms. This is a local Chromium headless sample with offline assets. Physical GPU performance and sustained frame rate were not measured.
