import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getAcademyRoster } from '../src/data/roll-academy';
import { getAcademyItemCatalog, ITEM_REMOVER } from '../src/data/roll-academy-items';
import { loadedSetBundle } from '../src/data/set-datasets';
import { buildRealisticScenario, realisticDraft, REALISTIC_PRESETS } from '../src/data/roll-academy-realistic';
import { applyAction, createSession, getPoolSnapshot } from '../src/lib/roll-academy/engine';
import { buildReport, comparisonKey } from '../src/lib/roll-academy/report';
import { SET19_ACADEMY_RULES as rules } from '../src/lib/roll-academy/rules';
import { recordAcademySession } from '../src/components/roll-academy/academy-storage';
import { armoryLootAppearance, LOOT_APPEARANCES, rewardLootAppearance } from '../src/components/roll-academy/academy-loot-appearance';

const roster = getAcademyRoster();
const catalog = getAcademyItemCatalog(rules);

test('loot art distinguishes four orb tiers, three anvils, and two chests without reclassifying scripted supply crates', () => {
  const shapes = Object.values(LOOT_APPEARANCES).map(({ shape }) => shape);
  assert.equal(shapes.filter(shape => shape === 'orb').length, 4);
  assert.equal(shapes.filter(shape => shape === 'anvil').length, 3);
  assert.equal(shapes.filter(shape => shape === 'chest').length, 2);
  const armoryKinds = ['component', 'completed', 'artifact', 'radiant'] as const;
  assert.deepEqual(armoryKinds.map(armoryLootAppearance), ['anvil-component', 'anvil-completed', 'anvil-artifact', 'chest-radiant']);

  const preset = REALISTIC_PRESETS.find(entry => entry.id === 'arena-loot');
  assert.ok(preset);
  const session = createSession(rules, roster, buildRealisticScenario(rules, roster, catalog, realisticDraft(preset)));
  assert.ok(session.items);
  assert.deepEqual(Object.fromEntries(session.items.orbs.map(orb => [orb.id, rewardLootAppearance(orb)])), {
    'gold-0': 'orb-gold', 'carry-1': 'orb-blue', 'frontline-2': 'training-crate', 'variation-3': 'orb-silver', 'tools-4': 'training-crate',
  });
});

test('a 19.2 patch label or a newer Data Dragon version keeps the practice items (P1-9 trap)', () => {
  const data = loadedSetBundle(19)!.data as { patchLabel: string; ddragonVersion?: string };
  const { patchLabel, ddragonVersion } = data;
  try {
    data.patchLabel = 'Bản 19.2 · Live';
    data.ddragonVersion = '16.24.1';
    assert.equal(getAcademyItemCatalog(rules).length, catalog.length);
  } finally {
    data.patchLabel = patchLabel;
    data.ddragonVersion = ddragonVersion;
  }
});

test('the practice catalog projects only exact Set 19 identities and well-formed unique recipes', () => {
  assert.ok(catalog.length >= 100);
  assert.equal(new Set(catalog.map(item => item.id)).size, catalog.length);
  assert.deepEqual(getAcademyItemCatalog({ setNumber: 18, patch: '18.7' }), []);
  assert.deepEqual(getAcademyItemCatalog({ setNumber: 19, patch: '19.1b' }), []);
  assert.ok(catalog.every(item => item.setNumber === 19 && item.patch === '19.1'
    && (!item.icon || item.icon.includes('/cdn/16.23.1/img/tft-') || item.icon.startsWith('/tft/set19/'))));
  const components = new Set(catalog.filter(item => item.category === 'component').map(item => item.id));
  const recipes = catalog.flatMap(item => item.recipe ? [item.recipe] : []);
  assert.ok(recipes.length >= 50);
  assert.ok(recipes.every(recipe => recipe.every(component => components.has(component))));
  assert.equal(new Set(recipes.map(recipe => [...recipe].sort().join('|'))).size, recipes.length);
  assert.equal(catalog.find(item => item.id === ITEM_REMOVER)?.supported, true);
  assert.equal(catalog.find(item => item.id === 'DA_Reforger')?.effect, 'reforger');
  assert.equal(catalog.find(item => item.id === 'DA_Consumable_GoldenItemRemover')?.effect, 'golden-item-remover');
});

