import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyAction, createSession, getPoolSnapshot } from '../src/lib/roll-academy/engine';
import {
  ACADEMY_ITEM_BENCH_CAPACITY, canChooseAcademyArmoryItem, canOpenAcademyArmory, canUseAcademyItem,
} from '../src/lib/roll-academy/item-system';
import { SET19_ACADEMY_RULES as rules } from '../src/lib/roll-academy/rules';
import type { AcademyArmorySetup, AcademyItemDefinition, AcademyItemSetup, ScenarioDraft, Session, UnitLocation } from '../src/lib/roll-academy/types';

function define(id: string, category: AcademyItemDefinition['category'], fields?: Partial<AcademyItemDefinition>): AcademyItemDefinition {
  return { id, category, name: id, nameEn: id, setNumber: rules.setNumber, patch: rules.patch, ...fields };
}

const catalog: AcademyItemDefinition[] = [
  define('c1', 'component'), define('c2', 'component'), define('c3', 'component'),
  define('full1', 'completed'), define('full2', 'completed'), define('filler', 'completed'),
  define('r1', 'radiant'), define('r2', 'radiant'), define('a1', 'artifact'), define('a2', 'artifact'),
  define('training-support', 'support', { supported: true }), define('support2', 'support', { supported: true }),
  define('unknown-support', 'support'), define('special', 'special', { supported: true }),
  define('e1', 'emblem', { recipe: ['c1', 'c2'] }), define('e2', 'emblem'),
  define('locked', 'completed', { removable: false }), define('blocked', 'completed', { supported: false }),
  define('magnet', 'consumable', { effect: 'magnetic-remover', supported: true }),
  define('golden', 'consumable', { effect: 'golden-item-remover', supported: true }),
  define('reforger', 'consumable', { effect: 'reforger', supported: true }),
];
const roster = Array.from({ length: 25 }, (_, index) => ({ id: `unit${index}`, setNumber: rules.setNumber, cost: 1 as const }));
const board = { zone: 'board', index: 0 } as const;
const bench = { zone: 'bench', index: 0 } as const;
const alpha = { championId: 'unit0', stars: 1, at: board, itemIds: ['full1'] } as const;
const allSlots = Array<string>(ACADEMY_ITEM_BENCH_CAPACITY).fill('filler');

const componentArmory: AcademyArmorySetup = { id: 'components', label: 'Linh kiện', labelEn: 'Components', kind: 'component', itemIds: ['c1', 'c2', 'c3'], offerCount: 2 };

function setup(items: Partial<AcademyItemSetup> = {}, draft: Partial<ScenarioDraft> = {}): Session {
  return createSession(rules, roster, {
    targetIds: [alpha.championId], durationMs: 5000, seed: 'phase2-fixture', level: 3, gold: 99, lobby: 'free', ...draft,
    itemSetup: { catalog, startingUnits: [alpha], ...items },
  });
}

function item(state: Session, itemId: string) {
  const found = state.items!.inventory.find(entry => entry.itemId === itemId);
  assert.ok(found, `${itemId} must be in the item bench`);
  return found;
}

function held(state: Session, at: UnitLocation = board) {
  const instance = state.player[at.zone][at.index]?.instanceId;
  return (instance && state.items!.equipped[instance]) || [];
}

function accept(state: Session, action: Parameters<typeof applyAction>[1], now?: number) {
  const next = applyAction(state, action, now);
  assert.deepEqual(next.lastResult, { ok: true });
  return next;
}

function checkOwnership(state: Session) {
  const unitIds = new Set([...state.player.board, ...state.player.bench].flatMap(unit => unit?.instanceId ? [unit.instanceId] : []));
  assert.ok(Object.keys(state.items!.equipped).every(id => unitIds.has(id)));
  const allItems = [...state.items!.inventory, ...Object.values(state.items!.equipped).flat()];
  assert.equal(new Set(allItems.map(item => item.id)).size, allItems.length);
  assert.ok(state.items!.inventory.length <= ACADEMY_ITEM_BENCH_CAPACITY);
  assert.ok(getPoolSnapshot(state).every(row => row.totalCopies === row.playerCopies + row.opponentCopies
    + row.availableCopies + row.reservedCopies + row.removedCopies));
}

