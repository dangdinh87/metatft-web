// News surfaces: mid-patch sections on the patch notes (summary + link to their own article), news
// lists per language, home strip, slugs/dates of mid-patch articles, diff values with units, dates
// per locale, D1 failure flags of the /news server data, the shared auto-article list (audit P1-3).
// Run (Node 24 for node:sqlite; the define stubs Vite's import.meta.glob, which tx.ts calls at load):
//   npx esbuild scripts/test-news-surfaces.ts --bundle --platform=node --format=esm --target=es2022 --log-level=warning --define:import.meta.glob=Object --outfile=.cache/test-news-surfaces.mjs && /opt/homebrew/bin/node --test .cache/test-news-surfaces.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { ArticleMeta } from '../src/content/articles/article-types';
import type { DbAdapter } from '../src/lib/db/adapter';
import { renderArticleMarkdown } from '../src/lib/articles/article-markdown';
import {
  articlesInLang,
  isArticleInLang,
  latestAddendumSeenAt,
  mergeMidPatchAddenda,
  midpatchUpdatedOn,
  newestMidpatchOnly,
  type MidPatchAddendum,
} from '../src/lib/articles/midpatch-addendum-merge';
import { midpatchArticleSlug, midpatchDay, buildMidpatchArticle } from '../src/lib/articles/midpatch-article';
import { isPatchUpdateUnread, patchUpdateOf } from '../src/lib/articles/patch-update-notice';
import { loadMidPatchAddenda, addendaStoreKey } from '../src/lib/articles/midpatch-addendum-store';
import {
  listAutoArticlesResult,
  listLocalizedAutoArticlesResult,
  loadLocalizedAutoArticle,
  loadNewsSsrData,
} from '../src/lib/articles/article-server-data';
import { recordAutoTranslationFailure, saveAutoTranslation } from '../src/lib/articles/auto-article-store';
import { formatArticleDate } from '../src/components/articles/article-ui';
import { autoArticlesSnapshot, loadAutoArticles, subscribeAutoArticles } from '../src/components/articles/use-all-articles';

const SECTION_8_12 = `Bản này chỉnh cân bằng. ### Cân bằng

| Tướng/Hạng mục | Thay đổi |
| --- | --- |
| Pentakill | SMCK/SMPT: 15/30/35% ⇒ 15/35/40% |
| Smeech | Sát thương diện rộng: 315/475 SMCK ⇒ 225/350 SMCK |
| Aphelios | Năng lượng: 40/180 ⇒ 50/180 |

### Sửa lỗi
- Meep của Bard không còn bán được khi đang bay.
- Aphelios không còn bị mở khóa hộ.`;

const ADD_8_12: MidPatchAddendum = {
  title: 'Cập nhật giữa phiên bản 19.1 (8/12)',
  heading: 'DECEMBER 8TH',
  seenAt: '2026-12-08T01:10:17Z',
  body: SECTION_8_12,
  kinds: ['buff', 'nerf', 'adjust'],
};
const ADD_7_12: MidPatchAddendum = { title: 'Cập nhật giữa phiên bản 19.1 (7/12)', heading: 'DECEMBER 7TH', seenAt: '2026-12-07T17:10:21Z', body: '### Sửa lỗi\n- a\n- b' };

// ---------------------------------------------------------------------------
// 1. Patch notes: a section with its own article is a summary + link (SEO finding #3)
// ---------------------------------------------------------------------------

