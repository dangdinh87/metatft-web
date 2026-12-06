/** Unit tests for the Riot patch notes watch + mid-patch sections (pure parts; no network). Run: npm run test:patch-watch */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WATCHED_LOCALES,
  diffPatchWatch,
  extractMidPatchEntries,
  formatMidPatchFallback,
  groupByDate,
  pickPatchArticles,
  type LocaleObservation,
  type PatchWatchState,
} from '../src/lib/articles/riot-patch-notes-watch';
import { mergeMidPatchAddenda } from '../src/lib/articles/midpatch-addendum-merge';
import { addendumPlainText, addendumTitleVi, dayMonthOf, mergeObservedGroups } from '../src/lib/articles/midpatch-addendum-step';
import { formatWatchMessages } from '../src/lib/articles/patch-notes-cron';
import { arrowUnitFlips } from '../src/lib/articles/article-translator';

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

test('every site language is watched, en-us first, list API locale codes', () => {
  assert.equal(WATCHED_LOCALES.length, 9);
  assert.deepEqual(WATCHED_LOCALES[0], { path: 'en-us', api: 'en_US' });
  assert.ok(WATCHED_LOCALES.some((l) => l.path === 'es-mx' && l.api === 'es_MX'));
  assert.ok(WATCHED_LOCALES.some((l) => l.path === 'zh-tw' && l.api === 'zh_TW'));
});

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

test('a locale seen for the first time is silent; later runs report new article, new and edited mid-patches once', () => {
  const state: PatchWatchState = { articles: {}, midpatch: {} };
  const t = { nowIso: '2026-12-06T00:00:00Z' };
  assert.equal(diffPatchWatch(state, [obs('en-us', DEC2), obs('vi-vn', [])], t).length, 0);
  assert.equal(diffPatchWatch(state, [obs('en-us', DEC2), obs('vi-vn', [])], t).length, 0);

  // ko-kr watched for the first time (it already has the section): silent
  assert.equal(diffPatchWatch(state, [obs('en-us', DEC2), obs('ko-kr', DEC2)], t).length, 0);

  // vi-vn gets the Dec 2 section later
  const vn = diffPatchWatch(state, [obs('en-us', DEC2), obs('vi-vn', DEC2)], t);
  assert.deepEqual(vn.map((e) => [e.kind, e.locale]), [['midpatch', 'vi-vn']]);

  // en-us: Dec 2 edited + Dec 9 added
  const more = [...DEC2.slice(0, 2), { title: 'BUG FIXES', body: '<p>Thresh fixed, Kayle fixed</p>' }, { title: 'DECEMBER 9TH', body: '<p>Hotfix</p>' }];
  const ev = diffPatchWatch(state, [obs('en-us', more), obs('vi-vn', DEC2)], t);
  assert.deepEqual(ev.map((e) => (e.kind === 'midpatch' ? [e.heading, e.edited] : e.kind)), [['DECEMBER 2ND', true], ['DECEMBER 9TH', false]]);

  // a new patch notes article: reported once (only the newest one)
  const next = diffPatchWatch(state, [obs('en-us', [], ['teamfight-tactics-patch-19-2', 'teamfight-tactics-patch-19-1'])], t);
  assert.deepEqual(next.map((e) => e.kind), ['article']);
});

test('a page that could not be read changes nothing', () => {
  const state: PatchWatchState = { articles: {}, midpatch: {} };
  diffPatchWatch(state, [obs('en-us', DEC2)], { nowIso: 'x' });
  const broken: LocaleObservation = { ...obs('en-us', []), midpatch: new Map() };
  assert.equal(diffPatchWatch(state, [broken], { nowIso: 'x' }).length, 0);
  assert.ok(state.midpatch['en-us/teamfight-tactics-patch-19-1']['DECEMBER 2ND']);
});

