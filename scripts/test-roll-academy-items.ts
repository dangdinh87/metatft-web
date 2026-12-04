import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyAction, createSession, getPoolSnapshot } from '../src/lib/roll-academy/engine';
import {
  ACADEMY_ITEM_BENCH_CAPACITY, canCombineAcademyItems, canEquipAcademyItem, canUseAcademyItem,
} from '../src/lib/roll-academy/item-system';
import { SET19_ACADEMY_RULES as rules } from '../src/lib/roll-academy/rules';
import type {
  AcademyItemDefinition, AcademyItemSetup, ScenarioDraft, Session, UnitLocation,
} from '../src/lib/roll-academy/types';

function definition(id: string, category: AcademyItemDefinition['category'], options?: Partial<AcademyItemDefinition>): AcademyItemDefinition {
  return { id, category, name: id, nameEn: id, setNumber: rules.setNumber, patch: rules.patch, ...options };
}

const catalog: AcademyItemDefinition[] = [
  definition('sword', 'component'), definition('rod', 'component'), definition('belt', 'component'), definition('glove', 'component'),
  definition('blade', 'completed', { recipe: ['sword', 'rod'], unique: true }),
  definition('gloves', 'completed', { recipe: ['glove', 'glove'], slots: 3 }),
  definition('radiant', 'radiant'), definition('artifact', 'artifact'), definition('not-craftable', 'radiant', { recipe: ['rod', 'belt'] }),
  definition('emblem', 'emblem', { recipe: ['sword', 'belt'], excludesChampionIds: ['alpha'] }),
  definition('hero', 'special', { supported: true, requiresChampionId: 'alpha' }), definition('support', 'support'),
  definition('remover', 'consumable', { effect: 'magnetic-remover', supported: true }), definition('reforger', 'consumable'),
];

const board = { zone: 'board', index: 21 } as const;
const bench = { zone: 'bench', index: 4 } as const;
const alpha = { championId: 'alpha', stars: 1, at: board } as const;
const filler = Array<string>(ACADEMY_ITEM_BENCH_CAPACITY).fill('belt');

function fixture(setup: Partial<AcademyItemSetup> = {}, draft?: Partial<ScenarioDraft>): Session {
  return createSession(rules, [{ id: 'alpha', setNumber: rules.setNumber, cost: 1 }], {
    mode: 'rolldown', lobby: 'free', targetIds: ['alpha'], level: 3, seed: 'item-fixture', ...draft,
    itemSetup: { catalog, startingUnits: [alpha], ...setup },
  });
}

function inventory(state: Session) {
  return state.items!.inventory;
}

function equipment(state: Session, at: UnitLocation = board) {
  return state.items!.equipped[state.player[at.zone][at.index]?.instanceId ?? ''] ?? [];
}

function buyAlpha(state: Session) {
  const slot = state.player.shop.findIndex(offer => offer?.championId === 'alpha');
  assert.ok(slot >= 0);
  return applyAction(state, { type: 'buy', slot, expectedToken: state.player.shop[slot]!.token });
}

function assertOwnership(state: Session): void {
  const units = [...state.player.board, ...state.player.bench].flatMap(unit => unit ? [unit.instanceId] : []);
  assert.ok(units.every(Boolean));
  assert.equal(new Set(units).size, units.length);
  const items = [...inventory(state), ...Object.values(state.items!.equipped).flat()];
  assert.equal(new Set(items.map(item => item.id)).size, items.length);
  assert.ok(Object.keys(state.items!.equipped).every(id => units.includes(id)));
  assert.ok(items.every(item => item.setNumber === rules.setNumber && item.patch === rules.patch));
  assert.ok(inventory(state).length <= ACADEMY_ITEM_BENCH_CAPACITY);
  for (const row of getPoolSnapshot(state)) {
    assert.equal(row.totalCopies, row.availableCopies + row.playerCopies + row.opponentCopies + row.reservedCopies + row.removedCopies);
  }
}

