import { copiesForStars, type PurchasePlacement } from './inventory';
import { createAcademyArmories, planAcademyArmory } from './item-armory';
import { academyLootRestAt } from './arena-loot';
import { readAcademyReforgePools, rollAcademyReforge, type AcademyReforgeResult } from './item-reforge';
import { hashSeed, nextRandomState } from './seed';
import type {
  AcademyItemAction, AcademyItemCategory, AcademyItemDefinition, AcademyItemInstance, AcademyItemsState,
  AcademyLootOrb, AcademyLootRewardSetup, AcademyUnit, ActionFailure, ActionResult, Session, UnitLocation,
} from './types';

export { canChooseAcademyArmoryItem, canOpenAcademyArmory } from './item-armory';

export const ACADEMY_ITEM_BENCH_CAPACITY = 20;
export const ACADEMY_UNIT_ITEM_SLOTS = 3;

const categories: readonly AcademyItemCategory[] = ['component', 'completed', 'radiant', 'artifact', 'support', 'emblem', 'consumable', 'special'];
const craftable = new Set<AcademyItemCategory>(['completed', 'emblem']);

type Failure = { ok: false; reason: ActionFailure };
export type AcademyItemPreview = { ok: true; resultItemId?: string } | Failure;
type ItemPlan<T> = ({ ok: true } & T) | Failure;

function reject(reason: ActionFailure): Failure {
  return { ok: false, reason };
}

function unitAt(state: Session, at: UnitLocation): AcademyUnit | null {
  if ((at.zone !== 'board' && at.zone !== 'bench') || !Number.isInteger(at.index) || at.index < 0) return null;
  return state.player[at.zone][at.index] ?? null;
}

function recipeKey(left: string, right: string): string {
  return JSON.stringify(left < right ? [left, right] : [right, left]);
}

function buildRecipeIndex(definitions: AcademyItemsState['definitions']): Record<string, string> {
  const recipes = new Map<string, string | null>();
  for (const item of Object.values(definitions)) {
    if (!item.recipe || item.supported === false || !craftable.has(item.category)) continue;
    const [left, right] = item.recipe;
    if ([left, right].some(id => definitions[id]?.category !== 'component' || definitions[id].supported === false)) continue;
    const key = recipeKey(left, right);
    // Ambiguous entries stay unavailable instead of selecting one by load order.
    recipes.set(key, recipes.has(key) ? null : item.id);
  }
  return Object.fromEntries(Array.from(recipes).filter((entry): entry is [string, string] => entry[1] !== null));
}

function requireDefinitions(items: AcademyItemsState, itemIds: readonly string[]): void {
  for (const id of itemIds) {
    if (!items.definitions[id]) throw new RangeError(`Unknown practice item: ${id}`);
  }
}

function normalizeReward(items: AcademyItemsState, reward: AcademyLootRewardSetup): AcademyLootOrb['reward'] {
  const itemIds = [...(reward.itemIds ?? [])];
  const gold = reward.gold ?? 0;
  requireDefinitions(items, itemIds);
  if (!Number.isSafeInteger(gold) || gold < 0 || itemIds.length > items.inventoryCapacity || (!gold && !itemIds.length)) {
    throw new RangeError('Invalid practice loot reward');
  }
  return { itemIds, gold };
}

function spawnItem(items: AcademyItemsState, itemId: string, source: AcademyItemInstance['source']): AcademyItemInstance {
  const { category, setNumber, patch } = items.definitions[itemId];
  return { id: `item-${items.nextItemId++}`, itemId, category, setNumber, patch, source };
}

function grantItems(items: AcademyItemsState, itemIds: readonly string[], source: AcademyItemInstance['source']): void {
  if (!itemIds.length) return;
  const inventory = [...items.inventory, ...itemIds.map(id => spawnItem(items, id, source))];
  const reforgeId = items.goldenRemoverConvertsTo;
  const hasGolden = reforgeId && inventory.some(item => {
    const definition = items.definitions[item.itemId];
    return definition.category === 'consumable' && definition.effect === 'golden-item-remover' && definition.supported === true;
  });
  items.inventory = hasGolden ? inventory.map(item => {
    const definition = items.definitions[item.itemId];
    if (definition.category !== 'consumable' || definition.effect !== 'magnetic-remover') return item;
    return spawnItem(items, reforgeId, 'converted');
  }) : inventory;
}

function newUnitId(items: AcademyItemsState): string {
  return `unit-${items.nextUnitId++}`;
}