test('a section published as its own article: heading kept, summary + link, no full text', () => {
  const md = mergeMidPatchAddenda('Lead\n\n## Điểm chính\n\nx', [{ ...ADD_8_12, article: 'ban-cap-nhat-dtcl-19-1-ngay-8-12' }, ADD_7_12]);
  const { html, headings } = renderArticleMarkdown(md);
  // Old links (#cap-nhat-giua-phien-ban-19-1-8-12) still land on the update's block
  assert.ok(headings.some((h) => h.id === 'cap-nhat-giua-phien-ban-19-1-8-12' && h.level === 2));
  assert.match(html, /<a href="#cap-nhat-giua-phien-ban-19-1-8-12"><span class="mp-date">8\/12<\/span><span class="mp-text">Cân bằng · 3 thay đổi · 2 sửa lỗi/);
  const block = html.slice(html.indexOf('id="cap-nhat-giua-phien-ban-19-1-8-12"'), html.indexOf('id="cap-nhat-giua-phien-ban-19-1-7-12"'));
  assert.match(block, /<p>Cân bằng · 3 thay đổi · 2 sửa lỗi<\/p>/);
  assert.match(block, /class="cs-row cs-buff">.*Pentakill.*cs-nerf.*Smeech.*cs-adjust.*Aphelios/);
  assert.match(block, /<a href="\/news\/ban-cap-nhat-dtcl-19-1-ngay-8-12">Xem chi tiết<\/a>/);
  // The full text (change list, bug fixes, lead sentence) lives only on the child article
  assert.doesNotMatch(block, /article-changes|Meep|chỉnh cân bằng/);
  // Without its own article the section keeps its full text
  const rest = html.slice(html.indexOf('id="cap-nhat-giua-phien-ban-19-1-7-12"'));
  assert.match(rest, /<li>a<\/li><li>b<\/li>/);
});

test('summary link in the page language; a bad slug is ignored', () => {
  const en = renderArticleMarkdown(mergeMidPatchAddenda('Lead', [{ ...ADD_8_12, title: 'Mid-patch update 19.1', article: 'ban-cap-nhat-dtcl-19-1-ngay-8-12' }], 'en')).html;
  // Title without the date: the date leads the summary line
  assert.match(en, /<p>Dec 8 · Balance · 3 changes · 2 bug fixes<\/p>/);
  assert.match(en, /<a href="\/news\/ban-cap-nhat-dtcl-19-1-ngay-8-12">See details<\/a>/);
  const bad = renderArticleMarkdown(mergeMidPatchAddenda('Lead', [{ ...ADD_8_12, article: '../x' }])).html;
  assert.match(bad, /article-changes/);
  assert.doesNotMatch(bad, /\.\.\/x/);
});

test('dateModified / lastmod helpers', () => {
  assert.equal(latestAddendumSeenAt([ADD_7_12, ADD_8_12]), '2026-12-08T01:10:17Z');
  assert.equal(latestAddendumSeenAt([]), null);
  const list = [
    { slug: 'p-ngay-8-12', publishedAt: '2026-12-08', midpatch: { of: 'p' } },
    { slug: 'p-ngay-2-12', publishedAt: '2026-12-02', midpatch: { of: 'p' } },
    { slug: 'q-ngay-9-12', publishedAt: '2026-12-09', midpatch: { of: 'q' } },
    { slug: 'p', publishedAt: '2026-12-01' },
  ];
  assert.equal(midpatchUpdatedOn('p', list), '2026-12-08');
  assert.equal(midpatchUpdatedOn('none', list), '');
});

test('update notice links to the mid-patch article; opening it or the notes clears the flag', () => {
  const notes = { slug: 'ban-cap-nhat-dtcl-19-1', category: 'patch', patch: '19.1', publishedAt: '2026-12-02' };
  const u = patchUpdateOf(notes, [ADD_7_12, { ...ADD_8_12, article: 'ban-cap-nhat-dtcl-19-1-ngay-8-12' }]);
  assert.equal(u.kind, 'midpatch');
  assert.equal(u.slug, 'ban-cap-nhat-dtcl-19-1-ngay-8-12');
  assert.equal(u.anchor, undefined);
  assert.equal(u.parent, 'ban-cap-nhat-dtcl-19-1');
  assert.equal(u.heading, 'DECEMBER 8TH');
  // No article of its own yet: its section in the notes, as before
  const s = patchUpdateOf(notes, [ADD_8_12]);
  assert.equal(s.slug, 'ban-cap-nhat-dtcl-19-1');
  assert.equal(s.anchor, 'cap-nhat-giua-phien-ban-19-1-8-12');
  const now = Date.parse('2026-12-10T09:00:00Z');
  assert.equal(isPatchUpdateUnread(u, {}, now), true);
  assert.equal(isPatchUpdateUnread(u, { 'ban-cap-nhat-dtcl-19-1-ngay-8-12': '2026-12-08T05:00:00Z' }, now), false);
  assert.equal(isPatchUpdateUnread(u, { 'ban-cap-nhat-dtcl-19-1': '2026-12-08T05:00:00Z' }, now), false);
  assert.equal(isPatchUpdateUnread(u, { 'ban-cap-nhat-dtcl-19-1': '2026-12-07T05:00:00Z' }, now), true);
});

