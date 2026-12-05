/** Unit tests for the Riot patch notes watch (pure parsing + diff; no network). Run: npm run test:patch-watch */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  diffPatchWatch,
  extractMidPatchEntries,
  formatPatchWatchEvent,
  groupByDate,
  pickPatchArticles,
  type LocaleObservation,
  type PatchWatchState,
} from '../src/lib/articles/riot-patch-notes-watch';

const ORIGIN = 'https://teamfighttactics.leagueoflegends.com';
const LIST = [
  { title: 'Convergence Fest', action: { payload: { url: '/en-us/news/esports/convergence-fest' } } },
  { title: 'Set overview', action: { payload: { url: `${ORIGIN}/en-us/set-overview/tft-set-19-prismatic-tour/` } } },
  { title: 'Teamfight Tactics patch 19.1', action: { payload: { url: '/en-us/news/game-updates/teamfight-tactics-patch-19-1' } } },
  { title: 'Trailer', action: { payload: { url: 'https://www.youtube.com/watch?v=x' } } },
  { title: 'Teamfight Tactics patch 18.7', action: { payload: { url: '/en-us/news/game-updates/teamfight-tactics-patch-18-7/' } } },
];

/** Shaped like the real __NEXT_DATA__ of the 19.1 notes (fragment "MID-PATCH UPDATES"). */
function page(changes: Array<{ title: string; body: string }>) {
  return {
    props: {
      pageProps: {
        page: {
          blades: [
            { fragmentId: 'heading', type: 'patchNotesRichText', richText: { body: '<p>intro</p>' } },
            {
              fragmentId: 'MID-PATCH UPDATES',
              title: 'MID-PATCH UPDATES',
              type: 'characterChanges',
              characters: [{ changes: changes.map((c) => ({ title: c.title, description: { type: 'html', body: c.body } })) }],
            },
            { fragmentId: 'LARGE CHANGES', title: 'LARGE CHANGES', characters: [{ changes: [{ title: 'Yone', description: { body: '<p>buff</p>' } }] }] },
          ],
        },
      },
    },
  };
}

const DEC2 = [
  { title: 'DECEMBER 2ND', body: '' },
  { title: 'BALANCE CHANGES', body: '<ul><li>Ahri Foxfire Damage: 28/42 AP → 27/40</li><li>Sona Total Mana: 220 → 240</li></ul>' },
  { title: 'BUG FIXES', body: '<ul><li>Thresh now correctly captivates enemies</li></ul>' },
];

test('pickPatchArticles keeps only patch notes, newest first, normalised paths', () => {
  const arts = pickPatchArticles(LIST, 'en-us');
  assert.deepEqual(arts.map((a) => a.key), ['teamfight-tactics-patch-19-1', 'teamfight-tactics-patch-18-7']);
  assert.equal(arts[1].path, '/en-us/news/game-updates/teamfight-tactics-patch-18-7/');
  assert.equal(pickPatchArticles(LIST, 'vi-vn').length, 0);
});

test('extractMidPatchEntries reads only the mid-patch section; groupByDate splits by date', () => {
  const entries = extractMidPatchEntries(page(DEC2));
  assert.deepEqual(entries.map((e) => e.heading), ['DECEMBER 2ND', 'BALANCE CHANGES', 'BUG FIXES']);
  assert.match(entries[1].text, /Ahri Foxfire Damage/);
  const groups = groupByDate(extractMidPatchEntries(page([...DEC2, { title: 'DECEMBER 9TH', body: '' }, { title: 'BUG FIXES', body: '<p>Fix</p>' }])));
  assert.deepEqual([...groups.keys()], ['DECEMBER 2ND', 'DECEMBER 9TH']);
  assert.equal(groups.get('DECEMBER 2ND')!.length, 2);
  assert.equal(extractMidPatchEntries(page([])).length, 0);
  assert.equal(extractMidPatchEntries({ props: { pageProps: { page: { blades: [] } } } }).length, 0);
});

function obs(locale: string, changes: typeof DEC2 | [], keys = ['teamfight-tactics-patch-19-1']): LocaleObservation {
  const articles = keys.map((key) => ({ key, title: key, path: `/${locale}/news/game-updates/${key}/`, url: `${ORIGIN}/${locale}/news/game-updates/${key}/` }));
  return { locale, articles, midpatch: new Map([[keys[0], groupByDate(extractMidPatchEntries(page(changes)))]]) };
}

test('first run records silently; later runs report new article, new and edited mid-patches once', () => {
  const state: PatchWatchState = { articles: {}, midpatch: {} };
  const t = { nowIso: '2026-12-06T00:00:00Z' };
  assert.equal(diffPatchWatch(state, [obs('en-us', DEC2), obs('vi-vn', [])], { ...t, firstRun: true }).length, 0);
  assert.equal(diffPatchWatch(state, [obs('en-us', DEC2), obs('vi-vn', [])], { ...t, firstRun: false }).length, 0);

  // vi-vn gets the Dec 2 section later
  const vn = diffPatchWatch(state, [obs('en-us', DEC2), obs('vi-vn', DEC2)], { ...t, firstRun: false });
  assert.deepEqual(vn.map((e) => [e.kind, e.locale]), [['midpatch', 'vi-vn']]);

  // en-us: Dec 2 edited + Dec 9 added
  const more = [...DEC2.slice(0, 2), { title: 'BUG FIXES', body: '<p>Thresh fixed, Kayle fixed</p>' }, { title: 'DECEMBER 9TH', body: '<p>Hotfix</p>' }];
  const ev = diffPatchWatch(state, [obs('en-us', more), obs('vi-vn', DEC2)], { ...t, firstRun: false });
  assert.deepEqual(ev.map((e) => (e.kind === 'midpatch' ? [e.heading, e.edited] : e.kind)), [['DECEMBER 2ND', true], ['DECEMBER 9TH', false]]);

  // a new patch notes article: reported once (only the newest one)
  const next = diffPatchWatch(state, [obs('en-us', [], ['teamfight-tactics-patch-19-2', 'teamfight-tactics-patch-19-1'])], { ...t, firstRun: false });
  assert.deepEqual(next.map((e) => e.kind), ['article']);
});

test('a page that could not be read changes nothing', () => {
  const state: PatchWatchState = { articles: {}, midpatch: {} };
  diffPatchWatch(state, [obs('en-us', DEC2)], { nowIso: 'x', firstRun: true });
  const broken: LocaleObservation = { ...obs('en-us', []), midpatch: new Map() };
  assert.equal(diffPatchWatch(state, [broken], { nowIso: 'x', firstRun: false }).length, 0);
  assert.ok(state.midpatch['en-us/teamfight-tactics-patch-19-1']['DECEMBER 2ND']);
});

test('formatPatchWatchEvent escapes HTML and lists the changes', () => {
  const state: PatchWatchState = { articles: { 'en-us/teamfight-tactics-patch-19-1': 'x' }, midpatch: {} };
  const [e] = diffPatchWatch(state, [obs('en-us', [{ title: 'DECEMBER 2ND', body: '' }, { title: 'A<B', body: '<p>x < y</p>' }])], { nowIso: 'x', firstRun: false });
  const html = formatPatchWatchEvent(e);
  assert.match(html, /^<b>Bản vá nhỏ mới \(EN\) teamfight-tactics-patch-19-1: DECEMBER 2ND<\/b>/);
  assert.match(html, /» A&lt;B/);
  assert.match(html, /• x &lt; y/);
});
