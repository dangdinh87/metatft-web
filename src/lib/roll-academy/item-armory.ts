import { hashSeed, nextRandomState } from './seed';
import { academyLootRestAt } from './arena-loot';
import type { AcademyArmory, AcademyArmoryKind, AcademyItemDefinition, AcademyItemsState, ActionFailure, ActionResult, Session } from './types';

const kinds: readonly AcademyArmoryKind[] = ['component', 'completed', 'radiant', 'artifact', 'support', 'special'];

function matchesArmory(kind: AcademyArmoryKind, item: AcademyItemDefinition | undefined): boolean {
  if (!item || item.supported === false) return false;
  if (kind === 'support') return item.category === 'support' && item.supported === true;
  if (kind === 'special') return item.category === 'emblem'
    || ((item.category === 'special' || item.category === 'consumable') && item.supported === true);
  return item.category === kind;
}

export function createAcademyArmories(state: Session, definitions: AcademyItemsState['definitions']): AcademyArmory[] {
  const seen = new Set<string>();
  return (state.scenario.itemSetup?.armories ?? []).map(({ id, label, labelEn, kind, itemIds, offerCount = itemIds.length }) => {
    const ids = new Set(itemIds);
    if (!id || seen.has(id) || !kinds.includes(kind) || !Number.isInteger(offerCount) || offerCount < 2
      || offerCount > ids.size || ids.size !== itemIds.length || itemIds.some(itemId => !matchesArmory(kind, definitions[itemId]))) {
      throw new RangeError(`Invalid or duplicate practice armory: ${id}`);
    }
    seen.add(id);
    const options = [...itemIds];
    if (offerCount < options.length) {
      let seed = hashSeed(`${state.scenario.seed}:armory:${state.rules.setNumber}:${state.rules.patch}:${id}`);
      for (let index = 0; index < offerCount; index++) {
        seed = nextRandomState(seed);
        const other = index + Math.floor(seed / 0x100000000 * (options.length - index));
        [options[index], options[other]] = [options[other], options[index]];
      }
    }
    return { id, label, labelEn, kind, options: options.slice(0, offerCount), status: 'ready', provenance: 'scenario' };
  });
}

type ArmoryPlan = { ok: true; armory: AcademyArmory; items: AcademyItemsState } | { ok: false; reason: ActionFailure };

export function planAcademyArmory(state: Session, armoryId: string, kind: 'open' | 'choose', itemId?: string): ArmoryPlan {
  if (state.status === 'finished') return { ok: false, reason: 'finished' };
  const items = state.items;
  const armory = items?.armories.find(entry => entry.id === armoryId);
  if (!items || !armory || armory.status !== (kind === 'open' ? 'ready' : 'open')) return { ok: false, reason: 'armoryUnavailable' };
  const spawnAt = state.scenario.itemSetup?.arenaLoot?.[armoryId];
  if (kind === 'open' && spawnAt !== undefined && state.elapsedMs < academyLootRestAt(spawnAt)) {
    return { ok: false, reason: 'armoryUnavailable' };
  }
  if (kind === 'choose') {
    if (!itemId || !armory.options.includes(itemId)) return { ok: false, reason: 'armoryChoice' };
    if (items.inventory.length >= items.inventoryCapacity) return { ok: false, reason: 'itemCapacity' };
  }
  return { ok: true, armory, items };
}

export function canOpenAcademyArmory(state: Session, armoryId: string): ActionResult {
  const plan = planAcademyArmory(state, armoryId, 'open');
  return plan.ok ? { ok: true } : plan;
}

export function canChooseAcademyArmoryItem(state: Session, armoryId: string, itemId: string): ActionResult {
  const plan = planAcademyArmory(state, armoryId, 'choose', itemId);
  return plan.ok ? { ok: true } : plan;
}
