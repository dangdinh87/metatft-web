import type { EmblemDefinition, EmblemEquipment, EmblemPlanUnit, EmblemRules, EmblemSeed, EmblemUnit, EmblemUnused } from './types';

type Equipment = EmblemEquipment | EmblemDefinition;
type Edge = { to: number; reverse: number; available: number; cost: number };
type Match = { entry: number; unit: number; edge: Edge };

export const itemSlots = (unit: EmblemUnit): number => unit.itemSlots ?? 3;
export const equipmentSlots = (item: EmblemEquipment | undefined): number => item?.slots ?? 1;

export function canHold(unit: EmblemUnit, equipment: Equipment): boolean {
  return (!equipment.allowedUnitIds || equipment.allowedUnitIds.includes(unit.id)) && !equipment.excludedUnitIds?.includes(unit.id);
}

export function equipmentFit(unit: EmblemUnit, equipment: Equipment): number {
  if (equipment.preferredUnitIds?.includes(unit.id)) return 2;
  return equipment.preferredRoles?.includes(unit.role) ? 1 : 0;
}

function addEdge(graph: Edge[][], from: number, to: number, available: number, cost: number): Edge {
  const edge = { to, reverse: graph[to].length, available, cost };
  graph[to].push({ to: from, reverse: graph[from].length, available: 0, cost: -cost });
  graph[from].push(edge);
  return edge;
}

/** One unit of flow may take an unused edge, or consume holder capacity. */
function findMinimumCostFlow(graph: Edge[][], source: number, sink: number, limit: number): void {
  const distance = new Float64Array(graph.length);
  const previousNode = new Int16Array(graph.length);
  const previousEdge = new Int16Array(graph.length);
  const queued = new Uint8Array(graph.length);
  for (let flow = 0; flow < limit; flow++) {
    distance.fill(Infinity);
    previousNode.fill(-1);
    const queue = [source];
    distance[source] = 0;
    queued[source] = 1;
    for (let head = 0; head < queue.length; head++) {
      const from = queue[head];
      queued[from] = 0;
      if (from === sink) continue;
      const edges = graph[from];
      for (let index = 0; index < edges.length; index++) {
        const edge = edges[index];
        const next = distance[from] + edge.cost;
        if (!edge.available || next >= distance[edge.to]) continue;
        distance[edge.to] = next;
        previousNode[edge.to] = from;
        previousEdge[edge.to] = index;
        if (!queued[edge.to]) {
          queue.push(edge.to);
          queued[edge.to] = 1;
        }
      }
    }
    if (previousNode[sink] < 0) return;
    for (let to = sink; to !== source; to = previousNode[to]) {
      const edge = graph[previousNode[to]][previousEdge[to]];
      edge.available--;
      graph[to][edge.reverse].available++;
    }
  }
}

function uniqueEntries(ids: readonly string[]) {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
}

type Placement = {
  units: EmblemPlanUnit[];
  unusedEmblems: EmblemUnused[];
  unusedItemIds: string[];
  emblemFit: number;
  ownedFit: number;
};

