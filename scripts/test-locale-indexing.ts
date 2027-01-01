/**
 * Which languages search engines may index the champion, item, trait and augment pages in (owner, 02/01/2027: ko, ja,
 * zh-tw, pt-br and es join vi and en; th and id wait), and that an opened page carries its own text in its own language.
 * Google left the one-line augment and item pages out ("Crawled – currently not indexed") until they had a guide.
 * Run: npm run test:locale-indexing
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { tftData } from '../src/data/gameData';
import { META_COMPS } from '../src/data/metaComps';
import { PARTIAL_ENTITY_TABLES } from '../src/lib/i18n/entity-locale-partial';
import { getEntityLocaleTable } from '../src/lib/i18n/entity-locale-tables';
import { entityPageGuide } from '../src/lib/seo/entity-page-guides';
import { buildLocaleSitemapXml, buildPageSeo, setEntityDataProbe, type SeoSyncInfo } from '../src/lib/seo/page-seo';
import type { SiteLang } from '../src/lib/seo/site-config';
import type { EntityStatRow } from '../src/types/tft';

const origin = 'https://metatft.cc';
const OPEN = ['ko', 'ja', 'zh-tw', 'pt-br', 'es'] as const;
const CLOSED = ['th', 'id'] as const;
const DENSE: readonly SiteLang[] = ['ko', 'ja', 'zh-tw'];

// The Worker's own answer (worker/index.ts)
setEntityDataProbe((lang, setNumber) => {
  const table = getEntityLocaleTable(lang, setNumber);
  return table !== null && !table.partial;
});

/** Every item with a large sample, so each item page prints its numbers */
const sync = {
  matchesSampled: 1000,
  lastSyncAt: '2027-01-02T00:00:00Z',
  entityStats: {
    units: [],
    augments: [],
    items: tftData.items.map(
      (x, i): EntityStatRow => ({
        id: x.apiName, entityType: 'items', tier: 'A', games: 900, avgPlace: 4 + (i % 5) / 10, placeDelta: (i % 5) / 10 - 0.2,
        top4Rate: 55.5, winRate: 14.2, pickRate: 20, placeHist: [], topPairings: [],
      })
    ),
  },
} as unknown as SeoSyncInfo;

const locsOf = (lang: string) =>
  [...(buildLocaleSitemapXml(origin, lang, META_COMPS, [], sync) ?? '').matchAll(/<loc>https:\/\/metatft\.cc([^<]*)<\/loc>/g)].map((m) => m[1]);
const DETAIL = /^\/[a-z-]+\/(champions|items|traits|augments)\/[^/]+$/;
const details = (lang: string) => locsOf(lang).filter((p) => DETAIL.test(p));
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const pageOf = (pathname: string) => buildPageSeo({ pathname, origin, comps: META_COMPS, sync, entityTables: (l: SiteLang) => getEntityLocaleTable(l, tftData.setNumber) });
const pages = new Map(['en', ...OPEN].map((lang) => [lang, details(lang).map((path) => ({ path, seo: pageOf(path) }))]));

test('the generated list keeps only Thai and Indonesian out', () => {
  assert.deepEqual([...PARTIAL_ENTITY_TABLES].sort(), ['19:id', '19:th']);
});

test('the sitemap of an open language lists the same detail pages as English, a closed one none', () => {
  const en = details('en').map((p) => p.slice('/en'.length));
  assert.ok(en.length > 500, String(en.length));
  for (const lang of OPEN) assert.equal(details(lang).length, en.length, lang);
  for (const lang of CLOSED) assert.deepEqual(details(lang), [], lang);
});

test('an open page is indexed, points at itself and names every open language', () => {
  const langs = ['vi', 'en', ...OPEN].sort();
  for (const lang of OPEN) {
    for (const path of ['champions', 'items', 'traits', 'augments'].flatMap((kind) => [`/${lang}/${kind}`, details(lang).find((p) => p.includes(`/${kind}/`))!])) {
      const seo = pageOf(path);
      assert.equal(seo.status, 200, path);
      assert.match(seo.robots, /^index/, path);
      assert.equal(seo.canonical, origin + path);
      assert.deepEqual([...seo.hreflangLangs].sort(), langs, path);
    }
  }
  for (const lang of CLOSED) for (const kind of ['champions', 'augments']) assert.match(pageOf(`/${lang}/${kind}`).robots, /^noindex/, lang);
});

