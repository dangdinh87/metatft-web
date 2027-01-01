// What Google and a first paint get in the 7 extra languages: no English left in the game text of the pages the
// Worker writes (off-meta comps, a comp, Set 19 unlocks, FAQ).
// Run: npm run test:localized-game-pages
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tftData } from '../src/data/gameData';
import { META_COMPS } from '../src/data/metaComps';
import { getEntityLocaleTable } from '../src/lib/i18n/entity-locale-tables';
import { buildPageSeo, type SeoSyncInfo } from '../src/lib/seo/page-seo';
import { LOCALES, SITE_LANGS, type SiteLang } from '../src/lib/seo/site-config';

const origin = 'https://metatft.cc';
const LANGS = SITE_LANGS.filter((l) => l !== 'vi' && l !== 'en');
const row = (e: { apiName: string }, i: number) => ({ id: e.apiName, games: 200, avgPlace: 3.9 + i / 50, top4Rate: 55, winRate: 14, pickRate: 3 });
const sync = {
  matchesSampled: 127310,
  windowDays: 7,
  weightedWindow: true,
  region: 'VN2',
  lastSyncAt: '2027-01-01T11:02:34Z',
  entityStats: { units: tftData.champions.slice(0, 30).map(row), items: tftData.items.slice(0, 60).map(row), augments: tftData.augments.slice(0, 5).map(row) },
} as unknown as SeoSyncInfo;
const comps = META_COMPS.slice(0, 6).map((c) => ({ ...c, gamesSampled: 300, lowSample: false, avgPlace: 4, top4Rate: 55, winRate: 13, pickRate: 4 }));
const page = (lang: SiteLang, path: string) =>
  buildPageSeo({ pathname: `/${lang}${path}`, origin, comps, sync, entityTables: (l: SiteLang) => getEntityLocaleTable(l, tftData.setNumber) } as Parameters<typeof buildPageSeo>[0]);
const textOf = (html: string) => html.replace(/<[^>]+>/g, '\n').replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"');
/** Sentences that only English has: three of its small words in one line. TFT words alone ("2-star carry") do not count */
const ENGLISH = /\b(?:the|and|with|you|your|from|then|into|when|every|while|that|this|are|is|of|to|for|at|it)\b/gi;
const englishLines = (text: string) => text.split('\n').filter((l) => (l.match(ENGLISH) ?? []).length >= 3);

for (const lang of LANGS) {
  test(`${lang}: off-meta comps, a comp, Set 19 and the FAQ have no English sentence`, () => {
    for (const path of ['/offbeat-comps', `/comps/${comps[0].id}`, '/set-19', '/faq']) {
      const seo = page(lang, path);
      assert.equal(seo.status, 200, path);
      assert.deepEqual(englishLines(textOf(seo.bodyHtml)).slice(0, 3), [], path);
      assert.doesNotMatch(textOf(seo.bodyHtml), /Leveling:|Item priority:|Carries: .*Carries|\{\w+\}/, path);
    }
  });
}

test('Korean: names, unlock conditions, FAQ and structured data in Korean', () => {
  const offbeat = textOf(page('ko', '/offbeat-comps').bodyHtml);
  assert.match(offbeat, /누누/);
  assert.match(textOf(page('ko', '/set-19').bodyHtml), /요구 사항: 7레벨/);
  const faq = page('ko', '/faq');
  assert.doesNotMatch(faq.bodyHtml, /<dl lang="en"/);
  const ld = faq.jsonLd.find((x) => x['@type'] === 'FAQPage') as { mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }> };
  assert.ok(ld.mainEntity.length >= 6);
  for (const q of ld.mainEntity) assert.match(q.name + q.acceptedAnswer.text, /[가-힣]/);
  assert.ok(ld.mainEntity.some((q) => q.acceptedAnswer.text.includes('127,310')));
  assert.equal(LOCALES.ko.hreflang, 'ko');
});

test('the English pages are as before', () => {
  const en = buildPageSeo({ pathname: '/en/offbeat-comps', origin });
  assert.match(textOf(en.bodyHtml), /Nunu alone dealt 22,000 damage/);
  assert.match(textOf(buildPageSeo({ pathname: '/en/faq', origin, comps, sync } as Parameters<typeof buildPageSeo>[0]).bodyHtml), /Every 10 minutes we pull ranked games/);
});