export function placeEquipment(
  rules: EmblemRules, board: readonly EmblemUnit[], emblemIds: readonly string[], itemIds: readonly string[],
  carryId: string | undefined, tankId: string | undefined, seed?: EmblemSeed,
): Placement {
  const emblems = new Map(rules.emblems.map(emblem => [emblem.id, emblem]));
  const items = new Map(rules.items.map(item => [item.id, item]));
  const seedItems = new Map(seed?.units.map(unit => [unit.unitId, unit.itemIds]));
  const units: EmblemPlanUnit[] = board.map(unit => ({
    unitId: unit.id, role: unit.role, position: unit.role === 'tank' || unit.role === 'fighter' ? 'front' : 'back',
    emblemIds: [], itemIds: [], suggestedItemIds: [],
  }));
  const entries = [
    ...uniqueEntries(emblemIds).map(([id, count]) => ({ emblem: true, id, count, definition: emblems.get(id) })),
    // Multi-slot equipment is assigned below, because one flow unit consumes exactly one slot.
    ...uniqueEntries(itemIds.filter(id => equipmentSlots(items.get(id)) === 1))
      .map(([id, count]) => ({ emblem: false, id, count, definition: items.get(id) })),
  ];
  const source = 0;
  const sink = 1;
  const firstEntry = 2;
  const firstHolder = firstEntry + entries.length;
  const graph: Edge[][] = Array.from({ length: firstHolder + board.length }, () => []);
  const guards = new Map<string, number>();
  const matches: Match[] = [];
  const free = board.map(itemSlots);
  let count = 0;
  for (const [unit, capacity] of free.entries()) addEdge(graph, firstHolder + unit, sink, capacity, 0);
  for (const [index, entry] of entries.entries()) {
    const { definition } = entry;
    if (!definition) continue;
    const from = firstEntry + index;
    count += entry.count;
    addEdge(graph, source, from, entry.count, 0);
    addEdge(graph, from, sink, entry.count, 0);
    for (const [holder, unit] of board.entries()) {
      if (!free[holder] || !canHold(unit, definition) || ('traitId' in definition && unit.traitIds.includes(definition.traitId))) continue;
      const unique = 'traitId' in definition ? `trait:${definition.traitId}` : 'unique' in definition && definition.unique ? `item:${entry.id}` : null;
      let to = firstHolder + holder;
      if (unique) {
        const key = `${holder}:${unique}`;
        let guarded = guards.get(key);
        if (guarded === undefined) {
          guarded = graph.push([]) - 1;
          guards.set(key, guarded);
          addEdge(graph, guarded, to, 1, 0);
        }
        to = guarded;
      }
      const planned = seedItems.get(unit.id)?.includes(entry.id) ? 1 : 0;
      const focus = unit.id === carryId || unit.id === tankId ? 1 : 0;
      const merit = (entry.emblem ? 60_000 : 1_000) + 12 * equipmentFit(unit, definition) + 5 * planned + focus;
      matches.push({ entry: index, unit: holder, edge: addEdge(graph, from, to, unique ? 1 : entry.count, -merit) });
    }
  }
  findMinimumCostFlow(graph, source, sink, count);

  const assigned = new Int8Array(entries.length);
  let emblemFit = 0;
  let ownedFit = 0;
  for (const match of matches) {
    const entry = entries[match.entry];
    const placed = graph[match.edge.to][match.edge.reverse].available;
    if (!placed || !entry.definition) continue;
    const holder = units[match.unit];
    (entry.emblem ? holder.emblemIds : holder.itemIds).push(...Array<string>(placed).fill(entry.id));
    assigned[match.entry] += placed;
    free[match.unit] -= placed;
    const fit = placed * equipmentFit(board[match.unit], entry.definition);
    if (entry.emblem) emblemFit += fit;
    else ownedFit += fit;
  }

  const unusedEmblems: EmblemUnused[] = [];
  const unusedItemIds: string[] = [];
  for (const [index, entry] of entries.entries()) {
    const { definition } = entry;
    for (let indexUnused = assigned[index]; indexUnused < entry.count; indexUnused++) {
      if (!entry.emblem) {
        unusedItemIds.push(entry.id);
        continue;
      }
      if (!definition || !('traitId' in definition)) {
        unusedEmblems.push({ id: entry.id, reason: 'unknown-emblem' });
        continue;
      }
      const permitted = board.filter(unit => canHold(unit, definition));
      const distinct = permitted.some(unit => !unit.traitIds.includes(definition.traitId)
        && !units.find(holder => holder.unitId === unit.id)?.emblemIds.some(id => emblems.get(id)?.traitId === definition.traitId));
      unusedEmblems.push({ id: entry.id, reason: !permitted.length ? 'no-eligible-holder' : distinct ? 'no-item-slots' : 'native-or-duplicate' });
    }
  }

  const multiSlot = uniqueEntries(itemIds).flatMap(([id, count]) => {
    const item = items.get(id);
    return item && equipmentSlots(item) > 1 ? [{ item, count }] : [];
  });
  for (const { item, count } of multiSlot) {
    const slots = equipmentSlots(item);
    for (let copy = 0; copy < count; copy++) {
      const holders = board.map((unit, index) => ({ unit, index })).filter(({ unit, index }) => free[index] >= slots && canHold(unit, item)
        && (!item.unique || !units[index].itemIds.includes(item.id)));
      holders.sort((left, right) => equipmentFit(right.unit, item) - equipmentFit(left.unit, item));
      const holder = holders[0];
      if (!holder) unusedItemIds.push(item.id);
      else {
        units[holder.index].itemIds.push(item.id);
        free[holder.index] -= slots;
        ownedFit += equipmentFit(holder.unit, item);
      }
    }
  }

  for (const [index, unit] of board.entries()) {
    if (unit.id !== carryId && unit.id !== tankId) continue;
    const holder = units[index];
    const guides = seedItems.get(unit.id) ?? [];
    const candidates = new Set([...guides, ...rules.items.filter(item => equipmentFit(unit, item) > 0).map(item => item.id)]);
    for (const id of candidates) {
      const item = items.get(id);
      if (!item || holder.suggestedItemIds.length >= 2 || equipmentSlots(item) > free[index] || !canHold(unit, item)
        || holder.itemIds.includes(id) || (!guides.includes(id) && equipmentFit(unit, item) === 0)) continue;
      holder.suggestedItemIds.push(id);
      free[index] -= equipmentSlots(item);
    }
  }
  return { units, unusedEmblems, unusedItemIds, emblemFit, ownedFit };
}
