// Worker hardening (audit 10/12/2026): P0-1 / P1-5 cron alerts + /api/health, P0-2 / P3-4 secrets, P1-1 API
// cache keys / filters / limits, P2-16 / P3-1 per-client limits (IPv6 /64), P2-17 lookup errors, P2-18 ladder
// snapshots, P2-19 spot-analysis scores, P3-3 share titles, P3-5 CSP report-only. The Worker runs against an
// in-memory SQLite "D1", a fake asset store, a fake edge cache and a stubbed fetch (Riot, Telegram, CDragon).
// Run (Node 24 for node:sqlite; the Worker imports resvg's wasm):
//   npm run test:worker-hardening
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index';
import { bearerMatches, visitorHashSalt } from '../worker/admin-auth';
import { alertCronProblems, cronProblem, problemKey, rebuildProblem, riotKeyRejectedProblem, RIOT_KEY_REPEAT_MS } from '../worker/cron-alerts';
import { cspReportOnlyPolicy, inlineScriptHashes } from '../worker/csp-report-only';
import { canonicalApiUrl, canonicalPageUrl } from '../worker/edge-cache-key';
import { computeHealth, crawlDayKey, MAX_NEWEST_MATCH_AGE_MS } from '../worker/health-check';
import { LADDER_PARTIAL_OVERWRITE_MS, shouldSaveLadder } from '../worker/ladder-snapshot-policy';
import { clientIpKey } from '../src/lib/net/client-ip-key';
import { setOffbeatLike } from '../src/lib/offbeat/offbeat-likes';
import offbeatSet19 from '../src/data/offbeat-comps-set19.json';
import { injectDynamicOgMeta, normalizeOgShareParams, OG_TITLE_MAX, resolveOgCardModel } from '../src/lib/og/renderOgCard';
import { buildCardPath, compCardPath } from '../src/lib/og/share-card-url';
import { META_COMPS, OFFBEAT_COMPS } from '../src/data/metaComps';
import { tftData } from '../src/data/gameData';
import { encodeBoardState } from '../src/utils/boardCodec';
import { pivotFit, slamHolderChampId } from '../src/lib/tools/spot-pivot-fit';
import { createD1Adapter, type D1DatabaseLike, type D1PreparedStatementLike } from '../src/lib/db/d1Adapter';

// ---------------------------------------------------------------------------
// Harness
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

const deadD1 = (): D1DatabaseLike => sqliteD1(() => true);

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
const storedKeys = () => [...edge.store.keys()];

const INLINE_BOOT = "window.__boot = 1;";
const SHELL = `<!doctype html><html lang="vi"><head><!--seo:start--><title>x</title><!--seo:end--><script>${INLINE_BOOT}</script></head><body><div id="root"></div><script type="module" crossorigin src="/assets/index-abc.js"></script></body></html>`;
const BOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const HUMAN = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const RIOT_KEY = 'RGAPI-00000000-0000-0000-0000-000000000000';

type Limiter = { limit(o: { key: string }): Promise<{ success: boolean }>; keys: string[] };
function fakeLimiter(allow: boolean | ((key: string) => boolean)): Limiter {
  const keys: string[] = [];
  return {
    keys,
    limit: async ({ key }) => {
      keys.push(key);
      return { success: typeof allow === 'function' ? allow(key) : allow };
    },
  };
}

function baseEnv(db: D1DatabaseLike, extra: Record<string, unknown> = {}) {
  return {
    DB: db,
    SITE_URL: 'https://metatft.cc',
    ASSETS: {
      fetch: async (req: Request) =>
        new URL(req.url).pathname === '/'
          ? new Response(SHELL, { headers: { 'content-type': 'text/html; charset=utf-8', etag: '"shell-1"' } })
          : new Response('Not found', { status: 404 }),
    },
    ...extra,
  };
}

async function call(
  db: D1DatabaseLike,
  path: string,
  opts: { ua?: string; env?: Record<string, unknown>; headers?: Record<string, string>; method?: string; body?: unknown } = {}
): Promise<Response> {
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException: () => undefined };
  const init: RequestInit = {
    method: opts.method ?? 'GET',
    headers: { 'user-agent': opts.ua ?? HUMAN, ...(opts.headers ?? {}) },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  };
  const res = await worker.fetch(new Request(`https://metatft.cc${path}`, init), baseEnv(db, opts.env) as never, ctx);
  await Promise.all(pending);
  return res;
}

type FetchLog = { url: string; body?: string }[];
/** Replaces global fetch for one block: Riot answers `riotStatus`, Telegram accepts, CDragon serves bytes. */
async function withFetch<T>(opts: { riotStatus?: number; telegramOk?: boolean }, fn: (log: FetchLog) => Promise<T>): Promise<T> {
  const real = globalThis.fetch;
  const log: FetchLog = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    log.push({ url, body: typeof init?.body === 'string' ? init.body : undefined });
    const host = new URL(url).hostname;
    if (host === 'api.telegram.org') return new Response('{"ok":true}', { status: opts.telegramOk === false ? 500 : 200 });
    if (host.endsWith('api.riotgames.com')) return new Response('{}', { status: opts.riotStatus ?? 404 });
    if (host === 'raw.communitydragon.org') return new Response(new Uint8Array([0xff, 0xd8, 0xff]), { status: 200 });
    return new Response('offline', { status: 503 });
  }) as typeof fetch;
  try {
    return await fn(log);
  } finally {
    globalThis.fetch = real;
  }
}

const shopChamp = tftData.champions.find((c) => !c.isSummon && c.cost <= 5)!;
const validBuild = encodeBoardState([{ champId: shopChamp.apiName, row: 0, col: 0, stars: 2, items: [] }]);

// ---------------------------------------------------------------------------
// P3-1 / P2-16: one client = an IPv4 address or an IPv6 /64
// ---------------------------------------------------------------------------

test('clientIpKey: IPv4 as is, IPv6 cut to its /64 whatever the spelling, IPv4-mapped is IPv4', () => {
  assert.equal(clientIpKey('203.0.113.9'), '203.0.113.9');
  assert.equal(clientIpKey('2001:db8:1:2:3:4:5:6'), '2001:db8:1:2::/64');
  assert.equal(clientIpKey('2001:0DB8:0001:0002::9'), '2001:db8:1:2::/64');
  assert.equal(clientIpKey('[2001:db8:1:2:ffff::1]'), '2001:db8:1:2::/64');
  assert.equal(clientIpKey('fe80::1%en0'), 'fe80:0:0:0::/64');
  assert.equal(clientIpKey('::ffff:198.51.100.7'), '198.51.100.7');
  assert.equal(clientIpKey('2001:db8::'), '2001:db8:0:0::/64');
  assert.notEqual(clientIpKey('2001:db8:1:2::1'), clientIpKey('2001:db8:1:3::1'));
  assert.equal(clientIpKey(''), 'unknown');
  assert.equal(clientIpKey('not:an:ip:::'), 'not:an:ip:::');
});

