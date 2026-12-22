/**
 * Emblem Lab survives data refreshes: no pinned patch or Data Dragon version, links old and new open, and the
 * Roll Academy helper that shares its module keeps working.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { adoptObservedPatch, getObservedLivePatch } from '../src/data/gameData';
import { loadedSetBundle } from '../src/data/set-datasets';
import { LIVE_SET_NUMBER } from '../src/data/set-registry';
import { isAfterSetPatch, supportsEmblemLab } from '../src/data/set19-verified-rules';
import { findEmblemComps } from '../src/lib/emblem-lab/emblem-finder';
import { getEmblemRules } from '../src/lib/emblem-lab/emblem-rules';
import { getEmblemLabEntryId } from '../src/lib/emblem-lab/entry';
import { EMBLEM_PLANNER_PARAMS } from '../src/lib/emblem-lab/url-params';
import { readEmblemSelection, writeEmblemSelection } from '../src/lib/emblem-lab/url-state';
import { EMBLEM, FIXTURES } from './emblem-lab-fixtures';

const rules = getEmblemRules(LIVE_SET_NUMBER)!;

test('a new patch label and Data Dragon version keep the page on with the same rules and answers', () => {
  const data = loadedSetBundle(LIVE_SET_NUMBER)!.data;
  const { patchLabel, ddragonVersion } = data;
  const fixture = FIXTURES.find((entry) => entry.setNumber === LIVE_SET_NUMBER);
  const before = fixture && findEmblemComps(fixture.comps, rules, [rules.emblems[0].id]);
  try {
    data.patchLabel = patchLabel.replace(/\d+\.\d+/, (patch) => `${patch.split('.')[0]}.${Number(patch.split('.')[1]) + 1}`);
    data.ddragonVersion = '99.1.1';
    adoptObservedPatch(`${LIVE_SET_NUMBER}.9`);
    assert.equal(getObservedLivePatch(), `${LIVE_SET_NUMBER}.9`);
    assert.equal(supportsEmblemLab(LIVE_SET_NUMBER), true);
    assert.equal(getEmblemRules(LIVE_SET_NUMBER), rules);
    assert.equal(getEmblemLabEntryId(LIVE_SET_NUMBER, rules.emblems[0].id), rules.emblems[0].id);
    if (fixture) assert.deepEqual(findEmblemComps(fixture.comps, rules, [rules.emblems[0].id]), before);
  } finally {
    data.patchLabel = patchLabel;
    data.ddragonVersion = ddragonVersion;
  }
});

test('the page is on only for the live set, and only while its data has emblem items', () => {
  assert.equal(supportsEmblemLab(LIVE_SET_NUMBER), true);
  assert.equal(supportsEmblemLab(LIVE_SET_NUMBER - 1), false);
  assert.equal(getEmblemLabEntryId(LIVE_SET_NUMBER - 1, rules.emblems[0].id), undefined);
  const data = loadedSetBundle(LIVE_SET_NUMBER)!.data;
  const items = data.items;
  try {
    data.items = items.filter((item) => item.category !== 'emblem');
    assert.equal(supportsEmblemLab(LIVE_SET_NUMBER), false);
  } finally {
    data.items = items;
  }
});

test('trait and item pages prefill canonical emblem ids only', () => {
  for (const emblem of rules.emblems) assert.equal(getEmblemLabEntryId(LIVE_SET_NUMBER, emblem.id), emblem.id);
  const craftable = loadedSetBundle(LIVE_SET_NUMBER)!.data.items.find((item) => item.category === 'craftable')!;
  assert.equal(getEmblemLabEntryId(LIVE_SET_NUMBER, craftable.apiName), undefined);
  if (getEmblemRules(19)) assert.equal(getEmblemLabEntryId(19, 'TFT_Emblem_CHANGEME'), EMBLEM.prodigy);
});

test('the module carries no reviewed-patch pin and no "rules version" wording', () => {
  const files = [
    ...readdirSync('src/lib/emblem-lab').map((name) => `src/lib/emblem-lab/${name}`),
    'src/data/set19-verified-rules.ts',
  ];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /\b19\.1\b|16\.23\.1|bộ luật|rulesVersion/i, file);
  }
});

test('Roll Academy\'s stale-roster check still compares patches of one set', () => {
  assert.equal(isAfterSetPatch('19.2', '19.1'), true);
  assert.equal(isAfterSetPatch('19.1c', '19.1'), true);
  assert.equal(isAfterSetPatch('19.1', '19.1'), false);
  assert.equal(isAfterSetPatch('18.9', '19.1'), false);
  assert.equal(isAfterSetPatch('20.1', '19.1'), false);
  assert.equal(isAfterSetPatch(null, '19.1'), false);
});

test('links: ?emblem=a,b with repeats as copies, old repeated params, aliases, at most three', () => {
  const [a, b] = rules.emblems.map((emblem) => emblem.id);
  assert.deepEqual(readEmblemSelection(`?emblem=${a},${a}`, rules), [a, a]);
  assert.deepEqual(readEmblemSelection(`?emblem=${a}&emblem=${b}`, rules), [a, b], 'old planner links');
  assert.deepEqual(readEmblemSelection(`?emblem=${a},${b},${a},${b}`, rules), [a, b, a]);
  assert.deepEqual(readEmblemSelection(`?emblem=%3Cscript%3E,${a},TFT_Item_InfinityEdge,,${b}`, rules), [a, b]);
  assert.deepEqual(readEmblemSelection('?emblem=' + 'x'.repeat(9000), rules), []);
  assert.deepEqual(readEmblemSelection('', rules), []);
  if (getEmblemRules(19)) assert.deepEqual(readEmblemSelection('?emblem=TFT_Emblem_CHANGEME', rules), [EMBLEM.prodigy]);
});

test('writing a selection keeps tier/region/set and drops the old planner\'s parameters', () => {
  const [a, b] = rules.emblems.map((emblem) => emblem.id);
  const old = new URL(`https://metatft.cc/emblem-lab?tier=MASTER&region=kr&set=19&emblem=${a}&el-level=9&el-goal=creative&el-rules=x`);
  assert.deepEqual(readEmblemSelection(old.search, rules), [a], 'an old link opens with its emblems');
  const url = writeEmblemSelection(old, [b, b]);
  assert.equal(url.pathname, '/emblem-lab');
  assert.equal(url.searchParams.get('tier'), 'MASTER');
  assert.equal(url.searchParams.get('region'), 'kr');
  assert.equal(url.searchParams.get('set'), '19');
  assert.equal(url.searchParams.get('emblem'), `${b},${b}`);
  assert.ok([...url.searchParams.keys()].every((key) => !key.startsWith('el-')));
  assert.deepEqual(readEmblemSelection(url.search, rules), [b, b], 'round trip');
  assert.equal(writeEmblemSelection(url, []).searchParams.has('emblem'), false);
  assert.ok(EMBLEM_PLANNER_PARAMS.includes('emblem'), 'App.tsx clears it off other pages');
});

test('every page loads only the parameter list: the rules and finder stay out of the entry chunk', () => {
  // url-state.ts imports the finder; App.tsx importing it put ~20 KB of Emblem Lab code on every first visit
  assert.doesNotMatch(readFileSync('src/lib/emblem-lab/url-params.ts', 'utf8'), /^import /m);
  const app = readFileSync('src/App.tsx', 'utf8');
  const staticImports = [...app.matchAll(/^import [^;]*? from '(\.\/lib\/emblem-lab\/[^']+)'/gm)].map((m) => m[1]);
  assert.deepEqual(staticImports, ['./lib/emblem-lab/url-params']);
});