test('armory offers are catalog scoped, without duplicates, and reproducible without altering shop RNG', () => {
  const other: AcademyArmorySetup = { id: 'radiants', kind: 'radiant', label: 'Ánh Sáng', itemIds: ['r1', 'r2'] };
  const first = setup({ armories: [componentArmory, other] });
  const second = setup({ armories: [other, componentArmory] });
  assert.deepEqual(first.items!.armories[0], second.items!.armories[1]);
  assert.deepEqual(first.items!.armories[1].options, ['r1', 'r2']);
  assert.equal(new Set(first.items!.armories[0].options).size, 2);
  assert.equal(first.items!.armories[0].provenance, 'scenario');
  assert.deepEqual(first.player.shop, setup().player.shop);
  assert.equal(first.player.randomState, second.player.randomState);
  assert.throws(() => setup({ armories: [componentArmory, componentArmory] }), /duplicate practice armory/);
  assert.throws(() => setup({ armories: [{ ...componentArmory, itemIds: ['c1', 'c1'] }] }), /practice armory/);
  assert.throws(() => setup({ armories: [{ ...componentArmory, itemIds: ['r1', 'r2'] }] }), /practice armory/);
  assert.throws(() => setup({ armories: [{ ...componentArmory, offerCount: 1 }] }), /practice armory/);
  assert.throws(() => setup({ armories: [{ ...componentArmory, offerCount: 4 }] }), /practice armory/);
  const explicitSupport = { ...componentArmory, kind: 'support' as const, itemIds: ['training-support', 'support2'] };
  assert.ok(setup({ armories: [explicitSupport] }).items!.armories[0]);
  assert.throws(() => setup({ armories: [{ ...explicitSupport, itemIds: ['unknown-support', 'support2'] }] }), /practice armory/);
});

test('armory can open when full, remains open through roll, and grants one choice after room becomes available', () => {
  const state = setup({ startingItems: allSlots, armories: [componentArmory] });
  const armoryId = componentArmory.id;
  const chosen = state.items!.armories[0].options[0];
  assert.deepEqual(canOpenAcademyArmory(state, armoryId), { ok: true });
  assert.deepEqual(canChooseAcademyArmoryItem(state, armoryId, chosen), { ok: false, reason: 'armoryUnavailable' });
  const opened = accept(state, { type: 'openArmory', armoryId });
  assert.equal(opened.items!.inventory, state.items!.inventory);
  assert.equal(state.items!.armories[0].status, 'ready');
  assert.deepEqual(canOpenAcademyArmory(opened, armoryId), { ok: false, reason: 'armoryUnavailable' });
  const rolled = accept(opened, { type: 'refresh' }, 400);
  assert.equal(rolled.player.gold, state.player.gold - rules.refreshCost);
  assert.equal(rolled.items!.armories, opened.items!.armories);
  const denied = applyAction(rolled, { type: 'chooseArmoryItem', armoryId, itemId: chosen });
  assert.deepEqual(denied.lastResult, { ok: false, reason: 'itemCapacity' });
  assert.equal(denied.items!.armories, opened.items!.armories);
  assert.equal(denied.items!.metrics.resourceRefusals, 1);
  const itemId = item(denied, 'filler').id;
  const room = accept(denied, { type: 'equipItem', itemId, to: board });
  const bad = applyAction(room, { type: 'chooseArmoryItem', armoryId, itemId: 'r1' });
  assert.deepEqual(bad.lastResult, { ok: false, reason: 'armoryChoice' });
  assert.equal(bad.items!.inventory, room.items!.inventory);
  const claimed = accept(bad, { type: 'chooseArmoryItem', armoryId, itemId: chosen }, 4_999);
  assert.equal(claimed.items!.armories[0].status, 'resolved');
  assert.equal(claimed.items!.armories[0].chosenItemId, chosen);
  assert.equal(claimed.items!.metrics.armoriesOpened, 1);
  assert.equal(claimed.items!.metrics.armoryItemsChosen, 1);
  assert.equal(item(claimed, chosen).source, 'armory');
  assert.equal(claimed.player.gold, rolled.player.gold);
  const repeat = applyAction(claimed, { type: 'chooseArmoryItem', armoryId, itemId: chosen });
  assert.deepEqual(repeat.lastResult, { ok: false, reason: 'armoryUnavailable' });
  assert.equal(repeat.items!.inventory, claimed.items!.inventory);
  checkOwnership(repeat);
});

