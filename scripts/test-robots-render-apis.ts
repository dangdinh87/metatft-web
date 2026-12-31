// robots.txt must let crawlers fetch the data pages render with, and keep paid / write endpoints out.
// Matching follows Google's rules: the longest matching path wins, Allow wins a tie, `*` = any run, `$` = end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRobotsTxt } from '../src/lib/seo/page-seo';
import { isLikelyBot as isCrawlerUserAgent } from '../src/lib/geo/visitor-geo';

type Rule = { allow: boolean; path: string };

/** The rules `agent` obeys: its own group when it has one, else the `*` group (a named group replaces the general one). */
function rulesOf(txt: string, agent = '*'): Rule[] {
  const groups = new Map<string, Rule[]>();
  let current: Rule[] = [];
  for (const line of txt.split('\n').map((l) => l.trim())) {
    const ua = /^User-agent:\s*(\S+)/i.exec(line);
    if (ua) groups.set(ua[1].toLowerCase(), (current = []));
    const rule = /^(Allow|Disallow):\s*(\S+)/i.exec(line);
    if (rule) current.push({ allow: rule[1].toLowerCase() === 'allow', path: rule[2] });
  }
  return groups.get(agent.toLowerCase()) ?? groups.get('*') ?? [];
}

function matches(pattern: string, url: string): boolean {
  const re = new RegExp('^' + pattern.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
  return re.test(url);
}

function allowed(rules: Rule[], url: string): boolean {
  let best: Rule | null = null;
  for (const r of rules) {
    if (!matches(r.path, url)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return best ? best.allow : true;
}

const rules = rulesOf(buildRobotsTxt('https://metatft.cc'));

// Requests the pages make while rendering (logged from production pages, 10/12/2026)
const RENDER_FETCHES = [
  '/api/tft/comps?region=VN2&tier=AUTO&lang=vi',
  '/api/tft/stats?type=units&region=VN2&lang=en',
  '/api/tft/insights?kind=role-items&region=VN2&units=DA_Vi19%2CDA_Viego19',
  '/api/tft/insights?augment=DA_CraftedCrafting&kind=augment-stages&region=VN2',
  '/api/tft/tier-changes?region=VN2',
  '/api/tft/ladder-comps?region=VN2',
  '/api/tft/disabled-augments',
  '/api/tft/offbeat-likes',
  '/api/tft/player/VN2/n2r%238200?lang=vi',
  '/api/tft/rank-history?region=VN2&riotId=n2r%238200',
  '/api/riot/leaderboard?region=VN2&lang=vi',
  '/api/news/articles',
  '/api/news/articles?lang=en',
  '/api/news/articles/ban-cap-nhat-dtcl-19-1-ngay-8-12',
  '/api/news/midpatch/ban-cap-nhat-dtcl-19-1?lang=vi',
  '/api/news/official?lang=vi',
];

test('crawlers may fetch every API a page renders with', () => {
  for (const url of RENDER_FETCHES) assert.equal(allowed(rules, url), true, url);
});

test('paid, write and unlisted API endpoints stay blocked', () => {
  for (const url of ['/api/ai/leak-finder?lang=vi', '/api/ai/spot-analyze', '/api/tft/sync', '/api/assistant/chat', '/api/og/comp?x=1', '/api/img/profile-icon/29.jpg', '/api/riot/profile?region=VN2&riotId=a%23b']) {
    assert.equal(allowed(rules, url), false, url);
  }
});

test('pages stay crawlable, filtered page URLs stay blocked', () => {
  assert.equal(allowed(rules, '/'), true);
  assert.equal(allowed(rules, '/champions/vi'), true);
  assert.equal(allowed(rules, '/news/ban-cap-nhat-dtcl-19-1'), true);
  assert.equal(allowed(rules, '/?region=KR'), false);
  assert.equal(allowed(rules, '/stats?tier=MASTER'), false);
});

test('AhrefsBot skips the share cards and obeys every general rule; everyone else still reads the cards', () => {
  const txt = buildRobotsTxt('https://metatft.cc');
  const ahrefs = rulesOf(txt, 'AhrefsBot');
  // Its group replaces `*`: a rule left out would open that part of the site to it
  assert.deepEqual(ahrefs.filter((r) => r.path !== '/og/'), rules);
  const card = '/og/comp/vi/VN2/s19-a.png';
  assert.equal(allowed(ahrefs, card), false);
  for (const url of ['/', '/en/augments/fourcing', '/api/news/articles']) assert.equal(allowed(ahrefs, url), true, url);
  for (const agent of ['facebookexternalhit', 'Googlebot', 'bingbot']) assert.equal(allowed(rulesOf(txt, agent), card), true, agent);
});

test('crawler user agents are recognised, browsers are not', () => {
  assert.equal(isCrawlerUserAgent('Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'), true);
  assert.equal(isCrawlerUserAgent('Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)'), true);
  assert.equal(isCrawlerUserAgent('facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'), true);
  assert.equal(isCrawlerUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Zalo iOS/500 ZaloTheme/light ZaloLanguage/vi'), false);
  assert.equal(isCrawlerUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'), false);
  assert.equal(isCrawlerUserAgent(undefined), true);
});
