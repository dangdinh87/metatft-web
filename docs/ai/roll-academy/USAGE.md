# Roll Academy Preview

## Run locally

Use Node.js 22.5 or newer. From the repository root:

```bash
npm ci
npm run dev -- --host 127.0.0.1 --port 5173
```

Open [Roll Academy](http://127.0.0.1:5173/roll-academy) with **Set 19** selected. You can also start with the practice button on an eligible comp detail page. The simulator runs in the browser and uses local storage for preferences and history.

## Try one session

1. Select **Roll Down**, level 8, 60 gold, and a target. Start the exercise.
2. Use **D** to refresh the shop and **F** to buy XP. Click a card to purchase it. Drag units between the board and bench or swap units. **W** moves a hovered or selected unit to the first available slot in the other area. **E** sells the selected or hovered unit. You can also drag a unit onto the shop row (it turns into a sell zone while you hold a unit) or onto the sell control.
3. Use **Esc** for settings, replay, or finishing the exercise. Timed exercises continue while the menu or a permitted opponent board is open. Unlimited free practice pauses in the menu.
4. Finish to see the session report. Replay with the same seed to reproduce the starting shop. The fullscreen control falls back to a full-tab view if the browser denies fullscreen.

## Practice layouts

**Immersive** is the default layout. It shows a compact shop and roster, nine bench platforms, and a board grid that appears when positioning units, equipping items, or moving focus onto a board cell. The board counter shows how many units are deployed out of the current level limit.

Open the round menu and toggle **Training view** to show targets, a persistent board grid, movement hints and bot details. Toggle it off to return to Immersive. This preference is also in **Settings → Display** and switches views during the current run.

In a **Realistic Roll Down** preset, the item bench is on the left of the board. The twenty slots fill down the first column and then the second, and stay visible together on desktop. Very short windows arrange them in four columns. Select or drag an item to combine or equip it. Right-click the arena to move the tactician within pickup distance of landed loot, or turn on **Direct pickup** in the round menu to use a click or keyboard. [Layout reference audit](layout-review/REFERENCE_AUDIT.md) · [Final visual polish](layout-review/FINAL_VISUAL_POLISH.md)

Regular orbs and practice supply crates award their scripted contents on pickup. Approaching an anvil or activating it with **Direct pickup** opens the choice tray, where you choose one item. For visual checks run the dev server and open `/roll-academy?loot-gallery=1`. The gallery shows separate ground and reference marks, and replays the drop and pickup animations. [Loot review and source audit](loot-accuracy/LOOT_REVIEW.md)

Other modes include contested practice, reaction drills, rolling to three stars, and a seeded daily challenge. The board, health, opponent behavior, and feedback represent a local training scenario.

## Set 19.1 preview and art

- The experimental configuration includes 62 regular shop units. Ranked Set 19.1 odds, pool sizes, XP, timers, and client behavior have not been fully confirmed. Unlock quests, special shops, combat, and a validated leaderboard are outside this preview. [Simulation rules](SIMULATION_RULES.md) · [Known limitations](KNOWN_LIMITATIONS.md)
- The Live Set 19 registry has 0/94 verified portraits, splashes, square icons, or board images. The standalone TFT PBE reference covers 93/94 units for each format and the full Academy roster. Producer Sona still needs variant-specific evidence. Missing images use neutral placeholders.
- Dev Preview can load PBE images after the local cache is populated through the documented asset sync. The checkout works with placeholders without the cache. PBE image files stay outside Git and release builds. [Asset integrity and import guide](../CHAMPION_ASSET_INTEGRITY.md)

## Review screenshots

These local Chrome captures show the original arena and placeholder tokens. They include no Set 19 PBE portraits. [Fullscreen shop](review-shop.webp) · [Dragging a unit](review-drag.webp)
