/**
 * Guards for the "Crawled – currently not indexed" fix: augment / item pages carry real guide
 * content, and only the sitemap's player set is indexable.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { tftData } from '../src/data/gameData';
import { META_COMPS } from '../src/data/metaComps';
import { supportsEmblemLab } from '../src/data/set19-verified-rules';
import { getEmblemLabEntryId } from '../src/lib/emblem-lab/entry';
import { EMBLEM_LAB_LABEL, EMBLEM_LAB_NAV_LABEL, emblemLabHref } from '../src/lib/seo/emblem-lab-link';
import { sampleSentence } from '../src/lib/seo/home-faq';
import { buildLocaleSitemapXml, buildPageSeo, escapeHtml, injectSeoIntoHtml, type SeoSyncInfo } from '../src/lib/seo/page-seo';
import { toolPageGuide } from '../src/lib/seo/tool-page-guides';
import { isIndexablePlayer } from '../src/lib/seo/player-seo-data';
import { LOCALES, SITE_LANGS } from '../src/lib/seo/site-config';
import { buildSitePath, parseSitePath } from '../src/lib/seo/site-routes';
import type { EntityStatRow } from '../src/types/tft';

const origin = 'https://metatft.cc';

test('Emblem Lab renders its answer inside SSR main: every emblem, its comp, the holder; and the guide the page shows', () => {
  const shell = readFileSync('index.html', 'utf8');
  const english = buildPageSeo({ pathname: '/en/emblem-lab', origin });
  const headings = new Set<string>();
  for (const lang of SITE_LANGS) {
    const pathname = lang === 'vi' ? '/emblem-lab' : `/${lang}/emblem-lab`;
    assert.equal(buildSitePath({ lang, tab: 'emblemLab', detail: null }).pathname, pathname);
    assert.equal(parseSitePath(pathname)?.tab, 'emblemLab');
    const seo = buildPageSeo({ pathname, origin });
    const html = injectSeoIntoHtml(shell, seo, origin);
    const main = html.match(/<main>([\s\S]*?)<\/main>/)?.[1] ?? '';
    const paragraphs = [...main.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((match) => match[1]);
    const breadcrumbs = seo.jsonLd.find((entry) => entry['@type'] === 'BreadcrumbList');
    const breadcrumb = (breadcrumbs?.itemListElement as Array<{ item: string; name: string }> | undefined)?.at(-1);
    const label = EMBLEM_LAB_LABEL[lang];
    assert.equal(seo.status, 200);
    assert.equal(seo.canonical, origin + pathname);
    assert.match(seo.title, lang === 'vi' ? /ĐTCL/ : /TFT/);
    assert.ok(main.includes(`>${escapeHtml(label)}</h1>`), lang);
    const heading = main.match(/<h2[^>]*>([^<]*)<\/h2>/)?.[1] ?? '';
    assert.ok(heading && !headings.has(heading), lang);
    headings.add(heading);
    // Every emblem of the set, linked to its own page. (No live payload here: the comps are the next test's)
    assert.equal([...main.matchAll(/<li>/g)].length, tftData.items.filter((i) => i.category === 'emblem').length, lang);
    assert.ok(seo.jsonLd.some((entry) => entry['@type'] === 'WebApplication'), lang);
    // The guide exists in the two languages the page shows it in; nothing in the HTML that a visitor cannot see
    const guide = toolPageGuide(lang, 'emblemLab');
    assert.equal(Boolean(guide), lang === 'vi' || lang === 'en');
    assert.equal(paragraphs.length, guide ? 1 + guide.sections.length : 1, lang);
    assert.equal(breadcrumb?.name, label, lang);
    assert.equal(breadcrumb?.item, origin + pathname, lang);
    assert.equal(seo.bodyHtml.includes('aria-label="Breadcrumb"'), lang === 'en', lang);
    // The site menu under the page names the tool by its short label, like the app's Navbar
    assert.ok(seo.bodyHtml.includes(`href="${pathname}" class="text-[#F5D388] hover:underline">${escapeHtml(EMBLEM_LAB_NAV_LABEL[lang])}</a>`), lang);
    assert.match(seo.title, /\| MetaTFT\.cc$/, lang);
    const sitemap = buildLocaleSitemapXml(origin, lang);
    assert.ok(sitemap);
    const loc = `<loc>${origin}${pathname}</loc>`;
    if (lang === 'vi' || lang === 'en') {
      assert.match(seo.robots, /^index/);
      assert.deepEqual(seo.hreflangLangs, ['vi', 'en']);
      assert.ok(html.includes(`rel="alternate" hreflang="${LOCALES.vi.hreflang}" href="${origin}/emblem-lab"`));
      assert.ok(html.includes(`rel="alternate" hreflang="en" href="${origin}/en/emblem-lab"`));
      assert.ok(sitemap.includes(loc));
    } else {
      assert.notEqual(seo.description, english.description);
      assert.match(seo.robots, /^noindex/);
      assert.deepEqual(seo.hreflangLangs, []);
      // The tool's interface is translated in every locale since 21/12/2026: no "interface in EN/VI only" note
      assert.equal(paragraphs.length, 1, lang);
      assert.ok(!sitemap.includes(loc));
    }
  }
});

test('Emblem Lab entry links require a supported set and verified canonical emblem', () => {
  assert.equal(supportsEmblemLab(19), true);
  assert.equal(supportsEmblemLab(18), false);
  // Every emblem of the set is selectable since 21/12/2026 (Hyperpop was left out of the old planner)
  assert.equal(getEmblemLabEntryId(19, 'DA_GlitterBomb19_Emblem'), 'DA_GlitterBomb19_Emblem');
  assert.equal(getEmblemLabEntryId(19, 'TFT_Item_InfinityEdge'), undefined);
  assert.equal(getEmblemLabEntryId(18, 'DA_KDA19_Emblem'), undefined);
  assert.equal(getEmblemLabEntryId(19, 'DA_KDA19_Emblem'), 'DA_KDA19_Emblem');
  assert.equal(getEmblemLabEntryId(19, 'TFT_Emblem_CHANGEME'), 'DA_Prodigy19_Emblem');
  assert.equal(
    emblemLabHref('ko', 19, '?tier=diamond&set=18&item=drop&emblem=stale', 'DA_KDA19_Emblem'),
    '/ko/emblem-lab?tier=DIAMOND&emblem=DA_KDA19_Emblem'
  );
  assert.equal(emblemLabHref('en', 18, '?tier=invalid&set=19'), '/en/emblem-lab?set=18');
});

function words(html: string): number {
  return html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
}

function pathOf(lang: 'vi' | 'en' | 'ko', kind: 'augment' | 'item', id: string): string {
  return buildSitePath({ lang, tab: 'database', detail: { kind, id } }).pathname;
}

test('augment pages explain the augment, not just one line', () => {
  // An augment a comp guide picks (its page also lists the comps)
  const a = tftData.augments.find(
    (x) => x.category && x.stages?.length && x.desc.length >= 40 && META_COMPS.some((c) => c.bestAugments?.includes(x.apiName))
  )!;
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
  assert.match(big.bodyHtml, /hạng trung bình 4\.21/);
  assert.match(big.bodyHtml, /Cách dùng/);
  assert.doesNotMatch(big.bodyHtml, /\b500\b/, 'match counts are never shown');
  assert.ok(words(big.bodyHtml) >= 150, `item page has ${words(big.bodyHtml)} words`);
  const small = buildPageSeo({ pathname: pathOf('vi', 'item', it.apiName), origin, sync: sync(20) });
  assert.doesNotMatch(small.bodyHtml, /4\.21/);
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
  // A made-up comp id is a 404 too; a published comp of this set may return: temporary redirect
  assert.equal(retiredDetailFallbackPath('/comps/some-old-comp'), null);
  assert.equal(retiredDetailFallbackPath('/comps/s19-mosher19-viego19')?.permanent, false);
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

test('comp pages carry a game plan from the comp\'s own data (vi/en), and skip lines without data', () => {
  const base = META_COMPS.find((c) => c.earlyUnits.length && c.carouselPriority.length);
  assert.ok(base, 'a bundled comp with opening units and components');
  const comp = {
    ...base,
    whenToPlay: ['Shyvana 2★'],
    gamesSampled: 5000,
    lowSample: false,
    contestStats: { rate: 32.2, avgContested: 4.36, avgAlone: 3.94, contestedGames: 300 },
  };
  const pathOfComp = (lang: 'vi' | 'en' | 'ko') => buildSitePath({ lang, tab: 'comps', detail: { kind: 'comp', id: comp.id } }).pathname;
  const vi = buildPageSeo({ pathname: pathOfComp('vi'), origin, comps: [comp] });
  assert.equal(vi.status, 200);
  assert.match(vi.bodyHtml, /Kế hoạch trận đấu/);
  assert.match(vi.bodyHtml, /Tướng đầu game: <a /);
  assert.match(vi.bodyHtml, /Mảnh đồ nên giữ: <a /);
  assert.match(vi.bodyHtml, /Nên theo khi có: Shyvana 2★/);
  assert.match(vi.bodyHtml, /Trong 32% số trận, sảnh có thêm người chơi cùng đội hình: lúc đó hạng trung bình 4\.36, còn khi chơi một mình là 3\.94/);
  const en = buildPageSeo({ pathname: pathOfComp('en'), origin, comps: [comp] });
  assert.match(en.bodyHtml, /Game plan/);
  assert.doesNotMatch(en.bodyHtml, /Shyvana 2★/, 'whenToPlay is Vietnamese text: vi pages only');
  assert.match(en.bodyHtml, /against 3\.94 when alone/);
  // Too few contested games, or no observed sample: no contest sentence
  const thin = buildPageSeo({ pathname: pathOfComp('vi'), origin, comps: [{ ...comp, contestStats: { ...comp.contestStats, contestedGames: 10 } }] });
  assert.doesNotMatch(thin.bodyHtml, /sảnh có thêm người chơi/);
  // Other locales have no compPlan copy: the block is left out, not shown in Vietnamese
  const ko = buildPageSeo({ pathname: pathOfComp('ko'), origin, comps: [comp] });
  assert.doesNotMatch(ko.bodyHtml, /Kế hoạch trận đấu|Game plan/);
});

test('tool pages carry the visible guide (vi/en) with the shop table\'s numbers', () => {
  for (const [path, min] of [['/roll-academy', 200], ['/tools', 200], ['/team-builder', 150], ['/players', 150], ['/universe', 90]] as const) {
    const vi = buildPageSeo({ pathname: path, origin });
    assert.equal(vi.status, 200, path);
    assert.ok(words(vi.bodyHtml) >= min, `${path}: ${words(vi.bodyHtml)} words`);
    assert.match(vi.bodyHtml, /Hỏi nhanh/, path);
  }
  assert.match(buildPageSeo({ pathname: '/roll-academy', origin }).bodyHtml, /Cấp 8 là mốc thường dùng: mỗi ô cửa hàng có 30%/);
  assert.match(buildPageSeo({ pathname: '/en/roll-academy', origin }).bodyHtml, /Quick answers/);
  assert.doesNotMatch(buildPageSeo({ pathname: '/ko/tools', origin }).bodyHtml, /Quick answers|Hỏi nhanh/);
});

test('an emblem page lists Emblem Lab\'s comps for it with the holder and share', () => {
  const emblem = tftData.items.find((i) => i.category === 'emblem' && i.name === 'Ấn Jazz')!;
  const base = META_COMPS.find((c) => c.units.length >= 7)!;
  const unitId = base.units[0].champId;
  const comp = {
    ...base, gamesSampled: 5000, pickRate: 5, lowSample: false, analysedBoards: 1000,
    itemDeltas: [{ itemId: 'TFT_Item_InfinityEdge', games: 400, avgPlace: 4, placeDelta: -0.2 }],
    emblemUse: [{ itemId: emblem.apiName, boards: 200, copies: 200, countedBy: 'board' as const, share: 0.2, holders: [{ unitId, copies: 150 }] }],
  };
  const seo = buildPageSeo({ pathname: pathOf('vi', 'item', emblem.apiName), origin, comps: [comp] });
  assert.match(seo.bodyHtml, /Đội hình dùng Ấn Jazz/);
  assert.match(seo.bodyHtml, /trên [^<]+ · 20%/);
  assert.match(seo.title, /Ấn Jazz ĐTCL Mùa \d+: Chơi Đội Nào, Ai Cầm/);
  assert.doesNotMatch(seo.title + seo.description, /công thức/i, 'it cannot be crafted');
  // The tool's page and the other languages' emblem pages give the same comp
  const lab = buildPageSeo({ pathname: '/emblem-lab', origin, comps: [comp] }).bodyHtml;
  const line = lab.match(/<li>[^\n]*?Ấn Jazz<\/a>: .*?<\/li>/)?.[0] ?? '';
  assert.match(line, /\/comps\/[^"]+"[^>]*>[^<]+<\/a>[^<]*<span[^>]*>· trên [^<]+ · 20%/);
  assert.match(buildPageSeo({ pathname: pathOf('ko', 'item', emblem.apiName), origin, comps: [comp] }).bodyHtml, /· 20%/);
});

test('augments offered in game are indexed with a real page; ones missing from Riot\'s data are not', () => {
  const shown = tftData.augments.filter((a) => (a.stages?.length ?? 0) > 0 && a.desc.length >= 40);
  let indexed = 0;
  for (const a of shown) {
    const seo = buildPageSeo({ pathname: pathOf('vi', 'augment', a.apiName), origin });
    if (!/^index/.test(seo.robots)) continue;
    indexed++;
    assert.ok(words(seo.bodyHtml) >= 180, `${a.name}: ${words(seo.bodyHtml)} words`);
  }
  assert.ok(indexed >= 250, `${indexed} indexed`);
  assert.match(buildPageSeo({ pathname: pathOf('vi', 'augment', 'DA_CognitiveTax'), origin }).robots, /^noindex/);
  const inSitemap = (buildLocaleSitemapXml(origin, 'vi') ?? '').match(/\/augments\/[^<]+/g) ?? [];
  assert.ok(inSitemap.length >= 250, `${inSitemap.length} augment pages in the sitemap`);
  // One page per augment name and tier, and no two indexed augment pages with the same title
  assert.match(buildPageSeo({ pathname: pathOf('vi', 'augment', 'DA_VIPAccess'), origin }).robots, /^index/);
  assert.match(buildPageSeo({ pathname: pathOf('vi', 'augment', 'DA_VIPAccessPlus'), origin }).robots, /^noindex/);
  for (const lang of ['vi', 'en'] as const) {
    const titles = tftData.augments
      .map((a) => buildPageSeo({ pathname: pathOf(lang, 'augment', a.apiName), origin }))
      .filter((seo) => /^index/.test(seo.robots))
      .map((seo) => seo.title);
    assert.equal(new Set(titles).size, titles.length, `${lang}: ${titles.filter((t, i) => titles.indexOf(t) !== i).join(', ')}`);
  }
});

test('the dataset carries the 19.2 numbers it is labelled with', () => {
  const champ = (n: string) => tftData.champions.find((c) => c.apiName === n)!;
  assert.match(champ('DA_SeraphineIndie19').ability.desc, /520\/780\/1150/);
  assert.match(champ('DA_KSante19').ability.desc, /600\/700\/850/);
  assert.match(champ('DA_Annie19').ability.desc, /300\/350\/475/);
  assert.equal(champ('DA_Varus19').stats!.mana, 65);
  assert.match(tftData.augments.find((a) => a.apiName === 'DA_Jazz19_DigOnThis')!.desc, /220%/);
  for (const a of tftData.augments) assert.doesNotMatch(a.desc, /(Vô Địch|Championship|Tactician's Crown)[^\n]*20\d\d\s*$/, a.name);
});

test('one Vietnamese wording: Lõi Nâng Cấp, bậc for tiers, Illbeats, no raw unlock prefix', () => {
  for (const pathname of ['/', '/augments', '/database', '/faq', '/champions/jinx', '/items']) {
    const seo = buildPageSeo({ pathname, origin, comps: META_COMPS });
    const text = `${seo.title} ${seo.description} ${seo.bodyHtml.replace(/<[^>]+>/g, ' ')}`;
    assert.doesNotMatch(text, /Lõi Công Nghệ|IllBeats|Yêu Cầu Cấp|[Hh]ạng [SABCD]\+?(?=[ ,.)])|BiS/, pathname);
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

test('/universe is indexed and listed in every site language (Riot names per locale in cosmetics-i18n)', () => {
  for (const lang of SITE_LANGS) {
    if (!buildLocaleSitemapXml(origin, lang)) continue; // a locale with no sitemap is not indexable at all
    const pathname = buildSitePath({ lang, tab: 'database', detail: null, hub: 'universe' }).pathname;
    const seo = buildPageSeo({ pathname, origin });
    assert.match(seo.robots, /^index/, `${lang} /universe robots`);
    assert.ok(buildLocaleSitemapXml(origin, lang)!.includes(`<loc>${origin}${pathname}</loc>`), `${lang} sitemap lists ${pathname}`);
    if (lang !== 'vi' && lang !== 'en') {
      assert.ok(readFileSync(`src/data/cosmetics-i18n/${lang}.json`, 'utf8').length > 1000, `${lang} has Riot names for the collection`);
    }
  }
});

test('the /universe collection: every kind has items, unique ids, known rarities and pictures that exist', () => {
  const data = JSON.parse(readFileSync('src/data/tft-cosmetics.json', 'utf8'));
  for (const kind of ['tacticians', 'arenas', 'booms', 'portals']) {
    const list: Array<{ id: number; name: string; rarity: string; icon: string }> = data[kind];
    assert.ok(list.length > 50, `${kind}: ${list.length} items`);
    assert.equal(new Set(list.map((e) => e.id)).size, list.length, `${kind}: duplicate ids`);
    for (const e of list) {
      assert.match(e.rarity, /^(|standard|legendary|mythic|prestige|exalted)$/, e.name);
      // Items Riot's data lacks carry a picture of ours (scripts/data/cosmetics-additions.json)
      if (e.icon.startsWith('/')) assert.ok(existsSync(`public${e.icon}`), `${e.name}: ${e.icon} is missing`);
    }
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
  assert.match(text, /trận Xếp hạng từ Vàng đến Thách Đấu/);
  // Owner 16/12/2026: the site presents its own numbers, no data-plumbing talk outside the legal/FAQ answers
  assert.doesNotMatch(text, /Riot Games API/);
  assert.match(text, /cập nhật lần cuối \d{2}:\d{2}/);
  for (const href of ['/set-19', '/news', '/faq']) assert.ok(seo.bodyHtml.includes(`href="${href}"`), href);
  // ItemList carries no dateModified (not a schema.org property of ItemList; Dataset has it)
  assert.doesNotMatch(JSON.stringify(seo.jsonLd ?? ''), /"@type":"ItemList","name":[^}]*"dateModified"/);
});

test('home (vi) leads with "Meta TFT <patch>" and carries the meta guide the page shows; other locales do not', () => {
  const comps = META_COMPS.map((c, i) => ({ ...c, tier: i < 4 ? ('S' as const) : i < 9 ? ('A' as const) : ('B' as const), gamesSampled: 5000, lowSample: false, avgPlace: 3.9 + i * 0.03, top4Rate: 60 - i / 2, winRate: 20 - i / 4, pickRate: 1 + (i % 7) }));
  const seo = buildPageSeo({ pathname: '/', origin, comps });
  const text = seo.bodyHtml.replace(/<[^>]+>/g, ' ');
  assert.match(seo.title, /^Meta TFT \d+\.\d+ Mùa \d+: Đội Hình ĐTCL Mạnh Nhất/);
  assert.match(seo.bodyHtml, /<h1[^>]*>Meta TFT \d+\.\d+: đội hình ĐTCL mạnh nhất/);
  for (const re of [/Tóm tắt Meta TFT/, /nên chơi đội nào/, /Cách đọc bảng xếp hạng Meta TFT/, /Meta TFT là gì\?/]) assert.match(text, re);
  // The phrase is used for the TFT meta, and the page says it is not metatft.com
  assert.match(text, /không liên quan tới metatft\.com/);
  const uses = (text.match(/meta tft\b/gi) ?? []).length;
  assert.ok(uses >= 6 && uses <= 14, `"Meta TFT" ${uses} times: present, not stuffed`);
  assert.ok(words(seo.bodyHtml) >= 700, `${words(seo.bodyHtml)} words`);
  assert.doesNotMatch(buildPageSeo({ pathname: '/en', origin, comps }).bodyHtml, /Tóm tắt Meta TFT/);
  // No ranked numbers: no guide about the bundled seeds
  assert.doesNotMatch(buildPageSeo({ pathname: '/', origin, comps: META_COMPS.map((c) => ({ ...c, gamesSampled: 0, lowSample: true })) }).bodyHtml, /Tóm tắt Meta TFT/);
});

test('home (vi) spells out the top comps: units, traits, full builds and a plan for each, and names the units of every listed comp', async () => {
  const { homeTopComps, HOME_TOP_COMPS } = await import('../src/lib/seo/home-top-comps');
  const { defaultBoardUnits } = await import('../src/components/comps/comp-default-board');
  const { isFullBuild } = await import('../src/lib/three-slot-items');
  const comps = META_COMPS.map((c, i) => ({ ...c, tier: i < 4 ? ('S' as const) : i < 9 ? ('A' as const) : ('B' as const), gamesSampled: 5000, lowSample: false, avgPlace: 3.9 + i * 0.03, top4Rate: 60 - i / 2, winRate: 20 - i / 4, pickRate: 1 + (i % 7) }));
  const seo = buildPageSeo({ pathname: '/', origin, comps });
  const text = textOf(seo.bodyHtml);
  assert.match(text, /Đội hình ĐTCL Mùa \d+ mạnh nhất: tướng, đồ và cách chơi/);
  const tops = homeTopComps(comps);
  assert.ok(tops.length > 0 && tops.length <= HOME_TOP_COMPS);
  for (const t of tops) {
    assert.ok(t.units.length >= 6, `${t.comp.name}: ${t.units.length} units`);
    assert.ok(t.traits, `${t.comp.name}: no traits`);
    assert.doesNotMatch(t.traits, /\d /, `${t.comp.name}: a count can wrap away from its trait`);
    // The board of its row in the tier list, and everyone on it who holds a full build (a 3★ tank was left out by a cap of four)
    const board = defaultBoardUnits(t.comp);
    assert.deepEqual(t.units.map((u) => u.unit.champId).sort(), board.map((u) => u.champId).sort(), t.comp.name);
    assert.equal(t.holders.length, board.filter((u) => isFullBuild(u.items)).length, t.comp.name);
    assert.ok(t.plan.length > 40, `${t.comp.name}: no plan`);
    assert.doesNotMatch(t.plan, /độ khó (khó|dễ)|undefined/);
    // A plan with dated levels reaches the level the comp is named after (Fast 9 guides stop at 8)
    const fast = /^Fast (\d+)$/.exec(t.comp.playstyle)?.[1];
    if (fast && t.plan.includes('Mốc lên cấp')) assert.match(t.plan.split('Mốc lên cấp')[1], new RegExp(`cấp ${fast}`), t.plan);
    // Three items or none at all, never a build caught half-way
    for (const h of t.holders) assert.ok(h.items.reduce((n, i) => n + i.count, 0) === 3 || h.items.length === 1, `${t.comp.name} ${h.champ.name}`);
  }
  // Every listed comp carries its lineup, not only its name and numbers
  const rows = seo.bodyHtml.match(/<ol[^>]*>.*?<\/ol>/s)![0].split('<li>').slice(1);
  assert.equal(rows.length, comps.length);
  for (const row of rows) assert.ok(row.split('<br>')[1].split(',').length >= 6, row.slice(0, 200));
});

test('home carries the "Vì sao nên xem đội hình" points the page shows, in every language (owner: "SEO tốt hơn")', async () => {
  const { homeWhy } = await import('../src/lib/seo/home-why');
  for (const [path, lang] of [['/', 'vi'], ['/en', 'en'], ['/ko', 'ko'], ['/es', 'es']] as const) {
    const html = buildPageSeo({ pathname: path, origin, comps: META_COMPS }).bodyHtml;
    const why = homeWhy(lang);
    assert.ok(html.includes(why.heading), `${path}: heading`);
    for (const p of why.points) assert.ok(html.includes(p.title), `${path}: ${p.title}`);
    assert.match(html, /<h3[^>]*>/);
  }
  // No hype words, no em dashes in the copy
  for (const lang of ['vi', 'en'] as const) {
    const all = JSON.stringify(homeWhy(lang));
    assert.doesNotMatch(all, /tối ưu|mạnh nhất|\u2014|—/);
  }
});

test('the site does not claim metatft.com names as its own', async () => {
  const { SITE_ALTERNATE_NAMES } = await import('../src/lib/seo/site-config');
  for (const n of SITE_ALTERNATE_NAMES) assert.doesNotMatch(n, /^meta ?tft$/i);
  // The lowercase domain there tells Google to show the domain instead of the site name
  for (const n of SITE_ALTERNATE_NAMES) assert.notEqual(n, 'metatft.cc');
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

// --- SEO fixes 10/12/2026 (server copy and markup) -------------------------------------------------

const viPath = (route: Omit<Parameters<typeof buildSitePath>[0], 'lang'>, lang: 'vi' | 'en' | 'ko' = 'vi') =>
  buildSitePath({ ...route, lang } as Parameters<typeof buildSitePath>[0]).pathname;
const compPath = (id: string, lang: 'vi' | 'en' = 'vi') => viPath({ tab: 'comps', detail: { kind: 'comp', id } }, lang);
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ');
/** Live comps with ranked numbers, as the Worker passes them. */
const liveComps = (comps = META_COMPS) =>
  comps.map((c, i) => ({ ...c, gamesSampled: 5000, lowSample: false, avgPlace: 3.5 + i * 0.05, top4Rate: 60 - i, winRate: 20, pickRate: 1 + (i % 7) }));