function equipmentFailure(
  items: AcademyItemsState,
  unit: AcademyUnit,
  definition: AcademyItemDefinition,
  held: readonly AcademyItemInstance[],
): Failure | undefined {
  if (definition.supported === false || definition.category === 'consumable'
    || ((definition.category === 'support' || definition.category === 'special') && definition.supported !== true)) {
    return reject('itemUnsupported');
  }
  if ((definition.requiresChampionId && definition.requiresChampionId !== unit.championId)
    || definition.excludesChampionIds?.includes(unit.championId)) return reject('itemTarget');
  if (definition.unique && held.some(item => item.itemId === definition.id)) return reject('itemUnique');
  const slotsUsed = held.reduce((sum, item) => sum + (items.definitions[item.itemId].slots ?? 1), 0);
  if (slotsUsed + (definition.slots ?? 1) > ACADEMY_UNIT_ITEM_SLOTS) return reject('itemSlots');
  return undefined;
}

/** Reserves explicit starter copies before the existing ownership presets and shared shops. */
export function placeAcademyItemStarters(state: Session): void {
  for (const starter of state.scenario.itemSetup?.startingUnits ?? []) {
    const { at, championId, stars } = starter;
    if ((at.zone !== 'board' && at.zone !== 'bench') || !Number.isInteger(at.index)
      || at.index < 0 || at.index >= state.player[at.zone].length || unitAt(state, at)
      || !Object.hasOwn(state.champions, championId) || ![1, 2, 3].includes(stars)) {
      throw new RangeError(`Invalid practice starter: ${championId}`);
    }
    const copies = copiesForStars(stars);
    if (state.available[championId] < copies) throw new RangeError(`Starting ownership exceeds availability: ${championId}`);
    state.player[at.zone][at.index] = { championId, stars };
    state.available[championId] -= copies;
  }
  if (state.player.board.filter(Boolean).length > state.player.level) throw new RangeError('Starting board exceeds player level');
}

export function createAcademyItems(state: Session): AcademyItemsState | undefined {
  const setup = state.scenario.itemSetup;
  if (!setup) return undefined;

  const definitions: Record<string, AcademyItemDefinition> = Object.create(null);
  for (const definition of setup.catalog) {
    if (!definition.id || definitions[definition.id] || definition.setNumber !== state.rules.setNumber
      || definition.patch !== state.rules.patch || !categories.includes(definition.category)
      || (definition.slots !== undefined && ![1, 2, 3].includes(definition.slots))) {
      throw new RangeError(`Invalid or duplicate practice item for Set ${state.rules.setNumber} ${state.rules.patch}: ${definition.id}`);
    }
    definitions[definition.id] = {
      ...definition,
      ...(definition.recipe ? { recipe: [...definition.recipe] } : {}),
      ...(definition.stats ? { stats: { ...definition.stats } } : {}),
      ...(definition.excludesChampionIds ? { excludesChampionIds: [...definition.excludesChampionIds] } : {}),
    };
  }

  const items: AcademyItemsState = {
    definitions, recipes: buildRecipeIndex(definitions), inventory: [], equipped: {}, orbs: [],
    armories: createAcademyArmories(state, definitions), pickups: [], reforgePools: readAcademyReforgePools(state, definitions),
    inventoryCapacity: ACADEMY_ITEM_BENCH_CAPACITY, nextItemId: 1, nextUnitId: 1,
    metrics: {
      orbsCollected: 0, lootGold: 0, itemsCombined: 0, itemsEquipped: 0, itemsRemoved: 0, starsGained: 0, invalidActions: 0,
      invalidEquips: 0, resourceRefusals: 0, unitMoves: 0, armoriesOpened: 0, armoryItemsChosen: 0, reforges: 0,
      goldenRemoverUses: 0, consumableUses: 0,
    },
  };
  if (setup.goldenRemoverConvertsTo !== undefined) {
    const result = definitions[setup.goldenRemoverConvertsTo];
    if (result?.category !== 'consumable' || result.effect !== 'reforger' || result.supported !== true) {
      throw new RangeError('Invalid practice Golden Item Remover conversion target');
    }
    items.goldenRemoverConvertsTo = result.id;
  }
  const startingItems = setup.startingItems ?? [];
  requireDefinitions(items, startingItems);
  if (startingItems.length > items.inventoryCapacity) throw new RangeError('Starting items exceed item bench capacity');
  grantItems(items, startingItems, 'starting');

  for (const unit of [...state.player.board, ...state.player.bench]) {
    if (unit) unit.instanceId = newUnitId(items);
  }
  for (const starter of setup.startingUnits ?? []) {
    const unit = unitAt(state, starter.at)!;
    const itemIds = starter.itemIds ?? [];
    if (!itemIds.length) continue;
    requireDefinitions(items, itemIds);
    const held: AcademyItemInstance[] = [];
    for (const id of itemIds) {
      const refused = equipmentFailure(items, unit, definitions[id], held);
      if (refused) throw new RangeError(`Invalid equipped practice starter item ${id}: ${refused.reason}`);
      held.push(spawnItem(items, id, 'starting'));
    }
    items.equipped[unit.instanceId!] = held;
  }

  const orbIds = new Set<string>();
  let configuredGold = state.player.gold;
  for (const { id, label, labelEn, kind, reward, rewards } of setup.loot ?? []) {
    if (!id || orbIds.has(id) || items.armories.some(armory => armory.id === id) || (kind !== 'orb' && kind !== 'box')
      || (reward ? rewards !== undefined : !rewards?.length)) {
      throw new RangeError(`Invalid or duplicate practice loot: ${id}`);
    }
    orbIds.add(id);
    const options = (reward ? [reward] : rewards!).map(option => normalizeReward(items, option));
    const roll = nextRandomState(hashSeed(`${state.scenario.seed}:loot:${state.rules.setNumber}:${state.rules.patch}:${id}`));
    const selected = options[Math.floor(roll / 0x100000000 * options.length)];
    configuredGold += selected.gold;
    if (!Number.isSafeInteger(configuredGold)) throw new RangeError('Practice loot gold exceeds numeric capacity');
    items.orbs.push({ id, label, labelEn, kind, collected: false, reward: selected });
  }
  for (const [id, spawnAt] of Object.entries(setup.arenaLoot ?? {})) {
    if (!Number.isSafeInteger(spawnAt) || !Number.isSafeInteger(academyLootRestAt(spawnAt)) || spawnAt < 0
      || (!orbIds.has(id) && !items.armories.some(armory => armory.id === id))) {
      throw new RangeError(`Invalid practice arena drop: ${id}`);
    }
  }
  for (const target of setup.equipmentTargets ?? []) {
    if (!Object.hasOwn(state.champions, target.championId) || !target.itemIds.length
      || (target.minStars !== undefined && ![1, 2, 3].includes(target.minStars))) {
      throw new RangeError(`Invalid practice equipment target: ${target.championId}`);
    }
    requireDefinitions(items, target.itemIds);
  }
  return items;
}