// ---------------------------------------------------------------------------
// 2. Lists per language (SEO finding #1) and the home strip (P3-12)
// ---------------------------------------------------------------------------

const auto = (slug: string, publishedAt: string, extra: Partial<ArticleMeta> = {}): ArticleMeta => ({
  slug,
  title: slug,
  description: '',
  category: 'patch',
  publishedAt,
  cover: '/c.webp',
  coverLabel: '',
  ...extra,
});

test('another language lists only what can be read in it', () => {
  const list = [
    { slug: 'ban-cap-nhat-dtcl-19-1' }, // hand-written, translated into every language
    { slug: 'ban-cap-nhat-dtcl-19-1-ngay-8-12', langs: ['en', 'ja'] },
    { slug: 'ban-cap-nhat-dtcl-19-1-ngay-2-12' }, // auto-written, no translation yet
  ];
  assert.deepEqual(articlesInLang(list, 'vi').map((a) => a.slug), list.map((a) => a.slug));
  assert.deepEqual(articlesInLang(list, 'en').map((a) => a.slug), ['ban-cap-nhat-dtcl-19-1', 'ban-cap-nhat-dtcl-19-1-ngay-8-12']);
  assert.deepEqual(articlesInLang(list, 'ko').map((a) => a.slug), ['ban-cap-nhat-dtcl-19-1']);
  // A hand-written slug follows its i18n files, never meta.langs
  assert.equal(isArticleInLang({ slug: 'ban-cap-nhat-dtcl-19-1', langs: [] }, 'es'), true);
});

test('home strip: one mid-patch card per patch, its notes right after it', () => {
  const list = [
    auto('p-ngay-8-12', '2026-12-08', { midpatch: { of: 'p', heading: 'DECEMBER 8TH', balance: true } }),
    auto('p-ngay-7-12', '2026-12-07', { midpatch: { of: 'p', heading: 'DECEMBER 7TH', balance: false } }),
    auto('guide-a', '2026-12-05', { category: 'guide' }),
    auto('p-ngay-2-12', '2026-12-02', { midpatch: { of: 'p', heading: 'DECEMBER 2ND', balance: true } }),
    auto('guide-b', '2026-12-02', { category: 'guide' }),
    auto('p', '2026-12-01'),
  ];
  assert.deepEqual(newestMidpatchOnly(list).map((a) => a.slug), ['p-ngay-8-12', 'p', 'guide-a', 'guide-b']);
  // Nothing to fold: unchanged
  const plain = [auto('a', '2026-12-02'), auto('b', '2026-12-01')];
  assert.deepEqual(newestMidpatchOnly(plain), plain);
});

// ---------------------------------------------------------------------------
// 3. Mid-patch article slug and day (P3-13)
// ---------------------------------------------------------------------------