test('creates patch-scoped copies and validates scenario metadata and shared starter pool', () => {
  const state = fixture({ startingItems: ['sword', 'sword'], startingUnits: [alpha, { ...alpha, at: bench, stars: 2 }] }, {
    ownedCopies: { alpha: 1 }, removedCopies: { alpha: 2 },
  });
  assert.equal(getPoolSnapshot(state)[0].playerCopies, 5);
  assert.equal(state.player.board[0]?.championId, 'alpha');
  assert.equal(state.player.bench[bench.index]?.stars, 2);
  assert.deepEqual(inventory(state).map(({ itemId, category, source }) => ({ itemId, category, source })), [
    { itemId: 'sword', category: 'component', source: 'starting' }, { itemId: 'sword', category: 'component', source: 'starting' },
  ]);
  assertOwnership(state);
  assert.throws(() => fixture({ catalog: [definition('wrong', 'component', { patch: 'other' })] }), /Invalid or duplicate practice item/);
  assert.throws(() => fixture({ catalog: [...catalog, catalog[0]] }), /Invalid or duplicate practice item/);
  assert.throws(() => fixture({ startingItems: ['missing'] }), /Unknown practice item/);
  assert.throws(() => fixture({ startingItems: [...filler, 'sword'] }), /bench capacity/);
  assert.throws(() => fixture({ startingUnits: [alpha, alpha] }), /Invalid practice starter/);
  assert.throws(() => fixture({ startingUnits: [{ ...alpha, stars: 3 }] }, { removedCopies: { alpha: rules.poolByCost[1] - 8 } }), /exceeds availability/);
});

test('crafts unordered inventory recipes once and keeps earlier snapshots immutable', () => {
  const state = fixture({ startingItems: ['sword', 'rod', 'sword'] });
  const [sword, rod, duplicate] = inventory(state);
  assert.notEqual(sword.id, duplicate.id);
  assert.deepEqual(canCombineAcademyItems(state, rod.id, sword.id), { ok: true, resultItemId: 'blade' });
  const input = { type: 'combineItems', itemId: rod.id, withItemId: sword.id } as const;
  const made = applyAction(state, input);
  assert.deepEqual(inventory(made).map(item => [item.itemId, item.source]), [['sword', 'starting'], ['blade', 'crafted']]);
  assert.equal(inventory(made)[0], duplicate);
  assert.equal(made.items!.metrics.itemsCombined, 1);
  assert.deepEqual(inventory(state), [sword, rod, duplicate]);
  const repeated = applyAction(made, input);
  assert.deepEqual(repeated.lastResult, { ok: false, reason: 'itemMissing' });
  assert.deepEqual(inventory(repeated), inventory(made));
  assert.equal(repeated.items!.metrics.invalidActions, 1);
  assertOwnership(repeated);
});

test('rejects noncomponent special recipes, ambiguous pairs, repeated instance and disabled direct crafting', () => {
  const state = fixture({ catalog: [...catalog, definition('alternate', 'completed', { recipe: ['sword', 'rod'] })], startingItems: ['sword', 'rod', 'belt'] });
  const [sword, rod, belt] = inventory(state);
  for (const [first, second] of [[sword, rod], [rod, belt], [sword, sword]]) {
    assert.deepEqual(canCombineAcademyItems(state, first.id, second.id), { ok: false, reason: 'itemRecipe' });
  }
  const disabled = fixture({ allowInventoryCombine: false, startingItems: ['sword', 'rod'] });
  assert.deepEqual(canCombineAcademyItems(disabled, sword.id, rod.id), { ok: false, reason: 'itemUnsupported' });
  const held = applyAction(disabled, { type: 'equipItem', itemId: sword.id, to: board });
  assert.deepEqual(canEquipAcademyItem(held, rod.id, board), { ok: true, resultItemId: 'blade' });
});