test('hreflang x-default points at the English page when the cluster has one, else the Vietnamese root', async () => {
  const { renderSeoHead, xDefaultPath, buildLocaleSitemapXml } = await import('../src/lib/seo/page-seo');
  const seo = buildPageSeo({ pathname: '/', origin });
  assert.ok(seo.alternates && seo.hreflangLangs.includes('en'));
  const head = renderSeoHead(seo, origin);
  assert.ok(head.includes(`hreflang="x-default" href="${origin}${seo.alternates!.en}"`), head);
  assert.equal(xDefaultPath(seo.alternates!, ['vi', 'ko']), seo.alternates!.vi);
  const xml = buildLocaleSitemapXml(origin, 'vi') ?? '';
  const home = xml.split('\n').find((l) => l.includes(`<loc>${origin}/</loc>`)) ?? '';
  assert.ok(home.includes(`hreflang="x-default" href="${origin}${seo.alternates!.en}"`), home);
});

test('patch notes: dateModified, article:modified_time and sitemap lastmod follow the newest mid-patch update', async () => {
  const { buildLocaleSitemapXml } = await import('../src/lib/seo/page-seo');
  const parent = 'ban-cap-nhat-dtcl-19-1';
  const pathname = viPath({ tab: 'comps', detail: null, news: { slug: parent } });
  const at = '2026-12-08T05:10:00.000Z';
  const seo = buildPageSeo({ pathname, origin, articleMarkdown: 'Nội dung.', articleModifiedAt: at });
  assert.equal(seo.articleTimes?.modified, at);
  const article = seo.jsonLd.find((n) => n['@type'] === 'NewsArticle')!;
  assert.equal(article.dateModified, at);
  // An older section never moves the date back
  const old = buildPageSeo({ pathname, origin, articleMarkdown: 'Nội dung.', articleModifiedAt: '2026-11-01T00:00:00.000Z' });
  assert.equal(old.articleTimes?.modified, '2026-12-02');

  const child = {
    slug: `${parent}-ngay-8-12`, title: 'ĐTCL 19.1 cập nhật 8/12', description: 'Cập nhật giữa phiên bản.', category: 'patch' as const,
    publishedAt: '2026-12-08', cover: '/art/news/x.webp', coverLabel: '19.1', midpatch: { of: parent, heading: 'DECEMBER 8TH', balance: true },
  };
  const xml = buildLocaleSitemapXml(origin, 'vi', undefined, [], null, [child]) ?? '';
  const row = xml.split('\n').find((l) => l.includes(`<loc>${origin}${pathname}</loc>`)) ?? '';
  assert.match(row, /<lastmod>2026-12-08<\/lastmod>/, row);

  // A section only readable in Vietnamese moves neither the /en patch notes nor the /en hub
  // (a date no bundled article has, so only this section could set it)
  const viOnly = { ...child, slug: `${parent}-ngay-20-12`, publishedAt: '2026-12-20', langs: ['vi'] };
  const enXml = buildLocaleSitemapXml(origin, 'en', undefined, [], null, [viOnly]) ?? '';
  const enRow = (loc: string) => enXml.split('\n').find((l) => l.includes(`<loc>${origin}${loc}</loc>`)) ?? '';
  const enNotes = enRow(`/en/news/${parent}`);
  const enHub = enRow('/en/news');
  assert.ok(enNotes && enHub, 'en rows exist');
  assert.doesNotMatch(enNotes, /<lastmod>2026-12-20<\/lastmod>/, enNotes);
  assert.doesNotMatch(enHub, /<lastmod>2026-12-20<\/lastmod>/, enHub);
  // …while the vi sitemap does move
  const viXml = buildLocaleSitemapXml(origin, 'vi', undefined, [], null, [viOnly]) ?? '';
  assert.match(viXml.split('\n').find((l) => l.includes(`<loc>${origin}/news</loc>`)) ?? '', /<lastmod>2026-12-20<\/lastmod>/);
});