test('likes: two addresses in one IPv6 /64 are one voter (P3-1)', async () => {
  const db = createD1Adapter(sqliteD1());
  const id = (offbeatSet19.comps as Array<{ id: string }>)[0].id;
  const a = await setOffbeatLike(db, { id, like: true }, { ip: '2001:db8:7:7::1', salt: 's' });
  const b = await setOffbeatLike(db, { id, like: true }, { ip: '2001:db8:7:7:abcd::99', salt: 's' });
  assert.equal(a.status, 200);
  assert.equal((b.body as { count: number }).count, 1);
  const other = await setOffbeatLike(db, { id, like: true }, { ip: '2001:db8:7:8::1', salt: 's' });
  assert.equal((other.body as { count: number }).count, 2);
});

test('likes stored before 10/12 (full IPv6 address, admin-token salt) can be taken back and never count twice', async () => {
  const db = createD1Adapter(sqliteD1());
  await db.ensureInitialized();
  const [id, id2] = (offbeatSet19.comps as Array<{ id: string }>).slice(0, 2).map((c) => c.id);
  const oldHash = async (salt: string, ip: string) =>
    [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`offbeat-like:${salt}:${ip}`)))]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  const ip = '2001:db8:9:9::42';
  const store = async (comp: string, voter: string) =>
    db.execute('INSERT INTO offbeat_likes (comp_id, voter, created_at) VALUES (?, ?, 1)', [comp, voter]);
  // 09/12: hashed from the full address with the admin token
  await store(id, await oldHash('admin', ip));
  await store(id2, await oldHash('admin', ip));
  const count = (r: { body: unknown }) => (r.body as { count: number }).count;
  // Same salt, new /64 key: liking again keeps one row, unliking removes the old one
  const again = await setOffbeatLike(db, { id, like: true }, { ip, salt: 'admin', legacySalts: ['admin'] });
  assert.equal(count(again), 1);
  const off = await setOffbeatLike(db, { id, like: false }, { ip, salt: 'admin', legacySalts: ['admin'] });
  assert.equal(count(off), 0);
  // CHATLOG_SALT set later: the admin-token row is still this visitor's
  const offAfterSalt = await setOffbeatLike(db, { id: id2, like: false }, { ip, salt: 'chatlog', legacySalts: ['admin'] });
  assert.equal(count(offAfterSalt), 0);
  await store(id2, await oldHash('admin', ip));
  const onAfterSalt = await setOffbeatLike(db, { id: id2, like: true }, { ip, salt: 'chatlog', legacySalts: ['admin'] });
  assert.equal(count(onAfterSalt), 1);
  // Another visitor's old like is left alone
  await store(id, await oldHash('admin', '2001:db8:9:10::1'));
  const mine = await setOffbeatLike(db, { id, like: false }, { ip, salt: 'chatlog', legacySalts: ['admin'] });
  assert.equal(count(mine), 1);
});

// ---------------------------------------------------------------------------
// P0-2 / P3-4: secrets
// ---------------------------------------------------------------------------

test('admin bearer check: exact token only, unset secret closes the route', async () => {
  assert.equal(await bearerMatches('Bearer s3cret', 's3cret'), true);
  assert.equal(await bearerMatches('Bearer s3cre', 's3cret'), false);
  assert.equal(await bearerMatches('Bearer s3cretX', 's3cret'), false);
  assert.equal(await bearerMatches('bearer s3cret', 's3cret'), false);
  assert.equal(await bearerMatches(undefined, 's3cret'), false);
  assert.equal(await bearerMatches('Bearer ', ''), false);
  assert.equal(await bearerMatches('Bearer undefined', undefined), false);
});

test('visitor hash salt: CHATLOG_SALT when set, else the admin token as before', () => {
  assert.equal(visitorHashSalt({ ADMIN_SYNC_TOKEN: 'admin' }), 'admin');
  assert.equal(visitorHashSalt({ ADMIN_SYNC_TOKEN: 'admin', CHATLOG_SALT: '  ' }), 'admin');
  assert.equal(visitorHashSalt({ ADMIN_SYNC_TOKEN: 'admin', CHATLOG_SALT: 'salt' }), 'salt');
});

test('admin routes answer the right token only', async () => {
  const db = sqliteD1();
  const env = { ADMIN_SYNC_TOKEN: 'tok-123' };
  assert.equal((await call(db, '/api/tft/splus', { env, headers: { authorization: 'Bearer tok-12' } })).status, 403);
  assert.equal((await call(db, '/api/tft/splus', { env })).status, 403);
  assert.equal((await call(db, '/api/admin/assistant-chats', { env: {}, headers: { authorization: 'Bearer ' } })).status, 403);
  const ok = await call(db, '/api/tft/splus', { env, headers: { authorization: 'Bearer tok-123' } });
  assert.equal(ok.status, 200);
  assert.equal(((await ok.json()) as { ok: boolean }).ok, true);
});

test('GET /api/tft/sync no longer shows the last crawl error', async () => {
  const d1 = sqliteD1();
  const db = createD1Adapter(d1);
  await db.ensureInitialized();
  await db.execute(
    'INSERT INTO sync_state (region, last_sync_at, matches_count, participants_count, is_syncing, last_error) VALUES (?, ?, 0, 0, 0, ?)',
    ['VN2', new Date().toISOString(), 'Riot API key rejected (HTTP 401) — development keys expire every 24h']
  );
  const res = await call(d1, '/api/tft/sync?region=VN2');
  assert.equal(res.status, 200);
  const body = (await res.json()) as { sync: Record<string, unknown> };
  assert.equal('lastError' in body.sync, false);
  assert.doesNotMatch(JSON.stringify(body), /key rejected/);
});

// ---------------------------------------------------------------------------
// P1-1: cache keys from parsed parameters, filter validation, limits, /api/og errors
// ---------------------------------------------------------------------------

