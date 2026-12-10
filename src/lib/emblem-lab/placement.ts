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

type Entry = { emblem: boolean; id: string; count: number; definition?: Equipment };
type Pick = { holder: number; id: string; copies: number; emblem: boolean };
type FlowResult = { picks: Pick[]; merit: number; emblems: number; items: number };
type MeritFor = (unit: EmblemUnit, definition: Equipment, emblem: boolean) => number;
type MultiEntry = { count: number; item: EmblemEquipment };
type Reservation = { holder: number; item: EmblemEquipment };

function holderAccepts(unit: EmblemUnit, holder: EmblemPlanUnit, definition: Equipment, emblems: ReadonlyMap<string, EmblemDefinition>) {
  if (!canHold(unit, definition)) return false;
  if ('traitId' in definition) {
    return !unit.traitIds.includes(definition.traitId) && !holder.emblemIds.some(id => emblems.get(id)?.traitId === definition.traitId);
  }
  return !definition.unique || !holder.itemIds.includes(definition.id);
}

function singleSlotFlow(
  entries: readonly Entry[], board: readonly EmblemUnit[], free: readonly number[],
  accepts: (holder: number, definition: Equipment) => boolean, meritFor: MeritFor,
): FlowResult {
  if (!entries.length) return { picks: [], merit: 0, emblems: 0, items: 0 };
  const source = 0;
  const sink = 1;
  const firstEntry = 2;
  const firstHolder = firstEntry + entries.length;
  const graph: Edge[][] = Array.from({ length: firstHolder + board.length }, () => []);
  const guards = new Map<string, number>();
  const matches: Match[] = [];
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
      if (free[holder] <= 0 || !accepts(holder, definition)) continue;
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
      const merit = meritFor(unit, definition, entry.emblem);
      matches.push({ entry: index, unit: holder, edge: addEdge(graph, from, to, unique ? 1 : entry.count, -merit) });
    }
  }
  findMinimumCostFlow(graph, source, sink, count);

  const result: FlowResult = { picks: [], merit: 0, emblems: 0, items: 0 };
  for (const match of matches) {
    const entry = entries[match.entry];
    const placed = graph[match.edge.to][match.edge.reverse].available;
    if (!placed || !entry.definition) continue;
    result.picks.push({ holder: match.unit, id: entry.id, copies: placed, emblem: entry.emblem });
    result.merit -= placed * match.edge.cost;
    if (entry.emblem) result.emblems += placed;
    else result.items += placed;
  }
  return result;
}