test('a comp missing from the live list is noindex, left out of the sitemap, and never shares a title', async () => {
  const { buildLocaleSitemapXml } = await import('../src/lib/seo/page-seo');
  const absent = 's19-mosher19-viego19-2';
  const twin = 's19-mosher19-viego19';
  if (!META_COMPS.some((c) => c.id === absent) || !META_COMPS.some((c) => c.id === twin)) return;
  const live = liveComps(META_COMPS.filter((c) => c.id !== absent));
  const gone = buildPageSeo({ pathname: compPath(absent), origin, comps: live });
  assert.equal(gone.status, 200);
  assert.match(gone.robots, /^noindex/);
  const kept = buildPageSeo({ pathname: compPath(twin), origin, comps: live });
  assert.match(kept.robots, /^index/);
  assert.notEqual(gone.title, kept.title);
  const xml = buildLocaleSitemapXml(origin, 'vi', live) ?? '';
  assert.ok(!xml.includes(`${compPath(absent)}<`));
  assert.ok(xml.includes(`${compPath(twin)}<`));
  // No two comp pages share a <title>, with or without a live list, in VI and EN
  for (const comps of [undefined, live]) {
    for (const lang of ['vi', 'en'] as const) {
      const titles = META_COMPS.map((c) => buildPageSeo({ pathname: compPath(c.id, lang), origin, comps }).title);
      assert.equal(new Set(titles).size, titles.length, `${lang} ${comps ? 'live' : 'bundled'}: ${titles.filter((t, i) => titles.indexOf(t) !== i)}`);
    }
  }
});

