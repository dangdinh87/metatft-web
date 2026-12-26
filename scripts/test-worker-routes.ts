// Worker routing and caching decisions (audit P2-13, P2-29, P2-30, P3-18 / SEO #10, #12): unknown comp
// slugs, the sitemap's player list built by the cron, news reads that hit a D1 error, and which
// Cache-Control an /api answer leaves with. The Worker itself runs against an in-memory SQLite "D1",
// a fake asset store and a fake edge cache.
// Run (Node 24 for node:sqlite; the Worker imports resvg's wasm):
//   npx esbuild scripts/test-worker-routes.ts --bundle --platform=node --format=esm --target=es2022 --log-level=warning --loader:.wasm=binary --outfile=.cache/test-worker-routes.mjs && /opt/homebrew/bin/node --test .cache/test-worker-routes.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index';
import { META_COMPS, OFFBEAT_COMPS } from '../src/data/metaComps';
import { SETS, type SetInfo } from '../src/data/set-registry';
import type { DbAdapter } from '../src/lib/db/adapter';
import type { D1DatabaseLike, D1PreparedStatementLike } from '../src/lib/db/d1Adapter';
import { listIndexablePlayers, refreshIndexablePlayers, INDEXABLE_REFRESH_MS } from '../src/lib/seo/player-seo-data';
import { matchTemplates } from '../src/lib/clustering/archetype-signature-match';
import { buildSitePath, canonicalRedirectPath, parseSitePath, retiredDetailFallbackPath } from '../src/lib/seo/site-routes';
import { offbeatRowPath } from '../src/lib/seo/page-seo';
import { REGION_CODES } from '../src/types/tft';

// ---------------------------------------------------------------------------
// Unknown comp slugs (soft 404, SEO #12)
// ---------------------------------------------------------------------------

test('a comp slug that never had a page is a 404, not a redirect to the tier list', () => {
  assert.equal(retiredDetailFallbackPath('/comps/khong-ton-tai'), null);
  assert.equal(retiredDetailFallbackPath('/en/comps/some-old-comp'), null);
  assert.equal(retiredDetailFallbackPath('/comps/live'), null);
  // Entities keep their rule (only past-set slugs move)
  assert.equal(retiredDetailFallbackPath('/champions/khong-ton-tai'), null);
});

test('a comp id that once had a page still redirects: this set 302, a past set 301', () => {
  assert.deepEqual(retiredDetailFallbackPath('/comps/s19-mosher19-viego19'), { path: '/', permanent: false });
  assert.deepEqual(retiredDetailFallbackPath('/ko/comps/s19-swiftstriker19-jazz19-zeri19'), { path: '/ko', permanent: false });
  // Set 18 guide (git history): gone with its set
  assert.deepEqual(retiredDetailFallbackPath('/comps/blossom-9-emblem'), { path: '/', permanent: true });
  // Engine-made ids can't be listed: recognised by their form
  assert.deepEqual(retiredDetailFallbackPath('/en/comps/live-kda-evelynn'), { path: '/en', permanent: false });
  assert.deepEqual(retiredDetailFallbackPath('/comps/live-flex'), { path: '/', permanent: false });
  assert.deepEqual(retiredDetailFallbackPath('/comps/live-amumu19_uniquetrait-bard'), { path: '/', permanent: false });
});

test('a comp whose id holds "_" (trait API name "Alistar19_UniqueTrait") has a page like any other', () => {
  const id = 'live-alistar19_uniquetrait-alistar';
  const path = buildSitePath({ lang: 'vi', tab: 'comps', detail: { kind: 'comp', id } });
  assert.deepEqual(path, { pathname: `/comps/${id}`, fallbackDetail: false });
  assert.deepEqual(parseSitePath(`/en/comps/${id}`)?.detail, { kind: 'comp', id });
  assert.equal(parseSitePath('/comps/_x'), null);
  // Every id the matching can hand out (seeds and the added lineups) builds a page address
  for (const c of matchTemplates(META_COMPS))
    assert.equal(buildSitePath({ lang: 'vi', tab: 'comps', detail: { kind: 'comp', id: c.id } }).pathname, `/comps/${c.id}`);
});

