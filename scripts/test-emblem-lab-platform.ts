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
import { asksForEmblem, isPageName, matchPages, sitePages } from '../src/components/palette-pages';
import { emblemLabHref } from '../src/lib/seo/emblem-lab-link';
import { keepViewFilters } from '../src/lib/ui/keep-view-filters';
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

test('an in-app link keeps the server and rank in view, and only those', () => {
  const [a, b] = rules.emblems.map((emblem) => emblem.id);
  assert.equal(keepViewFilters('/comps/x', '?region=KR&tier=diamond&emblem=y&view=build'), '/comps/x?region=KR&tier=DIAMOND');
  assert.equal(keepViewFilters('/emblem-lab?emblem=a,b#top', '?region=kr'), '/emblem-lab?region=KR&emblem=a,b#top');
  assert.equal(new URLSearchParams(keepViewFilters('/items', '?ranks=4,7').split('?')[1]).get('ranks'), '4,7');
  assert.equal(keepViewFilters('/items', ''), '/items');
  assert.equal(keepViewFilters('/items', '?region=nowhere&tier=wood'), '/items');
  assert.equal(keepViewFilters('/items?region=all&tier=MASTER', '?region=KR&ranks=4'), '/items?region=all&tier=MASTER', 'its own filters win');
  assert.equal(keepViewFilters('/players/kr/hide-on-bush-kr1', '?region=NA1'), '/players/kr/hide-on-bush-kr1', "a profile's path has its server");
  // The builder hands over its board's emblems: a repeat is a second copy, a fourth is dropped
  const href = emblemLabHref('vi', LIVE_SET_NUMBER, '?region=KR', [a, a, b, b]);
  assert.equal(href, `/emblem-lab?region=KR&emblem=${a},${a},${b}`);
  assert.deepEqual(readEmblemSelection(href.slice(href.indexOf('?')), rules), [a, a, b]);
  assert.equal(emblemLabHref('vi', LIVE_SET_NUMBER, ''), '/emblem-lab');
});

test('the search palette knows the page by its name and by "ấn"', () => {
  const all = sitePages({ locale: 'vi', setNumber: LIVE_SET_NUMBER, emblemLab: true, isPhone: false, shop: false });
  const pages = ['emblemLab', 'builder'].map((id) => all.find((p) => p.id === id)!);
  assert.equal(pages[0].href, '/emblem-lab');
  assert.ok(!sitePages({ locale: 'vi', setNumber: LIVE_SET_NUMBER, emblemLab: false, isPhone: false, shop: false }).some((p) => p.id === 'emblemLab'), 'no page, no result');
  const tabs = (q: string) => matchPages(pages, q).map((p) => p.id);
  for (const q of ['ấn', 'an', 'Ấn', 'emblem', 'có ấn', 'đội hình theo ấn', 'doi hinh theo', '상징']) assert.deepEqual(tabs(q), ['emblemLab'], q);
  for (const q of ['', 'annie', 'anivia', 'x', 'xe']) assert.deepEqual(tabs(q), [], q);
  assert.deepEqual(tabs('xếp bài'), ['builder']);
  assert.equal(isPageName(pages[0], 'ấn'), true);
  assert.equal(isPageName(pages[0], 'doi hinh'), false, 'the start of a name is not the name');
  assert.equal(isPageName(pages[0], 'an'), false, 'on the way to Annie: Enter must not leave for this page');
  assert.equal(isPageName(pages[0], 'Có ấn'), true);
  assert.equal(isPageName(pages[0], 'co an'), true);
  for (const q of ['Jazz Emblem', 'emblema de jazz', '재즈 상징', 'ジャズの紋章', '爵士樂徽章', 'ตราแจ๊ส']) assert.ok(asksForEmblem(q), q);
  assert.ok(!asksForEmblem('อัตรา'), 'a word that only contains the Thai one');
  assert.ok(asksForEmblem('ấn jazz') && asksForEmblem('emblem') && !asksForEmblem('annie') && !asksForEmblem('jazz'));
});

test('every page loads only the parameter list: the rules and finder stay out of the entry chunk', () => {
  // url-state.ts imports the finder; App.tsx importing it put ~20 KB of Emblem Lab code on every first visit
  assert.doesNotMatch(readFileSync('src/lib/emblem-lab/url-params.ts', 'utf8'), /^import /m);
  const app = readFileSync('src/App.tsx', 'utf8');
  const staticImports = [...app.matchAll(/^import [^;]*? from '(\.\/lib\/emblem-lab\/[^']+)'/gm)].map((m) => m[1]);
  assert.deepEqual(staticImports, ['./lib/emblem-lab/url-params']);
});