test('an open or ready armory does not grant rewards at the exact deadline or after a finish', () => {
  const state = setup({ armories: [componentArmory] });
  const opened = accept(state, { type: 'openArmory', armoryId: componentArmory.id });
  const chosen = opened.items!.armories[0].options[0];
  const late = applyAction(opened, { type: 'chooseArmoryItem', armoryId: componentArmory.id, itemId: chosen }, 5_000);
  assert.deepEqual(late.lastResult, { ok: false, reason: 'finished' });
  assert.equal(late.items, opened.items);
  const manual = accept(state, { type: 'finish' });
  assert.deepEqual(canOpenAcademyArmory(manual, componentArmory.id), { ok: false, reason: 'finished' });
  assert.equal(applyAction(manual, { type: 'openArmory', armoryId: componentArmory.id }), manual);
});

for (const [from, to, category] of [
  ['c1', 'c2', 'component'], ['full1', 'full2', 'completed'], ['r1', 'r2', 'radiant'], ['a1', 'a2', 'artifact'], ['e1', 'e2', 'emblem'],
] as const) {
  test(`Reforger transforms only explicitly configured ${category} and returns a fresh instance from the bench holder`, () => {
    const state = setup({ startingUnits: [{ ...alpha, at: bench, itemIds: [from] }], startingItems: ['reforger'], reforgePools: { [from]: [to] } });
    const source = held(state, bench)[0];
    const use = { type: 'useItem', itemId: item(state, 'reforger').id, to: bench, expectedUnit: state.player.bench[bench.index]! } as const;
    assert.deepEqual(canUseAcademyItem(state, use.itemId, bench), { ok: true });
    const result = accept(state, use, 4_999);
    const reforged = item(result, to);
    assert.equal(held(result, bench).length, 0);
    assert.equal(result.items!.inventory.length, 1);
    assert.equal(result.items!.metrics.reforges, 1);
    assert.notEqual(reforged.id, source.id);
    assert.equal(reforged.source, 'reforged');
    assert.deepEqual(reforged.reforgeHistory, [from]);
    assert.equal(reforged.category, category);
    assert.equal(result.player.gold, state.player.gold);
    assert.equal(held(state, bench)[0], source);
    assert.deepEqual(applyAction(result, use).lastResult, { ok: false, reason: 'itemMissing' });
    checkOwnership(result);
  });
}

test('Reforger does not guess a pool for special, support, locked or unconfigured gear and refuses mixed gear atomically', () => {
  for (const missing of ['special', 'training-support', 'locked', 'a1']) {
    const state = setup({ startingUnits: [{ ...alpha, itemIds: ['full1', missing] }], startingItems: ['reforger'], reforgePools: { full1: ['full2'] } });
    const consumable = item(state, 'reforger');
    const refused = applyAction(state, { type: 'useItem', itemId: consumable.id, to: board });
    assert.deepEqual(refused.lastResult, { ok: false, reason: 'reforgeUnavailable' }, missing);
    assert.equal(refused.items!.inventory, state.items!.inventory);
    assert.equal(refused.items!.equipped, state.items!.equipped);
    assert.equal(refused.items!.nextItemId, state.items!.nextItemId);
  }
  const invalidPools: NonNullable<AcademyItemSetup['reforgePools']>[] = [
    { full1: ['r1'] }, { full1: ['full1'] }, { full1: ['blocked'] }, { full1: ['full2', 'full2'] },
    { magnet: ['reforger'] }, { locked: ['full2'] }, { 'training-support': ['support2'] }, { special: ['special'] },
  ];
  for (const pool of invalidPools) {
    assert.throws(() => setup({ reforgePools: pool }), /Invalid practice reforge pool/);
  }
});