test('a bài dị opened as a comp page goes to its row on /bai-di', () => {
  const id = OFFBEAT_COMPS[0].id;
  assert.equal(offbeatRowPath(`/comps/${id}`), `/bai-di?comp=${id}`);
  assert.equal(offbeatRowPath(`/en/comps/${id}`), `/en/offbeat-comps?comp=${id}`);
  assert.equal(offbeatRowPath('/comps/baidi-da-go-xuong'), '/bai-di');
  assert.equal(offbeatRowPath('/xx/comps/baidi-da-go-xuong'), null);
  assert.equal(offbeatRowPath(`/comps/${META_COMPS[0].id}`), null);
});

test('a name typed without its hyphens finds its page; made-up names stay 404', () => {
  assert.equal(canonicalRedirectPath('/champions/leesin'), '/champions/lee-sin');
  assert.equal(canonicalRedirectPath('/en/champions/MissFortune'), '/en/champions/miss-fortune');
  assert.equal(canonicalRedirectPath('/items/infinityedge'), '/items/infinity-edge');
  assert.equal(canonicalRedirectPath('/champions/lee-sin'), null);
  assert.equal(canonicalRedirectPath('/champions/khongtontai'), null);
});

test('every bundled comp id is in src/data/retired-comp-ids.json (its URL must outlive the guide)', () => {
  assert.ok(META_COMPS.length > 0);
  const missing = META_COMPS.filter((c) => retiredDetailFallbackPath(`/comps/${c.id}`) === null).map((c) => c.id);
  assert.deepEqual(missing, [], `add these ids to src/data/retired-comp-ids.json: ${missing.join(', ')}`);
});

// ---------------------------------------------------------------------------
// The sitemap's player list is built by the cron (P2-29)
// ---------------------------------------------------------------------------

type Snapshot = { body_json: string; updated_at: number } | null;

function fakePlayersDb(
  opts: { snapshot?: Snapshot; snapshotFails?: boolean; scanFails?: boolean; scanRows?: Record<string, Array<{ riot_id: string; games: number }>> } = {}
) {
  let snapshot = opts.snapshot ?? null;
  const calls = { scans: 0, queries: 0, writes: 0 };
  const db: DbAdapter = {
    kind: 'cloudflare-d1',
    ensureInitialized: async () => undefined,
    queryFirst: async <T,>(sql: string) => {
      assert.match(sql, /FROM api_snapshots/);
      if (opts.snapshotFails) throw new Error('D1_ERROR: overloaded');
      return snapshot as T | null;
    },
    // One query per server on the primary key's prefix; `scans` counts whole scans (the first server's query)
    queryAll: async <T,>(sql: string, params?: unknown[]) => {
      assert.match(sql, /WHERE region = \? .*GROUP BY riot_id_lower/s);
      calls.queries++;
      if (params?.[0] === REGION_CODES[0]) calls.scans++;
      if (opts.scanFails) throw new Error('D1_ERROR: timeout');
      return (opts.scanRows?.[String(params?.[0])] ?? (params?.[0] === 'VN2' ? [{ riot_id: 'Mới#VN2', games: 9 }] : [])) as T[];
    },
    execute: async (_sql: string, params?: unknown[]) => {
      calls.writes++;
      snapshot = { body_json: String(params?.[1]), updated_at: Number(params?.[2]) };
      return { changes: 1 };
    },
    batch: async () => undefined,
  } as unknown as DbAdapter;
  return { db, calls, snapshot: () => snapshot };
}

const oldList = (updatedAt: number, limit = 100): Snapshot => ({
  body_json: JSON.stringify({ limit, players: [{ region: 'VN2', riotId: 'Cũ#VN2' }, { region: 'KR', riotId: 'Old#KR1' }] }),
  updated_at: updatedAt,
});