function planEquip(
  state: Session, itemId: string, to: UnitLocation,
): ItemPlan<{ owner: string; item: AcademyItemInstance; held: AcademyItemInstance[]; component?: AcademyItemInstance; resultItemId?: string }> {
  if (state.status === 'finished') return reject('finished');
  const items = state.items;
  if (!items) return reject('invalid');
  const item = items.inventory.find(entry => entry.id === itemId);
  if (!item) return reject('itemMissing');
  const unit = unitAt(state, to);
  if (!unit?.instanceId) return reject('itemTarget');
  const held = items.equipped[unit.instanceId] ?? [];
  const definition = items.definitions[item.itemId];
  const sourceFailure = equipmentFailure(items, unit, definition, []);
  if (sourceFailure) return sourceFailure;

  const component = definition.category === 'component'
    ? held.find(entry => items.recipes[recipeKey(entry.itemId, item.itemId)])
    : undefined;
  const resultItemId = component && items.recipes[recipeKey(component.itemId, item.itemId)];
  const remaining = component ? held.filter(entry => entry !== component) : held;
  const refused = equipmentFailure(items, unit, resultItemId ? items.definitions[resultItemId] : definition, remaining);
  return refused ?? { ok: true, owner: unit.instanceId, item, held, component, resultItemId };
}

type UseEffect =
  | { effect: 'magnetic-remover' | 'golden-item-remover'; returned: AcademyItemInstance[]; remaining: AcademyItemInstance[] }
  | { effect: 'reforger'; outputs: AcademyReforgeResult[] };