test('two groups on the same day get two slugs; published slugs do not move', () => {
  assert.equal(midpatchArticleSlug('ban-cap-nhat-dtcl-19-1', 'DECEMBER 8TH'), 'ban-cap-nhat-dtcl-19-1-ngay-8-12');
  assert.equal(midpatchArticleSlug('ban-cap-nhat-dtcl-19-1', 'DECEMBER 8TH:'), 'ban-cap-nhat-dtcl-19-1-ngay-8-12');
  assert.equal(midpatchArticleSlug('ban-cap-nhat-dtcl-19-1', 'DECEMBER 8TH (PART 2)'), 'ban-cap-nhat-dtcl-19-1-ngay-8-12-part-2');
  assert.equal(midpatchArticleSlug('ban-cap-nhat-dtcl-19-1', 'December 8 - Hotfix'), 'ban-cap-nhat-dtcl-19-1-ngay-8-12-hotfix');
  assert.equal(midpatchArticleSlug('x', 'BUG FIXES'), null);
  const long = midpatchArticleSlug('a'.repeat(95), 'DECEMBER 8TH EVENING HOTFIX')!;
  assert.ok(long.length <= 101 && long.endsWith('-evening-hotfix'), long);
});

test('the update day takes the year closest to when it was seen', () => {
  assert.equal(midpatchDay({ month: 12, day: 31 }, '2027-01-01T00:30:00Z'), '2026-12-31');
  assert.equal(midpatchDay({ month: 1, day: 1 }, '2026-12-31T20:00:00Z'), '2027-01-01');
  assert.equal(midpatchDay({ month: 12, day: 8 }, '2026-12-08T01:10:17Z'), '2026-12-08');
  assert.equal(midpatchDay({ month: 12, day: 8 }, '2026'), '2026-12-08');
  const parent = { slug: 'p', title: 'P', cover: '/c.webp', patch: '19.1' };
  const a = buildMidpatchArticle({ parent, heading: 'DECEMBER 31ST', seenAt: '2027-01-01T00:30:00Z', riotTitle: 'R', riotUrl: 'u', body: '### Sửa lỗi\n- a' })!;
  assert.equal(a.meta.publishedAt, '2026-12-31');
});

// ---------------------------------------------------------------------------
// 4. Diff values with units (P3-10)
// ---------------------------------------------------------------------------

test('old ⇒ new values with units, signs and glued units get the diff markup', () => {
  const html = (s: string) => renderArticleMarkdown(s).html;
  assert.match(html('Sát thương: 315/475 SMCK ⇒ 225/350 SMCK'), /<span class="diff"><s>315\/<wbr>475 SMCK<\/s> → <b>225\/<wbr>350 SMCK<\/b><\/span>/);
  assert.match(html('Hồi chiêu 1,5 giây ⇒ 2 giây'), /<s>1,5 giây<\/s> → <b>2 giây<\/b>/);
  assert.match(html('Kháng 40 Kháng Phép ⇒ 50 Kháng Phép'), /<s>40 Kháng Phép<\/s> → <b>50 Kháng Phép<\/b>/);
  assert.match(html('SMPT +10% ⇒ +15%'), /<s>\+10%<\/s> → <b>\+15%<\/b>/);
  assert.match(html('지속 시간 1,5초 ⇒ 2초'), /<s>1,5초<\/s> → <b>2초<\/b>/);
  assert.match(html('ระยะเวลา 1.5 วินาที ⇒ 2 วินาที'), /<s>1\.5 วินาที<\/s> → <b>2 วินาที<\/b>/);
  // The new value keeps only a repeated unit; following words stay outside
  assert.match(html('2 ⇒ 3 giây hồi chiêu'), /<s>2<\/s> → <b>3<\/b><\/span> giây hồi chiêu/);
  // A range dash is not a sign
  assert.match(html('Mốc 1-2 ⇒ 2-3'), /1-<span class="diff"><s>2<\/s> → <b>2<\/b><\/span>-3/);
  assert.doesNotMatch(html('Chỉ chữ ⇒ chữ'), /class="diff"/);
  assert.match(html('<b>1 ⇒ 2</b>'), /&lt;b&gt;<span class="diff"><s>1<\/s> → <b>2<\/b><\/span>&lt;\/b&gt;/);
});

// ---------------------------------------------------------------------------
// 5. Dates per locale (P3-16, client)
// ---------------------------------------------------------------------------

