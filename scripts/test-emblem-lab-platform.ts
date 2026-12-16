import assert from 'node:assert/strict';
import test from 'node:test';
import { adoptObservedPatch, getObservedLivePatch } from '../src/data/gameData';
import { getAcademyRoster } from '../src/data/roll-academy';
import { getAcademyItemCatalog } from '../src/data/roll-academy-items';
import { loadedSetBundle } from '../src/data/set-datasets';
import { hasVerifiedSet19Snapshot, SET19_VERIFIED_RULES, isAfterSetPatch } from '../src/data/set19-verified-rules';
import { canonicalEmblemLabItemId, makeEmblemRules } from '../src/lib/emblem-lab/catalog';
import { availableEmblemStrategies, parseEmblemPlannerInput, writeEmblemPlannerInput } from '../src/lib/emblem-lab/url-state';

test('observing a newer live patch preserves the verified planner, practice roster and catalog', () => {
  const rules = makeEmblemRules(19);
  const academyScope = { setNumber: 19, patch: '19.1' };
  const catalog = getAcademyItemCatalog(academyScope);
  const roster = getAcademyRoster();
  assert.ok(rules);
  assert.ok(catalog.length > 100);
  assert.ok(roster.length > 50);
  // one patch past the current label (19.2 since 16/12/2026)
  assert.equal(adoptObservedPatch('19.3'), true);
  assert.equal(getObservedLivePatch(), '19.3');
  assert.equal(isAfterSetPatch(getObservedLivePatch(), rules.patch), true);
  assert.equal(SET19_VERIFIED_RULES.assetDataVersion, '16.23.1');
  assert.deepEqual(makeEmblemRules(19), rules);
  assert.deepEqual(getAcademyItemCatalog(academyScope), catalog);
  assert.deepEqual(getAcademyRoster(), roster);
  assert.equal(makeEmblemRules(18), null);
  assert.deepEqual(getAcademyItemCatalog({ setNumber: 18, patch: '19.1' }), []);
  assert.deepEqual(getAcademyItemCatalog({ setNumber: 19, patch: '19.2' }), []);
  assert.equal(adoptObservedPatch('20.1'), false);
  assert.equal(getObservedLivePatch(), '19.3');
  assert.equal(isAfterSetPatch('19.1c', '19.1'), true);
  assert.equal(isAfterSetPatch('18.9', '19.1'), false);
});

test('an unverified asset version disables the planner and preserves the same-set practice roster and reviewed items', () => {
  assert.equal(hasVerifiedSet19Snapshot(18), false);
  const data = loadedSetBundle(19)!.data;
  const originalVersion = data.ddragonVersion;
  const scope = { setNumber: 19, patch: '19.1' };
  const roster = getAcademyRoster();
  const catalog = getAcademyItemCatalog(scope);
  try {
    data.ddragonVersion = '16.24.0';
    assert.equal(hasVerifiedSet19Snapshot(19), false);
    assert.equal(makeEmblemRules(19), null);
    assert.deepEqual(getAcademyRoster(), roster);
    assert.deepEqual(getAcademyItemCatalog(scope), catalog);
  } finally {
    data.ddragonVersion = originalVersion;
  }
});

test('planner shares every supported input, duplicate copies, set and tier across locales', () => {
  const rules = makeEmblemRules(19)!;
  const rock = 'DA_DemonVision19_Emblem';
  const item = rules.items[0].id;
  const unlocked = rules.units.find(unit => unit.unlockCondition)!.id;
  const required = rules.units.find(unit => unit.role === 'fighter' && !unit.unlockCondition)!.id;
  const excluded = rules.units.find(unit => !unit.unlockCondition && unit.id !== required)!.id;
  const request = {
    emblemIds: [rock, rock], level: 9 as const, mode: 'v1' as const, budget: 'low' as const, includeProgression: false,
    preferredCarryId: required, unlockedUnitIds: [unlocked], requiredUnitIds: [required],
    excludedUnitIds: [excluded], ownedUnitIds: [required], itemIds: [item, item],
  };
  const url = writeEmblemPlannerInput(new URL('https://example.test/emblem-lab?tier=MASTER&region=kr'),
    { request, strategy: 'emblem-value' }, rules);
  assert.equal(url.pathname, '/emblem-lab');
  assert.equal(url.searchParams.get('tier'), 'MASTER');
  assert.equal(url.searchParams.get('region'), 'kr');
  assert.equal(url.searchParams.get('set'), '19');
  assert.deepEqual(url.searchParams.getAll('emblem'), [rock, rock]);
  url.pathname = '/en/emblem-lab';
  const decoded = parseEmblemPlannerInput(url.search, rules);
  assert.deepEqual(decoded.request, request);
  assert.equal(decoded.strategy, 'emblem-value');
  assert.equal(decoded.rulesChanged, false);
  url.searchParams.set('el-rules', 'outdated');
  assert.equal(parseEmblemPlannerInput(url.search, rules).rulesChanged, true);
});

test('legacy and hostile query parameters are bounded by the verified catalog', () => {
  const rules = makeEmblemRules(19)!;
  const legacy = parseEmblemPlannerInput(
    '?emblem=TFT_Emblem_CHANGEME&emblem=DA_GlitterBomb19_Emblem&el-level=1&el-carry=%3Cscript%3E&el-goal=stable-top-four',
    rules, [], id => canonicalEmblemLabItemId(19, id),
  );
  assert.deepEqual(legacy.request.emblemIds, ['DA_Prodigy19_Emblem']);
  assert.equal(legacy.request.level, 8);
  assert.equal(legacy.request.preferredCarryId, undefined);
  assert.equal(legacy.ignoredEmblems, 1);
  assert.equal(legacy.strategy, 'overall');
  assert.equal(parseEmblemPlannerInput('?emblem=' + 'x'.repeat(9000), rules).queryTooLong, true);
  assert.equal(availableEmblemStrategies(rules, 'v1').includes('creative'), false);
  assert.equal(availableEmblemStrategies(rules, 'v2').includes('stable-top-four'), false);
});
