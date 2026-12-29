// The site's own counter (worker/event-counter.ts, src/lib/track-beacon.ts) and the video links (worker/video-links.ts):
// what is counted, what never is, and where a video link may lead.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countedPath, isBot, readCountBody, sourceOf, vnDay, writeCounts, type AnalyticsEngineLike } from '../worker/event-counter';
import { readVideoTarget, safeSitePath, videoLocation } from '../worker/video-links';
import { countEvent, countPageError, errorLabel, flushCounts } from '../src/lib/track-beacon';
import type { DbAdapter } from '../src/lib/db/adapter';

const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605 Mobile/15E148';
const visitor = (over = {}) => ({ ip: '14.161.1.2', userAgent: PHONE, country: 'VN', ...over });
function sink() {
  const points: Array<{ indexes?: string[]; blobs?: (string | null)[]; doubles?: number[] }> = [];
  return { points, engine: { writeDataPoint: (p) => void points.push(p) } as AnalyticsEngineLike };
}
const row = (name: 'comp_open' | 'visit', item = '') => ({ name, item, place: '', detail: '' });

test('a request keeps known actions only, and never more than a batch', () => {
  const body = readCountBody({ path: '/comps/x', ref: 'https://www.facebook.com/', rows: [['comp_open', 'graves', 'list', ''], ['made_up', 'x'], ['video_open', 'x'], 'junk', ['visit']] });
  assert.deepEqual(body?.rows.map((r) => r.name), ['comp_open', 'visit']);
  assert.deepEqual(body?.rows[0], { name: 'comp_open', item: 'graves', place: 'list', detail: '' });
  assert.equal(readCountBody({ path: '/', rows: Array(50).fill(['visit']) })?.rows.length, 20);
  for (const bad of [null, 'x', {}, { path: 'https://evil', rows: [['visit']] }, { path: '/', rows: [] }]) assert.equal(readCountBody(bad), null);
});

test('whose player page it was is never kept, nor text that is not an id', () => {
  for (const [path, kept] of [
    ['/players/vn2/Ten%20Nguoi-VN2', '/players'], ['/en/players/vn2/a-b', '/en/players'], ['/ky-thu/vn2/a-b', '/ky-thu'], ['/zh-tw/PLAYERS/kr/a-b', '/zh-tw/PLAYERS'],
    ['/players', '/players'], ['/players/', '/players'], ['/comps/graves', '/comps/graves'], ['/ko/bai-di', '/ko/bai-di'],
  ]) assert.equal(countedPath(path), kept);
  assert.equal(readCountBody({ path: '/players/vn2/a-b', rows: [['player_refresh']] })?.path, '/players');
  const items = readCountBody({ path: '/', rows: [['comp_open', '<b>x</b>'], ['comp_open', 'offbeat-7-heartsteel_1'], ['page_error', "TypeError: reading 'id'"]] });
  assert.deepEqual(items?.rows.map((r) => r.item), ['', 'offbeat-7-heartsteel_1', "TypeError: reading 'id'"]);
});

test('one person has one code a day, another tomorrow; the address is nowhere in the row', async () => {
  const { points, engine } = sink();
  const at = Date.parse('2026-12-29T03:00:00Z');
  const ctx = { path: '/ko/comps/x', referrer: '', visitor: visitor(), salt: 's' };
  await writeCounts(engine, [row('comp_open', 'graves')], { ...ctx, nowMs: at });
  await writeCounts(engine, [row('visit')], { ...ctx, nowMs: at + 3_600_000 });
  await writeCounts(engine, [row('visit')], { ...ctx, nowMs: at + 86_400_000 });
  await writeCounts(engine, [row('visit')], { ...ctx, visitor: visitor({ ip: '14.161.1.3' }), nowMs: at });
  const people = points.map((p) => p.blobs![4]);
  assert.match(people[0]!, /^[0-9a-f]{16}$/);
  assert.equal(people[0], people[1]);
  assert.notEqual(people[0], people[2]);
  assert.notEqual(people[0], people[3]);
  assert.ok(!JSON.stringify(points).includes('14.161'));
  assert.deepEqual(points[0].blobs!.toSpliced(4, 1), ['comp_open', 'graves', '', '', 'VN', 'mobile', 'ko', '/ko/comps/x', '', '2026-12-29']);
  assert.deepEqual([points[0].indexes, points[0].doubles], [['comp_open'], [1]]);
});