function bestAllocation(
  entries: readonly Entry[], multi: readonly MultiEntry[], board: readonly EmblemUnit[], free: readonly number[],
  accepts: (holder: number, definition: Equipment) => boolean, meritFor: MeritFor,
): Pick[] {
  const solve = (capacity: readonly number[]) => singleSlotFlow(entries, board, capacity, accepts, meritFor);
  const initial = solve(free);
  if (!multi.length) return initial.picks;
  const entryTotals = entries.reduce((totals, entry) => {
    if (entry.definition) totals[entry.emblem ? 0 : 1] += entry.count;
    return totals;
  }, [0, 0]);
  const byCount: { reservations: Reservation[]; priority: number }[][] = [];
  const copies = multi.map(entry => entry.count);
  // All reviewed multi-slot items take up a whole holder, and even the smallest supported
  // multi-slot item consumes two of at most three slots. One reservation per holder is legal.
  const holderOptions = board.map((unit, holder) => {
    if (free[holder] < 2) return [];
    const competition = entries.flatMap(({ definition, emblem, count }) => definition && accepts(holder, definition)
      ? Array<number>(Math.min(free[holder], count)).fill(meritFor(unit, definition, emblem)) : []);
    competition.sort((left, right) => right - left);
    return multi.flatMap(({ item }, index) => {
      const slots = equipmentSlots(item);
      if (free[holder] < slots || !accepts(holder, item)) return [];
      return [{ item, index, priority: meritFor(unit, item, false) - competition.slice(0, slots).reduce((total, cost) => total + cost, 0) }];
    }).sort((left, right) => right.priority - left.priority);
  });
  // Balance the evaluation budget across reservation counts. Small boards are evaluated
  // exhaustively when their complete set of reservations fits this bound.
  const MAX_DISCOVERED = 1_024;
  const MAX_FLOW_EVALUATIONS = 48;
  let discovered = 0;
  const discover = (from: number, reservations: Reservation[], priority: number) => {
    if (reservations.length) {
      discovered++;
      (byCount[reservations.length] ??= []).push({ reservations, priority });
    }
    for (let holder = from; holder < board.length && discovered < MAX_DISCOVERED; holder++) {
      for (const option of holderOptions[holder]) {
        if (!copies[option.index] || discovered >= MAX_DISCOVERED) continue;
        copies[option.index]--;
        discover(holder + 1, [...reservations, { holder, item: option.item }], priority + option.priority);
        copies[option.index]++;
      }
    }
  };
  discover(0, [], 0);
  for (const group of byCount) group?.sort((left, right) => right.priority - left.priority);
  const ordered = [
    ...byCount.flatMap(group => group.slice(0, 3)),
    ...byCount.flatMap(group => group.slice(3)).sort((left, right) => right.priority - left.priority),
  ];
  let best = initial;
  let bestReservations: Reservation[] = [];
  const flowsByCapacity = new Map<string, FlowResult>();
  let evaluated = 0;
  for (const { reservations } of ordered) {
    const remaining = [...free];
    for (const { holder, item } of reservations) remaining[holder] -= equipmentSlots(item);
    const totalSlots = remaining.reduce((sum, count) => sum + count, 0);
    const maxEmblems = Math.min(entryTotals[0], totalSlots);
    if (maxEmblems < best.emblems || (maxEmblems === best.emblems
      && reservations.length + Math.min(entryTotals[1], totalSlots - maxEmblems) < best.items + bestReservations.length)) continue;
    const key = remaining.join(',');
    let flow = flowsByCapacity.get(key);
    if (!flow) {
      if (evaluated >= MAX_FLOW_EVALUATIONS) continue;
      evaluated++;
      flow = solve(remaining);
      flowsByCapacity.set(key, flow);
    }
    const itemCount = reservations.length + flow.items;
    const bestCount = bestReservations.length + best.items;
    const merit = (placements: readonly Reservation[]) => placements.reduce((sum, { holder, item }) => sum + meritFor(board[holder], item, false), 0);
    if (flow.emblems > best.emblems || (flow.emblems === best.emblems && (itemCount > bestCount
      || (itemCount === bestCount && flow.merit + merit(reservations) > best.merit + merit(bestReservations))))) {
      best = flow;
      bestReservations = reservations;
    }
  }
  return best.picks.concat(bestReservations.map(({ holder, item }) => ({ holder, id: item.id, copies: 1, emblem: false })));
}

function remainingEntries(ids: readonly string[], assigned: readonly string[]) {
  const occupied = new Map(uniqueEntries(assigned));
  return uniqueEntries(ids).flatMap(([id, count]) => {
    const available = count - (occupied.get(id) ?? 0);
    return available > 0 ? [[id, available] as const] : [];
  });
}