test('Telegram: new article lists languages; later locales are summarised in Vietnamese; en mid-patch left to the writer', () => {
  const state: PatchWatchState = { articles: {}, midpatch: {} };
  const t = { nowIso: 'x' };
  diffPatchWatch(state, [obs('en-us', []), obs('vi-vn', []), obs('ko-kr', [])], t);
  const ev = diffPatchWatch(
    state,
    [obs('en-us', DEC2, ['teamfight-tactics-patch-19-2', 'teamfight-tactics-patch-19-1']), obs('vi-vn', [], ['teamfight-tactics-patch-19-2']), obs('ko-kr', DEC2)],
    t
  );
  const msgs = formatWatchMessages(ev, new Set(['teamfight-tactics-patch-19-1']));
  assert.equal(msgs.length, 2);
  assert.match(msgs[0], /^<b>Patch notes mới: teamfight-tactics-patch-19-2<\/b>\nRiot đã đăng bản tiếng: Anh, Việt\./);
  assert.match(msgs[1], /Vá nhỏ 19\.1 \(2\/12\): tiếng Hàn/);
  assert.doesNotMatch(msgs.join('\n'), /Bản vá nhỏ/);
});

test('dates and titles for our sections', () => {
  assert.equal(dayMonthOf('DECEMBER 2ND'), '2/12');
  assert.equal(dayMonthOf('November 10th'), '10/11');
  assert.equal(dayMonthOf('BUG FIXES'), '');
  assert.equal(addendumTitleVi('teamfight-tactics-patch-19-1', 'DECEMBER 2ND'), 'Cập nhật giữa phiên bản 19.1 (2/12)');
  assert.equal(addendumTitleVi('teamfight-tactics-patch-19-1', '(undated)'), 'Cập nhật giữa phiên bản 19.1');
});

test('mergeObservedGroups adds, keeps and resets items; only watch news notifies', () => {
  const row = { items: [] as never[] } as { items: import('../src/lib/articles/midpatch-addendum-store').AddendumItem[] };
  const article = { key: 'teamfight-tactics-patch-19-1', title: 'Patch 19.1', url: 'u', path: 'p' };
  const g1 = groupByDate(extractMidPatchEntries(page(DEC2)));
  assert.equal(mergeObservedGroups(row, article, g1, new Set(), '2026-12-02T00:00:00Z'), true);
  assert.equal(row.items[0].notify, false); // back-filled
  row.items[0].vi = { title: 't', body: 'b' };
  assert.equal(mergeObservedGroups(row, article, g1, new Set(), 'later'), false);
  const g2 = groupByDate(extractMidPatchEntries(page([...DEC2.slice(0, 2), { title: 'BUG FIXES', body: '<p>new fix</p>' }])));
  assert.equal(mergeObservedGroups(row, article, g2, new Set(['teamfight-tactics-patch-19-1|DECEMBER 2ND']), 'later'), true);
  assert.equal(row.items.length, 1);
  assert.equal(row.items[0].vi, undefined); // rewritten from the new text
  assert.equal(row.items[0].notify, true);
  assert.equal(row.items[0].seenAt, '2026-12-02T00:00:00Z');
});