test('comp numbers name the server they come from', () => {
  const live = liveComps();
  const id = live[0].id;
  const global = buildPageSeo({ pathname: compPath(id), origin, comps: live, sync: { matchesSampled: 1, lastSyncAt: null, region: 'GLOBAL' } });
  assert.match(global.description + global.bodyHtml, /toàn cầu/);
  const vn = buildPageSeo({ pathname: compPath(id, 'en'), origin, comps: live, sync: { matchesSampled: 1, lastSyncAt: null, region: 'VN2' } });
  assert.match(vn.bodyHtml, /VN2 server/);
});

test('/team-builder, /tools and /roll-academy carry WebApplication JSON-LD in every locale, no rating and no FAQPage', () => {
  for (const tab of ['builder', 'tools', 'rollAcademy'] as const) {
    for (const lang of ['vi', 'en', 'ko'] as const) {
      const seo = buildPageSeo({ pathname: viPath({ tab, detail: null }, lang), origin });
      const app = seo.jsonLd.find((n) => n['@type'] === 'WebApplication');
      assert.ok(app, `${lang} ${tab}`);
      assert.equal(app.applicationCategory, 'GameApplication');
      assert.equal(app.operatingSystem, 'Web');
      assert.equal((app.offers as { price: string }).price, '0');
      assert.ok(app.name && app.url && app.inLanguage);
      assert.ok(!('aggregateRating' in app) && !('review' in app));
      assert.ok(!seo.jsonLd.some((n) => n['@type'] === 'FAQPage'));
    }
  }
  assert.ok(!buildPageSeo({ pathname: '/', origin }).jsonLd.some((n) => n['@type'] === 'WebApplication' || n['@type'] === 'FAQPage'));
});

