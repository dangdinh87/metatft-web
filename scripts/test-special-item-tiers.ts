/** /tao-tac and /anh-sang: thin samples never get a tier, luck is pulled to the middle, holders are real, the pages are served. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { itemById, tftData } from '../src/data/gameData';
import { radiantBaseId } from '../src/lib/radiant-base';
import { buildLocaleSitemapXml, buildPageSeo } from '../src/lib/seo/page-seo';
import { ENTITY_HUBS, alternatePaths, buildSitePath, canonicalRedirectPath, parseSitePath } from '../src/lib/seo/site-routes';
import { SITE_LANGS } from '../src/lib/seo/site-config';
import {
  LOCKED_ARTIFACTS, MAX_HOLDERS, MIN_GRADED_GAMES, MIN_HOLDER_GAMES, MIN_PICK_GAMES, PRIOR_GAMES, SERVER_PAIR_PRIOR, TIER_CUTS, TIER_ORDER,
  baseHolders, championPicks, poolItemRows, rankSpecialItems, rankableItems, sampleOf, tierOfScore,
} from '../src/lib/stats/special-item-tiers';
import type { EntityStatRow } from '../src/types/tft';

const origin = 'https://metatft.cc';

const row = (id: string, games: number, avgPlace: number, topPairings: EntityStatRow['topPairings'] = []): EntityStatRow => ({
  id, entityType: 'items', tier: 'B', games, avgPlace, placeDelta: 0, top4Rate: 50, winRate: 12.5, pickRate: 1, placeHist: Array(8).fill(12.5), topPairings,
});
/** What the server sends for a pair whose real average is `raw`: pulled toward the item's own average */
const pair = (id: string, games: number, raw: number, itemAvg: number) => ({
  id, games, delta: 0, avgPlace: (raw * games + itemAvg * SERVER_PAIR_PRIOR) / (games + SERVER_PAIR_PRIOR),
});
const flat = (t: ReturnType<typeof rankSpecialItems>) => TIER_ORDER.flatMap((tier) => t.graded[tier].map((s) => s.id));

test('an item under the minimum never gets a tier, however good its average looks', () => {
  const rows = [row('lucky', MIN_GRADED_GAMES - 1, 1.5), row('good', 800, 3.7), row('mid', 800, 4.4), row('bad', 800, 5)];
  const t = rankSpecialItems([rows], ['lucky', 'good', 'mid', 'bad', 'never'], 'artifact');
  assert.deepEqual(flat(t), ['good', 'mid', 'bad']);
  assert.deepEqual(t.thin.map((s) => [s.id, s.games, s.tier, s.score]), [['lucky', 149, null, null], ['never', 0, null, null]]);
  assert.equal(t.thin[1].avgPlace, null, 'nobody held it: no number is made up');
});

test('fewer games are pulled harder to the middle: a lucky short run ranks under a proven item', () => {
  const rows = [row('short', 150, 3.7), row('proven', 3000, 3.8), row('x', 900, 4.4), row('y', 900, 4.6), row('z', 900, 4.7)];
  const t = rankSpecialItems([rows], rows.map((r) => r.id), 'artifact');
  assert.deepEqual(flat(t).slice(0, 2), ['proven', 'short']);
  const [proven, short] = [t.graded.S, t.graded.A].flat();
  assert.ok(Math.abs(short.score! / (short.avgPlace! - t.baseline) - 150 / (150 + PRIOR_GAMES.artifact)) < 1e-9);
  assert.equal(proven.avgPlace, 3.8, 'the average shown stays the real one');
});

test('tier steps are in order and tiers follow the score', () => {
  for (const kind of ['artifact', 'radiant'] as const) {
    const cuts = TIER_CUTS[kind];
    assert.ok(cuts.every((c, i) => i === 0 || c > cuts[i - 1]), kind);
    assert.deepEqual([...cuts.map((c) => tierOfScore(c, kind)), tierOfScore(cuts[3] + 0.001, kind)], ['S', 'A', 'B', 'C', 'D']);
  }
});

test('servers are added up game by game', () => {
  const pools = poolItemRows([[row('a', 100, 4)], [row('a', 300, 5)], [row('b', 10, 2)]]);
  const a = pools.get('a')!;
  assert.equal(a.games, 400);
  assert.equal(a.place / a.games, 4.75);
  assert.ok(Math.abs(a.hist.reduce((x, y) => x + y, 0) / a.games - 100) < 1e-9);
});

test('holders need games on two servers, must beat the item average, and the server pull is undone', () => {
  const one = [row('a', 400, 4.2, [pair('good', 20, 3.2, 4.2), pair('worse', 40, 4.6, 4.2), pair('oneServer', 60, 2.5, 4.2), pair('summon', 30, 2, 4.2)])];
  const two = [row('a', 400, 4.2, [pair('good', 20, 3.4, 4.2), pair('worse', 40, 4.6, 4.2), pair('few', 14, 2, 4.2), pair('summon', 30, 2, 4.2)])];
  const [stat] = rankSpecialItems([one, two], ['a'], 'artifact', (id) => id !== 'summon').graded.B;
  assert.deepEqual(stat.holders.map((h) => [h.id, h.games, +h.avgPlace.toFixed(6)]), [['good', 40, 3.3]]);
  assert.ok(MIN_HOLDER_GAMES >= 30 && MAX_HOLDERS <= 4);
  const engine = readFileSync('src/lib/clustering/meta-engine.ts', 'utf8');
  assert.equal(Number(/const PAIR_PRIOR_GAMES = (\d+);/.exec(engine)?.[1]), SERVER_PAIR_PRIOR, 'the engine changed its pull: change SERVER_PAIR_PRIOR too');
});

