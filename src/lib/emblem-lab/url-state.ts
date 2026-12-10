import { EMBLEM_LEVELS, type EmblemLabel, type EmblemRequest, type EmblemRules, type EmblemStrategy } from './types';

export const EMBLEM_PLANNER_PARAMS = [
  'emblem', 'el-level', 'el-goal', 'el-mode', 'el-budget', 'el-path', 'el-required', 'el-excluded',
  'el-carry', 'el-items', 'el-unlocked', 'el-owned', 'el-rules',
] as const;
export const EMBLEM_STRATEGIES: readonly EmblemStrategy[] = [
  'overall', 'emblem-value', 'stable-top-four', 'high-ceiling', 'budget', 'creative',
];

const MAX_QUERY_LENGTH = 8192;
const MAX_ID = 96;

export interface EmblemPlannerInput {
  request: EmblemRequest;
  strategy: EmblemStrategy;
  ignoredEmblems: number;
  rulesChanged: boolean;
  queryTooLong: boolean;
}

export function availableEmblemStrategies(rules: EmblemRules, mode: EmblemRequest['mode']): EmblemStrategy[] {
  const scope = rules.rankedScope;
  const hasEvidence = scope && rules.seeds.some(seed => {
    const evidence = seed.ranked;
    return seed.kind === 'ranked' && evidence?.exactBoard && evidence.setNumber === rules.setNumber && evidence.patch === rules.patch
      && evidence.region === scope.region && evidence.rank === scope.rank && evidence.sample >= scope.minimumSample;
  });
  return EMBLEM_STRATEGIES.filter(strategy => (
    (strategy !== 'stable-top-four' || hasEvidence) && (strategy !== 'creative' || mode !== 'v1')
  ));
}

export function parseEmblemPlannerInput(
  search: string,
  rules: EmblemRules,
  defaultUnlocked: readonly string[] = [],
  canonicalItemId: (id: string) => string = id => id,
): EmblemPlannerInput {
  const queryTooLong = search.length > MAX_QUERY_LENGTH;
  const params = new URLSearchParams(queryTooLong ? '' : search);
  const safeId = (id: string) => /^[\w-]+$/.test(id) && id.length <= MAX_ID;
  const filter = (values: readonly string[], catalog: readonly EmblemLabel[], limit: number, canonical = false) => {
    const valid = new Set(catalog.map(entry => entry.id));
    return values.slice(0, limit).filter(safeId).map(id => canonical ? canonicalItemId(id) : id).filter(id => valid.has(id));
  };
  const read = (key: string) => params.get(key)?.split(',') ?? [];
  const distinct = (ids: string[]) => [...new Set(ids)];
  const linkedEmblems = params.getAll('emblem');
  const emblemIds = filter(linkedEmblems, rules.emblems, 30, true);
  const rawLevel = params.get('el-level');
  const level = EMBLEM_LEVELS.find(value => String(value) === rawLevel) ?? 8;
  const mode = params.get('el-mode') === 'v1' ? 'v1' : 'v2';
  const rulesVersion = params.get('el-rules');
  const unlockables = rules.units.filter(unit => unit.unlockCondition);
  const preferredCarryId = filter(read('el-carry'), rules.units.filter(unit => unit.role === 'carry' || unit.role === 'fighter'), 1)[0];
  return {
    request: {
      emblemIds, level, mode, preferredCarryId,
      budget: params.get('el-budget') === 'low' ? 'low' : 'standard',
      includeProgression: params.get('el-path') !== '0',
      requiredUnitIds: distinct(filter(read('el-required'), rules.units, 10)),
      excludedUnitIds: distinct(filter(read('el-excluded'), rules.units, rules.units.length)),
      ownedUnitIds: distinct(filter(read('el-owned'), rules.units, 15)),
      unlockedUnitIds: distinct(filter(rulesVersion === null && !params.has('el-unlocked') ? defaultUnlocked : read('el-unlocked'), unlockables, unlockables.length)),
      itemIds: filter(read('el-items'), rules.items, 30, true),
    },
    strategy: availableEmblemStrategies(rules, mode).find(strategy => strategy === params.get('el-goal')) ?? 'overall',
    ignoredEmblems: linkedEmblems.length - emblemIds.length,
    rulesChanged: Boolean(rulesVersion && rulesVersion !== rules.rulesVersion),
    queryTooLong,
  };
}

export function writeEmblemPlannerInput(url: URL, input: Pick<EmblemPlannerInput, 'request' | 'strategy'>, rules: EmblemRules): URL {
  const result = new URL(url);
  const params = result.searchParams;
  for (const key of EMBLEM_PLANNER_PARAMS) params.delete(key);
  params.set('set', String(rules.setNumber));
  const { request, strategy } = input;
  const setList = (key: string, ids?: readonly string[]) => { if (ids?.length) params.set(key, ids.join(',')); };
  for (const id of request.emblemIds) params.append('emblem', id);
  params.set('el-level', String(request.level));
  if (strategy !== 'overall') params.set('el-goal', strategy);
  if (request.mode === 'v1') params.set('el-mode', 'v1');
  if (request.budget === 'low') params.set('el-budget', 'low');
  if (!request.includeProgression) params.set('el-path', '0');
  if (request.preferredCarryId) params.set('el-carry', request.preferredCarryId);
  setList('el-required', request.requiredUnitIds);
  setList('el-excluded', request.excludedUnitIds);
  setList('el-items', request.itemIds);
  setList('el-owned', request.ownedUnitIds);
  setList('el-unlocked', request.unlockedUnitIds);
  params.set('el-rules', rules.rulesVersion);
  return result;
}