function planUse(state: Session, itemId: string, to: UnitLocation): ItemPlan<UseEffect & { owner: string; consumable: AcademyItemInstance }> {
  if (state.status === 'finished') return reject('finished');
  const items = state.items;
  if (!items) return reject('invalid');
  const consumable = items.inventory.find(entry => entry.id === itemId);
  if (!consumable) return reject('itemMissing');
  const definition = items.definitions[consumable.itemId];
  const effect = definition.effect;
  if (definition.category !== 'consumable' || !effect || definition.supported !== true) {
    return reject('itemUnsupported');
  }
  const unit = unitAt(state, to);
  if (!unit?.instanceId) return reject('itemTarget');
  const held = items.equipped[unit.instanceId] ?? [];
  if (!held.length) return reject('itemTarget');
  const inventoryAfterUse = items.inventory.length - (effect === 'golden-item-remover' ? 0 : 1);
  if (effect === 'reforger') {
    const outputs = held.map(item => rollAcademyReforge(state, items, item));
    if (!outputs.every((output): output is AcademyReforgeResult => output !== undefined)) return reject('reforgeUnavailable');
    if (inventoryAfterUse + outputs.length > items.inventoryCapacity) return reject('itemCapacity');
    return { ok: true, owner: unit.instanceId, consumable, effect, outputs };
  }
  const returned = held.filter(item => items.definitions[item.itemId].removable !== false);
  if (!returned.length) return reject('itemTarget');
  if (inventoryAfterUse + returned.length > items.inventoryCapacity) return reject('itemCapacity');
  const remaining = held.filter(item => !returned.includes(item));
  return { ok: true, owner: unit.instanceId, consumable, effect, returned, remaining };
}

function planCombine(state: Session, itemId: string, withItemId: string): ItemPlan<{
  first: AcademyItemInstance; second: AcademyItemInstance; resultItemId: string;
}> {
  if (state.status === 'finished') return reject('finished');
  const items = state.items;
  if (!items) return reject('invalid');
  if (state.scenario.itemSetup?.allowInventoryCombine === false) return reject('itemUnsupported');
  if (itemId === withItemId) return reject('itemRecipe');
  const first = items.inventory.find(item => item.id === itemId);
  const second = items.inventory.find(item => item.id === withItemId);
  if (!first || !second) return reject('itemMissing');
  const resultItemId = items.recipes[recipeKey(first.itemId, second.itemId)];
  return resultItemId ? { ok: true, first, second, resultItemId } : reject('itemRecipe');
}

export function canEquipAcademyItem(state: Session, itemId: string, to: UnitLocation): AcademyItemPreview {
  const plan = planEquip(state, itemId, to);
  if (!plan.ok) return plan;
  return plan.resultItemId ? { ok: true, resultItemId: plan.resultItemId } : { ok: true };
}

export function canUseAcademyItem(state: Session, itemId: string, to: UnitLocation): AcademyItemPreview {
  const plan = planUse(state, itemId, to);
  return plan.ok ? { ok: true } : plan;
}

export function canCombineAcademyItems(state: Session, itemId: string, withItemId: string): AcademyItemPreview {
  const plan = planCombine(state, itemId, withItemId);
  return plan.ok ? { ok: true, resultItemId: plan.resultItemId } : plan;
}