test('a radiant without holders of its own names who gains clearly from the normal version', () => {
  const units = [{ unit: 'a', placeDelta: -0.2 }, { unit: 'b', placeDelta: -0.5 }, { unit: 'c', placeDelta: -0.05 }, { unit: 'd', placeDelta: 0.3 }, { unit: 'tibbers', placeDelta: -0.9 }];
  assert.deepEqual(baseHolders(units, (id) => id !== 'tibbers').map((h) => h.id), ['b', 'a']);
  for (const item of rankableItems(tftData.items, 'radiant')) assert.ok(itemById.get(radiantBaseId(item.apiName) ?? ''), `${item.nameEn} has a normal version`);
});

test('champion picks: enough games, better than its other items, surest first', () => {
  const answer = (items: Array<[string, number, number]>) => ({ championGames: 1000, items: items.map(([id, pickRate, placeDelta]) => ({ id, pickRate, placeDelta, avgPlace: 4 + placeDelta })) });
  const picks = championPicks([answer([['sure', 20, -0.5], ['thin', 0.5, -2], ['worse', 20, 0.2], ['other', 30, -1]]), answer([['sure', 20, -0.7], ['small', 2.5, -0.8], ['thin', 0.5, -2]])], ['sure', 'thin', 'worse', 'small']);
  assert.deepEqual(picks.map((p) => [p.id, p.games, +p.delta.toFixed(2)]), [['sure', 400, -0.6], ['small', 25, -0.8]]);
  assert.equal(MIN_PICK_GAMES, 20);
});

test('the sample line: matches out of boards and shares, days out of how fast the slowest server plays', () => {
  const server = (matchesSampled: number) => ({ rows: [{ games: 1600, pickRate: 10 }], matchesSampled, windowDays: 3 });
  assert.deepEqual(sampleOf([server(18_000), server(5_000)]), { matches: 4000, days: 2 });
  assert.deepEqual(sampleOf([{ rows: [], matchesSampled: 0 }]), { matches: 0, days: 1 });
});

test('the groups of the live set: no chest, no trait-only or champion-only artifact', () => {
  const artifacts = rankableItems(tftData.items, 'artifact').map((i) => i.apiName);
  const radiants = rankableItems(tftData.items, 'radiant').map((i) => i.apiName);
  assert.ok(artifacts.length >= 30 && radiants.length >= 30, `${artifacts.length} / ${radiants.length}`);
  for (const id of LOCKED_ARTIFACTS) assert.ok(itemById.get(id)?.category === 'artifact' && !artifacts.includes(id), id);
  assert.ok(!radiants.includes('DA_RadiantLuckyItemChest'));
});

test('/tao-tac and /anh-sang: built, parsed and redirected in every language', () => {
  for (const [hub, vi, en] of [['artifacts', 'tao-tac', 'artifacts'], ['radiant-items', 'anh-sang', 'radiant-items']] as const) {
    assert.ok(ENTITY_HUBS.includes(hub));
    const paths = alternatePaths({ lang: 'vi', tab: 'database', detail: null, hub });
    for (const lang of SITE_LANGS) {
      const path = lang === 'vi' ? `/${vi}` : `/${lang}/${en}`;
      assert.equal(paths[lang], path);
      assert.equal(buildSitePath({ lang, tab: 'database', detail: null, hub }).pathname, path);
      for (const spelling of [vi, en]) assert.deepEqual(parseSitePath(lang === 'vi' ? `/${spelling}` : `/${lang}/${spelling}`), { lang, tab: 'database', detail: null, hub });
      assert.equal(canonicalRedirectPath(path), null);
    }
    assert.equal(canonicalRedirectPath(`/${en}`), `/${vi}`);
    assert.equal(canonicalRedirectPath(`/en/${vi}`), `/en/${en}`);
  }
  assert.equal(canonicalRedirectPath('/do-anh-sang'), '/anh-sang');
  assert.equal(canonicalRedirectPath('/Tao-Tac'), '/tao-tac');
  assert.equal(parseSitePath('/tao-tac/riu'), null);
});

test('both pages are served with every item, indexed, in the sitemap and linked from the home page', () => {
  for (const [path, title, kind] of [['/tao-tac', /Xếp Hạng Tạo Tác ĐTCL Mùa 19/, 'artifact'], ['/anh-sang', /Xếp Hạng Đồ Ánh Sáng ĐTCL Mùa 19/, 'radiant']] as const) {
    const page = buildPageSeo({ pathname: path, origin });
    assert.equal(page.status, 200);
    assert.match(page.robots, /^index/);
    assert.match(page.title, title);
    assert.ok(page.description.length <= 175, `${path}: description ${page.description.length} characters`);
    for (const item of rankableItems(tftData.items, kind)) assert.ok(page.bodyHtml.includes(item.name.replace(/'/g, '&#39;')) || page.bodyHtml.includes(item.name), item.name);
    assert.ok(page.bodyHtml.includes('Hỏi nhanh'));
    assert.ok(buildLocaleSitemapXml(origin, 'vi')!.includes(`<loc>${origin}${path}</loc>`), path);
    assert.ok(buildPageSeo({ pathname: '/', origin }).bodyHtml.includes(`href="${path}"`), `${path} linked from the home page HTML`);
  }
  assert.match(buildPageSeo({ pathname: '/en/artifacts', origin }).title, /TFT Set 19 Artifact Tier List/);
});