test('canonicalApiUrl keeps only what each handler reads, normalized and sorted', () => {
  const c = (u: string) => canonicalApiUrl(new URL(u, 'https://metatft.cc'))?.toString() ?? null;
  assert.equal(c('/api/tft/comps?region=GLOBAL&utm_source=fb&cb=123&fbclid=x'), 'https://metatft.cc/api/tft/comps?region=GLOBAL');
  assert.equal(c('/api/tft/comps?region=all&tier=AUTO&lang=vi'), 'https://metatft.cc/api/tft/comps?region=GLOBAL');
  assert.equal(c('/api/tft/comps?tier=master&lang=en&region=kr'), 'https://metatft.cc/api/tft/comps?lang=en&region=KR&tier=MASTER');
  assert.equal(c('/api/tft/comps'), 'https://metatft.cc/api/tft/comps?region=GLOBAL');
  // A region the handler rejects stays as sent: it answers 400, never stored
  assert.equal(c('/api/tft/comps?region=junk'), 'https://metatft.cc/api/tft/comps?region=junk');
  // Stats ignore lang; type defaults to units
  assert.equal(
    c('/api/tft/stats?type=units&region=VN2&lang=en&withUnit=%20TFT19_X%20&zarsrc=30'),
    'https://metatft.cc/api/tft/stats?region=VN2&withUnit=TFT19_X'
  );
  assert.equal(c('/api/tft/stats?type=ITEMS&tier=ALL'), 'https://metatft.cc/api/tft/stats?region=GLOBAL&type=items');
  assert.equal(c('/api/riot/leaderboard?region=VN2&lang=vi'), 'https://metatft.cc/api/riot/leaderboard?region=VN2');
  assert.equal(c('/api/riot/leaderboard'), 'https://metatft.cc/api/riot/leaderboard?region=VN2');
  assert.equal(c('/api/news/articles?lang=vi&gclid=1'), 'https://metatft.cc/api/news/articles');
  assert.equal(c('/api/news/articles/bai-1?lang=ko'), 'https://metatft.cc/api/news/articles/bai-1?lang=ko');
  assert.equal(
    c('/api/tft/insights?kind=role-items&region=VN2&units=A%2CB&utm_campaign=x'),
    'https://metatft.cc/api/tft/insights?kind=role-items&region=VN2&units=A%2CB'
  );
  assert.equal(c('/api/tft/disabled-augments?cb=1'), 'https://metatft.cc/api/tft/disabled-augments');
  // Not edge-cached: left alone
  assert.equal(c('/api/tft/player/VN2/a%23b?lang=vi'), null);
  assert.equal(c('/api/og?title=x'), null);
});

test('API edge cache: junk parameters share one stored copy', async () => {
  edge.store.clear();
  const db = sqliteD1();
  const first = await call(db, '/api/tft/comps?region=GLOBAL&utm_source=fb&cb=1');
  assert.equal(first.status, 200);
  assert.deepEqual(storedKeys(), ['https://metatft.cc/api/tft/comps?region=GLOBAL']);
  const second = await call(deadD1(), '/api/tft/comps?cb=2&region=all&fbclid=zz');
  assert.equal(second.status, 200, 'answered from the stored copy, D1 not asked');
  assert.equal(second.headers.get('x-edge-cache'), 'HIT');
  assert.equal(storedKeys().length, 1);
});

test('/api/tft/stats: a filter naming nothing in the set is a 400, never stored', async () => {
  edge.store.clear();
  const db = sqliteD1();
  for (const q of ['withUnit=audit_nonexistent', 'withTrait=Không%20có', 'withItem=TFT_Item_Nope', `withUnit=${'x'.repeat(90)}`]) {
    const res = await call(db, `/api/tft/stats?region=VN2&${q}`);
    assert.equal(res.status, 400, q);
  }
  assert.deepEqual(storedKeys(), []);
  const trait = tftData.traits[0];
  const item = tftData.items.find((i) => i.composition.length === 2)!;
  for (const q of [`withUnit=${shopChamp.apiName}`, `withTrait=${encodeURIComponent(trait.name)}`, `withTrait=${trait.apiName}`, `withItem=${item.apiName}`]) {
    const res = await call(db, `/api/tft/stats?region=VN2&${q}`);
    assert.equal(res.status, 200, q);
  }
});

test('/api/tft/stats: filtered misses count against the per-client limit, cached answers do not', async () => {
  edge.store.clear();
  const db = sqliteD1();
  const limiter = fakeLimiter(true);
  const env = { RIOT_RATE_LIMITER: limiter };
  const headers = { 'cf-connecting-ip': '2001:db8:5:5::1' };
  const path = `/api/tft/stats?region=VN2&withUnit=${shopChamp.apiName}`;
  assert.equal((await call(db, path, { env, headers })).status, 200);
  assert.equal((await call(db, `${path}&utm_source=x`, { env, headers })).status, 200);
  assert.deepEqual(limiter.keys, ['stats:2001:db8:5:5::/64'], 'only the miss counted');
  // Unfiltered views are precomputed: never limited
  await call(db, '/api/tft/stats?region=VN2', { env, headers });
  assert.equal(limiter.keys.length, 1);
  edge.store.clear();
  const refused = await call(db, path, { env: { RIOT_RATE_LIMITER: fakeLimiter(false) }, headers });
  assert.equal(refused.status, 429);
  assert.equal(refused.headers.get('retry-after'), '60');
  assert.deepEqual(storedKeys(), []);
});

test('/api/og: an error is never stamped with the day-long cache header; renders are limited on a miss only', async () => {
  edge.store.clear();
  const broken = await call(deadD1(), '/api/og?compId=x&format=svg');
  assert.equal(broken.status, 500);
  assert.equal(broken.headers.get('cache-control'), 'no-store');

  const limiter = fakeLimiter(true);
  const env = { RIOT_RATE_LIMITER: limiter };
  const db = sqliteD1();
  const ok = await call(db, `/api/og?format=svg&build=${validBuild}&title=Hi&tier=ZZZZ&utm_source=x`, { env });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('cache-control'), 'public, max-age=86400');
  const again = await call(db, `/api/og?format=svg&build=${validBuild}&title=Hi&tier=QQ`, { env });
  assert.equal(again.status, 200);
  assert.equal(limiter.keys.length, 1, 'the second card came from the edge');
  // A title without a valid build is not part of the card, so not of the key either
  await call(db, '/api/og?format=svg&compId=abc&title=one', { env });
  await call(db, '/api/og?format=svg&compId=abc&title=two', { env });
  assert.equal(limiter.keys.length, 2);
  const refused = await call(db, '/api/og?format=svg&compId=other', { env: { RIOT_RATE_LIMITER: fakeLimiter(false) } });
  assert.equal(refused.status, 429);
  assert.equal(refused.headers.get('cache-control'), 'no-store');
});