test('article dates follow the page language', () => {
  assert.equal(formatArticleDate('2026-12-08', 'vi'), '08/12/2026');
  assert.equal(formatArticleDate('2026-12-08', 'en'), 'Dec 8, 2026');
  assert.match(formatArticleDate('2026-12-08', 'ko'), /2026.*12.*8/);
  assert.match(formatArticleDate('2026-12-08', 'th'), /2026/); // Gregorian year, not 2569
  assert.equal(formatArticleDate('2026-12-08T10:00:00Z', 'vi'), '08/12/2026');
  assert.equal(formatArticleDate('not a date', 'en'), 'not a date');
  assert.equal(formatArticleDate('2026-12-08'), '08/12/2026'); // no window: Vietnamese
});

// ---------------------------------------------------------------------------
// 6. Server data: D1 errors are reported, never "nothing there" (P2-30 / SEO finding #10)
// ---------------------------------------------------------------------------

/** SQLite with the three article tables, as a DbAdapter; `fail` makes every query throw (D1 overload). */
function testDb() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(`
    CREATE TABLE auto_articles (riot_key TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, status TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
      meta_json TEXT, body_md TEXT, last_error TEXT, published_at TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
    CREATE TABLE auto_article_translations (slug TEXT NOT NULL, lang TEXT NOT NULL, status TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
      source_hash TEXT NOT NULL, meta_json TEXT, body_md TEXT, last_error TEXT, updated_at INTEGER NOT NULL, PRIMARY KEY (slug, lang));
    CREATE TABLE api_snapshots (key TEXT PRIMARY KEY, body_json TEXT NOT NULL, updated_at INTEGER NOT NULL);`);
  const state = { fail: null as null | RegExp };
  const guard = (q: string) => {
    if (state.fail?.test(q)) throw new Error('D1_ERROR: overloaded');
  };
  const db = {
    kind: 'node-sqlite',
    ensureInitialized: async () => undefined,
    queryAll: async (q: string, p: unknown[] = []) => (guard(q), sql.prepare(q).all(...(p as string[]))),
    queryFirst: async (q: string, p: unknown[] = []) => (guard(q), sql.prepare(q).get(...(p as string[])) ?? null),
    execute: async (q: string, p: unknown[] = []) => (guard(q), { changes: Number(sql.prepare(q).run(...(p as string[])).changes) }),
    batch: async () => undefined,
  } as unknown as DbAdapter;
  const publish = (riotKey: string, meta: ArticleMeta, body = 'Body') =>
    sql
      .prepare(`INSERT INTO auto_articles (riot_key, slug, status, meta_json, body_md, published_at, created_at, updated_at) VALUES (?, ?, 'published', ?, ?, ?, 0, 0)`)
      .run(riotKey, meta.slug, JSON.stringify(meta), body, meta.publishedAt);
  const translate = (slug: string, lang: string, title: string) =>
    sql
      .prepare(`INSERT INTO auto_article_translations (slug, lang, status, source_hash, meta_json, body_md, updated_at) VALUES (?, ?, 'ok', 'h', ?, ?, 0)`)
      .run(slug, lang, JSON.stringify({ title, description: 'd', coverLabel: 'c' }), `${title} body`);
  const snapshot = (key: string, body: unknown) => sql.prepare(`INSERT INTO api_snapshots (key, body_json, updated_at) VALUES (?, ?, 0)`).run(key, JSON.stringify(body));
  return { db, state, publish, translate, snapshot };
}

const RIOT_KEY = 'teamfight-tactics-patch-19-1';
const item = (heading: string, seenAt: string, vi: { title: string; body: string }, tr: Record<string, { title: string; body: string }> = {}) => ({
  riotKey: RIOT_KEY, heading, digest: 'd', seenAt, riotTitle: 'Patch 19.1', riotUrl: 'https://r', entries: [], notify: false, vi, viAttempts: 1, tr, trAttempts: {},
});

