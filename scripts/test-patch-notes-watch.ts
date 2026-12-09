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
import {
  addendumMonthDay,
  latestAddendum,
  mergeMidPatchAddenda,
  normalizeAddendumBody,
  withMidpatchKinds,
  orderWithMidPatch,
} from '../src/lib/articles/midpatch-addendum-merge';
import { headingId } from '../src/lib/articles/heading-id';
import { isPatchUpdateUnread, newestPatchArticle, parseReadTimes, patchUpdateOf, summarizeAddendum } from '../src/lib/articles/patch-update-notice';
import { renderArticleMarkdown } from '../src/lib/articles/article-markdown';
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
  // Timeline of the small updates first, then the sections newest first
  assert.ok(out.startsWith('Lead paragraph.\n\n{{mp-head|Bản này đã có 2 bản cập nhật nhỏ}}\n{{mp-item|#cap-nhat-giua-phien-ban-19-1-9-12|9/12|'));
  assert.match(out, /\}\}\n\n## Cập nhật giữa phiên bản 19\.1 \(9\/12\)\n\ny\n\n## Cập nhật giữa phiên bản 19\.1 \(2\/12\)/);
  assert.ok(out.endsWith('## Điểm chính\n\n1. a\n'));
  assert.equal(mergeMidPatchAddenda(md, []), md);
  assert.match(mergeMidPatchAddenda('Only text', [{ title: 'T', body: 'b', heading: 'h', seenAt: 's' }]), /^Only text\n\n\{\{mp-head\|[^\n]+\n\{\{mp-item\|#t\|T\|[^\n]+\n\n## T\n\nb\n$/);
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

test('a heading glued to the lead sentence gets its own line (8/12/2026 section showed raw "###")', () => {
  const glued = 'Bản này chỉnh cân bằng trước các giải đấu lớn. ### Cân bằng\n\n| Tướng | Thay đổi |\n| --- | --- |\n| Yone | 200 ⇒ 235 |';
  const fixed = normalizeAddendumBody(glued);
  assert.match(fixed, /giải đấu lớn\.\n\n### Cân bằng\n/);
  assert.equal(normalizeAddendumBody('Mở đầu\n### Sửa lỗi\n- a'), 'Mở đầu\n\n### Sửa lỗi\n- a');
  // Not a heading: "#1", "C# code", a hashtag mid-sentence stay as they are
  assert.equal(normalizeAddendumBody('Top #1 cho C# dev. #fyp'), 'Top #1 cho C# dev. #fyp');
  // Rendered through the merge, the heading is a real <h3>
  const html = renderArticleMarkdown(mergeMidPatchAddenda('Lead\n\n## Body', [{ title: 'Cập nhật giữa phiên bản 19.1 (8/12)', body: glued, heading: 'DECEMBER 8TH', seenAt: '2026-12-08T01:10:17Z' }])).html;
  assert.match(html, /<h3[^>]*>Cân bằng<\/h3>/);
  assert.doesNotMatch(html, /### Cân bằng/);
  // The anchor the header/tier list link to is the section heading's id
  assert.match(html, new RegExp(`<h2 id="${headingId('Cập nhật giữa phiên bản 19.1 (8/12)')}">`));
  assert.equal(headingId('Cập nhật giữa phiên bản 19.1 (8/12)'), 'cap-nhat-giua-phien-ban-19-1-8-12');
});

test('latest mid-patch and its date', () => {
  const items = [
    { heading: 'DECEMBER 2ND', seenAt: '2026-12-02T03:00:00Z' },
    { heading: 'DECEMBER 8TH', seenAt: '2026-12-08T01:10:17Z' },
    { heading: 'DECEMBER 7TH', seenAt: '2026-12-07T17:10:21Z' },
  ];
  assert.equal(latestAddendum(items)?.heading, 'DECEMBER 8TH');
  assert.equal(latestAddendum([]), null);
  assert.deepEqual(addendumMonthDay('DECEMBER 8TH'), { month: 12, day: 8 });
  assert.equal(addendumMonthDay('BUG FIXES'), null);
});

test('orderWithMidPatch moves the updated patch notes up, others keep their order', () => {
  const list = [
    { slug: 'len-do', d: '2026-12-08' },
    { slug: 'loi-tuc', d: '2026-12-03' },
    { slug: 'patch-19-1', d: '2026-12-01' },
    { slug: 'mua-19', d: '2026-11-17' },
  ];
  const by = (a: { d: string }) => a.d;
  // Updated the same day as the newest article: wins the tie
  assert.deepEqual(orderWithMidPatch(list, by, 'patch-19-1', '2026-12-08').map((a) => a.slug), ['patch-19-1', 'len-do', 'loi-tuc', 'mua-19']);
  // Updated between two articles: slots in by date
  assert.deepEqual(orderWithMidPatch(list, by, 'patch-19-1', '2026-12-05').map((a) => a.slug), ['len-do', 'patch-19-1', 'loi-tuc', 'mua-19']);
  // An update older than the article's own date never moves it down
  assert.deepEqual(orderWithMidPatch(list, by, 'patch-19-1', '2026-11-01').map((a) => a.slug), ['len-do', 'loi-tuc', 'patch-19-1', 'mua-19']);
  // Unknown slug / no date: unchanged copy
  assert.deepEqual(orderWithMidPatch(list, by, 'nope', '2026-12-09'), list);
  assert.deepEqual(orderWithMidPatch(list, by, null, null), list);
});

const SECTION_8_12 = `Bản này chỉnh cân bằng. ### Cân bằng

| Tướng/Hạng mục | Thay đổi |
| --- | --- |
| Pentakill | SMCK/SMPT: 15/30/35% ⇒ 15/35/40% |
| Smeech | Sát thương diện rộng: 315/475 SMCK ⇒ 225/350 SMCK |
| Aphelios | Năng lượng: 40/180 ⇒ 50/180; Sát thương chakram: 8/12 ⇒ 9/14 |

### Sửa lỗi
- Meep của Bard không còn bán được khi đang bay.
- Aphelios không còn bị mở khóa hộ.`;

test('timeline: one line per small update, newest first, links to its section', () => {
  const md = mergeMidPatchAddenda('Lead\n\n## Điểm chính\n\nx', [
    { title: 'Cập nhật giữa phiên bản 19.1 (7/12)', heading: 'DECEMBER 7TH', seenAt: '2026-12-07T17:10:21Z', body: '### Sửa lỗi\n- a\n- b\n- c' },
    { title: 'Cập nhật giữa phiên bản 19.1 (8/12)', heading: 'DECEMBER 8TH', seenAt: '2026-12-08T01:10:17Z', body: SECTION_8_12 },
  ]);
  const html = renderArticleMarkdown(md).html;
  assert.match(html, /<nav class="midpatch-timeline"><p class="mp-head">Bản này đã có 2 bản cập nhật nhỏ<\/p>/);
  assert.match(html, /<a href="#cap-nhat-giua-phien-ban-19-1-8-12"><span class="mp-date">8\/12<\/span><span class="mp-text">Cân bằng · 3 thay đổi · 2 sửa lỗi<\/span><\/a>/);
  assert.match(html, /<span class="mp-date">7\/12<\/span><span class="mp-text">Chỉ sửa lỗi · 3 lỗi<\/span>/);
  assert.ok(html.indexOf('midpatch-timeline') < html.indexOf('id="cap-nhat-giua-phien-ban-19-1-8-12"'));
  assert.doesNotMatch(html, /\{\{/);
  // English page: English words, English date
  const en = renderArticleMarkdown(mergeMidPatchAddenda('Lead', [{ title: 'Mid-patch 19.1 (Dec 8)', heading: 'DECEMBER 8TH', seenAt: '2026-12-08T01:10:17Z', body: SECTION_8_12 }], 'en')).html;
  assert.match(en, /<span class="mp-date">Dec 8<\/span><span class="mp-text">Balance · 3 changes · 2 bug fixes<\/span>/);
});

test('buff/nerf: summary above the change list and a badge on every row', () => {
  const kinds = ['buff', 'nerf', 'adjust'] as const;
  const html = renderArticleMarkdown(
    mergeMidPatchAddenda('Lead', [{ title: 'Cập nhật giữa phiên bản 19.1 (8/12)', heading: 'DECEMBER 8TH', seenAt: '2026-12-08T01:10:17Z', body: SECTION_8_12, kinds: [...kinds] }]),
    { entityIcon: (n) => (n === 'Smeech' ? '/smeech.png' : null) }
  ).html;
  assert.match(html, /<div class="change-summary"><p class="cs-row cs-buff"><span class="cs-label"><span aria-hidden="true">▲<\/span> Tăng<\/span><span class="cs-names">Pentakill<\/span><\/p><p class="cs-row cs-nerf">.*Giảm.*Smeech.*cs-adjust.*Điều chỉnh.*Aphelios/);
  assert.match(html, /<li class="change has-icon change-nerf"><img class="change-icon" src="\/smeech.png"[^>]*><div><p class="change-name">Smeech<span class="change-kind ck-nerf"><span aria-hidden="true">▼<\/span> Giảm<\/span><\/p>/);
  assert.ok(html.indexOf('change-summary') < html.indexOf('article-changes'));
  // Kinds that do not match the rows one to one: nothing is labelled
  const off = renderArticleMarkdown(mergeMidPatchAddenda('Lead', [{ title: 'T', heading: 'DECEMBER 8TH', seenAt: 's', body: SECTION_8_12, kinds: ['buff'] }])).html;
  assert.doesNotMatch(off, /change-summary|change-kind/);
});

test('authors cannot fake directives with odd input; separators are stripped', () => {
  const html = renderArticleMarkdown('{{mp-item|javascript:alert(1)|x|y}}\n\n{{kinds|evil|a|b}}\n\n{{nope|x}}').html;
  assert.doesNotMatch(html, /javascript:|<nav|change-summary|class="cs-/);
  assert.match(html, /\{\{nope\|x\}\}/);
});

test('patch update: new patch or newest mid-patch, flagged until the reader opens the notes (max 14 days)', () => {
  const list = [
    { slug: 'cach-len-do', category: 'guide', publishedAt: '2026-12-08' },
    { slug: 'ban-cap-nhat-dtcl-19-1', category: 'patch', patch: '19.1', publishedAt: '2026-12-02' },
    { slug: 'ban-cap-nhat-dtcl-18-7', category: 'patch', patch: '18.7', publishedAt: '2026-11-18' },
  ];
  const article = newestPatchArticle(list)!;
  assert.equal(article.slug, 'ban-cap-nhat-dtcl-19-1');
  // No mid-patch: the patch itself, dated its publish day
  const plain = patchUpdateOf(article, []);
  assert.deepEqual(plain, { kind: 'patch', slug: 'ban-cap-nhat-dtcl-19-1', patch: '19.1', at: '2026-12-02T00:00:00.000Z' });
  // Mid-patches: the newest one, its anchor, and whether it touched balance
  const u = patchUpdateOf(article, [
    { title: 'Cập nhật giữa phiên bản 19.1 (7/12)', heading: 'DECEMBER 7TH', seenAt: '2026-12-07T17:10:21Z', body: '### Sửa lỗi\n- a' },
    { title: 'Cập nhật giữa phiên bản 19.1 (8/12)', heading: 'DECEMBER 8TH', seenAt: '2026-12-08T01:10:17Z', body: '| A | Thay đổi |\n| --- | --- |\n| x | 1 ⇒ 2 |' },
  ]);
  assert.equal(u.kind, 'midpatch');
  assert.equal(u.anchor, 'cap-nhat-giua-phien-ban-19-1-8-12');
  assert.deepEqual(u.monthDay, { month: 12, day: 8 });
  assert.equal(u.hasBalance, true);
  assert.equal(patchUpdateOf(article, [{ title: 'T', heading: 'DECEMBER 7TH', seenAt: '2026-12-07T17:10:21Z', body: '### Sửa lỗi\n- a' }]).hasBalance, false);

  const now = Date.parse('2026-12-12T09:00:00Z'); // 4 days later: a fixed 72 h window had already dropped it
  assert.equal(isPatchUpdateUnread(u, {}, now), true);
  assert.equal(isPatchUpdateUnread(u, { 'ban-cap-nhat-dtcl-19-1': '2026-12-08T05:00:00Z' }, now), false); // opened after it landed
  assert.equal(isPatchUpdateUnread(u, { 'ban-cap-nhat-dtcl-19-1': '2026-12-07T20:00:00Z' }, now), true); // opened before 8/12
  assert.equal(isPatchUpdateUnread(u, {}, Date.parse('2026-12-22T01:10:18Z')), false); // over 14 days
  assert.equal(isPatchUpdateUnread(null, {}, now), false);

  assert.deepEqual(parseReadTimes('{"ban-cap-nhat-dtcl-19-1":"2026-12-08T05:00:00Z","../x":"2026","bad":"nope"}'), { 'ban-cap-nhat-dtcl-19-1': '2026-12-08T05:00:00Z' });
  assert.deepEqual(parseReadTimes('not json'), {});
  assert.deepEqual(parseReadTimes('[1]'), {});
});

test('a mid-patch as its own article: slug, title, meta, body and social post', async () => {
  const { buildMidpatchArticle, midpatchSocialPost, midpatchArticleSlug } = await import('../src/lib/articles/midpatch-article');
  const parent = { slug: 'ban-cap-nhat-dtcl-19-1', title: 'Bản cập nhật ĐTCL 19.1', cover: '/c.webp', patch: '19.1' };
  assert.equal(midpatchArticleSlug('ban-cap-nhat-dtcl-19-1', 'DECEMBER 8TH'), 'ban-cap-nhat-dtcl-19-1-ngay-8-12');
  assert.equal(midpatchArticleSlug('x', 'BUG FIXES'), null);
  const a = buildMidpatchArticle({ parent, heading: 'DECEMBER 8TH', seenAt: '2026-12-08T01:10:17Z', riotTitle: 'Patch 19.1', riotUrl: 'https://r/19-1', body: SECTION_8_12, kinds: ['buff', 'nerf', 'adjust'] })!;
  assert.equal(a.meta.title, 'ĐTCL 19.1 cập nhật 8/12: Pentakill tăng sức mạnh; Smeech bị giảm');
  assert.equal(a.meta.publishedAt, '2026-12-08');
  assert.equal(a.meta.category, 'patch');
  assert.deepEqual(a.meta.midpatch, { of: 'ban-cap-nhat-dtcl-19-1', heading: 'DECEMBER 8TH', balance: true, kinds: ['buff', 'nerf', 'adjust'] });
  // Stored body stays plain Markdown (the translation step translates it); badges come from meta at render
  assert.doesNotMatch(a.body, /\{\{/);
  const html = renderArticleMarkdown(withMidpatchKinds(a.body, a.meta.midpatch, 'en')).html;
  assert.match(html, /cs-nerf.*Nerfs.*Smeech/);
  assert.match(html, /change-kind ck-buff/);
  assert.match(a.body, /chỉnh cân bằng\.\n\n## Cân bằng\n/); // glued heading fixed, promoted to a section
  // h2 sections so the article's table of contents (h2 only, shown from 3) lists them
  assert.deepEqual(renderArticleMarkdown(a.body).headings.filter((h) => h.level === 2).map((h) => h.text), ['Cân bằng', 'Sửa lỗi', 'Toàn bộ bản 19.1']);
  assert.match(a.body, /\[Bản cập nhật ĐTCL 19\.1\]\(\/news\/ban-cap-nhat-dtcl-19-1\)/);
  const post = midpatchSocialPost(a.meta, SECTION_8_12, ['buff', 'nerf', 'adjust'], 'https://metatft.cc');
  assert.match(post, /▲ Tăng: Pentakill\n▼ Giảm: Smeech\n◆ Điều chỉnh: Aphelios\n\nXem chi tiết: https:\/\/metatft\.cc\/news\/ban-cap-nhat-dtcl-19-1-ngay-8-12$/);
  // Bug fixes only; unclassified rows fall back to a count
  const fix = buildMidpatchArticle({ parent, heading: 'DECEMBER 7TH', seenAt: '2026-12-07T17:00:00Z', riotTitle: 'P', riotUrl: 'u', body: '### Sửa lỗi\n- a\n- b' })!;
  assert.equal(fix.meta.title, 'ĐTCL 19.1 cập nhật 7/12: sửa 2 lỗi');
  assert.equal(fix.meta.midpatch?.balance, false);
  assert.equal(buildMidpatchArticle({ parent, heading: 'DECEMBER 8TH', seenAt: '2026', riotTitle: 'P', riotUrl: 'u', body: SECTION_8_12 })!.meta.title, 'ĐTCL 19.1 cập nhật 8/12: 3 thay đổi cân bằng');
  // The update notice reads it as a mid-patch whose parent card says "Cập nhật 8/12"
  const u = patchUpdateOf(a.meta, []);
  assert.equal(u.kind, 'midpatch');
  assert.equal(u.parent, 'ban-cap-nhat-dtcl-19-1');
  assert.equal(u.hasBalance, true);
});

test('the update notice shows what changed: names per kind, rows and fixes', () => {
  assert.deepEqual(summarizeAddendum({ body: SECTION_8_12, kinds: ['buff', 'nerf', 'adjust'] }), { buff: ['Pentakill'], nerf: ['Smeech'], adjust: ['Aphelios'], rows: 3, fixes: 2 });
  // Not classified yet: counts only
  assert.deepEqual(summarizeAddendum({ body: SECTION_8_12 }), { buff: [], nerf: [], adjust: [], rows: 3, fixes: 2 });
  assert.deepEqual(summarizeAddendum({ body: '### Sửa lỗi\n- a\n- b\n- c' }), { buff: [], nerf: [], adjust: [], rows: 0, fixes: 3 });
});

test('cron publishes each written mid-patch as its own article once, refreshes on change', async () => {
  const { publishAddendumArticle, formatArticleTelegram } = await import('../src/lib/articles/midpatch-addendum-step');
  const saved: Array<{ key: string; slug: string; kinds?: unknown }> = [];
  const db = {
    execute: async (_sql: string, args: unknown[]) => {
      saved.push({ key: String(args[0]), slug: String(args[1]), kinds: JSON.parse(String(args[2])).midpatch?.kinds });
    },
    queryFirst: async () => null,
    queryAll: async () => [],
  } as unknown as import('../src/lib/db/adapter').DbAdapter;
  const item = {
    riotKey: 'teamfight-tactics-patch-19-1', heading: 'DECEMBER 8TH', digest: 'd', seenAt: '2026-12-08T01:10:17Z',
    riotTitle: 'Patch 19.1', riotUrl: 'https://r', entries: [], notify: false, viAttempts: 0, tr: {}, trAttempts: {},
    vi: { title: 'Cập nhật giữa phiên bản 19.1 (8/12)', body: SECTION_8_12 },
  } as import('../src/lib/articles/midpatch-addendum-store').AddendumItem;
  // Not classified yet: waits
  assert.equal(await publishAddendumArticle(db, 'ban-cap-nhat-dtcl-19-1', item), null);
  assert.equal(saved.length, 0);
  item.kinds = ['buff', 'nerf', 'adjust'];
  const first = await publishAddendumArticle(db, 'ban-cap-nhat-dtcl-19-1', item);
  assert.equal(first?.meta.slug, 'ban-cap-nhat-dtcl-19-1-ngay-8-12');
  assert.deepEqual(saved[0], { key: 'teamfight-tactics-patch-19-1#DECEMBER 8TH', slug: 'ban-cap-nhat-dtcl-19-1-ngay-8-12', kinds: ['buff', 'nerf', 'adjust'] });
  // Same content: nothing written again
  assert.equal(await publishAddendumArticle(db, 'ban-cap-nhat-dtcl-19-1', item), null);
  assert.equal(saved.length, 1);
  // Kinds corrected later: republished (not "first", so no second Telegram draft)
  item.kinds = ['buff', 'nerf', 'nerf'];
  assert.equal(await publishAddendumArticle(db, 'ban-cap-nhat-dtcl-19-1', item), null);
  assert.equal(saved.length, 2);
  const tg = formatArticleTelegram(first!.meta, SECTION_8_12, ['buff', 'nerf', 'adjust'], 'https://metatft.cc');
  assert.match(tg, /^<b>Đã đăng bài: ĐTCL 19\.1 cập nhật 8\/12/);
  assert.match(tg, /https:\/\/metatft\.cc\/news\/ban-cap-nhat-dtcl-19-1-ngay-8-12/);
  assert.match(tg, /<pre>📢 /);
});

test('the parent of a mid-patch is the patch notes, never a guide citing the same Riot notes', async () => {
  const { bundledPatchArticleFor } = await import('../src/lib/articles/midpatch-addendum-step');
  const src = [{ title: 'Riot 19.1', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-19-1/' }];
  const list = [
    { slug: 'cach-len-do-dtcl-mua-19', category: 'guide', publishedAt: '2026-12-08', sources: src },
    { slug: 'ban-cap-nhat-dtcl-19-1-ngay-8-12', category: 'patch', publishedAt: '2026-12-08', sources: src, midpatch: { of: 'x', heading: 'h', balance: true } },
    { slug: 'ban-cap-nhat-dtcl-19-1', category: 'patch', publishedAt: '2026-12-02', sources: src },
  ] as unknown as import('../src/content/articles/article-types').ArticleMeta[];
  assert.equal(bundledPatchArticleFor('teamfight-tactics-patch-19-1', list)?.slug, 'ban-cap-nhat-dtcl-19-1');
  // And the real bundled list resolves to the 19.1 notes
  assert.equal(bundledPatchArticleFor('teamfight-tactics-patch-19-1')?.slug, 'ban-cap-nhat-dtcl-19-1');
});

test('mid-patch cover art: two buffed + one nerfed champion, else champions the fixes name', async () => {
  const { midpatchCoverArt } = await import('../src/lib/articles/midpatch-cover-art');
  const { coverArtUrls } = await import('../src/components/articles/cover-art');
  const { getChampionArt } = await import('../src/data/gameData');
  const { champById } = await import('../src/data/gameData');
  const api = (name: string) => [...champById.values()].find((c) => c.name === name || c.nameEn === name)!.apiName;
  const body = '| Tướng/Hạng mục | Thay đổi |\n| --- | --- |\n| Pentakill | 15% ⇒ 20% |\n| Garen | 50% ⇒ 40% |\n| Yone | 200 ⇒ 235 |\n| Lee Sin | 1200 ⇒ 1300 |\n| Vayne | 50% ⇒ 40% |';
  // Traits skipped; 2 buffs (Yone, Lee Sin) then 1 nerf (Garen)
  assert.deepEqual(midpatchCoverArt(body, ['buff', 'nerf', 'buff', 'buff', 'nerf']), [api('Yone'), api('Lee Sin'), api('Garen')]);
  // Only one buff: filled with nerfs
  assert.deepEqual(midpatchCoverArt(body, ['adjust', 'nerf', 'buff', 'nerf', 'nerf']), [api('Yone'), api('Garen'), api('Lee Sin')]);
  assert.deepEqual(midpatchCoverArt('### Sửa lỗi\n- Lee Sin mở khóa đúng.\n- Smeech mô tả đúng.', undefined), [api('Lee Sin'), api('Smeech')]);
  assert.deepEqual(midpatchCoverArt('### Sửa lỗi\n- Giật lag hệ thống.', undefined), []);
  // Panels only with 2+ champions
  const two = [api('Yone'), api('Garen')];
  assert.deepEqual(coverArtUrls({ midpatch: { of: 'p', heading: 'h', balance: true, art: two } }), two.map((a) => getChampionArt(a, 'hero')));
  assert.equal(coverArtUrls({ midpatch: { of: 'p', heading: 'h', balance: true, art: ['A'] } }), undefined);
  assert.equal(coverArtUrls({}), undefined);
});

test('news model: Gemini, then VietAPI; transient only when every provider was out of quota', async () => {
  const { callArticleLlm, isTransientLlmError } = await import('../src/lib/articles/article-llm');
  const realFetch = globalThis.fetch;
  const calls: string[] = [];
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  let vietStatus = 200;
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    calls.push(u.includes('vietapi') ? `viet:${JSON.parse(String(init?.body)).model}` : u.includes('googleapis') ? 'gemini' : 'other');
    if (u.includes('googleapis')) return reply(429, { error: { message: 'quota' } });
    if (u.includes('vietapi')) return vietStatus === 200 ? reply(200, { choices: [{ message: { content: '{"ok":1}' }, finish_reason: 'stop' }] }) : reply(vietStatus, { error: { message: 'bad' } });
    return reply(500, {});
  }) as typeof fetch;
  try {
    const cfg = { geminiKey: 'g', vietapi: { key: 'v' } };
    assert.equal(await callArticleLlm(cfg, 's', 'u'), '{"ok":1}');
    assert.deepEqual(calls, ['gemini', 'gemini', 'gemini', 'viet:deepseek-v4-flash']);
    // Gemini out of quota + VietAPI real error: a failure (else the paid fallback is retried forever)
    vietStatus = 400;
    const err1 = await callArticleLlm(cfg, 's', 'u').catch((e: Error) => e.message);
    assert.equal(isTransientLlmError(err1), false);
    // Everyone out of quota: transient, the next tick retries
    vietStatus = 429;
    const err2 = await callArticleLlm(cfg, 's', 'u').catch((e: Error) => e.message);
    assert.equal(isTransientLlmError(err2), true);
    assert.equal(isTransientLlmError('model returned invalid JSON'), false);
  } finally {
    globalThis.fetch = realFetch;
  }
});