test('auto-crafts equipped components atomically and validates holder restriction before consuming them', () => {
  const state = fixture({ startingItems: ['rod', 'belt'], startingUnits: [{ ...alpha, itemIds: ['sword', 'radiant', 'artifact'] }] });
  const [rod, belt] = inventory(state);
  const initialEquipment = equipment(state);
  assert.deepEqual(canEquipAcademyItem(state, belt.id, board), { ok: false, reason: 'itemTarget' });
  const rejected = applyAction(state, { type: 'equipItem', itemId: belt.id, to: board });
  assert.equal(equipment(rejected), initialEquipment);
  assert.equal(inventory(rejected), inventory(state));
  assert.deepEqual(canEquipAcademyItem(state, rod.id, board), { ok: true, resultItemId: 'blade' });
  const made = applyAction(state, { type: 'equipItem', itemId: rod.id, to: board });
  assert.deepEqual(equipment(made).map(item => item.itemId), ['blade', 'radiant', 'artifact']);
  assert.equal(equipment(made)[1], initialEquipment[1]);
  assert.equal(made.items!.metrics.itemsEquipped, 1);
  assert.equal(made.items!.metrics.itemsCombined, 1);
  assert.deepEqual(inventory(made), [belt]);
  assertOwnership(made);
});

test('enforces three slots, Unique, multi-slot items and explicitly supported special equipment', () => {
  const state = fixture({ startingItems: ['gloves', 'blade', 'support', 'hero', 'artifact'], startingUnits: [{ ...alpha, itemIds: ['blade'] }] });
  const [gloves, blade, support, hero, artifact] = inventory(state);
  assert.deepEqual(canEquipAcademyItem(state, gloves.id, board), { ok: false, reason: 'itemSlots' });
  assert.deepEqual(canEquipAcademyItem(state, blade.id, board), { ok: false, reason: 'itemUnique' });
  assert.deepEqual(canEquipAcademyItem(state, support.id, board), { ok: false, reason: 'itemUnsupported' });
  const withHero = applyAction(state, { type: 'equipItem', itemId: hero.id, to: board });
  assert.deepEqual(withHero.lastResult, { ok: true });
  const full = applyAction(withHero, { type: 'equipItem', itemId: artifact.id, to: board });
  assert.equal(equipment(full).length, 3);
  assert.deepEqual(canEquipAcademyItem(full, 'missing', board), { ok: false, reason: 'itemMissing' });
  const single = fixture({ startingItems: ['blade'], startingUnits: [{ ...alpha, itemIds: ['gloves'] }] });
  assert.deepEqual(canEquipAcademyItem(single, inventory(single)[0].id, board), { ok: false, reason: 'itemSlots' });
  assertOwnership(full);
});

test('moves on the same instance, rejects stale targets and refunds item identities when sold', () => {
  const state = fixture({ startingItems: ['artifact'], startingUnits: [{ ...alpha, itemIds: ['blade'] }] });
  const original = state.player.board[board.index]!;
  const moved = applyAction(state, { type: 'move', from: board, to: bench, expectedUnit: original });
  assert.equal(moved.player.bench[bench.index], original);
  assert.equal(equipment(moved, bench), equipment(state));
  const stale = applyAction(moved, { type: 'equipItem', itemId: inventory(state)[0].id, to: board, expectedUnit: original });
  assert.deepEqual(stale.lastResult, { ok: false, reason: 'staleUnit' });
  const sold = applyAction(stale, { type: 'sell', at: bench, expectedUnit: original });
  assert.equal(inventory(sold)[1], equipment(state)[0]);
  assert.deepEqual(sold.items!.equipped, {});
  assert.equal(sold.player.gold, state.player.gold + 1);
  assertOwnership(sold);
});

test('merge keeps destination items then returns overflow without crafting or duplicates', () => {
  const state = fixture({ startingUnits: [
    { ...alpha, itemIds: ['blade', 'sword'] }, { ...alpha, at: bench, itemIds: ['blade', 'rod', 'artifact'] },
  ] });
  const initial = [...equipment(state), ...equipment(state, bench)];
  const upgraded = buyAlpha(state);
  assert.equal(upgraded.player.board[board.index]?.instanceId, state.player.board[board.index]?.instanceId);
  assert.equal(upgraded.player.board[board.index]?.stars, 2);
  assert.equal(upgraded.player.bench[bench.index], null);
  assert.deepEqual(equipment(upgraded), [initial[0], initial[1], initial[3]]);
  assert.deepEqual(inventory(upgraded), [initial[2], initial[4]]);
  assert.equal(upgraded.items!.metrics.starsGained, 1);
  assert.equal(upgraded.items!.metrics.itemsCombined, 0);
  assertOwnership(upgraded);
});