test('/og/*: a shared link always gets a picture, its own card or the site image', async () => {
  edge.store.clear();
  const siteImage = (res: Response, why: string) => {
    assert.equal(res.status, 302, why);
    assert.equal(res.headers.get('location'), '/brand/og-default.jpg', why);
    assert.equal(res.headers.get('cache-control'), 'no-store', why);
  };
  const files = {
    ASSETS: {
      fetch: async (req: Request) => {
        const file = join(process.cwd(), 'public', new URL(req.url).pathname);
        return existsSync(file) ? new Response(new Uint8Array(readFileSync(file))) : new Response('Not found', { status: 404 });
      },
    },
  };
  const db = sqliteD1();
  const card = buildCardPath(validBuild, undefined, 'vi');
  await withFetch({}, async () => {
    siteImage(await call(db, compCardPath('no-such-comp', 'VN2', 'vi'), { env: files }), 'unknown comp');
    siteImage(await call(db, buildCardPath('zzzz', undefined, 'vi'), { env: files }), 'unreadable board');
    siteImage(await call(deadD1(), compCardPath('no-such-comp', 'VN2', 'vi'), { env: files }), 'database down');
    siteImage(await call(db, card, { env: { ...files, RIOT_RATE_LIMITER: fakeLimiter(false) } }), 'over the limit');
    // The default asset stub has no fonts: no half-drawn card, and nothing kept for a day
    siteImage(await call(db, card), 'fonts missing');
    assert.deepEqual(storedKeys(), []);

    const limiter = fakeLimiter(true);
    const env = { ...files, RIOT_RATE_LIMITER: limiter };
    const drawn = await call(db, card, { env });
    assert.equal(drawn.status, 200);
    assert.equal(drawn.headers.get('content-type'), 'image/png');
    assert.equal(drawn.headers.get('cache-control'), 'public, max-age=86400');
    const again = await call(db, `${card}?fbclid=abc`, { env });
    assert.equal(again.status, 200);
    assert.equal(limiter.keys.length, 1, 'a tracking parameter does not draw the card again');
  });
});

test('profile icons are cached under the icon id alone', async () => {
  edge.store.clear();
  await withFetch({}, async (log) => {
    const a = await call(sqliteD1(), '/api/img/profile-icon/29.jpg?cb=1');
    const b = await call(sqliteD1(), '/api/img/profile-icon/29.jpg?cb=2&utm_source=x');
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.equal(log.filter((l) => l.url.includes('communitydragon')).length, 1);
  });
  assert.deepEqual(storedKeys(), ['https://metatft.cc/api/img/profile-icon/29.jpg']);
});

// ---------------------------------------------------------------------------
// P1-1: page cache keys; P3-3 share titles; P3-5 CSP report-only
// ---------------------------------------------------------------------------

test('canonicalPageUrl: tracking parameters dropped, share and comp-page parameters normalized', () => {
  const p = (u: string, comp = false) => canonicalPageUrl(new URL(u, 'https://metatft.cc'), comp).toString();
  assert.equal(p('/stats?utm_source=fb&fbclid=1&gclid=2&zarsrc=30&cb=9&lang=en&region=KR'), 'https://metatft.cc/stats');
  assert.equal(p('/comps/abc?region=kr&set=19&utm_medium=x', true), 'https://metatft.cc/comps/abc?region=KR&set=19');
  assert.equal(p('/comps/abc?region=VN2&set=7', true), 'https://metatft.cc/comps/abc');
  assert.equal(p('/comps/abc?region=GLOBAL', true), 'https://metatft.cc/comps/abc?region=all');
  // Share links: title only with a valid build
  assert.equal(p('/?comp=s19-a&title=Free%20gift&region=junk'), 'https://metatft.cc/?comp=s19-a');
  assert.equal(p(`/?build=${validBuild}&title=%20My%20%20board%20&lang=en&fbclid=1`), `https://metatft.cc/?build=${validBuild}&title=My+board&lang=en`);
  // Junk share values: just the page
  assert.equal(p('/?comp=%3Cscript%3E&build=not-a-board&title=x'), 'https://metatft.cc/');
});

test('share titles: kept only with a valid build, ≤ 60 characters, no hidden characters', () => {
  assert.deepEqual(normalizeOgShareParams({ compId: 'audit-x', title: 'Nhận quà miễn phí tại evil.example' }), { compId: 'audit-x' });
  const long = 'Đ'.repeat(200);
  const kept = normalizeOgShareParams({ build: validBuild, title: `${long}` });
  assert.equal(Array.from(kept.title!).length, OG_TITLE_MAX);
  assert.equal(normalizeOgShareParams({ build: validBuild, title: 'a‮b\u0000c' }).title, 'a b c');
  assert.equal(normalizeOgShareParams({ build: 'garbage', title: 'x' }).build, undefined);
  // The card model follows the same rule for any caller
  const comp = META_COMPS[0];
  assert.equal(resolveOgCardModel({ compId: comp.id, title: 'Phishing' }).title, comp.name);
  assert.equal(resolveOgCardModel({ compId: comp.id, build: validBuild, title: 'Tên dịch' }).title, 'Tên dịch');
  assert.equal(resolveOgCardModel({ compId: comp.id, tier: 'EVIL' }).tier, comp.tier);
  const html = '<html><head><title>t</title><meta property="og:title" content="t" /></head></html>';
  const injected = injectDynamicOgMeta(html, `https://metatft.cc/?comp=${comp.id}&title=${encodeURIComponent('Nhận quà tại evil.example')}&region=EVILREGION`);
  assert.doesNotMatch(injected, /evil/i);
  assert.doesNotMatch(injected, /EVILREGION/);
});

