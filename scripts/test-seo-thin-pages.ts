/**
 * Guards for the "Crawled – currently not indexed" fix: augment / item pages carry real guide
 * content, and only the sitemap's player set is indexable.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tftData } from '../src/data/gameData';
import { META_COMPS } from '../src/data/metaComps';
import { buildPageSeo, type SeoSyncInfo } from '../src/lib/seo/page-seo';
import { isIndexablePlayer } from '../src/lib/seo/player-seo-data';
import { buildSitePath } from '../src/lib/seo/site-routes';
import type { EntityStatRow } from '../src/types/tft';

const origin = 'https://metatft.cc';

function words(html: string): number {
  return html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
}

function pathOf(lang: 'vi' | 'en' | 'ko', kind: 'augment' | 'item', id: string): string {
  return buildSitePath({ lang, tab: 'database', detail: { kind, id } }).pathname;
}

test('augment pages explain the augment, not just one line', () => {
  const a = tftData.augments.find((x) => x.category && x.stages?.length && x.desc.length >= 40)!;
  for (const lang of ['vi', 'en'] as const) {
    const seo = buildPageSeo({ pathname: pathOf(lang, 'augment', a.apiName), origin });
    assert.equal(seo.status, 200);
    assert.match(seo.robots, /^index/);
    assert.ok(words(seo.bodyHtml) >= 180, `${lang} augment page has ${words(seo.bodyHtml)} words`);
  }
  // Locales without guide copy keep data lists only: no Vietnamese/English paragraphs leak in
  const ko = buildPageSeo({ pathname: pathOf('ko', 'augment', a.apiName), origin });
  assert.doesNotMatch(ko.bodyHtml, /Cách dùng|How to use it/);
});

test('augment effects link the entities they name', () => {
  const thief = tftData.augments.find((x) => x.apiName === 'DA_BandOfThieves');
  if (!thief) return;
  const seo = buildPageSeo({ pathname: pathOf('en', 'augment', thief.apiName), origin });
  assert.match(seo.bodyHtml, /Mentioned in the effect/);
  assert.match(seo.bodyHtml, />Thief&#39;s Gloves</);
});

test('item pages add guide, holders and observed stats from a large sample only', () => {
  const it = tftData.items.find((x) => x.category === 'craftable' && x.desc.length >= 40)!;
  const row = (games: number): EntityStatRow => ({
    id: it.apiName, entityType: 'items', tier: 'A', games, avgPlace: 4.21, placeDelta: -0.3,
    top4Rate: 55.5, winRate: 14.2, pickRate: 20, placeHist: [], topPairings: [],
  });
  const sync = (games: number): SeoSyncInfo => ({
    matchesSampled: 1000, lastSyncAt: null, entityStats: { units: [], items: [row(games)], augments: [] },
  });
  const big = buildPageSeo({ pathname: pathOf('vi', 'item', it.apiName), origin, sync: sync(500) });
  assert.match(big.bodyHtml, /#4\.21/);
  assert.match(big.bodyHtml, /Cách dùng/);
  assert.doesNotMatch(big.bodyHtml, /\b500\b/, 'match counts are never shown');
  assert.ok(words(big.bodyHtml) >= 150, `item page has ${words(big.bodyHtml)} words`);
  const small = buildPageSeo({ pathname: pathOf('vi', 'item', it.apiName), origin, sync: sync(20) });
  assert.doesNotMatch(small.bodyHtml, /#4\.21/);
});

test('item pages list comps whose carries hold the item', () => {
  const comp = META_COMPS.find((m) => m.units.some((u) => u.items?.length));
  if (!comp) return;
  const itemId = comp.units.find((u) => u.items?.length)!.items![0];
  const seo = buildPageSeo({ pathname: pathOf('en', 'item', itemId), origin, comps: [comp] });
  if (seo.status !== 200) return; // item without a public page
  assert.match(seo.bodyHtml, /Comps that use/);
});

test('only the sitemap player set is indexable', () => {
  const ref = { region: 'KR', riotId: 'deafen#dnd' };
  const player = {
    riotId: ref.riotId, region: ref.region, games: 30, avgPlace: 3.1, top4Rate: 70, winRate: 40,
    recentPlacements: [1, 2, 3], topComps: [], topUnits: [],
  };
  const pathname = buildSitePath({ lang: 'vi', tab: 'players', detail: null, player: ref }).pathname;
  assert.match(buildPageSeo({ pathname, origin, player, playerIndexable: true }).robots, /^index/);
  assert.match(buildPageSeo({ pathname, origin, player, playerIndexable: false }).robots, /^noindex/);
  assert.ok(isIndexablePlayer([{ region: 'KR', riotId: 'Deafen#DND' }], { region: 'kr', riotId: 'deafen#dnd' }));
  assert.ok(!isIndexablePlayer([{ region: 'VN2', riotId: 'deafen#dnd' }], ref));
});