test('mergeMidPatchAddenda puts sections before the first ## heading, newest first', () => {
  const md = 'Lead paragraph.\n\n## Điểm chính\n\n1. a\n';
  const out = mergeMidPatchAddenda(md, [
    { title: 'Cập nhật giữa phiên bản 19.1 (2/12)', body: '### Cân bằng\n\nx', heading: 'DECEMBER 2ND', seenAt: '2026-12-02' },
    { title: 'Cập nhật giữa phiên bản 19.1 (9/12)', body: 'y', heading: 'DECEMBER 9TH', seenAt: '2026-12-09' },
  ]);
  assert.ok(out.startsWith('Lead paragraph.\n\n## Cập nhật giữa phiên bản 19.1 (9/12)\n\ny\n\n## Cập nhật giữa phiên bản 19.1 (2/12)'));
  assert.ok(out.endsWith('## Điểm chính\n\n1. a\n'));
  assert.equal(mergeMidPatchAddenda(md, []), md);
  assert.match(mergeMidPatchAddenda('Only text', [{ title: 'T', body: 'b', heading: 'h', seenAt: 's' }]), /^Only text\n\n## T\n\nb\n$/);
});

test('Telegram text of our section and the English fallback', () => {
  const plain = addendumPlainText('Riot giảm **Ahri**.\n\n### Cân bằng\n\n| Tướng | Thay đổi |\n| --- | --- |\n| Ahri | Sát thương 28 ⇒ 27 |\n\n- Sửa lỗi Thresh');
  assert.equal(plain, 'Riot giảm Ahri.\n» Cân bằng\n• Ahri: Sát thương 28 ⇒ 27\n• Sửa lỗi Thresh');
  const fb = formatMidPatchFallback({ key: 'k', title: 'Patch <19.1>', url: 'https://x', path: '' }, 'DECEMBER 2ND', extractMidPatchEntries(page(DEC2)));
  assert.match(fb, /^<b>Bản vá nhỏ Patch &lt;19\.1&gt;: DECEMBER 2ND<\/b>/);
  assert.match(fb, /\n- Ahri Foxfire Damage: 28\/42 AP → 27\/40\n/);
});

test('translator check: a stat must not change meaning across "⇒"', () => {
  const src = '| Seraphine | Sát thương 3 sao: 1240 SMPT ⇒ 1160 SMPT |\n| Ahri | 28/42 SMPT ⇒ 27/40 SMPT; Năng Lượng 220 ⇒ 240 |';
  assert.deepEqual(arrowUnitFlips(src, '| 瑟菈紛 | 3 星技能傷害：1240 物理傷害 ⇒ 1160 魔法傷害 |\n| 阿璃 | 28/42 魔法傷害 ⇒ 27/40 魔法傷害; 法力 220 ⇒ 240 |'), ['物理傷害 ⇒ 魔法傷害']);
  assert.deepEqual(arrowUnitFlips(src, '| Seraphine | 3-star: 1240 AP ⇒ 1160 AP |\n| Ahri | 28/42 AP ⇒ 27/40; Mana 220 ⇒ 240 |'), []);
  assert.deepEqual(arrowUnitFlips(src, '| 세라핀 | 3성: 주문력 1240 ⇒ 주문력 1160 |\n| 아리 | 주문력 28/42 ⇒ 주문력 27/40; 마나 220 ⇒ 240 |'), []);
  assert.deepEqual(arrowUnitFlips('Máu 550 ⇒ 650', 'HP 550 ⇒ 650'), []);
  assert.deepEqual(arrowUnitFlips('1 giây ⇒ 2 giây', '1 segundo ⇒ 2 segundos'), []);
});

test('findDisabledAugments reads Riot wording, whole names only, re-enabled wins', async () => {
  const { findDisabledAugments, nextDataText } = await import('../src/lib/articles/disabled-augments');
  const augs = [
    { apiName: 'A_Grace', nameEn: "Challenger's Grace" },
    { apiName: 'A_Ritual', nameEn: 'Dark Ritual' },
    { apiName: 'A_Infinity', nameEn: 'Infinity Protection' },
    { apiName: 'A_Heart', nameEn: 'Heart of Steel' },
    { apiName: 'A_Invest1', nameEn: 'Investment Strategy I' },
    { apiName: 'A_Invest2', nameEn: 'Investment Strategy II' },
    { apiName: 'A_Dolls', nameEn: 'Nesting Dolls' },
    { apiName: 'A_Early', nameEn: 'Early Learnings' },
  ];
  // Real 18.3 / 18.5 sentences (curly apostrophe as Riot writes it)
  const text = [
    'AUGMENTS TEMPORARILY DISABLED We’ve also run into some issues with four Augments.',
    'Challenger’s Grace has been temporarily disabled due to a bug. Dark Ritual has been temporarily disabled.',
    'Early Learnings Baseline AD/AP: 5% ⇒ 3% Infinity Protection Disabled due to a bug',
    'Heart of Steel Re-disabled due to a bug. Investment Strategy II Initial Gold: 10 ⇒ 6',
    'Nesting Dolls has been temporarily disabled due to a bug.',
    'OCTOBER 2ND Nesting Dolls has been re-enabled.',
  ].join('\n');
  assert.deepEqual(findDisabledAugments(text, augs), ['A_Grace', 'A_Ritual', 'A_Infinity', 'A_Heart']);
  assert.deepEqual(findDisabledAugments('Investment Strategy II has been disabled.', augs), ['A_Invest2']);
  // __NEXT_DATA__ strings are walked and their HTML stripped
  const data = { props: { blades: [{ richText: { body: '<p><strong>Dark Ritual</strong> has been disabled.</p>' } }] } };
  assert.deepEqual(findDisabledAugments(nextDataText(data).join('\n'), augs), ['A_Ritual']);
});