test('requests read the cron copy whatever its age and never run the scan', async () => {
  const { db, calls } = fakePlayersDb({ snapshot: oldList(Date.now() - 30 * 86_400_000) });
  assert.deepEqual(await listIndexablePlayers(db), [
    { region: 'VN2', riotId: 'Cũ#VN2' },
    { region: 'KR', riotId: 'Old#KR1' },
  ]);
  assert.deepEqual(await listIndexablePlayers(db, 1), [{ region: 'VN2', riotId: 'Cũ#VN2' }]);
  assert.equal(calls.scans, 0);
});

test('a failed snapshot read throws instead of starting the scan on an overloaded database', async () => {
  const { db, calls } = fakePlayersDb({ snapshotFails: true });
  await assert.rejects(listIndexablePlayers(db));
  assert.equal(calls.scans, 0);
});

test('a database that never had a copy (fresh install, dev) scans once and keeps it', async () => {
  const { db, calls, snapshot } = fakePlayersDb();
  assert.deepEqual(await listIndexablePlayers(db), [{ region: 'VN2', riotId: 'Mới#VN2' }]);
  assert.equal(calls.scans, 1);
  assert.equal(JSON.parse(snapshot()!.body_json).limit, 100);
});

test('the cron rebuilds the copy only once it is old, and a failed scan keeps the old one', async () => {
  const now = Date.now();
  const fresh = fakePlayersDb({ snapshot: oldList(now - 60_000) });
  assert.equal(await refreshIndexablePlayers(fresh.db, now, INDEXABLE_REFRESH_MS, 0), false);
  assert.equal(fresh.calls.scans, 0);

  const stale = fakePlayersDb({ snapshot: oldList(now - INDEXABLE_REFRESH_MS - 1) });
  assert.equal(await refreshIndexablePlayers(stale.db, now, INDEXABLE_REFRESH_MS, 0), true);
  assert.equal(stale.calls.scans, 1);
  assert.deepEqual(JSON.parse(stale.snapshot()!.body_json).players, [{ region: 'VN2', riotId: 'Mới#VN2' }]);

  const before = oldList(now - INDEXABLE_REFRESH_MS - 1);
  const broken = fakePlayersDb({ snapshot: before, scanFails: true });
  await assert.rejects(refreshIndexablePlayers(broken.db, now, INDEXABLE_REFRESH_MS, 0));
  assert.equal(broken.calls.writes, 0);
  assert.deepEqual(broken.snapshot(), before);
});

test('the sitemap scan reads one server at a time and keeps the most active players overall', async () => {
  const { db, calls, snapshot } = fakePlayersDb({
    snapshot: oldList(Date.now() - INDEXABLE_REFRESH_MS - 1),
    scanRows: {
      VN2: [{ riot_id: 'A#VN2', games: 30 }, { riot_id: 'B#VN2', games: 8 }],
      KR: [{ riot_id: 'C#KR1', games: 40 }],
      EUW1: [{ riot_id: 'D#EUW', games: 8 }],
    },
  });
  assert.equal(await refreshIndexablePlayers(db, Date.now(), INDEXABLE_REFRESH_MS, 0), true);
  assert.equal(calls.queries, REGION_CODES.length, 'one query per server');
  assert.equal(calls.scans, 1);
  // Most games first across servers; a tie keeps the server order (VN2 before EUW1)
  assert.deepEqual(JSON.parse(snapshot()!.body_json).players, [
    { region: 'KR', riotId: 'C#KR1' },
    { region: 'VN2', riotId: 'A#VN2' },
    { region: 'VN2', riotId: 'B#VN2' },
    { region: 'EUW1', riotId: 'D#EUW' },
  ]);
});