function seedPatchNotes(t: ReturnType<typeof testDb>) {
  t.snapshot(addendaStoreKey('ban-cap-nhat-dtcl-19-1'), {
    items: [
      item('DECEMBER 7TH', ADD_7_12.seenAt, { title: ADD_7_12.title, body: ADD_7_12.body }),
      item('DECEMBER 8TH', ADD_8_12.seenAt, { title: ADD_8_12.title, body: SECTION_8_12 }, { en: { title: 'Mid-patch update 19.1 (Dec 8)', body: SECTION_8_12 } }),
    ],
  });
  const child = auto('ban-cap-nhat-dtcl-19-1-ngay-8-12', '2026-12-08', { midpatch: { of: 'ban-cap-nhat-dtcl-19-1', heading: 'DECEMBER 8TH', balance: true } });
  t.publish(`${RIOT_KEY}#DECEMBER 8TH`, child);
  return child;
}

test('sections carry the slug of their published article, per language', async () => {
  const t = testDb();
  seedPatchNotes(t);
  const vi = await loadMidPatchAddenda(t.db, 'ban-cap-nhat-dtcl-19-1', 'vi');
  assert.equal(vi.failed, false);
  assert.deepEqual(vi.items.map((a) => [a.heading, a.article]), [['DECEMBER 7TH', undefined], ['DECEMBER 8TH', 'ban-cap-nhat-dtcl-19-1-ngay-8-12']]);
  // English section exists, but the article is not translated yet: full text stays on the notes
  const en = await loadMidPatchAddenda(t.db, 'ban-cap-nhat-dtcl-19-1', 'en');
  assert.deepEqual(en.items.map((a) => [a.heading, a.article]), [['DECEMBER 8TH', undefined]]);
  t.translate('ban-cap-nhat-dtcl-19-1-ngay-8-12', 'en', 'Patch 19.1 Dec 8');
  const en2 = await loadMidPatchAddenda(t.db, 'ban-cap-nhat-dtcl-19-1', 'en');
  assert.equal(en2.items[0].article, 'ban-cap-nhat-dtcl-19-1-ngay-8-12');
  // The article lookup failing: sections without links, reported
  t.state.fail = /FROM auto_articles/;
  const partial = await loadMidPatchAddenda(t.db, 'ban-cap-nhat-dtcl-19-1', 'vi');
  assert.equal(partial.failed, true);
  assert.equal(partial.items.length, 2);
  assert.ok(partial.items.every((a) => !a.article));
  // The row itself failing: never "no sections" silently
  t.state.fail = /api_snapshots/;
  assert.deepEqual(await loadMidPatchAddenda(t.db, 'ban-cap-nhat-dtcl-19-1', 'vi'), { items: [], failed: true });
});

test('list and article reads report D1 errors instead of [] / 404', async () => {
  const t = testDb();
  const child = seedPatchNotes(t);
  t.translate(child.slug, 'en', 'Patch 19.1 Dec 8');
  const ok = await listAutoArticlesResult(t.db);
  assert.equal(ok.failed, false);
  assert.deepEqual(ok.articles.map((a) => [a.slug, a.langs]), [[child.slug, ['en']]]);
  assert.equal((await listLocalizedAutoArticlesResult(t.db, 'en')).articles[0].title, 'Patch 19.1 Dec 8');

  assert.deepEqual(await loadLocalizedAutoArticle(t.db, 'nope', 'vi'), { article: null, failed: false });
  const en = await loadLocalizedAutoArticle(t.db, child.slug, 'en');
  assert.equal(en.article?.lang, 'en');
  assert.equal(en.failed, false);

  t.state.fail = /auto_article_translations/;
  const viOnly = await loadLocalizedAutoArticle(t.db, child.slug, 'en');
  assert.equal(viOnly.article?.lang, 'vi');
  assert.equal(viOnly.failed, true);
  assert.equal((await listLocalizedAutoArticlesResult(t.db, 'en')).failed, true);

  t.state.fail = /FROM auto_articles/;
  assert.deepEqual(await listAutoArticlesResult(t.db), { articles: [], failed: true });
  assert.deepEqual(await loadLocalizedAutoArticle(t.db, child.slug, 'vi'), { article: null, failed: true });
});

