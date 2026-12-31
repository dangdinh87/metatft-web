/**
 * The header search (⌘K) and the pages both search boxes can open (`npm run test:site-search`).
 *
 * 31/12/2026: 19 of 34 page names typed the way players say them found nothing, "luyện roll" listed reroll comps and
 * "lõi kim cương" read as Guinsoo's Rageblade.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LIVE_SET_NUMBER } from '../src/data/set-registry';
import { tftData } from '../src/data/gameData';
import { META_COMPS } from '../src/data/metaComps';
import { parseSitePath } from '../src/lib/seo/site-routes';
import { SITE_LANGS } from '../src/lib/seo/site-config';
import { compLexicon } from '../src/components/comps/comp-query-index';
import { AUGMENT_TIER_HASH, costHash, isOutsidePage, isPageName, matchPages, sitePages } from '../src/components/palette-pages';
import { searchPalette } from '../src/components/palette-search';

const ctx = { locale: 'vi' as const, setNumber: LIVE_SET_NUMBER, emblemLab: true, isPhone: false, shop: true };
const pages = sitePages(ctx);
const first = (q: string) => matchPages(pages, q)[0]?.id;
const lex = compLexicon(META_COMPS);
const ask = (q: string) => searchPalette(q, META_COMPS, lex, pages);

test('every page name players type opens that page first', () => {
  const wanted: Record<string, string[]> = {
    comps: ['tier list', 'đội hình', 'trang chủ'],
    offbeat: ['bài dị', 'bai di', 'đội hình dị'],
    explorer: ['thống kê', 'số liệu'],
    builder: ['xếp bài', 'xếp đội', 'xếp đội hình', 'team builder'],
    emblemLab: ['ấn', 'có ấn', 'emblem'],
    rollAcademy: ['luyện roll', 'luyen roll', 'tập roll'],
    'cheat-sheet': ['sổ tay', 'so tay', 'cheat sheet'],
    'sheet-odds': ['tỉ lệ roll', 'tỷ lệ roll', 'tỉ lệ', 'tỉ lệ shop'],
    'sheet-carousels': ['đi chợ', 'vòng xoay'],
    items: ['trang bị', 'đồ', 'ghép đồ', 'công thức', 'bảng ghép đồ'],
    artifacts: ['tạo tác'],
    'radiant-items': ['đồ ánh sáng', 'trang bị ánh sáng'],
    traits: ['tộc hệ', 'tộc/hệ'],
    augments: ['lõi', 'lõi nâng cấp'],
    'augments-prismatic': ['lõi kim cương', 'loi kim cuong'],
    'augments-gold': ['lõi vàng'],
    'cost-3': ['3 vàng', 'tướng 3 vàng'],
    champions: ['tướng', 'danh sách tướng'],
    lookup: ['tra cứu', 'lịch sử đấu', 'người chơi'],
    ladder: ['bảng xếp hạng', 'bxh', 'leaderboard'],
    news: ['cập nhật', 'bản cập nhật', 'patch notes', '19.2', '19.3b'],
    unlocks: ['mở khóa', 'mo khoa'],
    shop: ['shop acc', 'mua acc'],
    contact: ['liên hệ', 'góp ý'],
  };
  const wrong = Object.entries(wanted).flatMap(([id, words]) => words.filter((q) => first(q) !== id).map((q) => `${q} → ${first(q)}`));
  assert.deepEqual(wrong, []);
});

test('a page name inside a question or with a slip still counts, unless a champion or item is named', () => {
  assert.equal(first('tỉ lệ roll cấp 8'), 'sheet-odds');
  assert.equal(first('bang xep hag'), 'ladder');
  assert.deepEqual(matchPages(pages, 'jinx tỉ lệ roll', false), []);
  assert.deepEqual(ask('đồ cho jinx').pages, []);
  assert.deepEqual(ask('jinx').pages, []);
  for (const q of ['', ' ', 'x', 'annie', 'qwzxv']) assert.deepEqual(matchPages(pages, q), [], q);
});

test('Enter leaves for a page only when its name is written out', () => {
  const page = (id: string) => pages.find((p) => p.id === id)!;
  assert.ok(isPageName(page('ladder'), 'Bang xep hang'));
  assert.ok(!isPageName(page('ladder'), 'bang xep'));
  assert.ok(isPageName(page('news'), '19.2') && !isPageName(page('ladder'), '19.2'));
});

test('every page of the list is an address the site has, once', () => {
  for (const locale of SITE_LANGS) {
    const list = sitePages({ ...ctx, locale });
    assert.equal(new Set(list.map((p) => p.id)).size, list.length);
    assert.equal(new Set(list.map((p) => p.href)).size, list.length, `${locale}: two results open the same place`);
    for (const p of list) {
      assert.ok(p.title.trim(), p.id);
      if (!isOutsidePage(p)) assert.equal(parseSitePath(p.href.split('#')[0])?.lang, locale, p.href);
    }
  }
  assert.deepEqual(pages.filter(isOutsidePage).map((p) => p.id), ['shop']);
  assert.ok(!sitePages({ ...ctx, shop: false }).some((p) => p.id === 'shop'), 'the shop is for visitors in Vietnam');
  assert.ok(sitePages({ ...ctx, isPhone: true }).find((p) => p.id === 'rollAcademy')?.within, 'no phone version: said before the tap')
});

test('cheat sheet topics, costs and augment tiers open where the pages read them', () => {
  const sheet = readFileSync('src/components/database/cheat-sheet-tab.tsx', 'utf8');
  const topics = [.../type Topic = ([^;]+);/.exec(sheet)![1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const asked = pages.filter((p) => p.id.startsWith('sheet-')).map((p) => p.href.split('#')[1]);
  assert.ok(asked.length > 0 && asked.every((t) => topics.includes(t)), asked.join());
  const page = readFileSync('src/components/database/DatabasePage.tsx', 'utf8');
  assert.match(page, /useHashFilter<number \| 'ALL'>\(costFromHash/);
  assert.match(page, /useHashFilter<AugmentLevel>\(levelFromHash/);
  assert.equal(pages.find((p) => p.id === 'cost-4')?.href.split('#')[1], costHash(4));
  const tiers = new Set(tftData.augments.map((a) => a.tierLevel));
  for (const tier of Object.keys(AUGMENT_TIER_HASH)) assert.ok(tiers.has(Number(tier) as 1 | 2 | 3), `no augment of tier ${tier}`);
});

test('a cost asks for its champions, all of them', () => {
  const r = ask('tướng 3 vàng');
  assert.ok(r.champs.length > 6 && r.champs.every((c) => c.cost === 3));
  assert.ok(ask('reroll 3 vàng').champs.every((c) => c.cost === 3));
});

test('names in the page\'s own script find their champion, not the first ones of the list', () => {
  const local = compLexicon(META_COMPS, (e) => (e.nameEn === 'Jinx' ? '징크스' : e.nameEn ?? e.name));
  for (const q of ['징크스', '징크']) assert.deepEqual([...new Set(searchPalette(q, META_COMPS, local, pages).champs.map((c) => c.name))], ['Jinx'], q);
  assert.deepEqual(searchPalette('랭킹', META_COMPS, local, sitePages({ ...ctx, locale: 'ko' })).champs, []);
});

test('"counter jinx" lists no comp that plays Jinx, and says why', () => {
  for (const q of ['counter jinx', 'khắc chế jinx', 'jinx bị khắc chế bởi đội nào']) {
    const r = ask(q);
    assert.equal(r.counter, true, q);
    assert.deepEqual(r.comps, [], q);
    assert.ok(r.champs.some((c) => c.name === 'Jinx'), q);
  }
  assert.equal(ask('jinx').counter, false);
});

test('"lõi kim cương" is a tier of augments, not Guinsoo\'s Rageblade', () => {
  const r = ask('lõi kim cương');
  assert.deepEqual([r.comps.length, r.items.length], [0, 0]);
  assert.equal(r.pages[0]?.id, 'augments-prismatic');
});