test('share pages name the comp of the link, never the first one of the list; <title> carries no live number', async () => {
  edge.store.clear();
  const db = sqliteD1();
  const row = OFFBEAT_COMPS[0];
  const offbeat = await (await call(db, `/bai-di?comp=${row.id}`, { ua: BOT })).text();
  assert.ok(offbeat.includes(`<title>${row.name} | MetaTFT.cc</title>`), offbeat.match(/<title>.*?<\/title>/)?.[0]);
  // A comp that is not ours keeps the page's own head (it used to be shared as META_COMPS[0])
  const plain = await (await call(db, '/bai-di', { ua: BOT })).text();
  const gone = await (await call(db, '/bai-di?comp=baidi-khong-con-nua', { ua: BOT })).text();
  assert.equal(gone.match(/<title>.*?<\/title>/)?.[0], plain.match(/<title>.*?<\/title>/)?.[0]);

  const html = '<html><head><title>t</title><meta property="og:title" content="t" /></head></html>';
  const comp = { ...META_COMPS[0], gamesSampled: 900, lowSample: false, avgPlace: 4.07 };
  const vi = injectDynamicOgMeta(html, `https://metatft.cc/?comp=${comp.id}`, [comp]);
  assert.ok(vi.includes(`<title>${comp.name} | MetaTFT.cc</title>`), vi);
  assert.match(vi, /og:title" content="[^"]*TB 4\.07 · MetaTFT\.cc"/);
  // The card speaks the page's language
  assert.match(injectDynamicOgMeta(html, `https://metatft.cc/en?comp=${comp.id}`, [comp]), /og:title" content="[^"]*Avg 4\.07/);
});

test('old iPhone icon names answer with the icon', async () => {
  const asked: string[] = [];
  const env = { ASSETS: { fetch: async (r: Request) => { asked.push(new URL(r.url).pathname); return new Response('png', { headers: { 'content-type': 'image/png' } }); } } };
  for (const p of ['/apple-touch-icon-precomposed.png', '/apple-touch-icon-120x120.png', '/apple-touch-icon-240x240-precomposed.png']) {
    assert.equal((await call(sqliteD1(), p, { env })).status, 200);
  }
  assert.deepEqual([...new Set(asked)], ['/apple-touch-icon.png']);
});

test('page HTML: one edge copy for every tracking variant, with the CSP report-only header', async () => {
  edge.store.clear();
  const db = sqliteD1();
  const a = await call(db, '/stats?utm_source=fb&fbclid=abc', { ua: BOT });
  const b = await call(db, '/stats?zarsrc=30&cb=123', { ua: BOT });
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal(storedKeys().length, 1);
  assert.match(storedKeys()[0], /^https:\/\/metatft\.cc\/stats\?__build=/);
  const hash = createHash('sha256').update(INLINE_BOOT).digest('base64');
  for (const res of [a, b]) {
    const csp = res.headers.get('content-security-policy-report-only') || '';
    assert.match(csp, /^script-src 'self' /);
    assert.ok(csp.includes(`'sha256-${hash}'`), csp);
    assert.ok(csp.includes('https://*.googletagmanager.com'), csp);
    // The enforced policy is unchanged
    assert.match(res.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
  }
});

test('share pages: a title rides only on a valid build', async () => {
  edge.store.clear();
  const db = sqliteD1();
  const custom = await (await call(db, `/stats?build=${validBuild}&title=${encodeURIComponent('Đội của tôi')}`, { ua: BOT })).text();
  assert.match(custom, /<title>Đội của tôi/);
  const bait = await (await call(db, `/stats?comp=${META_COMPS[0].id}&title=${encodeURIComponent('Nhận quà tại evil.example')}`, { ua: BOT })).text();
  assert.doesNotMatch(bait, /evil\.example/);
});

test('CSP report-only: hashes the template\'s inline scripts, skips external and JSON-LD blocks', async () => {
  const html =
    '<script>a()</script><script type="module">b()</script><script src="/x.js"></script>' +
    '<script type="application/ld+json">{"x":1}</script><script>a()</script>';
  const sha = (s: string) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
  assert.deepEqual(await inlineScriptHashes(html), [sha('a()'), sha('b()')]);
  assert.equal(
    await cspReportOnlyPolicy(html),
    `script-src 'self' ${sha('a()')} ${sha('b()')} https://*.googletagmanager.com; object-src 'none'; base-uri 'self'`
  );
});

// ---------------------------------------------------------------------------
// P2-16 / P2-17: player lookups
// ---------------------------------------------------------------------------

test('player lookups: ~5 a minute per client (IPv6 /64), crawlers keep the general limit', async () => {
  const db = sqliteD1();
  const lookup = fakeLimiter(false);
  const general = fakeLimiter(true);
  const env = { PLAYER_LOOKUP_RATE_LIMITER: lookup, RIOT_RATE_LIMITER: general };
  const headers = { 'cf-connecting-ip': '2001:db8:aa:bb:1:2:3:4' };
  const refused = await call(db, '/api/tft/player/VN2/Ten%23VN2', { env, headers });
  assert.equal(refused.status, 429);
  assert.equal(((await refused.json()) as { code: string }).code, 'rate_limited');
  assert.deepEqual(lookup.keys, ['lookup:2001:db8:aa:bb::/64']);
  assert.equal((await call(db, '/api/riot/profile?region=VN2&riotId=Ten%23VN2', { env, headers })).status, 429);
  // A crawler reads stored games only (no Riot call): the general limit applies
  const bot = await call(db, '/api/tft/player/VN2/Ten%23VN2', { env, headers, ua: BOT });
  assert.notEqual(bot.status, 429);
  assert.deepEqual(general.keys, ['riot:2001:db8:aa:bb::/64']);
});

test('player lookups: a name without #TAG says which Riot ID was tried; errors keep distinct codes', async () => {
  const db = sqliteD1();
  const env = { RIOT_API_KEY: RIOT_KEY };
  await withFetch({ riotStatus: 404 }, async () => {
    const res = await call(db, '/api/tft/player/VN2/Ai%20%C4%90%C3%B3', { env });
    assert.equal(res.status, 404);
    const body = (await res.json()) as { code: string; riotIdTried: string; tagAssumed?: boolean; error: string };
    assert.equal(body.code, 'not_found');
    assert.equal(body.riotIdTried, 'Ai Đó#VN2');
    assert.equal(body.tagAssumed, true);
    assert.match(body.error, /Ai Đó#VN2/);
    assert.match(body.error, /#TAG/);
    const tagged = (await (await call(db, '/api/tft/player/VN2/Ai%20%C4%90%C3%B3%23ABC', { env })).json()) as { tagAssumed?: boolean; riotIdTried: string };
    assert.equal(tagged.tagAssumed, undefined);
    assert.equal(tagged.riotIdTried, 'Ai Đó#ABC');
  });
  await withFetch({ riotStatus: 403 }, async () => {
    const res = await call(db, '/api/tft/player/VN2/Ai%23ABC', { env });
    assert.equal(res.status, 502);
    assert.equal(((await res.json()) as { code: string }).code, 'riot_error');
  });
  const invalid = await call(db, '/api/tft/player/VN2/a%23b%23c', { env });
  assert.equal(invalid.status, 400);
  assert.equal(((await invalid.json()) as { code: string }).code, 'invalid');
});

// ---------------------------------------------------------------------------
// P2-18: ladder snapshots
// ---------------------------------------------------------------------------

test('ladder: a partial ladder replaces the stored one when no worse or once that is hours old', () => {
  const now = Date.now();
  const full = [{ riotId: 'A#1' }, { riotId: 'B#2' }];
  const partial = [{ riotId: 'A#1' }, { riotId: 'Kỳ Thủ #2 (abc123)' }];
  assert.equal(shouldSaveLadder(full, { entries: partial, updatedAt: now }, now), true);
  assert.equal(shouldSaveLadder(partial, null, now), true);
  assert.equal(shouldSaveLadder(partial, { entries: full, updatedAt: now - 60_000 }, now), false);
  assert.equal(shouldSaveLadder(partial, { entries: full, updatedAt: now - LADDER_PARTIAL_OVERWRITE_MS }, now), true);
  assert.equal(shouldSaveLadder(partial, { entries: [{ riotId: 'Top #1' }, { riotId: 'Top #2' }], updatedAt: now }, now), true);
});

test('ladder: a copy with Challenger rows is not replaced by one whose Challenger call failed, until it is hours old', () => {
  const now = Date.now();
  const withChallenger = [{ riotId: 'A#1', tierKey: 'Challenger' }, { riotId: 'B#2', tierKey: 'Grandmaster' }];
  const fromGm = [{ riotId: 'B#2', tierKey: 'Grandmaster' }];
  assert.equal(shouldSaveLadder(fromGm, { entries: withChallenger, updatedAt: now - 60_000 }, now, true), false);
  assert.equal(shouldSaveLadder(fromGm, { entries: withChallenger, updatedAt: now - LADDER_PARTIAL_OVERWRITE_MS }, now, true), true);
  // Riot answered the Challenger call (nobody in it): saved as before
  assert.equal(shouldSaveLadder(fromGm, { entries: withChallenger, updatedAt: now - 60_000 }, now, false), true);
  // Nothing better stored: a failed-Challenger ladder is still saved
  assert.equal(shouldSaveLadder(fromGm, { entries: fromGm, updatedAt: now - 60_000 }, now, true), true);
  assert.equal(shouldSaveLadder(fromGm, null, now, true), true);
});

test('ladder: the saved copy and the route carry challengerFailed', async () => {
  const d1 = sqliteD1();
  const db = createD1Adapter(d1);
  await db.execute('CREATE TABLE IF NOT EXISTS api_snapshots (key TEXT PRIMARY KEY, body_json TEXT NOT NULL, updated_at INTEGER NOT NULL)');
  await db.execute('INSERT INTO api_snapshots (key, body_json, updated_at) VALUES (?, ?, ?)', [
    'leaderboard:JP1',
    JSON.stringify({ entries: [{ rank: 1, riotId: 'B#2', lp: 900, wins: 1, losses: 1, winRate: 50, tierKey: 'Grandmaster' }], scope: 'apex', challengerFailed: true }),
    Date.now(),
  ]);
  const res = await call(d1, '/api/riot/leaderboard?region=JP1');
  assert.equal(res.status, 200);
  assert.equal(((await res.json()) as { challengerFailed?: boolean }).challengerFailed, true);
});

test('ladder: a failed snapshot read is a 503, not a Riot rebuild on every view', async () => {
  await withFetch({ riotStatus: 200 }, async (log) => {
    const res = await call(deadD1(), '/api/riot/leaderboard?region=KR', { env: { RIOT_API_KEY: RIOT_KEY } });
    assert.equal(res.status, 503);
    assert.equal(((await res.json()) as { code: string }).code, 'unavailable');
    assert.equal(log.filter((l) => l.url.includes('riotgames')).length, 0);
  });
});

// ---------------------------------------------------------------------------
// P2-19: spot analysis scores
// ---------------------------------------------------------------------------

test('spot analysis: match % is a share of what the player holds, not a clamped 99 for every line', async () => {
  const comp = META_COMPS.find((c) => c.units.some((u) => u.items.length >= 2))!;
  const carry = comp.units.find((u) => u.items.length >= 2)!;
  const byId = new Map(tftData.items.map((i) => [i.apiName, i]));
  const components = carry.items.flatMap((id) => byId.get(id)?.composition ?? []).slice(0, 4);
  assert.ok(components.length >= 3);
  const res = await call(sqliteD1(), '/api/ai/spot-analyze', {
    method: 'POST',
    headers: { origin: 'https://metatft.cc', 'content-type': 'application/json' },
    body: { spot: { stage: '3-2', level: 6, gold: 30, hp: 70, components, currentChamps: [carry.champId] } },
  });
  assert.equal(res.status, 200);
  const scores = ((await res.json()) as { pivotLines: Array<{ matchScore: number }> }).pivotLines.map((p) => p.matchScore);
  assert.equal(scores.length, 3);
  for (const s of scores) assert.ok(s >= 0 && s <= 99, String(s));
  assert.ok(scores.some((s) => s < 99), `all 99: ${scores}`);
  // Components only: every comp uses them, but none is close to done, so no line claims a near-full match
  const onlyComponents = await call(sqliteD1(), '/api/ai/spot-analyze', {
    method: 'POST',
    headers: { origin: 'https://metatft.cc', 'content-type': 'application/json' },
    body: { spot: { stage: '3-2', level: 6, gold: 30, hp: 70, components, currentChamps: [] } },
  });
  const componentScores = ((await onlyComponents.json()) as { pivotLines: Array<{ matchScore: number }> }).pivotLines.map((p) => p.matchScore);
  for (const s of componentScores) assert.ok(s < 50, `components alone: ${componentScores}`);
  const empty = await call(sqliteD1(), '/api/ai/spot-analyze', {
    method: 'POST',
    headers: { origin: 'https://metatft.cc', 'content-type': 'application/json' },
    body: { spot: { stage: '2-1', level: 4, gold: 10, hp: 100, components: [], currentChamps: [] } },
  });
  assert.deepEqual(((await empty.json()) as { pivotLines: Array<{ matchScore: number }> }).pivotLines.map((p) => p.matchScore), [0, 0, 0]);
});

test('spot analysis: each slam goes to the held champion that carries it in the top comps', () => {
  const comp = { units: [{ champId: 'A', items: ['X'] }, { champId: 'B', items: ['Y', 'Z'] }] };
  const other = { units: [{ champId: 'C', items: ['Z'] }] };
  assert.equal(slamHolderChampId('Y', [comp, other], new Set(['A', 'B'])), 'B');
  assert.equal(slamHolderChampId('Z', [other, comp], new Set(['B', 'C'])), 'C');
  assert.equal(slamHolderChampId('Z', [comp], new Set(['A'])), null);
  const items = new Map(tftData.items.map((i) => [i.apiName, i]));
  const full = META_COMPS.find((c) => c.units.length >= 6)!;
  const allHeld = pivotFit(full, { champs: new Set(full.units.map((u) => u.champId)), slams: new Set(), components: [] }, items);
  const none = pivotFit(full, { champs: new Set(), slams: new Set(), components: [] }, items);
  assert.ok(allHeld.matchScore > 30 && allHeld.matchScore <= 99, String(allHeld.matchScore));
  assert.equal(none.matchScore, 0);
});

// ---------------------------------------------------------------------------
// P0-1 / P1-5: cron alerts and health
// ---------------------------------------------------------------------------

const TELEGRAM = { botToken: 'bot', chatId: '1' };

test('rebuild lines are keyed on their head: a changing error or retry estimate is one problem', () => {
  const a = rebuildProblem('GLOBAL|MASTER rebuild stuck: failing 26h, 4 tries in a row, next try in ~22h — D1_ERROR: overloaded (req 7f3a)');
  const b = rebuildProblem('GLOBAL|MASTER rebuild stuck: failing 27h, 5 tries in a row, next try in ~21h — D1_ERROR: timed out');
  assert.equal(a.key, b.key);
  assert.notEqual(a.key, rebuildProblem('GLOBAL|MASTER never rebuilt: failing 3h, 2 tries in a row, next try in ~1h').key);
  assert.notEqual(a.key, rebuildProblem('KR|MASTER rebuild stuck: failing 26h, 4 tries in a row, next try in ~22h').key);
  assert.equal(
    rebuildProblem('VN2|ALL tier list 4h old — D1 overloaded').key,
    rebuildProblem('VN2|ALL tier list 5h old — D1_ERROR: network lost').key
  );
  assert.match(a.text, /D1_ERROR: overloaded/);
});

test('problem keys ignore numbers, so a growing age is one problem', () => {
  assert.equal(problemKey('VN2|ALL tier list 4h old — D1 overloaded'), problemKey('VN2|ALL tier list 5h old — D1 overloaded'));
  assert.notEqual(problemKey('VN2|ALL tier list 4h old'), problemKey('KR|ALL tier list 4h old'));
  assert.equal(riotKeyRejectedProblem(['VN2', 'KR'], '401').key, 'riot-key-rejected');
  assert.equal(riotKeyRejectedProblem(['VN2'], '401').repeatMs, RIOT_KEY_REPEAT_MS);
});

test('cron alerts: first occurrence at once, then once per repeat window; a failed send retries next tick', async () => {
  const db = createD1Adapter(sqliteD1());
  const sent: string[] = [];
  let deliver = true;
  const send = async (_cfg: unknown, html: string) => {
    if (deliver) sent.push(html);
    return deliver;
  };
  const t0 = Date.UTC(2026, 11, 10, 5, 10);
  const key = riotKeyRejectedProblem(['VN2', 'KR'], '401');
  const stale = cronProblem('GLOBAL|ALL tier list 4h old');
  const run = (now: number, problems = [key, stale], hourlySlot = false) =>
    alertCronProblems({ db, telegram: TELEGRAM, problems, nowMs: now, hourlySlot, send });

  assert.deepEqual((await run(t0)).sent.sort(), ['riot-key-rejected', stale.key].sort());
  assert.equal(sent.length, 1);
  assert.match(sent[0], /Key Riot bị từ chối \(HTTP 401\) ở VN2, KR/);
  // Next tick: same problems, nothing new (the age changed, the key did not)
  assert.deepEqual((await run(t0 + 600_000, [key, cronProblem('GLOBAL|ALL tier list 5h old')])).sent, []);
  // A new problem goes out alone, with a note about the ongoing ones
  const fresh = cronProblem('retention: D1 overloaded');
  assert.deepEqual((await run(t0 + 1_200_000, [key, stale, fresh])).sent, [fresh.key]);
  assert.match(sent.at(-1)!, /\+2 lỗi đã báo/);
  // The Riot key repeats after an hour, the stale tier list only after six
  assert.deepEqual((await run(t0 + RIOT_KEY_REPEAT_MS)).sent, ['riot-key-rejected']);
  assert.deepEqual((await run(t0 + 6 * 3_600_000)).sent.sort(), ['riot-key-rejected', stale.key].sort());
  // Telegram down: the claim is given back and the next tick sends it
  deliver = false;
  const other = cronProblem('channel posts: Discord 500');
  const failed = await run(t0 + 6 * 3_600_000 + 600_000, [other]);
  assert.deepEqual(failed.released, [other.key]);
  deliver = true;
  assert.deepEqual((await run(t0 + 6 * 3_600_000 + 1_200_000, [other])).sent, [other.key]);
});

test('cron alerts: without Telegram nothing is claimed; a dead D1 falls back to the first tick of each hour', async () => {
  const sent: string[] = [];
  const send = async (_cfg: unknown, html: string) => {
    sent.push(html);
    return true;
  };
  const p = [cronProblem('VN2 crawl: D1 overloaded')];
  const t0 = Date.UTC(2026, 11, 10, 5, 10);
  const none = await alertCronProblems({ db: createD1Adapter(sqliteD1()), telegram: {}, problems: p, nowMs: t0, hourlySlot: true, send });
  assert.deepEqual(none.sent, []);
  const dead = createD1Adapter(deadD1());
  assert.deepEqual((await alertCronProblems({ db: dead, telegram: TELEGRAM, problems: p, nowMs: t0, hourlySlot: false, send })).sent, []);
  const hourly = await alertCronProblems({ db: dead, telegram: TELEGRAM, problems: p, nowMs: t0, hourlySlot: true, send });
  assert.deepEqual(hourly.sent, [p[0].key]);
  assert.match(sent[0], /chống lặp/);
});

/** Runs one cron tick at `at` and waits for every job it started */
async function tick(env: Record<string, unknown>, at: number): Promise<void> {
  const pending: Promise<unknown>[] = [];
  worker.scheduled({ scheduledTime: at, cron: '*/10 * * * *' }, env as never, { waitUntil: (p) => void pending.push(p) });
  await Promise.all(pending);
}

const telegramTexts = (log: FetchLog) =>
  log.filter((l) => l.url.includes('api.telegram.org')).map((l) => String(JSON.parse(l.body || '{}').text ?? ''));

test('cron: a missing Riot key is reported on the first tick, then hourly', async () => {
  const d1 = sqliteD1();
  const env = baseEnv(d1, { TELEGRAM_BOT_TOKEN: 'bot', TELEGRAM_CHAT_ID: '1' });
  // 05:10 UTC: not a news, slow or hourly tick
  const t0 = Date.UTC(2026, 11, 10, 5, 10);
  await withFetch({}, async (log) => {
    await tick(env, t0);
    await tick(env, t0 + 600_000);
    const texts = telegramTexts(log);
    assert.equal(texts.length, 1);
    assert.match(texts[0], /RIOT_API_KEY/);
    await tick(env, t0 + RIOT_KEY_REPEAT_MS);
    assert.equal(telegramTexts(log).length, 2);
  });
});

test('cron: a rejected Riot key (401) goes to Telegram on the tick that first sees it', async () => {
  const d1 = sqliteD1();
  const env = baseEnv(d1, { TELEGRAM_BOT_TOKEN: 'bot', TELEGRAM_CHAT_ID: '1', RIOT_API_KEY: RIOT_KEY });
  const t0 = Date.UTC(2026, 11, 10, 5, 10);
  await withFetch({ riotStatus: 401 }, async (log) => {
    await tick(env, t0);
    const first = telegramTexts(log).filter((t) => /Key Riot bị từ chối \(HTTP 401\)/.test(t));
    assert.equal(first.length, 1, telegramTexts(log).join('\n---\n'));
    assert.match(first[0], /VN2/);
    await tick(env, t0 + 600_000);
    assert.equal(telegramTexts(log).filter((t) => /Key Riot bị từ chối/.test(t)).length, 1, 'deduped for an hour');
  });
});

test('health: fresh data is ok; a stopped crawl, a stale rebuild or a rejected key is not', async () => {
  const regions = ['VN2', 'GLOBAL'];
  const now = Date.UTC(2026, 11, 10, 6, 0);
  const d1 = sqliteD1();
  const db = createD1Adapter(d1);
  await db.ensureInitialized();
  const empty = await computeHealth(db, regions, now);
  assert.equal(empty.ok, false);
  assert.equal(empty.checks.newestMatch.ok, false);

  await db.execute(
    "INSERT INTO matches (match_id, region, game_datetime, patch, queue_id, tft_set_number, raw_json, ingested_at) VALUES ('m1', 'VN2', ?, '19.1', 1100, 19, '', ?)",
    [now - 30 * 60_000, now - 20 * 60_000]
  );
  const snap = (key: string, body: unknown) =>
    db.execute('INSERT OR REPLACE INTO api_snapshots (key, body_json, updated_at) VALUES (?, ?, ?)', [key, JSON.stringify(body), now]);
  await snap('agg:comp-day:watermark', { at: now - 25 * 60_000, caughtUp: true });
  await snap('rebuild-state', { 'VN2|ALL': now - 50 * 60_000, 'GLOBAL|ALL': now - 70 * 60_000, 'GLOBAL|GRANDMASTER': 0 });
  // A stored match alone (a visitor's profile lookup stores matches too) does not say the crawl is alive
  const lookupOnly = await computeHealth(db, regions, now);
  assert.equal(lookupOnly.checks.newestMatch.ok, false, 'no crawl mark');
  assert.equal(lookupOnly.checks.newestMatch.ageMin, 20, 'newest match still reported');
  // The crawl's own mark: the crawl-day counter row, written only when a crawl tick stored matches
  await db.execute('INSERT OR REPLACE INTO api_snapshots (key, body_json, updated_at) VALUES (?, ?, ?)', [
    crawlDayKey(now - 86_400_000),
    JSON.stringify({ matches: 25_000 }),
    now - 15 * 60_000,
  ]);
  const healthy = await computeHealth(db, regions, now);
  assert.equal(healthy.ok, true, JSON.stringify(healthy));
  assert.equal(healthy.checks.rebuilds.oldest, 'GLOBAL|ALL');
  assert.equal(healthy.checks.newestMatch.ageMin, 20);
  assert.equal(healthy.checks.newestMatch.crawlAgeMin, 15, "yesterday's row counts right after midnight");

  const later = await computeHealth(db, regions, now + MAX_NEWEST_MATCH_AGE_MS + 60_000);
  assert.equal(later.checks.newestMatch.ok, false);
  assert.equal(later.checks.rebuilds.ok, false);
  await db.execute(
    "INSERT INTO sync_state (region, last_sync_at, matches_count, participants_count, is_syncing, last_error) VALUES ('KR', NULL, 0, 0, 0, 'Riot API key rejected (HTTP 401) — x')"
  );
  const rejected = await computeHealth(db, regions, now);
  assert.equal(rejected.ok, false);
  assert.deepEqual(rejected.checks.riotKey.rejected, ['KR']);

  const unreadable = await computeHealth(createD1Adapter(deadD1()), regions, now);
  assert.equal(unreadable.ok, false);
  assert.equal(unreadable.checks.newestMatch.error, 'unreadable');
});

test('/api/health says ok:false when data is not flowing (503 with ?strict=1); /api/status stays 200 with the same ok', async () => {
  const d1 = sqliteD1();
  const health = await call(d1, '/api/health');
  assert.equal(health.status, 200, 'the deploy smoke test reads the JSON (scripts/ci-smoke.mjs)');
  assert.equal(health.headers.get('cache-control'), 'no-store');
  assert.equal(((await health.json()) as { ok: boolean }).ok, false);
  const strict = await call(d1, '/api/health?strict=1');
  assert.equal(strict.status, 503);
  const status = await call(d1, '/api/status');
  assert.equal(status.status, 200);
  assert.equal(((await status.json()) as { ok: boolean }).ok, false);
});

test('health reads the snapshot keys the pipeline writes', async () => {
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync('src/lib/stats/comp-day-aggregates.ts', 'utf8'), /'agg:comp-day:watermark'/);
  assert.match(readFileSync('src/lib/stats/data-pipeline-tick.ts', 'utf8'), /'rebuild-state'/);
  // The crawl-day counter key the health check reads is the one recordCrawledMatches writes
  assert.ok(
    readFileSync('src/lib/stats/data-pipeline-tick.ts', 'utf8').includes(
      'const crawlDayKey = (nowMs: number) => `crawl-day:${new Date(nowMs).toISOString().slice(0, 10)}`;'
    )
  );
  assert.equal(crawlDayKey(Date.UTC(2026, 11, 10, 23, 59)), 'crawl-day:2026-12-10');
});