test('titles and descriptions: one per page, never the English one', () => {
  for (const lang of OPEN) {
    const own = pages.get(lang)!;
    for (const field of ['title', 'description'] as const) {
      const seen = new Map<string, string>();
      const english = new Set(pages.get('en')!.map((p) => p.seo[field]));
      for (const { path, seo } of own) {
        assert.ok(!seen.has(seo[field]), `${path} and ${seen.get(seo[field])}: ${seo[field]}`);
        assert.ok(!english.has(seo[field]), `${path}: ${seo[field]}`);
        seen.set(seo[field], path);
      }
    }
  }
});

test('search snippets: no doubled full stop, and the words Riot uses in that client', () => {
  // Riot's patch notes, counted 02/01/2027: pt-br "aprimoramento" 35 to 1, "característica" 40 to 0; zh-tw 增幅裝置 32 to 0
  const wrong: Partial<Record<string, RegExp>> = { 'pt-br': /\btraços?\b|\baumentos? (?:de (?:TFT|Prata|Ouro)|Prismático)/i, 'zh-tw': /強化符文|光輝/, ja: /光り輝く/ };
  for (const lang of OPEN) {
    for (const { path, seo } of pages.get(lang)!) {
      const head = `${seo.title} ${seo.description}`;
      assert.doesNotMatch(head, /[。！？][.。]/, path);
      if (wrong[lang]) assert.doesNotMatch(`${head} ${textOf(seo.bodyHtml)}`, wrong[lang], path);
    }
  }
});

test('the effect text links the champions, traits and items it names, in scripts without spaces too', () => {
  const linked = (lang: string) => {
    const heading = `>${entityPageGuide(lang as SiteLang)!.mentioned}<`;
    return pages.get(lang)!.filter((p) => p.path.includes('/augments/') && p.seo.bodyHtml.includes(heading)).length;
  };
  const en = linked('en');
  for (const lang of OPEN) assert.ok(linked(lang) >= en * 0.75, `${lang}: ${linked(lang)} of ${en}`);
});

test('each kind of page carries about as much text as in English', () => {
  for (const kind of ['champions', 'items', 'traits', 'augments']) {
    const median = (lang: string) => {
      const sizes = pages.get(lang)!.filter((p) => p.path.includes(`/${kind}/`)).map((p) => textOf(p.seo.bodyHtml).length).sort((a, b) => a - b);
      return sizes[sizes.length >> 1];
    };
    // Korean, Japanese and Chinese say the same in about 35–55% of the characters
    for (const lang of OPEN) {
      const share = median(lang) / median('en');
      assert.ok(share >= (lang === 'zh-tw' ? 0.32 : DENSE.includes(lang) ? 0.45 : 0.9), `${lang} ${kind}: ${Math.round(share * 100)}% of English`);
    }
  }
});

test('no English or Vietnamese guide sentence on a page in another language', () => {
  const phrases = (lang: SiteLang) => {
    const g = entityPageGuide(lang)!;
    return [
      ...Object.values(g.augmentTierGuide), ...Object.values(g.augmentCategoryGuide), ...Object.values(g.augmentStageAdvice), ...Object.values(g.itemCategoryGuide),
      g.howToUse, g.whenOffered, g.mentioned, g.inGames, g.relatedItems, g.holders('§'), g.compsUsing('§'), g.relatedAugments('§', '§'), g.itemVsAverage(4), g.itemVsAverage(4, 4.2),
      g.itemVsAverage(4.2, 4.2), g.itemVsAverage(4.5, 4.2), g.augmentStages(['2-1']), g.emblemGrants('§', '§'), g.unitBuilds('§'), g.unitStats('§'),
    ];
  };
  for (const lang of OPEN) {
    const own = phrases(lang);
    assert.ok(own.every((p) => p.trim()), lang);
    for (const other of ['vi', 'en'] as const) assert.deepEqual(own.filter((p, i) => p === phrases(other)[i]), [], `${lang} vs ${other}`);
    if (DENSE.includes(lang)) for (const p of own) assert.doesNotMatch(p, /[a-z]{4,}/, `${lang}: ${p}`);
  }
  for (const lang of CLOSED) assert.equal(entityPageGuide(lang), null, lang);
});
