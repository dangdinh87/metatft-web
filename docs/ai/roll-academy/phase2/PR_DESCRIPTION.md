# PR draft · Roll Academy Phase 2

**Suggested title**

`feat(roll-academy): expand preparation drills and item interactions`

## Summary

- Add four seeded practice armories with one reward per box, catalog-scoped options, and inventory-capacity checks.
- Add scenario-configured Reforger pools and a reusable Golden Item Remover. Keep equipment transfers, gold, and shared champion copies consistent across purchases, merges, sales, and retries.
- Add Loot Management and Full Preparation to the Realistic Roll Down presets. Extend the end-of-run report with movement, equipment, consumable, and reward outcomes.
- Improve item feedback, responsive play, and keyboard/mouse use. Add an optional CSS tactician that collects practice loot through the same engine transaction as direct pickup.
- Record Set 19 evidence by field. The gameplay review covers 19.1B, with the 19.1 catalog snapshot pinned to Riot Data Dragon. Armory offers, loot odds, and reroll pools in Academy are scenario rules. [Gameplay audit](GAMEPLAY_ACCURACY_AUDIT.md) · [Source registry](SOURCE_REGISTRY.md)

## Reviewer walkthrough

1. Open `/roll-academy` with Set 19 and run **Loot management**. Open an armory and reroll with it visible, then choose one item and inspect the bench.
2. Run **Full preparation**. Reforge Neeko’s component, remove Gnar’s item with the Golden Item Remover, and collect the consumable box. Buy Katarina copies and equip the target.
3. Replay with the same seed. Check countdown expiry, a full item bench, keyboard and pointer input, fullscreen, resizing, and English/Vietnamese labels. [Manual checklist](MANUAL_TEST_CHECKLIST.md)

## Validation record

Use `TEST_RESULTS.md` and `PERFORMANCE_REPORT.md` for executed commands, browser coverage, visual evidence, and the machine measured. The verification matrix includes `npm run check`, `npm run verify-set`, `npm run validate-set19`, Academy, Item Lab, Featured Comps, Champion Assets, local SQLite/D1 and route/SSR checks. Report hardware by observed device. Keep the optional body-sprite or 3D prototype `NOT TESTED` where there is no approved asset and no renderer run. [Known limitations](KNOWN_LIMITATIONS.md) · [Champion visual feasibility](CHAMPION_VISUAL_FEASIBILITY.md)
