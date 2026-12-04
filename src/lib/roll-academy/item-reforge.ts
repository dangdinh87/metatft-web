import { hashSeed, nextRandomState } from './seed';
import type { AcademyItemCategory, AcademyItemDefinition, AcademyItemInstance, AcademyItemsState, Session } from './types';

const reforgeCategories = new Set<AcademyItemCategory>(['component', 'completed', 'radiant', 'artifact', 'emblem']);

function canReforgeDefinition(item: AcademyItemDefinition | undefined): item is AcademyItemDefinition {
  return Boolean(item && item.supported !== false && item.removable !== false && reforgeCategories.has(item.category));
}

export function readAcademyReforgePools(state: Session, definitions: AcademyItemsState['definitions']): AcademyItemsState['reforgePools'] {
  const pools = Object.entries(state.scenario.itemSetup?.reforgePools ?? {}).map(([itemId, options]) => {
    const source = definitions[itemId];
    if (!canReforgeDefinition(source) || !options.length || new Set(options).size !== options.length || options.some(id => {
      const target = definitions[id];
      return id === itemId || !canReforgeDefinition(target) || target.category !== source.category;
    })) {
      throw new RangeError(`Invalid practice reforge pool: ${itemId}`);
    }
    return [itemId, [...options]] as const;
  });
  return Object.assign(Object.create(null), Object.fromEntries(pools));
}

export interface AcademyReforgeResult {
  itemId: string;
  history: readonly string[];
}

/** The configured pool excludes a lineage's previously reforged items. Exhausted practice pools reject the use. */
export function rollAcademyReforge(state: Session, items: AcademyItemsState, held: AcademyItemInstance): AcademyReforgeResult | undefined {
  const history = [...(held.reforgeHistory ?? []), held.itemId];
  const options = items.reforgePools[held.itemId]?.filter(id => !history.includes(id));
  if (!options?.length) return undefined;
  const seed = nextRandomState(hashSeed(`${state.scenario.seed}:reforge:${state.rules.setNumber}:${state.rules.patch}:${held.id}:${items.metrics.reforges}`));
  return { itemId: options[Math.floor(seed / 0x100000000 * options.length)], history };
}