test('the cron runs the sitemap scan on the quiet ticks (:20, :50), never with the :00 / :30 jobs', () => {
  const src = readFileSync('worker/index.ts', 'utf8');
  assert.match(src, /quietTick = Math\.floor\(scheduledTime \/ CRON_TICK_MS\) % SLOW_JOB_EVERY_TICKS === SLOW_JOB_EVERY_TICKS - 1/);
  assert.match(src, /if \(quietTick\) await refreshIndexablePlayers\(/);
  assert.doesNotMatch(src, /if \(slowTick\) await refreshIndexablePlayers\(/);
});

// ---------------------------------------------------------------------------
// The Worker: news reads hitting D1 errors (P2-30), API cache headers (P2-13), comp 404s (SEO #12)
// ---------------------------------------------------------------------------

/** In-memory SQLite behind the D1 binding interface; `failWhen` makes matching statements throw like an overloaded D1. */
function sqliteD1(failWhen: (sql: string) => boolean = () => false): D1DatabaseLike {
  const db = new DatabaseSync(':memory:');
  const reads = /^\s*(SELECT|WITH|PRAGMA)/i;
  const statement = (sql: string, params: unknown[] = []): D1PreparedStatementLike & { exec(): unknown } => {
    const guard = () => {
      if (failWhen(sql)) throw new Error('D1_ERROR: Database overloaded (test)');
    };
    const args = params as Array<string | number | null>;
    return {
      bind: (...values: unknown[]) => statement(sql, values),
      all: async <T,>() => {
        guard();
        return { results: db.prepare(sql).all(...args) as T[] };
      },
      first: async <T,>(col?: string) => {
        guard();
        const row = db.prepare(sql).get(...args) as Record<string, unknown> | undefined;
        return (row ? (col ? row[col] : row) : null) as T | null;
      },
      run: async () => {
        guard();
        return { meta: { changes: Number(db.prepare(sql).run(...args).changes) } };
      },
      exec: () => {
        guard();
        return reads.test(sql) ? db.prepare(sql).all(...args) : db.prepare(sql).run(...args);
      },
    };
  };
  return {
    prepare: (sql) => statement(sql),
    batch: async (stmts) => stmts.map((s) => ({ results: [(s as unknown as { exec(): unknown }).exec()] })) as never,
  };
}

/** A D1 binding whose every call fails. */
const deadD1: D1DatabaseLike = sqliteD1(() => true);

class FakeEdgeCache {
  store = new Map<string, Response>();
  async match(req: Request | string): Promise<Response | undefined> {
    return this.store.get(typeof req === 'string' ? req : req.url)?.clone();
  }
  async put(req: Request | string, res: Response): Promise<void> {
    this.store.set(typeof req === 'string' ? req : req.url, res);
  }
}

const edge = new FakeEdgeCache();
(globalThis as unknown as { caches: { default: FakeEdgeCache } }).caches = { default: edge };

const SHELL = '<!doctype html><html lang="vi"><head><!--seo:start--><title>x</title><!--seo:end--></head><body><div id="root"></div></body></html>';
const BOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const HUMAN = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

async function call(db: D1DatabaseLike, path: string, ua = HUMAN): Promise<Response> {
  const pending: Promise<unknown>[] = [];
  const env = {
    DB: db,
    SITE_URL: 'https://metatft.cc',
    ASSETS: {
      fetch: async (req: Request) =>
        new URL(req.url).pathname === '/'
          ? new Response(SHELL, { headers: { 'content-type': 'text/html; charset=utf-8', etag: '"shell-1"' } })
          : new Response('Not found', { status: 404 }),
    },
  };
  const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException: () => undefined };
  const res = await worker.fetch(new Request(`https://metatft.cc${path}`, { headers: { 'user-agent': ua } }), env as never, ctx);
  await Promise.all(pending);
  return res;
}

const storedKeys = () => [...edge.store.keys()];
// Reads of the auto-article tables fail; the schema statements that create them still run
const failNews = (sql: string) => /^\s*SELECT[\s\S]*\bauto_article/i.test(sql);

test('news API: a D1 error answers 503 + Retry-After, stored nowhere', async () => {
  edge.store.clear();
  for (const path of ['/api/news/articles', '/api/news/articles?lang=en', '/api/news/articles/bai-tu-dong', '/api/news/midpatch/ban-cap-nhat-dtcl-19-1']) {
    const res = await call(deadD1, path);
    assert.equal(res.status, 503, path);
    assert.equal(res.headers.get('cache-control'), 'no-store', path);
    assert.equal(res.headers.get('retry-after'), '60', path);
    assert.equal(res.headers.get('x-robots-tag'), 'noindex', path);
    assert.equal(res.headers.get('x-no-edge-cache'), null, `${path}: internal flag leaked`);
  }
  assert.deepEqual(storedKeys(), []);
});

test('news API: a good answer gets a short edge TTL and the browser header; a 404 is not stored', async () => {
  edge.store.clear();
  const db = sqliteD1();
  const first = await call(db, '/api/news/articles?lang=ko');
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), { items: [] });
  assert.equal(first.headers.get('cache-control'), 'public, max-age=60, stale-while-revalidate=300');
  const key = 'https://metatft.cc/api/news/articles?lang=ko';
  assert.deepEqual(storedKeys(), [key]);
  assert.equal(edge.store.get(key)!.headers.get('cache-control'), 'public, s-maxage=120');
  const second = await call(deadD1, '/api/news/articles?lang=ko');
  assert.equal(second.status, 200, 'served from the edge copy, D1 not asked');
  assert.equal(second.headers.get('x-edge-cache'), 'HIT');
  assert.equal(second.headers.get('cache-control'), 'public, max-age=60, stale-while-revalidate=300');

  const missing = await call(db, '/api/news/articles/khong-co-bai-nay');
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('cache-control'), 'no-store');
  const midpatch = await call(db, '/api/news/midpatch/ban-cap-nhat-dtcl-19-1');
  assert.equal(midpatch.status, 200);
  assert.deepEqual(storedKeys(), [key, 'https://metatft.cc/api/news/midpatch/ban-cap-nhat-dtcl-19-1']);
});