test('no "#" before an average placement anywhere in the server copy (DESIGN.md)', () => {
  const comps = liveComps();
  const units = tftData.champions.filter((c) => !c.isSummon).slice(0, 5).map((c, i): EntityStatRow => ({
    id: c.apiName, entityType: 'units', tier: 'S', games: 500, avgPlace: 3.9 + i / 10, placeDelta: 0, top4Rate: 60, winRate: 20, pickRate: 10, placeHist: [], topPairings: [],
  }));
  const sync: SeoSyncInfo = { matchesSampled: 1000, lastSyncAt: '2026-12-10T01:00:00Z', windowDays: 7, entityStats: { units, items: [], augments: [] } };
  const pages = ['/', '/en', '/ko', viPath({ tab: 'comps', detail: null, faq: true }), viPath({ tab: 'comps', detail: null, faq: true }, 'en'), compPath(comps[0].id), compPath(comps[0].id, 'en')];
  for (const pathname of pages) {
    const seo = buildPageSeo({ pathname, origin, comps, sync });
    const all = `${seo.description} ${textOf(seo.bodyHtml)} ${JSON.stringify(seo.jsonLd)}`;
    assert.doesNotMatch(all, /#\d\.\d\d/, pathname);
  }
  const player = buildPageSeo({
    pathname: '/en/players/kr/deafen-dnd', origin, playerIndexable: true,
    player: { riotId: 'deafen#dnd', region: 'KR', games: 30, avgPlace: 3.12, top4Rate: 70, winRate: 40, recentPlacements: [1, 2], topComps: [{ id: comps[0].id, avgPlace: 3.4 }], topUnits: [] } as never,
  });
  assert.doesNotMatch(`${player.description} ${textOf(player.bodyHtml)}`, /#\d\.\d\d/);
});

test('augment pages list the comps whose guide picks them, and only when there is one; no promise in the snippet', () => {
  const picked = META_COMPS.flatMap((c) => c.bestAugments ?? []).find((id) => tftData.augments.some((a) => a.apiName === id));
  const notPicked = tftData.augments.find((a) => a.desc.length >= 40 && !META_COMPS.some((c) => c.bestAugments?.includes(a.apiName)));
  assert.ok(picked && notPicked);
  const owner = META_COMPS.find((c) => c.bestAugments?.includes(picked))!;
  for (const comps of [undefined, liveComps(META_COMPS.filter((c) => c.id !== owner.id))]) {
    const seo = buildPageSeo({ pathname: pathOf('vi', 'augment', picked), origin, comps });
    assert.match(seo.bodyHtml, /Đội hình dùng /);
    assert.ok(seo.bodyHtml.includes(`href="${compPath(owner.id)}"`), 'links the comp guide');
  }
  for (const lang of ['vi', 'en'] as const) {
    const seo = buildPageSeo({ pathname: pathOf(lang, 'augment', notPicked.apiName), origin });
    assert.doesNotMatch(seo.bodyHtml, /Đội hình dùng |Comps that use /);
    assert.doesNotMatch(seo.description, /đội hình hợp với lõi|comps that fit/i);
  }
});

test('the sample behind the numbers: home lead, FAQ, llms.txt and Dataset; nothing when unknown', async () => {
  const { buildLlmsTxt } = await import('../src/lib/seo/page-seo');
  const comps = liveComps();
  const sync: SeoSyncInfo = { matchesSampled: 127_310, lastSyncAt: '2026-12-10T01:00:00Z', windowDays: 7 };
  const home = buildPageSeo({ pathname: '/', origin, comps, sync });
  assert.match(textOf(home.bodyHtml), /Dựa trên 127\.310 trận xếp hạng trong 7 ngày gần nhất\./);
  const dataset = home.jsonLd.find((n) => n['@type'] === 'Dataset')!;
  assert.equal(dataset.temporalCoverage, '2026-12-03T01:00:00Z/2026-12-10T01:00:00Z');
  assert.match(String(dataset.measurementTechnique), /127\.310/);
  const faq = buildPageSeo({ pathname: viPath({ tab: 'comps', detail: null, faq: true }, 'en'), origin, comps, sync: { ...sync, region: 'GLOBAL' } });
  assert.match(JSON.stringify(faq.jsonLd), /Based on 127,310 ranked matches across all servers from the last 7 days\./);
  assert.match(buildLlmsTxt(origin, comps, [], sync), /Based on 127,310 ranked matches from the last 7 days\./);

  // /stats rows are a capped, unweighted 7-day board sample: the tier list's weighted 7-day count is not theirs
  const weighted: SeoSyncInfo = { matchesSampled: 312_000, lastSyncAt: '2026-12-10T01:00:00Z', windowDays: 7, weightedWindow: true };
  const explorer = buildPageSeo({ pathname: viPath({ tab: 'explorer', detail: null }), origin, comps, sync: weighted });
  const explorerSet = explorer.jsonLd.find((n) => n['@type'] === 'Dataset')!;
  assert.ok(explorerSet, 'explorer Dataset');
  assert.ok(!('temporalCoverage' in explorerSet) && !('measurementTechnique' in explorerSet));
  assert.equal(explorerSet.dateModified, '2026-12-10T01:00:00Z');
  const weightedHome = buildPageSeo({ pathname: '/', origin, comps, sync: weighted });
  assert.match(String(weightedHome.jsonLd.find((n) => n['@type'] === 'Dataset')!.measurementTechnique), /7 ngày gần nhất, trận mới được tính nặng hơn/);

  const bare = buildPageSeo({ pathname: '/', origin, comps, sync: { matchesSampled: 0, lastSyncAt: null } });
  assert.doesNotMatch(textOf(bare.bodyHtml), /Dựa trên/);
  assert.ok(!('temporalCoverage' in bare.jsonLd.find((n) => n['@type'] === 'Dataset')!));
  assert.doesNotMatch(buildLlmsTxt(origin, comps, [], null), /Based on/);
});

test('the FAQ "best champions" answer leaves out 7-cost and unlock-only champions', async () => {
  const { buildHomeFaq } = await import('../src/lib/seo/home-faq');
  const unlock = tftData.champions.filter((c) => !c.isSummon && (c.cost >= 7 || c.unlockCondition));
  const shop = tftData.champions.filter((c) => !c.isSummon && c.cost < 7 && !c.unlockCondition);
  if (!unlock.length) return;
  const row = (id: string, avgPlace: number): EntityStatRow => ({
    id, entityType: 'units', tier: 'S', games: 500, avgPlace, placeDelta: 0, top4Rate: 60, winRate: 20, pickRate: 5, placeHist: [], topPairings: [],
  });
  const units = [...unlock.map((c, i) => row(c.apiName, 2 + i / 100)), ...shop.slice(0, 3).map((c, i) => row(c.apiName, 4 + i / 10))];
  const faq = buildHomeFaq({ lang: 'en', comps: liveComps(), patch: '19.1', matchesSampled: 1000, units }) ?? [];
  const answer = faq.find((f) => /champions perform best/.test(f.question))!.answer;
  for (const c of unlock) assert.ok(!answer.includes(`${c.nameEn || c.name} (`), `${c.nameEn} named`);
  assert.ok(answer.includes(shop[0].nameEn || shop[0].name));
});

test('server news: foreign hubs list readable articles only; dates and official sources follow the page language', () => {
  const auto = (slug: string, langs: string[]) => ({
    slug, title: `Bài ${slug}`, description: 'Mô tả.', category: 'patch' as const, publishedAt: '2026-12-08', cover: '/art/x.webp', coverLabel: 'x', langs,
  });
  const hub = buildPageSeo({ pathname: viPath({ tab: 'comps', detail: null, news: { slug: null } }, 'en'), origin, autoArticles: [auto('auto-chua-dich', []), auto('auto-da-dich', ['en'])] });
  assert.ok(hub.bodyHtml.includes('/en/news/auto-da-dich'));
  assert.ok(!hub.bodyHtml.includes('auto-chua-dich'));
  assert.doesNotMatch(JSON.stringify(hub.jsonLd), /"url":"https:\/\/metatft\.cc\/news\//);
  const viHub = buildPageSeo({ pathname: viPath({ tab: 'comps', detail: null, news: { slug: null } }), origin, autoArticles: [auto('auto-chua-dich', [])] });
  assert.ok(viHub.bodyHtml.includes('/news/auto-chua-dich'));

  const en = buildPageSeo({ pathname: viPath({ tab: 'comps', detail: null, news: { slug: 'ban-cap-nhat-dtcl-19-1' } }, 'en'), origin });
  assert.match(textOf(en.bodyHtml), /Dec 2, 2026/);
  assert.doesNotMatch(textOf(en.bodyHtml), /02\/12\/2026/);
  assert.doesNotMatch(en.bodyHtml, /\/vi-vn\//);
  const vi = buildPageSeo({ pathname: viPath({ tab: 'comps', detail: null, news: { slug: 'ban-cap-nhat-dtcl-19-1' } }), origin });
  assert.match(textOf(vi.bodyHtml), /02\/12\/2026/);
});

test('the weighted window says newer games and post-balance-patch games count for more (P2-3)', () => {
  assert.equal(
    sampleSentence('vi', 412_000, 3, 'VN2', true),
    'Dựa trên 412.000 trận xếp hạng ở máy chủ VN2 trong 3 ngày gần nhất, trận mới được tính nặng hơn (trọng số giảm một nửa sau mỗi ngày, trận trước bản cân bằng gần nhất chỉ tính 1/4).'
  );
  assert.match(
    sampleSentence('en', 412_000, 3, undefined, true),
    /from the last 3 days, newer games counting for more \(the weight halves every day, and games before the latest balance mid-patch count for a quarter\)\.$/
  );
  // The 7-day board sample is not weighted: same day count, no weighting claim
  assert.doesNotMatch(sampleSentence('vi', 127_310, 7), /nặng hơn/);
});

test('the served HTML links the pages that are no tab (bài dị, ladder, universe, contact, legal)', () => {
  const vi = buildPageSeo({ pathname: '/champions', origin: 'https://metatft.cc' }).bodyHtml;
  for (const path of ['/bai-di', '/leaderboards', '/universe', '/lien-he', '/legal']) assert.ok(vi.includes(`href="${path}"`), path);
  assert.match(vi, /href="\/"[^>]*>Meta TFT/);
  const en = buildPageSeo({ pathname: '/en/champions', origin: 'https://metatft.cc' }).bodyHtml;
  for (const path of ['/en/offbeat-comps', '/en/leaderboards', '/en/universe', '/en/contact', '/en/legal']) assert.ok(en.includes(`href="${path}"`), path);
});

const pageText = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');

test('/items answers "cách ghép đồ đtcl" in words: H1, every recipe under both of its components (01/01/2027)', () => {
  const seo = buildPageSeo({ pathname: '/items', origin });
  const text = pageText(seo.bodyHtml);
  assert.match(seo.title, /^Cách Ghép Đồ ĐTCL Mùa \d+/);
  assert.match(text, /Cách ghép đồ ĐTCL Mùa \d+/);
  assert.match(text, /DTCL/);
  const names = new Map(tftData.items.map((i) => [i.apiName, i.name]));
  const built = tftData.items.filter((i) => (i.category === 'craftable' || i.category === 'emblem') && i.composition.length === 2);
  for (const it of built) {
    const [a, b] = it.composition.map((id) => names.get(id)!);
    for (const other of new Set([a, b])) assert.ok(text.includes(`+ ${other} = ${it.name}`), `${other} → ${it.name}`);
  }
  // The visible page says the same H1 (it said "Trang bị ĐTCL Mùa 19", so the rendered page never said "ghép đồ")
  const page = readFileSync('src/components/database/DatabasePage.tsx', 'utf8');
  assert.ok(page.includes("items: tx('TFT Set {set} item recipes', 'Cách ghép đồ ĐTCL Mùa {set}'"));
});

test('the item guide names real recipes: Spatula and Frying Pan', () => {
  const of = (...ids: string[]) => tftData.items.find((i) => i.composition.length === 2 && [...i.composition].sort().join() === [...ids].sort().join());
  const [S, P] = ['TFT_Item_Spatula', 'TFT_Item_FryingPan'];
  const plain = (s: string) => s.replace(/['’]/g, ''); // the data writes "Tacticians Crown"
  for (const [lang, key] of [['vi', 'name'], ['en', 'nameEn']] as const) {
    const answer = toolPageGuide(lang, 'items')!.faq.at(-1)!.answer;
    const order = [of(S, P), of(S, S), of(P, P)].map((i) => plain(answer).indexOf(plain(i![key]!)));
    assert.ok(order.every((at, n) => at >= 0 && (n === 0 || at > order[n - 1])), `${lang}: ${order.join()} ${answer}`);
  }
});

test('/augments and /bai-di carry their guide in the served HTML, vi and en only', () => {
  for (const [path, en, ko, key] of [['/augments', '/en/augments', '/ko/augments', 'augments'], ['/bai-di', '/en/offbeat-comps', '/ko/offbeat-comps', 'offbeat']] as const) {
    for (const [pathname, lang] of [[path, 'vi'], [en, 'en']] as const) {
      const text = pageText(buildPageSeo({ pathname, origin }).bodyHtml);
      for (const f of toolPageGuide(lang, key)!.faq) assert.ok(text.includes(f.answer), `${pathname}: ${f.question}`);
      assert.doesNotMatch(text, /undefined|NaN/, pathname);
    }
    assert.ok(!pageText(buildPageSeo({ pathname: ko, origin }).bodyHtml).includes('DTCL'));
  }
  assert.match(buildPageSeo({ pathname: '/augments', origin }).title, /^Lõi ĐTCL Mùa \d+/);
});

test('a trait page lists its comps in the served HTML and is titled "Đội Hình …"; one no comp activates is not', () => {
  let withComps = 0;
  for (const t of tftData.traits) {
    const { pathname } = buildSitePath({ lang: 'vi', tab: 'database', detail: { kind: 'trait', id: t.apiName } });
    const seo = buildPageSeo({ pathname, origin, comps: META_COMPS });
    if (seo.status !== 200) continue;
    const listed = seo.bodyHtml.includes(`>${escapeHtml(`Đội hình ${t.name}`)}</h2>`);
    assert.equal(seo.title.startsWith('Đội Hình '), listed, `${t.name}: ${seo.title}`);
    // The browser rebuilds the head without the live comps: same title
    assert.equal(buildPageSeo({ pathname, origin }).title, seo.title, t.name);
    if (listed) withComps++;
  }
  assert.ok(withComps >= 20, `${withComps} trait pages with comps`);
});