export function placeEquipment(
  rules: EmblemRules, board: readonly EmblemUnit[], emblemIds: readonly string[], itemIds: readonly string[],
  carryId: string | undefined, tankId: string | undefined, seed?: EmblemSeed,
  { locked = [], exactLocked = false }: { locked?: readonly EmblemPlanUnit[]; exactLocked?: boolean } = {},
): Placement {
  const emblems = new Map(rules.emblems.map(emblem => [emblem.id, emblem]));
  const items = new Map(rules.items.map(item => [item.id, item]));
  const prior = new Map(locked.map(entry => [entry.unitId, entry]));
  const seedItems = new Map(seed?.units.map(unit => [unit.unitId, unit.itemIds]));
  const units: EmblemPlanUnit[] = board.map(unit => ({
    unitId: unit.id, role: unit.role, position: unit.role === 'tank' || unit.role === 'fighter' ? 'front' : 'back',
    emblemIds: [...(prior.get(unit.id)?.emblemIds ?? [])], itemIds: [...(prior.get(unit.id)?.itemIds ?? [])], suggestedItemIds: [],
  }));
  const heldEmblems = () => units.flatMap(unit => unit.emblemIds);
  const heldItems = () => units.flatMap(unit => unit.itemIds);
  const availableItems = remainingEntries(itemIds, heldItems());
  const entries: Entry[] = [
    ...remainingEntries(emblemIds, heldEmblems()).map(([id, count]) => ({ emblem: true, id, count, definition: emblems.get(id) })),
    ...availableItems.filter(([id]) => equipmentSlots(items.get(id)) === 1)
      .map(([id, count]) => ({ emblem: false, id, count, definition: items.get(id) })),
  ];
  const multi = availableItems.flatMap(([id, count]) => {
    const item = items.get(id);
    return item && equipmentSlots(item) > 1 ? [{ count, item }] : [];
  });
  const openSlots = (unit: EmblemUnit, holder: number) => itemSlots(unit) - units[holder].emblemIds.length
    - units[holder].itemIds.reduce((sum, id) => sum + equipmentSlots(items.get(id)), 0);
  const available = board.map((unit, index) => exactLocked && prior.has(unit.id) ? 0 : Math.max(0, openSlots(unit, index)));
  const accepts = (holder: number, item: Equipment) => holderAccepts(board[holder], units[holder], item, emblems);
  const meritFor: MeritFor = (unit, item, emblem) =>
    (emblem ? 60_000 : 1_000) + 12 * equipmentFit(unit, item) + (seedItems.get(unit.id)?.includes(item.id) ? 5 : 0)
      + (unit.id === carryId || unit.id === tankId ? 1 : 0);
  const allocation = bestAllocation(entries, multi, board, available, accepts, meritFor);
  for (const { holder, id, copies, emblem } of allocation) {
    (emblem ? units[holder].emblemIds : units[holder].itemIds).push(...Array<string>(copies).fill(id));
  }

  const unusedEmblems = remainingEntries(emblemIds, heldEmblems()).flatMap(([id, remaining]) => {
    const definition = emblems.get(id);
    let reason: EmblemUnused['reason'] = 'unknown-emblem';
    if (definition) {
      const permitted = board.filter(unit => canHold(unit, definition));
      const distinct = board.some((unit, holder) => holderAccepts(unit, units[holder], definition, emblems));
      reason = !permitted.length ? 'no-eligible-holder' : distinct ? 'no-item-slots' : 'native-or-duplicate';
    }
    return Array.from({ length: remaining }, () => ({ id, reason }));
  });
  const unusedItemIds = remainingEntries(itemIds, heldItems()).flatMap(([id, remaining]) => Array<string>(remaining).fill(id));
  let emblemFit = 0;
  let ownedFit = 0;
  for (const [index, unit] of board.entries()) {
    const holder = units[index];
    for (const id of holder.emblemIds) {
      const entry = emblems.get(id);
      if (entry) emblemFit += equipmentFit(unit, entry);
    }
    for (const id of holder.itemIds) {
      const entry = items.get(id);
      if (entry) ownedFit += equipmentFit(unit, entry);
    }
    if (unit.id !== carryId && unit.id !== tankId) continue;
    const guides = seedItems.get(unit.id) ?? [];
    const candidates = new Set([...guides, ...rules.items.filter(item => equipmentFit(unit, item) > 0).map(item => item.id)]);
    let free = openSlots(unit, index);
    for (const id of candidates) {
      const item = items.get(id);
      if (!item || holder.suggestedItemIds.length >= 2 || equipmentSlots(item) > free || !canHold(unit, item)
        || holder.itemIds.includes(id) || (!guides.includes(id) && equipmentFit(unit, item) === 0)) continue;
      holder.suggestedItemIds.push(id);
      free -= equipmentSlots(item);
    }
  }
  return { units, unusedEmblems, unusedItemIds, emblemFit, ownedFit };
}