export function applyAcademyItemAction(state: Session, action: AcademyItemAction): ActionResult {
  if (state.status === 'finished') return reject('finished');
  const items = state.items;
  if (!items) return reject('invalid');
  const next = { ...items, metrics: { ...items.metrics } };
  switch (action.type) {
    case 'equipItem': {
      if (action.expectedUnit && unitAt(state, action.to) !== action.expectedUnit) return reject('staleUnit');
      const plan = planEquip(state, action.itemId, action.to);
      if (!plan.ok) return plan;
      const equipped = plan.resultItemId ? spawnItem(next, plan.resultItemId, 'crafted') : plan.item;
      const held = plan.component ? plan.held.map(item => item === plan.component ? equipped : item) : [...plan.held, equipped];
      next.inventory = items.inventory.filter(item => item !== plan.item);
      next.equipped = { ...items.equipped, [plan.owner]: held };
      next.metrics.itemsEquipped++;
      if (plan.component) next.metrics.itemsCombined++;
      break;
    }
    case 'useItem': {
      if (action.expectedUnit && unitAt(state, action.to) !== action.expectedUnit) return reject('staleUnit');
      const plan = planUse(state, action.itemId, action.to);
      if (!plan.ok) return plan;
      next.metrics.consumableUses++;
      next.equipped = { ...items.equipped };
      delete next.equipped[plan.owner];
      const stock = plan.effect === 'golden-item-remover' ? items.inventory : items.inventory.filter(item => item !== plan.consumable);
      if (plan.effect === 'reforger') {
        const outputs = plan.outputs.map(({ itemId, history }) => ({ ...spawnItem(next, itemId, 'reforged'), reforgeHistory: history }));
        next.inventory = [...stock, ...outputs];
        next.metrics.reforges++;
      } else {
        next.inventory = [...stock, ...plan.returned];
        if (plan.remaining.length) next.equipped[plan.owner] = plan.remaining;
        next.metrics.itemsRemoved += plan.returned.length;
        if (plan.effect === 'golden-item-remover') next.metrics.goldenRemoverUses++;
      }
      break;
    }
    case 'combineItems': {
      const plan = planCombine(state, action.itemId, action.withItemId);
      if (!plan.ok) return plan;
      next.inventory = [...items.inventory.filter(item => item !== plan.first && item !== plan.second), spawnItem(next, plan.resultItemId, 'crafted')];
      next.metrics.itemsCombined++;
      break;
    }
    case 'collectLoot': {
      const orb = items.orbs.find(entry => entry.id === action.orbId);
      if (!orb || orb.collected) return reject('lootUnavailable');
      const spawnAt = state.scenario.itemSetup?.arenaLoot?.[orb.id];
      if (spawnAt !== undefined && state.elapsedMs < academyLootRestAt(spawnAt)) return reject('lootUnavailable');
      if (items.inventory.length + orb.reward.itemIds.length > items.inventoryCapacity) return reject('itemCapacity');
      if (!Number.isSafeInteger(state.player.gold + orb.reward.gold)) return reject('invalid');
      grantItems(next, orb.reward.itemIds, 'loot');
      next.orbs = items.orbs.map(entry => entry === orb ? { ...entry, collected: true } : entry);
      next.metrics.orbsCollected++;
      next.metrics.lootGold += orb.reward.gold;
      next.pickups = [...items.pickups, { id: orb.id, elapsedMs: state.elapsedMs }];
      state.player.gold += orb.reward.gold;
      break;
    }
    case 'openArmory': {
      const plan = planAcademyArmory(state, action.armoryId, 'open');
      if (!plan.ok) return plan;
      next.armories = items.armories.map(armory => armory === plan.armory ? { ...armory, status: 'open' } : armory);
      next.metrics.armoriesOpened++;
      next.pickups = [...items.pickups, { id: plan.armory.id, elapsedMs: state.elapsedMs }];
      break;
    }
    case 'chooseArmoryItem': {
      const plan = planAcademyArmory(state, action.armoryId, 'choose', action.itemId);
      if (!plan.ok) return plan;
      grantItems(next, [action.itemId], 'armory');
      next.armories = items.armories.map(armory => armory === plan.armory ? { ...armory, status: 'resolved', chosenItemId: action.itemId } : armory);
      next.metrics.armoryItemsChosen++;
      break;
    }
  }
  state.items = next;
  return { ok: true };
}

/** Arena training precedence: preserve the chosen unit first, then visit other units in board/bench order. */
export function planAcademyItemPurchase(
  state: Session, items: AcademyItemsState, championId: string, placement: PurchasePlacement,
): ItemPlan<{ items: AcademyItemsState; instanceId: string }> {
  const next = { ...items };
  const unit = unitAt(state, placement.to);
  const instanceId = unit?.instanceId ?? newUnitId(next);
  if (placement.removed.length === 0) return { ok: true, items: next, instanceId };

  const held: AcademyItemInstance[] = [];
  const returned: AcademyItemInstance[] = [];
  const equipped = { ...items.equipped };
  const upgraded = { championId, stars: placement.stars, instanceId };
  for (const at of placement.removed) {
    const owner = unitAt(state, at)?.instanceId;
    if (!owner) continue;
    for (const item of equipped[owner] ?? []) {
      const refused = equipmentFailure(items, upgraded, items.definitions[item.itemId], held);
      (refused ? returned : held).push(item);
    }
    delete equipped[owner];
  }
  if (items.inventory.length + returned.length > items.inventoryCapacity) return reject('itemCapacity');
  if (held.length) equipped[instanceId] = held;
  next.equipped = equipped;
  if (returned.length) next.inventory = [...items.inventory, ...returned];
  next.metrics = { ...items.metrics, starsGained: items.metrics.starsGained + placement.stars - 1 };
  return { ok: true, items: next, instanceId };
}

export function planAcademyItemSale(items: AcademyItemsState, instanceId: string): ItemPlan<{ items: AcademyItemsState }> {
  const held = items.equipped[instanceId];
  if (!held?.length) return { ok: true, items };
  if (items.inventory.length + held.length > items.inventoryCapacity) return reject('itemCapacity');
  const equipped = { ...items.equipped };
  delete equipped[instanceId];
  return { ok: true, items: { ...items, equipped, inventory: [...items.inventory, ...held] } };
}