test('chained star upgrade preserves items and records both star steps', () => {
  const state = fixture({ startingUnits: [
    { ...alpha, itemIds: ['artifact'] }, { ...alpha, at: bench, itemIds: ['radiant'] },
    { ...alpha, at: { zone: 'board', index: 1 }, stars: 2, itemIds: ['blade'] },
    { ...alpha, at: { zone: 'bench', index: 2 }, stars: 2, itemIds: ['rod'] },
  ] });
  const destination = { zone: 'board', index: 1 } as const;
  const upgraded = buyAlpha(state);
  assert.equal(upgraded.player.board[1]?.stars, 3);
  assert.equal(upgraded.player.board[1]?.instanceId, state.player.board[1]?.instanceId);
  assert.deepEqual(equipment(upgraded, destination).map(item => item.itemId), ['blade', 'artifact', 'rod']);
  assert.deepEqual(inventory(upgraded).map(item => item.itemId), ['radiant']);
  assert.equal(upgraded.items!.metrics.starsGained, 2);
  assert.equal(upgraded.timeline.at(-1)?.kind, 'buy');
  assertOwnership(upgraded);
});

test('buy, sell and loot refuse a full item bench before any gold, offer, unit or award changes', () => {
  const state = fixture({ startingItems: filler, startingUnits: [
    { ...alpha, itemIds: ['gloves'] }, { ...alpha, at: bench, itemIds: ['artifact'] },
  ], loot: [{ id: 'big', label: 'Big', kind: 'orb', reward: { itemIds: ['sword'], gold: 8 } }] });
  const bought = buyAlpha(state);
  const sold = applyAction(bought, { type: 'sell', at: bench });
  const collected = applyAction(sold, { type: 'collectLoot', orbId: 'big' });
  for (const action of [bought, sold, collected]) {
    assert.deepEqual(action.lastResult, { ok: false, reason: 'itemCapacity' });
    assert.equal(action.player.gold, state.player.gold);
    assert.deepEqual(action.player.shop, state.player.shop);
    assert.deepEqual(action.player.board, state.player.board);
    assert.deepEqual(action.player.bench, state.player.bench);
    assert.equal(action.items!.orbs, state.items!.orbs);
    assert.equal(inventory(action), inventory(state));
    assertOwnership(action);
  }
  const rolled = applyAction(collected, { type: 'refresh' });
  assert.equal(rolled.metrics.refreshesWithBuyableTarget, 0);
  assert.equal(rolled.metrics.targetsMissed, 0);
  assert.equal(rolled.items, collected.items);
  assert.equal(collected.items!.metrics.invalidActions, 3);
});

test('Magnetic Remover consumes once and atomically returns all equipped item instances', () => {
  const state = fixture({ startingItems: ['remover', 'reforger', ...filler.slice(0, -2)], startingUnits: [{ ...alpha, itemIds: ['blade', 'artifact'] }] });
  const [remover, reforger] = inventory(state);
  assert.deepEqual(canUseAcademyItem(state, reforger.id, board), { ok: false, reason: 'itemUnsupported' });
  assert.deepEqual(canUseAcademyItem(state, remover.id, board), { ok: false, reason: 'itemCapacity' });
  const blocked = applyAction(state, { type: 'useItem', itemId: remover.id, to: board });
  assert.equal(equipment(blocked), equipment(state));
  assert.equal(inventory(blocked), inventory(state));
  const room = fixture({ startingItems: ['remover', 'reforger'], startingUnits: [{ ...alpha, at: bench, itemIds: ['blade', 'artifact'] }] });
  const used = applyAction(room, { type: 'useItem', itemId: inventory(room)[0].id, to: bench });
  assert.deepEqual(inventory(used), [inventory(room)[1], ...equipment(room, bench)]);
  assert.deepEqual(used.items!.equipped, {});
  assert.equal(used.items!.metrics.itemsRemoved, 2);
  assert.deepEqual(applyAction(used, { type: 'useItem', itemId: inventory(room)[0].id, to: bench }).lastResult, { ok: false, reason: 'itemMissing' });
  assertOwnership(used);
});

