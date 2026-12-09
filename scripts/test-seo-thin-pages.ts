/**
 * Guards for the "Crawled – currently not indexed" fix: augment / item pages carry real guide
 * content, and only the sitemap's player set is indexable.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tftData } from '../src/data/gameData';
import { META_COMPS } from '../src/data/metaComps';
import { buildLocaleSitemapXml, buildPageSeo, type SeoSyncInfo } from '../src/lib/seo/page-seo';
import { isIndexablePlayer } from '../src/lib/seo/player-seo-data';
import { buildSitePath, parseSitePath } from '../src/lib/seo/site-routes';
import type { EntityStatRow } from '../src/types/tft';

const origin = 'https://metatft.cc';

test('Emblem Lab routes resolve and are indexed only in VI and EN', () => {
  for (const [lang, pathname, label] of [
    ['vi', '/emblem-lab', 'Xếp bài theo ấn'],
    ['en', '/en/emblem-lab', 'Emblem Lab'],
  ] as const) {
    assert.equal(buildSitePath({ lang, tab: 'emblemLab', detail: null }).pathname, pathname);
    assert.equal(parseSitePath(pathname)?.tab, 'emblemLab');
    const seo = buildPageSeo({ pathname, origin });
    assert.equal(seo.status, 200);
    assert.equal(seo.canonical, origin + pathname);
    assert.match(seo.robots, /^index/);
    assert.ok(seo.bodyHtml.includes(label));
    assert.ok(buildLocaleSitemapXml(origin, lang).includes(`<loc>${origin}${pathname}</loc>`));
  }
  assert.match(buildPageSeo({ pathname: '/ko/emblem-lab', origin }).robots, /^noindex/);
  assert.doesNotMatch(buildLocaleSitemapXml(origin, 'ko'), /\/ko\/emblem-lab/);
});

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

// --- SEO audit 08/12/2026 ------------------------------------------------------------------------

test('a made-up entity slug is a 404; only past-set slugs pass their rankings on with a 301', async () => {
  const { retiredDetailFallbackPath } = await import('../src/lib/seo/site-routes');
  assert.equal(retiredDetailFallbackPath('/champions/khong-ton-tai'), null);
  assert.equal(retiredDetailFallbackPath('/en/items/fake'), null);
  const retired = retiredDetailFallbackPath('/champions/zyra');
  assert.deepEqual(retired, { path: '/champions', permanent: true });
  // Comps may return this set: still a temporary redirect to the tier list
  assert.equal(retiredDetailFallbackPath('/comps/some-old-comp')?.permanent, false);
});

test('stage-scaled "?" values never reach page text', () => {
  for (const id of ['DA_Artifact_AegisOfDawn', 'DA_Artifact_LichBane', 'DA_Swiftstriker19_Emblem']) {
    if (!tftData.items.some((x) => x.apiName === id)) continue;
    for (const lang of ['vi', 'en'] as const) {
      const seo = buildPageSeo({ pathname: pathOf(lang, 'item', id), origin });
      assert.doesNotMatch(seo.description, /\s\?\s/, `${lang} ${id}: ${seo.description}`);
      assert.doesNotMatch(seo.bodyHtml.replace(/<[^>]+>/g, ' '), /\s\?\s+[\p{L}\p{N}]/u, `${lang} ${id} body`);
    }
  }
});

test('comp descriptions name the carries once', () => {
  for (const c of META_COMPS.slice(0, 20)) {
    const seo = buildPageSeo({ pathname: buildSitePath({ lang: 'vi', tab: 'comps', detail: { kind: 'comp', id: c.id } }).pathname, origin });
    if (seo.status !== 200) continue;
    assert.ok((seo.description.match(/Chủ lực:/g) ?? []).length <= 1, seo.description);
  }
});

test('trait descriptions are prose, not the raw "(1) …" breakpoint dump', () => {
  for (const t of tftData.traits.slice(0, 30)) {
    const seo = buildPageSeo({ pathname: buildSitePath({ lang: 'vi', tab: 'database', detail: { kind: 'trait', id: t.apiName } }).pathname, origin });
    if (seo.status !== 200) continue;
    // the old dump: "Freestyle: Mốc kích hoạt: 1. Tướng: Akali. (1) …" (prose like "ở mốc (3)" is fine)
    assert.doesNotMatch(seo.description, /^[^:]+:\s*\(\d+\)|[.:]\s\(\d+\)\s/, seo.description);
  }
});

test('builder / tools / players hub are indexable in VI and EN only', () => {
  for (const tab of ['builder', 'tools', 'players'] as const) {
    for (const lang of ['ko', 'ja', 'es'] as const) {
      const seo = buildPageSeo({ pathname: buildSitePath({ lang, tab, detail: null }).pathname, origin });
      assert.match(seo.robots, /noindex/, `${lang} ${tab}`);
    }
    const vi = buildPageSeo({ pathname: buildSitePath({ lang: 'vi', tab, detail: null }).pathname, origin });
    assert.match(vi.robots, /^index/);
  }
});

test('home lead quotes a trusted comp, the source and the update time; links the set, news and FAQ', () => {
  const comps = META_COMPS.map((c, i) => ({ ...c, gamesSampled: 5000, lowSample: false, avgPlace: 3.5 + i * 0.05, top4Rate: 60 - i, winRate: 20, pickRate: 1 + (i % 7) }));
  const sync: SeoSyncInfo = { matchesSampled: 50_000, lastSyncAt: '2026-12-08T07:12:36.261Z', windowDays: 3, ladderPlayers: 1000 };
  const seo = buildPageSeo({ pathname: '/', origin, comps, sync });
  const text = seo.bodyHtml.replace(/<[^>]+>/g, ' ');
  assert.match(text, /Đội hình mạnh nhất ĐTCL .* lúc này là/);
  assert.match(text, /Riot Games API/);
  assert.match(text, /cập nhật lần cuối \d{2}:\d{2}/);
  for (const href of ['/set-19', '/news', '/faq']) assert.ok(seo.bodyHtml.includes(`href="${href}"`), href);
  // ItemList carries no dateModified (not a schema.org property of ItemList; Dataset has it)
  assert.doesNotMatch(JSON.stringify(seo.jsonLd ?? ''), /"@type":"ItemList","name":[^}]*"dateModified"/);
});

test('the site does not claim metatft.com names as its own', async () => {
  const { SITE_ALTERNATE_NAMES } = await import('../src/lib/seo/site-config');
  for (const n of SITE_ALTERNATE_NAMES) assert.doesNotMatch(n, /^meta ?tft$/i);
});

test('English player pages print the rank in English', () => {
  const seo = buildPageSeo({
    pathname: '/en/players/euw1/Ging-dgg',
    origin,
    player: {
      riotId: 'Ging#dgg', region: 'EUW1', games: 20, avgPlace: 4, top4Rate: 50, winRate: 10,
      recentPlacements: [1, 4], topComps: [], topUnits: [], tierName: 'Kim Cương III', lp: 72,
    } as never,
    playerIndexable: true,
  });
  assert.doesNotMatch(seo.description, /Kim Cương/);
});

test('S+ comps rank above S in the FAQ / home lead order', async () => {
  const { rankComps } = await import('../src/lib/seo/home-faq');
  const base = META_COMPS.slice(0, 3).map((c) => ({ ...c, lowSample: false }));
  const ranked = rankComps([
    { ...base[0], tier: 'S', avgPlace: 3.1 },
    { ...base[1], tier: 'S+', avgPlace: 3.8 },
    { ...base[2], tier: 'A', avgPlace: 3.0 },
  ] as typeof base);
  assert.deepEqual(ranked.map((c) => c.tier), ['S+', 'S', 'A']);
});

test('a comp folded into another (archetype-merge) renders that comp, canonical to it, and leaves the sitemap', async () => {
  const { buildLocaleSitemapXml } = await import('../src/lib/seo/page-seo');
  const [home, variant] = META_COMPS.filter((c) => !c.curated);
  const live = META_COMPS.filter((c) => c.id !== variant.id).map((c) => (c.id === home.id ? { ...c, mergedIds: [variant.id] } : c));
  const pathOfComp = (id: string) => buildSitePath({ lang: 'vi', tab: 'comps', detail: { kind: 'comp', id } }).pathname;
  const seo = buildPageSeo({ pathname: pathOfComp(variant.id), origin, comps: live });
  assert.equal(seo.status, 200);
  assert.equal(seo.canonical, `${origin}${pathOfComp(home.id)}`);
  const xml = buildLocaleSitemapXml(origin, 'vi', live) ?? '';
  assert.ok(xml.includes(pathOfComp(home.id)));
  assert.ok(!xml.includes(`${pathOfComp(variant.id)}<`));
});