test('no person code for Europe, an unknown country or a missing salt; bots are not counted', async () => {
  const { points, engine } = sink();
  const ctx = { path: '/', referrer: '', salt: 's' as string | undefined };
  await writeCounts(engine, [row('visit')], { ...ctx, visitor: visitor({ country: 'DE' }) });
  await writeCounts(engine, [row('visit')], { ...ctx, visitor: visitor({ country: '' }) });
  await writeCounts(engine, [row('visit')], { ...ctx, visitor: visitor(), salt: undefined });
  assert.deepEqual(points.map((p) => p.blobs![4]), ['', '', '']);
  for (const userAgent of ['', 'facebookexternalhit/1.1', 'Mozilla/5.0 HeadlessChrome/140']) {
    assert.equal(isBot(userAgent), true);
    assert.equal(await writeCounts(engine, [row('visit')], { ...ctx, visitor: visitor({ userAgent }) }), 0);
  }
  assert.equal(await writeCounts(undefined, [row('visit')], { ...ctx, visitor: visitor() }), 0);
});

test('the source is read from the referrer, or from the in-app browser', () => {
  assert.equal(sourceOf('https://l.facebook.com/l.php?u=x', PHONE), 'facebook');
  assert.equal(sourceOf('', `${PHONE} [FBAN/FBIOS;FBAV/500]`), 'facebook');
  assert.equal(sourceOf('', `${PHONE} musical_ly_2026 BytedanceWebview`), 'tiktok');
  assert.equal(sourceOf('https://www.google.com.vn/', PHONE), 'google');
  assert.equal(sourceOf('https://metatft.cc/items', PHONE), '');
  assert.equal(sourceOf('not a url', PHONE), '');
  assert.equal(vnDay(Date.parse('2026-12-28T17:30:00Z')), '2026-12-29');
});

const db = (rows: Record<string, string>) =>
  ({ queryFirst: async (_sql: string, [slug]: [string]) => (rows[slug] ? { to_path: rows[slug] } : null) }) as unknown as DbAdapter;

test('a video link opens a page of this site and nothing else', async () => {
  const links = db({ smeech: '/champions/smeech#mo-khoa', evil: 'https://evil.example', evil2: '//evil.example', evil3: '/\\evil.example' });
  const target = await readVideoTarget(links, 'Smeech');
  assert.deepEqual(target, { slug: 'smeech', to: '/champions/smeech#mo-khoa' });
  assert.equal(videoLocation(target!, 'facebook'), '/champions/smeech?utm_source=facebook&utm_medium=video&utm_campaign=smeech#mo-khoa');
  assert.equal(videoLocation({ slug: 'a', to: '/stats?type=items' }, ''), '/stats?type=items&utm_source=video&utm_medium=video&utm_campaign=a');
  for (const slug of ['evil', 'evil2', 'evil3']) assert.equal((await readVideoTarget(links, slug))?.to, '/');
  assert.equal(await readVideoTarget(links, 'khong-co'), null);
  assert.equal(await readVideoTarget(links, "x' OR 1=1"), null);
  assert.equal(safeSitePath('/items/a-b?x=1&y=2'), '/items/a-b?x=1&y=2');
});

test('browser: actions leave together, only on metatft.cc; the same error is told once', () => {
  const sent: Array<{ path: string; rows: string[][] }> = [];
  const scope = globalThis as Record<string, unknown>;
  const setNavigator = (value: unknown) => Object.defineProperty(globalThis, 'navigator', { value, configurable: true });
  setNavigator({ sendBeacon: (_url: string, body: string) => (sent.push(JSON.parse(body)), true) });
  scope.document = { referrer: 'https://www.facebook.com/' };
  scope.window = { location: { hostname: 'localhost', pathname: '/' } };
  countEvent('comp_open', { item: 'graves' });
  flushCounts();
  assert.equal(sent.length, 0);
  scope.window = { location: { hostname: 'metatft.cc', pathname: '/bai-di' } };
  countEvent('comp_open', { item: 'graves' });
  countEvent('comp_pin', { action: 'pin', item: 'ahri' });
  countPageError(new TypeError("Cannot read 'x' of 12 at https://metatft.cc/a.js"), 'page');
  countPageError(new TypeError("Cannot read 'x' of 99 at https://metatft.cc/b.js"), 'page');
  flushCounts();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].path, '/bai-di');
  assert.deepEqual(sent[0].rows, [['comp_open', 'graves', '', ''], ['comp_pin', 'ahri', '', 'pin'], ['page_error', "TypeError: Cannot read 'x' of # at <url>", 'page', '']]);
  assert.equal(errorLabel('x'.repeat(500)).length, 120);
  delete scope.window;
  delete scope.document;
});