test('seeded loot choices are stable by orb ID, do not change shop RNG, and grant gold and items only once', () => {
  const fixed = { id: 'fixed', label: 'Fixed', kind: 'orb', reward: { itemIds: ['sword'], gold: 5 } } as const;
  const choice = { id: 'choice', label: 'Choice', kind: 'box', rewards: [{ itemIds: ['sword'] }, { itemIds: ['rod'], gold: 3 }] } as const;
  const state = fixture({ loot: [fixed, choice] });
  const reordered = fixture({ loot: [choice, fixed] });
  assert.deepEqual(state.items!.orbs[1].reward, reordered.items!.orbs[0].reward);
  assert.deepEqual(state.player.shop, fixture().player.shop);
  assert.equal(state.player.randomState, fixture().player.randomState);
  const granted = applyAction(state, { type: 'collectLoot', orbId: fixed.id });
  const repeated = applyAction(granted, { type: 'collectLoot', orbId: fixed.id });
  assert.equal(granted.player.gold, state.player.gold + 5);
  assert.equal(granted.items!.metrics.orbsCollected, 1);
  assert.equal(granted.items!.metrics.lootGold, 5);
  assert.deepEqual(inventory(granted).map(item => [item.itemId, item.source]), [['sword', 'loot']]);
  assert.equal(state.items!.orbs[0].collected, false);
  assert.deepEqual(repeated.lastResult, { ok: false, reason: 'lootUnavailable' });
  assert.equal(repeated.player.gold, granted.player.gold);
  assert.deepEqual(granted.timeline, [{ t: 0, kind: 'loot', gold: state.player.gold + 5 }]);
  assert.equal(repeated.timeline, granted.timeline);
  const itemOnly = fixture({ loot: [{ ...fixed, reward: { itemIds: ['sword'] } }] });
  assert.equal(applyAction(itemOnly, { type: 'collectLoot', orbId: fixed.id }).timeline, itemOnly.timeline);
  assertOwnership(repeated);
});

test('item mode counts all active refused player actions and ignores successes and clock ticks', () => {
  const start = fixture({}, { gold: 0 });
  const refresh = applyAction(start, { type: 'refresh' });
  const sell = applyAction(refresh, { type: 'sell', at: bench });
  const elapsed = applyAction(sell, { type: 'advance' }, 200);
  const locked = applyAction(elapsed, { type: 'toggleLock' });
  assert.equal(refresh.items!.metrics.invalidActions, 1);
  assert.equal(sell.items!.metrics.invalidActions, 2);
  assert.equal(locked.items, sell.items);
  assert.equal(start.items!.metrics.invalidActions, 0);
});

test('rejects malformed orb fixtures and blocks collection at the exact deadline', () => {
  const orb = { id: 'timed', label: 'Timed', kind: 'box', reward: { gold: 10 } } as const;
  assert.throws(() => fixture({ loot: [orb, orb] }), /duplicate practice loot/);
  assert.throws(() => fixture({ loot: [{ ...orb, rewards: [] }] }), /invalid or duplicate practice loot/i);
  assert.throws(() => fixture({ loot: [{ ...orb, reward: { gold: -1 } }] }), /Invalid practice loot reward/);
  assert.throws(() => fixture({ loot: [{ id: 'empty', label: 'Empty', kind: 'orb', rewards: [{}] }] }), /Invalid practice loot reward/);
  const state = fixture({ loot: [orb] }, { durationMs: 1000 });
  const deadline = applyAction(state, { type: 'collectLoot', orbId: orb.id }, 1000);
  assert.deepEqual(deadline.lastResult, { ok: false, reason: 'finished' });
  assert.equal(deadline.player.gold, state.player.gold);
  assert.equal(deadline.items, state.items);
  assert.equal(applyAction(deadline, { type: 'collectLoot', orbId: orb.id }, 2000), deadline);
  assert.equal(applyAction(state, { type: 'collectLoot', orbId: orb.id }, 999).player.gold, state.player.gold + 10);
});