test('Reforger preserves capacity, seed and expected holder across quick commands', () => {
  const spare = { zone: 'bench', index: 1 } as const;
  const state = setup({ startingUnits: [
    { ...alpha, itemIds: ['full1', 'a1'] }, { ...alpha, at: spare, itemIds: [] },
  ], startingItems: ['reforger', ...allSlots.slice(1)], reforgePools: { full1: ['full2'], a1: ['a2'] } });
  const use = { type: 'useItem', itemId: item(state, 'reforger').id, to: board, expectedUnit: state.player.board[0]! } as const;
  const full = applyAction(state, use);
  assert.deepEqual(full.lastResult, { ok: false, reason: 'itemCapacity' });
  assert.equal(full.items!.inventory, state.items!.inventory);
  assert.equal(full.items!.metrics.resourceRefusals, 1);
  const moved = accept(full, { type: 'move', from: board, to: bench });
  const stale = applyAction(moved, use);
  assert.deepEqual(stale.lastResult, { ok: false, reason: 'staleUnit' });
  assert.equal(stale.items!.equipped, moved.items!.equipped);
  const ready = accept(state, { type: 'equipItem', itemId: item(state, 'filler').id, to: spare });
  const permitted = accept(ready, use);
  assert.equal(permitted.items!.inventory.length, ACADEMY_ITEM_BENCH_CAPACITY);
  assert.deepEqual(permitted.items!.inventory.slice(-2).map(item => item.itemId), ['full2', 'a2']);
  assert.deepEqual(applyAction(ready, use, 5_000).lastResult, { ok: false, reason: 'finished' });
  const seeded = () => {
    const fresh = setup({ startingItems: ['reforger', 'reforger'], startingUnits: [{ ...alpha, itemIds: ['c1'] }], reforgePools: { c1: ['c2', 'c3'], c2: ['c1', 'c3'], c3: ['c1', 'c2'] } });
    const castReforger = (state: Session) => accept(state, { type: 'useItem', itemId: item(state, 'reforger').id, to: board });
    const issued = castReforger(fresh);
    const result = issued.items!.inventory.find(equipment => equipment.source === 'reforged')!;
    assert.ok(['c2', 'c3'].includes(result.itemId));
    const reequipped = accept(issued, { type: 'equipItem', itemId: result.id, to: board });
    const second = castReforger(reequipped);
    assert.deepEqual(second.items!.inventory.map(item => item.reforgeHistory), [['c1', result.itemId]]);
    assert.ok(!['c1', result.itemId].includes(second.items!.inventory[0].itemId));
    assert.equal(second.items!.metrics.reforges, 2);
    checkOwnership(second);
    return second;
  };
  assert.deepEqual(seeded(), seeded());
});

test('Golden Remover converts existing and future regular removers, then repeatedly removes eligible gear unchanged', () => {
  const state = setup({ startingItems: ['magnet'], goldenRemoverConvertsTo: 'reforger', startingUnits: [{ ...alpha, itemIds: ['full1', 'locked'] }],
    loot: [
      { id: 'golden', label: 'Golden', kind: 'orb', reward: { itemIds: ['golden'] } },
      { id: 'magnet', label: 'Magnet', kind: 'orb', reward: { itemIds: ['magnet'] } },
    ], armories: [{ id: 'special', label: 'Special', kind: 'special', itemIds: ['magnet', 'golden'] }],
  });
  const old = item(state, 'magnet');
  const received = accept(state, { type: 'collectLoot', orbId: 'golden' });
  const golden = item(received, 'golden');
  assert.equal(item(received, 'reforger').source, 'converted');
  assert.notEqual(item(received, 'reforger').id, old.id);
  assert.deepEqual(applyAction(received, { type: 'useItem', itemId: old.id, to: board }).lastResult, { ok: false, reason: 'itemMissing' });
  const receivedAgain = accept(received, { type: 'collectLoot', orbId: 'magnet' });
  const opened = accept(receivedAgain, { type: 'openArmory', armoryId: 'special' });
  const picked = accept(opened, { type: 'chooseArmoryItem', armoryId: 'special', itemId: 'magnet' });
  assert.equal(picked.items!.inventory.filter(item => item.itemId === 'reforger').length, 3);
  const equipment = held(picked);
  const use = { type: 'useItem', itemId: golden.id, to: board } as const;
  const first = accept(picked, use);
  assert.equal(item(first, 'golden'), golden);
  assert.equal(item(first, 'full1'), equipment[0]);
  assert.deepEqual(held(first), [equipment[1]]);
  assert.deepEqual(applyAction(first, use).lastResult, { ok: false, reason: 'itemTarget' });
  const reequipped = accept(first, { type: 'equipItem', itemId: equipment[0].id, to: board });
  const second = accept(reequipped, use);
  assert.equal(item(second, 'golden'), golden);
  assert.equal(item(second, 'full1'), equipment[0]);
  assert.equal(second.items!.metrics.goldenRemoverUses, 2);
  assert.equal(second.items!.metrics.itemsRemoved, 2);
  checkOwnership(second);
  const bothSeeded = setup({ startingItems: ['magnet', 'golden'], goldenRemoverConvertsTo: 'reforger' });
  assert.ok(bothSeeded.items!.inventory.every(item => item.itemId !== 'magnet'));
});

