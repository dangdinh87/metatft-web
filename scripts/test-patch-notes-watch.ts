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
  assert.deepEqual(WATCHED_LOCALES[0], { lang: 'en', path: 'en-us', api: 'en_US' });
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
  // Rewritten from the new text, but the current one stays up until then (P3-11)
  assert.deepEqual(row.items[0].vi, { title: 't', body: 'b' });
  assert.equal((row.items[0] as { stale?: boolean }).stale, true);
  assert.equal(row.items[0].entries.length, 2);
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

test('patch update: new patch or newest mid-patch, flagged until the reader opens the notes (max 3 days)', () => {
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

  const now = Date.parse('2026-12-10T09:00:00Z'); // 2 days later: still news
  assert.equal(isPatchUpdateUnread(u, {}, now), true);
  assert.equal(isPatchUpdateUnread(u, { 'ban-cap-nhat-dtcl-19-1': '2026-12-08T05:00:00Z' }, now), false); // opened after it landed
  assert.equal(isPatchUpdateUnread(u, { 'ban-cap-nhat-dtcl-19-1': '2026-12-07T20:00:00Z' }, now), true); // opened before 8/12
  assert.equal(isPatchUpdateUnread(u, {}, Date.parse('2026-12-11T01:10:17Z')), true); // exactly 3 days
  assert.equal(isPatchUpdateUnread(u, {}, Date.parse('2026-12-11T01:10:18Z')), false); // over 3 days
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

// ---------------------------------------------------------------------------
// 10/12/2026 audit: official names per Riot section, bug-fix counts, edits that keep the text up,
// translation checks (dates, Vietnamese names), sources and links in the reader's language
// ---------------------------------------------------------------------------

/** Shaped like Riot's 8/12/2026 group: one dated entry whose HTML holds the sub-headings (curly quotes as Riot writes them). */
const DEC8_REAL = [
  {
    title: 'DECEMBER 8TH',
    body:
      '<p>The Tour goes on! A planned balance patch ahead of Convergence Fest.</p>' +
      '<h4>TRAITS</h4><p>Pentakill and Ionic Spark: Both traits have units that are doing well.</p>' +
      '<ul><li>Ionic Spark</li><li>5-Piece AD/AP: 22% → 25%</li></ul>' +
      '<h4>ITEMS</h4><ul><li>Prodigy Emblem: Mana Per 1% HP: 10 → 15</li></ul>' +
      '<h4>BUG FIXES</h4><ul><li>Radiant Titan’s Resolve now properly gives the 30% Max Health upon fully stacking</li>' +
      '<li>Bard meeps are no longer sellable midflight</li><li>Thresh now correctly captivates enemies with his passive ability</li></ul>',
  },
];
const dec8Entries = () => groupByDate(extractMidPatchEntries(page(DEC8_REAL))).get('DECEMBER 8TH')!;

/** A section that names everything Riot's 8/12 fixture names, with Riot's 3 fixes. */
const DEC8_GOOD = `Bản vá nhỏ này đẩy tộc Ionic Spark lên một chút và làm Ấn Phi Thường bớt mạnh trên tuyến đầu.

### Cân bằng

| Tướng/Hạng mục | Thay đổi |
| --- | --- |
| Ionic Spark | SMCK/SMPT mốc 5: 22% ⇒ 25% |
| Ấn Phi Thường | Năng lượng mỗi 1% Máu: 10 ⇒ 15 |

### Sửa lỗi
- Quyền Năng Khổng Lồ Ánh Sáng nay cộng đủ Máu tối đa khi tích đủ cộng dồn.
- Meep của Bard không còn bán được khi đang bay.
- Thresh khống chế kẻ địch đúng cách bằng nội tại.`;

test('Riot sub-headings inside one entry: kinds per section and the bug-fix count', async () => {
  const { midPatchSections, riotBugFixCount } = await import('../src/lib/articles/riot-patch-notes-watch');
  const e = dec8Entries();
  assert.deepEqual(midPatchSections(e).map((s) => [s.title, s.kind]), [['', 'other'], ['TRAITS', 'trait'], ['ITEMS', 'item'], ['BUG FIXES', 'bugfix']]);
  assert.equal(riotBugFixCount(e), 3);
  // Separate entries (the 2/12 shape): 1 fix; no headings at all: unknown
  assert.equal(riotBugFixCount(groupByDate(extractMidPatchEntries(page(DEC2))).get('DECEMBER 2ND')!), 1);
  assert.equal(riotBugFixCount([{ heading: '', text: 'Hotfix for crashes' }]), null);
  assert.equal(riotBugFixCount([{ heading: 'BALANCE CHANGES', text: '- Ahri 1 → 2' }]), 0);
});

test('names: curly quotes folded, a trait never becomes the same-named item (8/12 "Nỏ Sét", invented radiant name)', async () => {
  const { sourceEntityNames, addendumNameProblems } = await import('../src/lib/articles/midpatch-addendum-step');
  const { entityNameRows, normalizeName } = await import('../src/lib/articles/article-translator');
  assert.equal(normalizeName('Radiant Titan’s Resolve'), "Radiant Titan's Resolve");
  const rows = await entityNameRows('en');
  const names = sourceEntityNames(dec8Entries(), rows);
  const by = (en: string) => names.find((n) => n.en === en);
  // Under TRAITS: the trait only, the item ruled out
  assert.deepEqual(by('Ionic Spark')?.rows.map((r) => [r.vi, r.kind]), [['Ionic Spark', 'trait']]);
  assert.deepEqual(by('Ionic Spark')?.ruledOut.map((r) => r.vi), ['Nỏ Sét']);
  // Riot's ’ now meets the data's ': the radiant item resolves, the shorter name inside it is not read twice
  assert.deepEqual(by("Radiant Titan's Resolve")?.rows.map((r) => r.vi), ['Quyền Năng Khổng Lồ Ánh Sáng']);
  assert.equal(by("Titan's Resolve"), undefined);
  assert.equal(by("Radiant Titan's Resolve")?.required, true);
  assert.equal(by('Pentakill')?.required, false); // only in Riot's explanation
  // Under ITEMS the same English name is the item
  const items = sourceEntityNames([{ heading: 'ITEMS', text: '- Ionic Spark: Health 250 → 350' }], rows);
  assert.deepEqual(items[0].rows.map((r) => r.vi), ['Nỏ Sét']);
  // In BUG FIXES Riot's section cannot tell: both are offered
  const fixes = sourceEntityNames([{ heading: 'BUG FIXES', text: '- Ionic Spark Rewards Tracker now updates' }], rows);
  assert.deepEqual(fixes[0].rows.map((r) => r.vi).sort(), ['Ionic Spark', 'Nỏ Sét']);

  assert.deepEqual(addendumNameProblems(DEC8_GOOD, names), []);
  const bad = DEC8_GOOD.replace('| Ionic Spark |', '| Nỏ Sét |').replace('Bản vá nhỏ này đẩy tộc Ionic Spark', 'Bản vá nhỏ này đẩy').replace('Quyền Năng Khổng Lồ Ánh Sáng', 'Quyền Nay Thái Dương Ánh Sáng');
  const problems = addendumNameProblems(bad, names).join('\n');
  assert.match(problems, /"Nỏ Sét" là trang bị, còn "Ionic Spark" của Riot ở đây là tộc\/hệ Ionic Spark/);
  assert.match(problems, /thiếu tên chính thức: Radiant Titan's Resolve → Quyền Năng Khổng Lồ Ánh Sáng/);
});

/** VietAPI-only model config with a scripted reply per call (no Gemini, no network). */
function fakeLlm(replies: Array<(system: string, user: string) => unknown>) {
  const realFetch = globalThis.fetch;
  const calls: Array<{ system: string; user: string }> = [];
  globalThis.fetch = (async (_url: string | URL, init?: RequestInit) => {
    const req = JSON.parse(String(init?.body));
    const system = String(req.messages?.[0]?.content ?? '');
    const user = String(req.messages?.[1]?.content ?? '');
    calls.push({ system, user });
    const answer = replies[Math.min(calls.length - 1, replies.length - 1)](system, user);
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) }, finish_reason: 'stop' }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return { llm: { vietapi: { key: 'test' } }, calls, restore: () => (globalThis.fetch = realFetch) };
}

test('the writer lists every bug fix Riot lists; a wrong count gets one retry with the reason', async () => {
  const { writeAddendumVi } = await import('../src/lib/articles/midpatch-addendum-step');
  const item = {
    riotKey: 'teamfight-tactics-patch-19-1', heading: 'DECEMBER 8TH', digest: 'd', seenAt: '2026-12-08T01:10:17Z',
    riotTitle: 'Patch 19.1', riotUrl: 'https://r', entries: dec8Entries(), notify: false, viAttempts: 0, tr: {}, trAttempts: {},
  } as import('../src/lib/articles/midpatch-addendum-store').AddendumItem;
  const twoFixes = DEC8_GOOD.replace(/\n- Thresh[^\n]*/, '');
  const fake = fakeLlm([() => ({ body: twoFixes }), () => ({ body: DEC8_GOOD })]);
  try {
    const vi = await writeAddendumVi(fake.llm, item);
    assert.equal(vi.body, DEC8_GOOD);
    assert.equal(fake.calls.length, 2);
    assert.match(fake.calls[0].user, /Số lỗi Riot sửa: 3/);
    assert.match(fake.calls[0].user, /Ionic Spark → Ionic Spark \(tộc\/hệ\); ở đây không phải trang bị Nỏ Sét/);
    assert.match(fake.calls[0].user, /Radiant Titan's Resolve → Quyền Năng Khổng Lồ Ánh Sáng \(trang bị\)/);
    assert.match(fake.calls[1].user, /Bản trước bị từ chối: bug fixes: Riot lists 3, the section has 2 bullet lines/);
  } finally {
    fake.restore();
  }
  // Wrong twice: the run fails with the reason (the item spends one attempt)
  const fake2 = fakeLlm([() => ({ body: DEC8_GOOD.replace('| Ionic Spark |', '| Nỏ Sét |').replace('tộc Ionic Spark', 'tộc') })]);
  try {
    await assert.rejects(writeAddendumVi(fake2.llm, item), /official names: "Nỏ Sét" là trang bị/);
    assert.equal(fake2.calls.length, 2);
  } finally {
    fake2.restore();
  }
});

/** In-memory D1 stand-in for the step: api_snapshots rows, auto_articles saves, an existing child article. */
function memoryDb(existingChild: boolean) {
  const snapshots = new Map<string, string>();
  const saved: string[] = [];
  const db = {
    queryFirst: async (sql: string, args: unknown[] = []) => {
      if (sql.includes('api_snapshots')) {
        const body = snapshots.get(String(args[0]));
        return body ? { body_json: body, updated_at: 0 } : null;
      }
      if (sql.includes('FROM auto_articles WHERE slug')) return existingChild ? { meta_json: JSON.stringify({ slug: String(args[0]) }), body_md: 'b' } : null;
      return null;
    },
    queryAll: async () => [],
    execute: async (sql: string, args: unknown[] = []) => {
      if (sql.includes('api_snapshots')) snapshots.set(String(args[0]), String(args[1]));
      if (sql.includes('auto_articles')) saved.push(String(args[1]));
      return { changes: 1 };
    },
  } as unknown as import('../src/lib/db/adapter').DbAdapter;
  return { db, snapshots, saved };
}

test('writer bump / Riot edit: the old section stays up until rewritten, no second "Đã đăng bài"', async () => {
  const { runMidPatchAddendumStep, WRITER_VERSION } = await import('../src/lib/articles/midpatch-addendum-step');
  const { digest } = await import('../src/lib/articles/riot-patch-notes-watch');
  const entries = dec8Entries();
  const old = {
    riotKey: 'teamfight-tactics-patch-19-1', heading: 'DECEMBER 8TH', digest: digest(entries), seenAt: '2026-12-08T01:10:17Z',
    riotTitle: 'Patch 19.1', riotUrl: 'https://r', entries, notify: false, viAttempts: 0, tr: { ko: { title: '옛', body: '옛 본문' } }, trAttempts: {},
    vi: { title: 'Cập nhật giữa phiên bản 19.1 (8/12)', body: '| Tướng/Hạng mục | Thay đổi |\n| --- | --- |\n| Nỏ Sét | 22% ⇒ 25% |' },
    kinds: ['buff'], articleSig: 'old-sig',
  };
  const { db, snapshots, saved } = memoryDb(true);
  snapshots.set('midpatch-addenda:ban-cap-nhat-dtcl-19-1', JSON.stringify({ items: [old] }));
  const article = { key: 'teamfight-tactics-patch-19-1', title: 'Patch 19.1', url: 'https://r', path: '/en-us/x/' };
  const observed = [{ locale: 'en-us', articles: [article], midpatch: new Map([[article.key, new Map([['DECEMBER 8TH', entries]])]]) }];
  const sent: string[] = [];
  const fake = fakeLlm([(system) => (system.includes('buff') ? { kinds: ['buff', 'nerf'] } : { body: DEC8_GOOD })]);
  try {
    // No model budget this run: synced and marked, the current text still served
    await runMidPatchAddendumStep(db, { observed, events: [] }, { llm: fake.llm, notify: async (h) => sent.push(h), siteOrigin: 'https://metatft.cc', now: Date.parse('2026-12-10T00:00:00Z'), maxViWrites: 0, maxTranslations: 0 });
    let item = JSON.parse(snapshots.get('midpatch-addenda:ban-cap-nhat-dtcl-19-1')!).items[0];
    assert.equal(item.digest, `${digest(entries)}~w${WRITER_VERSION}`);
    assert.equal(item.stale, true);
    assert.equal(item.vi.body, old.vi.body);
    assert.deepEqual(item.tr.ko, old.tr.ko);
    assert.equal(fake.calls.length, 0);
    // Next run: rewritten, reclassified, republished as an update (the slug exists), old translation kept as stale
    await runMidPatchAddendumStep(db, { observed, events: [] }, { llm: fake.llm, notify: async (h) => sent.push(h), siteOrigin: 'https://metatft.cc', now: Date.parse('2026-12-10T01:00:00Z'), maxTranslations: 0 });
    item = JSON.parse(snapshots.get('midpatch-addenda:ban-cap-nhat-dtcl-19-1')!).items[0];
    assert.equal(item.vi.body, DEC8_GOOD);
    assert.equal(item.stale, undefined);
    assert.deepEqual(item.kinds, ['buff', 'nerf']);
    assert.deepEqual(item.staleTr, ['ko']);
    assert.deepEqual(item.tr.ko, old.tr.ko);
    assert.deepEqual(saved, ['ban-cap-nhat-dtcl-19-1-ngay-8-12']);
    assert.ok(!sent.some((h) => h.includes('Đã đăng bài')));
  } finally {
    fake.restore();
  }
});

test('a writer bump leaves sections older than 14 days as written', () => {
  const article = { key: 'teamfight-tactics-patch-18-7', title: 'Patch 18.7', url: 'u', path: 'p' };
  const g = groupByDate(extractMidPatchEntries(page(DEC2)));
  const entries = g.get('DECEMBER 2ND')!;
  const row = { items: [] as import('../src/lib/articles/midpatch-addendum-store').AddendumItem[] };
  mergeObservedGroups(row, article, g, new Set(), '2026-11-02T00:00:00Z');
  row.items[0].vi = { title: 't', body: 'b' };
  row.items[0].digest = row.items[0].digest.split('~')[0]; // written by the previous writer
  assert.equal(mergeObservedGroups(row, article, g, new Set(), '2026-12-10T00:00:00Z'), true);
  assert.match(row.items[0].digest, /~w\d+$/);
  assert.equal((row.items[0] as { stale?: boolean }).stale, undefined);
  assert.equal(row.items[0].entries, entries);
  assert.equal(mergeObservedGroups(row, article, g, new Set(), '2026-12-10T00:00:00Z'), false);
});

test('translation check: every Vietnamese day/month date comes out as the same day and month (ko/ja said November)', async () => {
  const { missingDates, viDates, translationProblems } = await import('../src/lib/articles/article-translator');
  const src = '## Convergence Fest 11–13/12\n\nSự kiện diễn ra **11–13/12/2026**, sau ngày 2/12. Sát thương chakram: 8/12 ⇒ 9/14.';
  assert.deepEqual(viDates(src).map((d) => `${d.day}/${d.month}`), ['2/12', '11/12', '13/12']); // the stat pair is not a date
  assert.deepEqual(missingDates(src, '## Convergence Fest 11월 11일~13일\n\n**2026년 11월 11일~13일**, 12월 2일 이후. 8/12 ⇒ 9/14', 'ko'), ['11/12', '13/12']);
  assert.deepEqual(missingDates(src, '## Convergence Fest 12월 11일~13일\n\n**2026년 12월 11일~13일**, 12월 2일 이후. 8/12 ⇒ 9/14', 'ko'), []);
  assert.deepEqual(missingDates(src, '## Convergence Fest 12月11日～13日\n\n**2026年12月11日～13日**、12月2日以降。', 'ja'), []);
  assert.deepEqual(missingDates(src, '## Convergence Fest December 11–13\n\nIt runs **December 11–13, 2026**, after Dec 2.', 'en'), []);
  assert.deepEqual(missingDates(src, '## Convergence Fest 11 a 13/12\n\nO evento vai de **11 a 13/12/2026**, depois de 2 de dezembro.', 'pt-br'), []);
  assert.deepEqual(missingDates(src, '## Convergence Fest 11–13 ธ.ค.\n\nจัดขึ้น **11–13 ธันวาคม 2026** หลังวันที่ 2 ธันวาคม', 'th'), []);
  assert.deepEqual(missingDates('Ra mắt ngày 2/12, PBE từ ngày 28/7.', '於 12/2 正式發布，PBE 於 7/28 上線。', 'zh-tw'), []);
  assert.match(translationProblems(src, '## Convergence Fest November 11–13\n\nIt runs **November 11–13, 2026**, after Dec 2. Chakram: 8/12 ⇒ 9/14.', 'en').join(), /dates missing or changed: 11\/12, 13\/12/);
});

test('translation: Vietnamese names left in are swapped for the official ones; set names inside an augment are not demanded', async () => {
  const { officialNameSwaps, swapVietnameseNames, translationProblems, entityNames } = await import('../src/lib/articles/article-translator');
  const th = await officialNameSwaps('th');
  // The indexed /th meta description of 8/12/2026
  assert.equal(swapVietnameseNames('บัฟ Nỏ Sét, Pentakill, Illaoi', th), 'บัฟ Ionic Spark, Pentakill, Illaoi');
  const ko = await officialNameSwaps('ko');
  assert.equal(swapVietnameseNames('[ĐTCL 레벨 업 경험치](/news/kinh-nghiem-len-cap-dtcl)', ko), '[롤토체스 레벨 업 경험치](/news/kinh-nghiem-len-cap-dtcl)');
  assert.equal(swapVietnameseNames('Nỏ Sét Ánh Sáng과 Nỏ Sét', ko), '찬란한 이온 충격기과 이온 충격기');
  // Names that read the same in English are left alone (they may be right)
  assert.equal(swapVietnameseNames('Ionic Spark 시너지', ko), 'Ionic Spark 시너지');
  const zh = await officialNameSwaps('zh-tw');
  assert.equal(swapVietnameseNames('鬥士、Tốc Kích或Trickshot', zh), '鬥士、Swiftstriker或Trickshot');
  // pt-br 8/12/2026 failed 3 times: "Heartsteel Nhạc Hội Muôn Màu" is an augment, not the set
  const src = 'Riot giảm yêu cầu của Heartsteel Nhạc Hội Muôn Màu.';
  const out = 'A Riot reduziu os requisitos de Heartsteel Prismatic Tour.';
  const viNames = (await entityNames('pt-br')).map(([vi]) => vi);
  assert.doesNotMatch(translationProblems(src, out, 'pt-br', viNames).join(), /official names missing/);
  assert.match(translationProblems('Mùa 19 Nhạc Hội Muôn Màu ra mắt.', 'O Set 19 chega.', 'pt-br', viNames).join(), /Turnê Prismática/);
  // Korean/Japanese/Chinese/Thai: one Vietnamese word is a leftover ("Illbeats và True Damage")
  const thSrc = '## Illbeats và True Damage: bảng điều khiển mới\n\nHai ban nhạc có giao diện riêng trong trận.';
  const thOut = '## Illbeats และ True Damage: แผงควบคุมใหม่\n\nสองวงดนตรีมีหน้าจอเฉพาะของตัวเองในเกม';
  assert.doesNotMatch(translationProblems(thSrc, thOut, 'th').join(), /Vietnamese left/);
  assert.match(translationProblems(thSrc, thOut.replace('และ', 'và'), 'th').join(), /Vietnamese left untranslated.*và/);
});

test('translation: a Vietnamese name of two entities is never swapped blind; the retry lists both names', async () => {
  const { officialNameSwaps, swapVietnameseNames, ambiguousNamesLeft } = await import('../src/lib/articles/article-translator');
  const en = await officialNameSwaps('en');
  // Set 19: "Vũ Khúc Tử Thần" is Yorick's ability and the artifact Death's Defiance; the swap wrote the first one
  const line = 'Build Vũ Khúc Tử Thần on Fiddlesticks';
  assert.equal(swapVietnameseNames(line, en), line);
  assert.deepEqual(ambiguousNamesLeft(line, en), ["Vũ Khúc Tử Thần → Danse Macabre (ability) or Death's Defiance (item)"]);
  // Item Deathblade and augment Deadlier Blades; the radiant item has one name and is still swapped whole
  const ko = await officialNameSwaps('ko');
  assert.equal(swapVietnameseNames('Kiếm Tử Thần을 사용', ko), 'Kiếm Tử Thần을 사용');
  assert.match(ambiguousNamesLeft('Kiếm Tử Thần을 사용', ko).join(), /^Kiếm Tử Thần → .+ \(item\) or .+ \(augment\)$/);
  assert.equal(swapVietnameseNames('Kiếm Tử Thần Ánh Sáng', en), 'Radiant Deathblade');
  assert.deepEqual(ambiguousNamesLeft('Radiant Deathblade', en), []);
  // Two augments ("Nhân Bản": Replication, Cloning); a short name no line check would catch in English
  assert.match(ambiguousNamesLeft('Take Nhân Bản early', en).join(), /Replication \(augment\) or Cloning \(augment\)/);
  // Link targets are not text
  assert.deepEqual(ambiguousNamesLeft('[Deathblade](/search?q=Kiếm Tử Thần)', en), []);
});

test('translation: such a name left in costs a retry; glossary and feedback list every official name', async () => {
  const { translateArticle } = await import('../src/lib/articles/article-translator');
  const source = {
    title: 'Nhân Bản ở bản 19.1',
    description: 'Khi nào nên chọn Nhân Bản trong bản 19.1.',
    coverLabel: 'Nâng Cấp',
    body: 'Nhân Bản hợp với đội hình cần thêm một tướng 3 sao.',
  };
  const good = {
    title: 'Replication in patch 19.1',
    description: 'When to pick Replication in patch 19.1.',
    coverLabel: 'Augment',
    body: 'Replication suits comps that need one more 3-star champion.',
  };
  const fake = fakeLlm([() => ({ ...good, body: good.body.replace('Replication', 'Nhân Bản') }), () => good]);
  try {
    const out = await translateArticle(fake.llm, 'en', source);
    assert.equal(out.body, good.body);
    assert.equal(fake.calls.length, 2);
    assert.match(fake.calls[0].user, /Nhân Bản → Replication \(augment\) or Cloning \(augment\), whichever the sentence means/);
    assert.match(fake.calls[1].user, /Vietnamese names left in, write the official name the sentence means: Nhân Bản → Replication \(augment\) or Cloning \(augment\)/);
  } finally {
    fake.restore();
  }
});

test('official sources in the reader language: Riot locale link, English title, Vietnamese-only pages kept', async () => {
  const { localizeArticleSources, localizeArticleHref } = await import('../src/lib/articles/article-sources-locale');
  const { ARTICLES } = await import('../src/content/articles/articles-index');
  const patch = { title: 'Đấu Trường Chân Lý - Bản Cập Nhật 19.1 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-19-1/' };
  assert.deepEqual(localizeArticleSources([patch], 'ko'), [
    { title: 'Teamfight Tactics patch 19.1 notes (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/ko-kr/news/game-updates/teamfight-tactics-patch-19-1/' },
  ]);
  assert.deepEqual(localizeArticleSources([patch], 'vi'), [patch]);
  const overview = { title: 'Tổng Quan ĐTCL Mùa 19: Nhạc Hội Muôn Màu (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/media/tft-set-19-prismatic-tour-overview/' };
  assert.deepEqual(localizeArticleSources([overview], 'es'), [
    { title: 'TFT Set 19 Prismatic Tour Overview (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/es-mx/news/media/tft-set-19-prismatic-tour-overview/' },
  ]);
  // Riot has this slug only in Vietnamese (en-us 404): the link stays, the label says so
  const viOnly = { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 14.8 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/dau-truong-chan-ly-thong-tin-ban-cap-nhat-14-8/' };
  assert.deepEqual(localizeArticleSources([viOnly], 'en'), [{ title: 'Teamfight Tactics patch 14.8 notes (Riot Games, Vietnamese)', url: viOnly.url }]);
  const support = { title: 'Public Beta Environment FAQ (Riot Games Support)', url: 'https://support.riotgames.com/en-us/league-of-legends/support-tools/public-beta-environment-faq' };
  assert.deepEqual(localizeArticleSources([support], 'th'), [support]);
  // Every bundled article, every language: no Vietnamese title, no /vi-vn/ link unless the page is Vietnamese-only
  for (const lang of ['en', 'ko', 'ja', 'zh-tw', 'th', 'id', 'pt-br', 'es'] as const) {
    for (const a of ARTICLES) {
      for (const s of localizeArticleSources(a.sources, lang)) {
        assert.doesNotMatch(s.title, /[đơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i, `${lang} ${a.slug}: ${s.title}`);
        if (s.url.includes('/vi-vn/')) assert.match(s.title, /Vietnamese/, `${lang} ${a.slug}: ${s.url}`);
      }
    }
  }
  // Internal links of a translated body keep the reader's language (P3-9)
  assert.equal(localizeArticleHref('/news/kinh-nghiem-len-cap-dtcl', 'en'), '/en/news/kinh-nghiem-len-cap-dtcl');
  assert.equal(localizeArticleHref('/news/kinh-nghiem-len-cap-dtcl#bang-xp', 'ko'), '/ko/news/kinh-nghiem-len-cap-dtcl#bang-xp');
  assert.equal(localizeArticleHref('/news/kinh-nghiem-len-cap-dtcl', 'vi'), '/news/kinh-nghiem-len-cap-dtcl');
  assert.equal(localizeArticleHref('/khong-co-trang-nay/abc/def', 'en'), '/khong-co-trang-nay/abc/def');
  const html = renderArticleMarkdown('Xem [bảng XP](/news/kinh-nghiem-len-cap-dtcl).', { localizeHref: (h) => localizeArticleHref(h, 'en') }).html;
  assert.match(html, /href="\/en\/news\/kinh-nghiem-len-cap-dtcl"/);
});

test('auto translations: untried languages of every article first, newest first; retries after; late retries once a day', async () => {
  const { planTranslationJobs } = await import('../src/lib/articles/auto-article-translation-step');
  const { sourceHash } = await import('../src/lib/articles/article-translator');
  const src = (t: string) => ({ title: t, description: 'd', coverLabel: 'c', body: 'b' });
  const articles = [{ slug: 'new-8-12', source: src('8/12') }, { slug: 'old-2-12', source: src('2/12') }];
  const h = sourceHash(articles[0].source);
  const now = Date.parse('2026-12-10T00:00:00Z');
  const states = new Map([
    ['new-8-12|en', { status: 'ok', attempts: 1, hash: h, updatedAt: now }],
    ['new-8-12|ko', { status: 'failed', attempts: 1, hash: h, updatedAt: now }],
    ['new-8-12|ja', { status: 'failed', attempts: 3, hash: h, updatedAt: now - 3_600_000 }], // given up an hour ago
    ['new-8-12|th', { status: 'failed', attempts: 3, hash: h, updatedAt: now - 25 * 3_600_000 }], // a day later: once more
    ['new-8-12|id', { status: 'failed', attempts: 6, hash: h, updatedAt: now - 48 * 3_600_000 }], // done trying
    ['new-8-12|es', { status: 'ok', attempts: 1, hash: 'older-text', updatedAt: now }], // source changed
  ]);
  const jobs = planTranslationJobs(articles, states, now).map((j) => `${j.slug}/${j.lang}`);
  assert.deepEqual(jobs.slice(0, 3), ['new-8-12/zh-tw', 'new-8-12/pt-br', 'new-8-12/es']);
  assert.deepEqual(jobs.slice(3, 11), ['en', 'ko', 'ja', 'zh-tw', 'th', 'id', 'pt-br', 'es'].map((l) => `old-2-12/${l}`));
  assert.deepEqual(jobs.slice(11), ['new-8-12/ko', 'new-8-12/th']);
  // A served translation of an older text whose retranslation failed ('stale') is retried like a failed one
  const stale = new Map([['new-8-12|en', { status: 'stale', attempts: 1, hash: h, updatedAt: now }]]);
  const en = planTranslationJobs([articles[0]], stale, now).find((j) => j.lang === 'en');
  assert.deepEqual(en && { tier: en.tier, spent: en.spent }, { tier: 1, spent: 1 });
  const staleDone = new Map([['new-8-12|en', { status: 'stale', attempts: 6, hash: h, updatedAt: now - 48 * 3_600_000 }]]);
  assert.equal(planTranslationJobs([articles[0]], staleDone, now).find((j) => j.lang === 'en'), undefined);
});