test('API middleware keeps a handler\'s own Cache-Control and only fills in no-store', async () => {
  const realFetch = globalThis.fetch;
  // Riot's site unreachable: the official news handler answers [] with its own short TTL
  globalThis.fetch = (async () => {
    throw new Error('offline');
  }) as typeof fetch;
  try {
    const res = await call(sqliteD1(), '/api/news/official?lang=en');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'public, max-age=60');
  } finally {
    globalThis.fetch = realFetch;
  }
  const forbidden = await call(sqliteD1(), '/api/tft/splus');
  assert.equal(forbidden.status, 403);
  assert.equal(forbidden.headers.get('cache-control'), 'no-store');
});

test('/news pages: a news D1 error is a 503 for crawlers, an uncached page for visitors', async () => {
  const db = sqliteD1(failNews);
  edge.store.clear();
  // The rest of the page data loads fine (a cached /stats render proves it), only the news reads fail
  const stats = await call(db, '/stats', HUMAN);
  assert.equal(stats.status, 200);
  assert.equal(storedKeys().length, 1, 'a complete render is edge-cached');
  edge.store.clear();

  for (const path of ['/news', '/en/news', '/news/ban-cap-nhat-dtcl-19-1']) {
    const bot = await call(db, path, BOT);
    assert.equal(bot.status, 503, path);
    assert.equal(bot.headers.get('cache-control'), 'no-store', path);
    assert.ok(bot.headers.get('retry-after'), path);
    const visitor = await call(db, path, HUMAN);
    assert.equal(visitor.status, 200, path);
  }
  assert.deepEqual(storedKeys(), [], 'no partial news page kept at the edge');

  // An auto article that could not be read is not a 404 + noindex, for anyone
  for (const ua of [BOT, HUMAN]) {
    const res = await call(db, '/news/bai-tu-dong-chua-doc-duoc', ua);
    assert.equal(res.status, 503);
  }
  // Without the error the same pages are cached again, and an unknown auto slug is a real 404
  const ok = sqliteD1();
  assert.equal((await call(ok, '/news', BOT)).status, 200);
  assert.equal(storedKeys().length, 1);
  assert.equal((await call(ok, '/news/bai-tu-dong-khong-ton-tai', BOT)).status, 404);
});