test('/news SSR data: summary on the notes, modified time, failure flags', async () => {
  const t = testDb();
  const child = seedPatchNotes(t);
  const notes = await loadNewsSsrData(t.db, '/news/ban-cap-nhat-dtcl-19-1');
  assert.equal(notes.newsFailed, false);
  assert.equal(notes.articleModifiedAt, '2026-12-08T01:10:17Z');
  assert.match(notes.articleMarkdown ?? '', /\[Xem chi tiết\]\(\/news\/ban-cap-nhat-dtcl-19-1-ngay-8-12\)/);
  assert.doesNotMatch(notes.articleMarkdown ?? '', /Meep của Bard/);

  const page = await loadNewsSsrData(t.db, `/news/${child.slug}`);
  assert.equal(page.articleFailed, false);
  assert.equal(page.articleMeta?.slug, child.slug);
  assert.equal(page.articleMarkdown, 'Body');

  t.state.fail = /FROM auto_articles/;
  const hub = await loadNewsSsrData(t.db, '/news');
  assert.equal(hub.newsFailed, true);
  const broken = await loadNewsSsrData(t.db, `/news/${child.slug}`);
  assert.equal(broken.articleFailed, true);
  assert.equal(broken.newsFailed, true);
  assert.equal(broken.articleMarkdown, null);
  // A hand-written article still renders; its sections' links could not be checked
  const partial = await loadNewsSsrData(t.db, '/news/ban-cap-nhat-dtcl-19-1');
  assert.equal(partial.newsFailed, true);
  assert.match(partial.articleMarkdown ?? '', /Meep của Bard/);

  t.state.fail = null;
  assert.deepEqual(await loadNewsSsrData(t.db, '/comps'), {});
});

test('a failed read of the translated languages fails the list (it would drop every translated article)', async () => {
  const t = testDb();
  const child = seedPatchNotes(t);
  t.translate(child.slug, 'en', 'Patch 19.1 Dec 8');
  const healthy = await loadNewsSsrData(t.db, `/en/news/${child.slug}`);
  assert.equal(healthy.newsFailed, false);
  assert.deepEqual(healthy.articleMeta?.langs, ['en']);
  // Only the languages query fails; everything else (article, its translation, titles) reads fine
  t.state.fail = /SELECT slug, lang FROM auto_article_translations/;
  assert.equal((await listAutoArticlesResult(t.db)).failed, true);
  assert.equal((await listLocalizedAutoArticlesResult(t.db, 'en')).failed, true);
  assert.equal((await loadNewsSsrData(t.db, '/en/news')).newsFailed, true);
  const page = await loadNewsSsrData(t.db, `/en/news/${child.slug}`);
  assert.equal(page.newsFailed, true, 'not cached, and a crawler gets a 503 instead of a noindex page');
  assert.equal(page.articleFailed, false);
});