test('Golden Remover does not free its own slot, and an unsupported Golden identity does not activate', () => {
  const state = setup({ startingItems: ['golden', ...allSlots.slice(1)] });
  const use = { type: 'useItem', itemId: item(state, 'golden').id, to: board } as const;
  const refused = applyAction(state, use);
  assert.deepEqual(refused.lastResult, { ok: false, reason: 'itemCapacity' });
  assert.equal(refused.items!.inventory, state.items!.inventory);
  assert.equal(refused.items!.equipped, state.items!.equipped);
  assert.throws(() => setup({ goldenRemoverConvertsTo: 'magnet' }), /invalid practice golden/i);
  const unsupported = setup({ catalog: catalog.map(item => item.id === 'golden' ? { ...item, supported: false } : item), startingItems: ['golden', 'magnet'], goldenRemoverConvertsTo: 'reforger' });
  assert.ok(item(unsupported, 'magnet'));
  assert.deepEqual(canUseAcademyItem(unsupported, item(unsupported, 'golden').id, board), { ok: false, reason: 'itemUnsupported' });
});

test('board and unit bench capacity refusals preserve gold, shared copies, gear, and separate practice metrics', () => {
  const startingUnits: AcademyItemSetup['startingUnits'] = [alpha,
    ...Array.from({ length: 2 }, (_, index) => ({ championId: `unit${index + 1}`, stars: 1 as const, at: { zone: 'board' as const, index: index + 1 } })),
    ...Array.from({ length: rules.benchSlots }, (_, index) => ({ championId: `unit${index + 3}`, stars: 1 as const, at: { zone: 'bench' as const, index } })),
  ];
  const first = setup({ startingUnits, startingItems: ['r1'] });
  const blocked = applyAction(first, { type: 'move', from: bench, to: { zone: 'board', index: 4 } });
  assert.deepEqual(blocked.lastResult, { ok: false, reason: 'board' });
  const offer = blocked.player.shop[0]!;
  const noRoom = applyAction(blocked, { type: 'buy', slot: 0, expectedToken: offer.token });
  assert.deepEqual(noRoom.lastResult, { ok: false, reason: 'bench' });
  assert.equal(noRoom.player.gold, first.player.gold);
  assert.equal(noRoom.player.shop[0], offer);
  const wrongTarget = applyAction(noRoom, { type: 'equipItem', itemId: item(first, 'r1').id, to: { zone: 'board', index: 4 } });
  assert.deepEqual(wrongTarget.lastResult, { ok: false, reason: 'itemTarget' });
  const swapped = accept(wrongTarget, { type: 'move', from: bench, to: board });
  const sameCell = accept(swapped, { type: 'move', from: board, to: board });
  assert.equal(sameCell.items!.metrics.resourceRefusals, 2);
  assert.equal(sameCell.items!.metrics.invalidEquips, 1);
  assert.equal(sameCell.items!.metrics.invalidActions, 3);
  assert.equal(sameCell.items!.metrics.unitMoves, 1);
  assert.equal(sameCell.player.board.filter(Boolean).length, 3);
  assert.equal(held(sameCell, bench), held(first));
  checkOwnership(sameCell);
});