test('sitemaps and llms.txt: a news D1 error is a 503, never a shorter list', async () => {
  edge.store.clear();
  for (const path of ['/sitemaps/vi.xml', '/sitemaps/en.xml', '/llms.txt']) {
    const res = await call(sqliteD1(failNews), path, BOT);
    assert.equal(res.status, 503, path);
    assert.equal(res.headers.get('cache-control'), 'no-store', path);
  }
  assert.deepEqual(storedKeys(), []);
  const ok = await call(sqliteD1(), '/sitemaps/vi.xml', BOT);
  assert.equal(ok.status, 200);
  assert.match(await ok.text(), /<urlset/);
});

test('comp pages: unknown slug 404, published ids redirect, another server\'s comp is left to the app', async () => {
  const db = sqliteD1();
  edge.store.clear();
  const unknown = await call(db, '/comps/khong-ton-tai', BOT);
  assert.equal(unknown.status, 404);
  assert.match(unknown.headers.get('content-type') || '', /text\/html/);
  // The app shows its 404 view for this one
  assert.match(await unknown.text(), /<meta name="mt-status" content="404" \/>/);

  const pastSet = await call(db, '/comps/blossom-9-emblem', BOT);
  assert.equal(pastSet.status, 301);
  assert.equal(pastSet.headers.get('location'), 'https://metatft.cc/');

  const live = await call(db, '/en/comps/live-kda-evelynn', BOT);
  assert.equal(live.status, 302);
  assert.equal(live.headers.get('location'), 'https://metatft.cc/en');

  // Reload of a KR-only comp: the VN2-rendered page does not know it, the app (KR data) does. Without
  // the client 404 marker, or App.tsx would show its 404 view instead of loading KR's comp.
  const otherServer = await call(db, '/en/comps/live-kda-evelynn?region=KR', HUMAN);
  assert.equal(otherServer.status, 404);
  assert.match(otherServer.headers.get('content-type') || '', /text\/html/);
  const otherHtml = await otherServer.text();
  assert.doesNotMatch(otherHtml, /name="mt-status"/);
  assert.match(otherHtml, /<meta name="robots" content="noindex, follow" \/>/);
  assert.equal((await call(db, '/en/comps/live-kda-evelynn?region=VN2', HUMAN)).status, 302);
  assert.deepEqual(storedKeys(), [], 'no 404 render kept at the edge');
});

test('comp pages of an archive set (?set=) are left to the app, not sent to the tier list for good', async () => {
  const db = sqliteD1();
  edge.store.clear();
  // Only the live set ships today: ?set=19 is the live one, so the usual rules apply
  assert.equal((await call(db, '/comps/blossom-9-emblem?set=19', HUMAN)).status, 301);
  // After a set cutover Set 19 is an archive set (set-registry.ts) and its guides load in the app
  const sets = SETS as SetInfo[];
  sets.push({ setNumber: 18, patch: '18.7', status: 'archive', nameVi: 'Đại Ngàn Kỳ Bí', nameEn: 'Enchanted Wilds' });
  try {
    const archived = await call(db, '/comps/blossom-9-emblem?set=18', HUMAN);
    assert.equal(archived.status, 404);
    assert.doesNotMatch(await archived.text(), /name="mt-status"/);
    // The same URL without ?set= is still the past set's permanent redirect
    assert.equal((await call(db, '/comps/blossom-9-emblem', HUMAN)).status, 301);
    // An unknown set number is no reason to keep the page
    assert.equal((await call(db, '/comps/blossom-9-emblem?set=7', HUMAN)).status, 301);
  } finally {
    sets.pop();
  }
});