test('a failed retranslation of a changed article keeps the served one ("stale") until a retry lands', async () => {
  const t = testDb();
  const child = seedPatchNotes(t);
  t.translate(child.slug, 'en', 'Patch 19.1 Dec 8'); // translated from the text with hash 'h'
  const row = (lang: string) =>
    t.db.queryFirst<{ status: string; attempts: number; source_hash: string; body_md: string | null }>(
      `SELECT status, attempts, source_hash, body_md FROM auto_article_translations WHERE slug = ? AND lang = ?`,
      [child.slug, lang]
    );
  // The section was rewritten (text 'h2'): its first retranslation fails
  await recordAutoTranslationFailure(t.db, child.slug, 'en', 'h2', 'dates missing');
  assert.deepEqual({ ...(await row('en')) }, { status: 'stale', attempts: 1, source_hash: 'h2', body_md: 'Patch 19.1 Dec 8 body' });
  await recordAutoTranslationFailure(t.db, child.slug, 'en', 'h2', 'dates missing');
  assert.equal((await row('en'))?.attempts, 2);
  // Still served everywhere: hub language list, article, translated title, the link from the patch notes
  assert.deepEqual((await listAutoArticlesResult(t.db)).articles[0].langs, ['en']);
  assert.equal((await loadLocalizedAutoArticle(t.db, child.slug, 'en')).article?.body, 'Patch 19.1 Dec 8 body');
  assert.equal((await listLocalizedAutoArticlesResult(t.db, 'en')).articles[0].title, 'Patch 19.1 Dec 8');
  assert.equal((await loadMidPatchAddenda(t.db, 'ban-cap-nhat-dtcl-19-1', 'en')).items[0].article, child.slug);
  // A language that never had a translation stays failed and unserved
  await recordAutoTranslationFailure(t.db, child.slug, 'ko', 'h2', 'x');
  assert.deepEqual({ ...(await row('ko')) }, { status: 'failed', attempts: 1, source_hash: 'h2', body_md: null });
  assert.deepEqual((await listAutoArticlesResult(t.db)).articles[0].langs, ['en']);
  // The retry lands: the new translation replaces the old one
  await saveAutoTranslation(t.db, child.slug, 'en', 'h2', { meta: { title: 'Patch 19.1 Dec 8 v2', description: 'd', coverLabel: 'c' }, body: 'v2' });
  assert.deepEqual({ ...(await row('en')) }, { status: 'ok', attempts: 1, source_hash: 'h2', body_md: 'v2' });
});

// ---------------------------------------------------------------------------
// 7. Shared auto-article list (audit P1-3)
// ---------------------------------------------------------------------------

test('the auto list reaches a reader whose effect runs after the fetch resolved', async () => {
  const items = [auto('ban-cap-nhat-dtcl-19-1-ngay-8-12', '2026-12-08')];
  let answer!: (r: Response) => void;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (() => new Promise<Response>((r) => (answer = r))) as typeof fetch;
  try {
    // Render: nothing yet
    const atRender = autoArticlesSnapshot();
    assert.equal(atRender, null);
    // The header starts the fetch when idle; it resolves before the page's effect runs
    const load = loadAutoArticles();
    answer(new Response(JSON.stringify({ items }), { status: 200 }));
    await load;
    // Effect: useSyncExternalStore subscribes, then re-reads the snapshot and re-renders on a change.
    // The old hook copied the cache into state at render and skipped its effect, so it kept null.
    let notified = 0;
    const off = subscribeAutoArticles(() => notified++);
    assert.notEqual(autoArticlesSnapshot(), atRender);
    assert.deepEqual(autoArticlesSnapshot()?.map((a) => a.slug), ['ban-cap-nhat-dtcl-19-1-ngay-8-12']);
    // A subscriber that was already there hears about later answers
    globalThis.fetch = (async () => new Response('{}', { status: 503 })) as typeof fetch;
    await loadAutoArticles(true); // within 30 min: same promise, no refetch
    assert.equal(notified, 0);
    off();
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a failed auto list keeps what was loaded and lets the next caller retry', async () => {
  const realFetch = globalThis.fetch;
  const realNow = Date.now;
  let calls = 0;
  try {
    // Force a recheck (list over 30 minutes old) that fails
    Date.now = () => realNow() + 31 * 60 * 1000;
    globalThis.fetch = (async () => (calls++, new Response('{}', { status: 503 }))) as typeof fetch;
    const before = autoArticlesSnapshot();
    assert.ok(before?.length);
    assert.equal(await loadAutoArticles(true), before);
    assert.equal(autoArticlesSnapshot(), before);
    // One load is two requests on a server error: the first and its retry (fetchReadWithRetry)
    assert.equal(calls, 2);
    await loadAutoArticles();
    assert.equal(calls, 4, 'the next caller asks again');
  } finally {
    globalThis.fetch = realFetch;
    Date.now = realNow;
  }
});
