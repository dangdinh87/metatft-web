// The inline script of index.html that asks for the home page's comps before the bundle is in, and the app that
// takes the answer: same URL, once, and never a stand-in for a different server, rank or language.
// Run: npm run test:early-comps
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fetchMetaComps } from '../src/utils/apiClient';
import { defaultRegionForVisitor } from '../src/lib/geo/ip-locale-redirect';

const html = readFileSync('index.html', 'utf8');
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!).find((s) => s.includes('__earlyComps ='))!;

interface Visit { path?: string; search?: string; saved?: string | null; languages?: string[]; ua?: string }
function boot({ path = '/', search = '', saved = null, languages = ['vi-VN'], ua = 'Safari' }: Visit) {
  const asked: string[] = [];
  const window: { __earlyComps?: { url: string; at: number; res: Promise<Response> } } = {};
  const fetchStub = (url: string) => (asked.push(url), Promise.resolve(answer('early')));
  new Function('window', 'location', 'localStorage', 'navigator', 'fetch', script)(
    window, { pathname: path, search }, { getItem: () => saved }, { languages, language: languages[0], userAgent: ua }, fetchStub
  );
  return { asked, early: window.__earlyComps };
}
const answer = (id: string, status = 200) =>
  new Response(JSON.stringify({ comps: [{ id, units: [] }] }), { status, headers: { 'content-type': 'application/json' } });
const g = globalThis as typeof globalThis & { __earlyComps?: unknown };

test('the script is there and guesses the server the app would pick', () => {
  assert.ok(script);
  for (const v of [{ languages: ['vi-VN'] }, { languages: ['ja-JP', 'vi'] }, { languages: ['ja-JP'], ua: 'Zalo ZaloLanguage/vn' }]) {
    const region = defaultRegionForVisitor('JP', v.languages, v.ua ?? 'Safari');
    assert.deepEqual(boot(v).asked, [`/api/tft/comps?region=${region}&tier=AUTO&lang=vi`]);
  }
  assert.deepEqual(boot({ saved: 'KR' }).asked, ['/api/tft/comps?region=KR&tier=AUTO&lang=vi']);
});

test('no guess when the app might show something else', () => {
  assert.deepEqual(boot({ languages: ['en-US'] }).asked, []);
  assert.deepEqual(boot({ languages: ['pt-BR', 'evi'] }).asked, []);
  for (const path of ['/stats', '/en', '/bai-di']) assert.deepEqual(boot({ path }).asked, [], path);
  for (const search of ['?region=KR', '?tier=MASTER', '?utm=1&ranks=4,7', '?set=18', '?comp=x']) assert.deepEqual(boot({ search }).asked, [], search);
  assert.equal(boot({ search: '?utm_source=zalo&fbclid=1' }).asked.length, 1);
});

test('the app takes the early answer once, for the same URL only', async () => {
  const real = globalThis.fetch;
  const asked: string[] = [];
  globalThis.fetch = ((url: string) => (asked.push(url), Promise.resolve(answer('late')))) as typeof fetch;
  try {
    g.__earlyComps = boot({}).early;
    assert.equal((await fetchMetaComps({ region: 'KR', lang: 'vi' })).comps[0]!.id, 'late');
    assert.equal(asked.length, 1, 'another server is asked for normally');
    assert.equal((await fetchMetaComps({ region: 'VN2', lang: 'vi' })).comps[0]!.id, 'early');
    assert.equal(asked.length, 1);
    assert.equal(g.__earlyComps, undefined);
    // A failed or expired early answer: the normal request
    g.__earlyComps = { url: '/api/tft/comps?region=JP1&tier=AUTO&lang=vi', at: Date.now(), res: Promise.reject(new Error('offline')) };
    assert.equal((await fetchMetaComps({ region: 'JP1', lang: 'vi' })).comps[0]!.id, 'late');
    g.__earlyComps = { url: '/api/tft/comps?region=NA1&tier=AUTO&lang=vi', at: Date.now(), res: Promise.resolve(answer('x', 503)) };
    assert.equal((await fetchMetaComps({ region: 'NA1', lang: 'vi' })).comps[0]!.id, 'late');
    g.__earlyComps = { url: '/api/tft/comps?region=EUW1&tier=AUTO&lang=vi', at: Date.now() - 3_600_000, res: Promise.resolve(answer('old')) };
    assert.equal((await fetchMetaComps({ region: 'EUW1', lang: 'vi' })).comps[0]!.id, 'late');
  } finally {
    globalThis.fetch = real;
    delete g.__earlyComps;
  }
});