test('the eight practical setups replay identically and conserve the shared champion pool', () => {
  assert.equal(REALISTIC_PRESETS.length, 8);
  for (const preset of REALISTIC_PRESETS) {
    const draft = buildRealisticScenario(rules, roster, catalog, realisticDraft(preset));
    const before = createSession(rules, roster, draft);
    const after = createSession(rules, roster, draft);
    assert.ok(before.items?.orbs.length, preset.id);
    assert.deepEqual(before.player, after.player);
    assert.deepEqual(before.items, after.items);
    if (preset.id === 'preparation') {
      assert.equal(after.opponents.length, 7);
      assert.equal(after.opponents.filter(opponent => opponent.archetype === 'contester').length, 2);
      assert.equal(after.items?.armories.length, 2);
    }
    assert.ok(getPoolSnapshot(after).every(value => value.totalCopies === value.availableCopies
      + value.playerCopies + value.opponentCopies + value.reservedCopies + value.removedCopies));
  }
});

test('scheduled ground rewards require landing, record each successful pickup once and preserve the shop', () => {
  const preset = REALISTIC_PRESETS.find(entry => entry.id === 'arena-loot');
  assert.ok(preset);
  const draft = buildRealisticScenario(rules, roster, catalog, realisticDraft(preset));
  const state = createSession(rules, roster, draft);
  const [orb] = state.items!.orbs;
  const [armory] = state.items!.armories;
  assert.ok((draft.itemSetup?.arenaLoot?.[armory.id] ?? 0) > 0);
  const early = applyAction(state, { type: 'collectLoot', orbId: orb.id }, 100);
  assert.deepEqual(early.lastResult, { ok: false, reason: 'lootUnavailable' });
  const rolled = applyAction(early, { type: 'refresh' }, 200);
  assert.ok(rolled.lastResult.ok);
  const first = applyAction(rolled, { type: 'collectLoot', orbId: orb.id }, 750);
  assert.ok(first.lastResult.ok);
  assert.deepEqual(first.player.shop, rolled.player.shop);
  const duplicate = applyAction(first, { type: 'collectLoot', orbId: orb.id }, 751);
  assert.equal(duplicate.player.gold, first.player.gold);
  assert.equal(duplicate.items?.pickups.length, 1);
  const earlyArmory = applyAction(duplicate, { type: 'openArmory', armoryId: armory.id }, 1_000);
  assert.deepEqual(earlyArmory.lastResult, { ok: false, reason: 'armoryUnavailable' });
  const opened = applyAction(earlyArmory, { type: 'openArmory', armoryId: armory.id }, draft.itemSetup!.arenaLoot![armory.id] + 1000);
  assert.ok(opened.lastResult.ok);
  const report = buildReport(opened);
  assert.equal(report.items?.groundDropsLeft, 5);
  assert.ok((report.items?.medianPickupDelayMs ?? 0) > 0);
  assert.equal(report.items?.lastPickupAtMs, opened.elapsedMs);
});

test('recorded realistic reports use a compact stable history key and record completion separately', () => {
  const draft = buildRealisticScenario(rules, roster, catalog, realisticDraft());
  const state = createSession(rules, roster, draft);
  const opened = applyAction(state, { type: 'collectLoot', orbId: state.items!.orbs[0].id }, 200);
  const ended = applyAction(opened, { type: 'finish' }, 1200);
  const report = buildReport(ended);
  assert.equal(report.items?.orbsCollected, 1);
  assert.equal(report.items?.goals[0].required, 1);
  assert.equal(report.items?.remainingMs, draft.durationMs! - 1200);
  assert.equal(report.items?.boardTargets, 0);
  const key = comparisonKey(draft);
  assert.ok(key.length < 8192);
  assert.equal(comparisonKey({ ...draft, seed: 'another seed' }), key);
  assert.equal(recordAcademySession('practice-fixture', ended, report)[0].comparison, key);
});
