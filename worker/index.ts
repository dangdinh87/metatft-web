import { Hono, type MiddlewareHandler } from 'hono';
// resvg's wasm, bundled by wrangler as a WebAssembly.Module: lets /api/og answer PNG (in-app share cards)
import { COUNTRY_COOKIE, isLikelyBot, normalizeCountry } from '../src/lib/geo/visitor-geo';
import { listOfficialNews } from '../src/lib/assistant/riot-official-news';
import {
  listAutoArticlesResult,
  listLocalizedAutoArticlesResult,
  loadLocalizedAutoArticle,
  loadNewsSsrData,
} from '../src/lib/articles/article-server-data';
import { runAutoTranslationStep } from '../src/lib/articles/auto-article-translation-step';
import { runAutoNewsPipeline, type AutoNewsResult } from '../src/lib/articles/auto-news-pipeline';
import { readDisabledAugments } from '../src/lib/articles/disabled-augments';
import { patchChangesFor, readPatchChanges } from '../src/lib/articles/patch-entity-changes';
import { runPatchNotesCron } from '../src/lib/articles/patch-notes-cron';
import type { ArticleLlmConfig } from '../src/lib/articles/article-llm';
import { loadMidPatchAddenda } from '../src/lib/articles/midpatch-addendum-store';
import { runDistribution } from '../src/lib/distribution/run';
import { loadCompNames } from '../src/lib/clustering/comp-names-store';
import { loadLadderComps } from '../src/lib/players/ladder-comps';
import { getRankHistory, snapshotCrawlRoster } from '../src/lib/players/rank-snapshots';
import { computeLeakHeuristic } from '../src/lib/players/leak-heuristic';
import resvgWasm from '@resvg/resvg-wasm/index_bg.wasm';
import { META_COMPS } from '../src/data/metaComps';
import { champById, itemById, resolveCanonicalItemId, tftData, traitById, traitByName } from '../src/data/gameData';
import { resolveMatchItemId, resolveMatchTraitId, resolveMatchUnitId } from '../src/lib/cdragon/sync';
import { clientIpKey } from '../src/lib/net/client-ip-key';
import { bundledStatsObserved, hasObservedSample } from '../src/lib/observed-stats';
import { loadSetBundles } from '../src/data/set-datasets';
import { SETS } from '../src/data/set-registry';
import {
  computeEntityStats,
  fetchRegionChallengerLeaderboard,
  getClusteredMetaComps,
  getServedCompsJson,
  primeLeaderboardCaches,
  type RegionLeaderboard,
  getMetaSyncStatus,
  lookupOrFetchPlayerProfile,
  syncRegionMatches,
  rebuildAllBrackets,
  rebuildRegionAnalytics,
} from '../src/lib/clustering/meta-engine';
import type { ServedOption } from '../src/lib/clustering/served-comps';
import { foldNewMatchesIntoDayStats } from '../src/lib/stats/comp-day-aggregates';
import { foldNewMatchesIntoDetails } from '../src/lib/stats/comp-day-details';
import { captureTierSnapshot, readTierChangeLog } from '../src/lib/stats/tier-history';
import { claimCronTick, crawlBudgetsForTick, pruneOldMatches, readBracketBuiltAt, recordCrawledMatches, runRebuildSchedule } from '../src/lib/stats/data-pipeline-tick';
import { createD1Adapter, type D1DatabaseLike } from '../src/lib/db/d1Adapter';
import { readOffbeatLikeCounts, setOffbeatLike } from '../src/lib/offbeat/offbeat-likes';
import { readApiSnapshotStrict, type ApiSnapshot } from '../src/lib/db/api-snapshots';
import { toServerStatusNotices } from '../src/lib/riot/server-status';
import { handleInsightsRequest, INSIGHTS_PATH } from '../src/lib/stats/insights-api';
import { readUnitItems } from '../src/lib/stats/insights-store';
import { countAiAnswersSince, insertAssistantChat, readAssistantChats } from '../src/lib/assistant/assistant-chat-log';
import { DEFAULT_RANK_BRACKET } from '../src/lib/rank-brackets';
import {
  acceptedOgTier,
  findShareComp,
  injectDynamicOgMeta,
  normalizeOgShareParams,
  renderOgCard,
  type OgCardParams,
} from '../src/lib/og/renderOgCard';
import { parseShareCardUrl, SHARE_CARD_PREFIX, SHARE_CARD_VERSION } from '../src/lib/og/share-card-url';
import { bearerMatches, visitorHashSalt } from './admin-auth';
import { canonicalApiUrl, canonicalPageUrl } from './edge-cache-key';
import { alertCronProblems, cronProblem, rebuildProblem, RIOT_KEY_REPEAT_MS, riotKeyRejectedProblem, type CronProblem } from './cron-alerts';
import { computeHealth, type HealthReport } from './health-check';
import { cspReportOnlyFor } from './csp-report-only';
import { isBot, MAX_COUNT_BODY_BYTES, readCountBody, sourceOf, writeCounts, type AnalyticsEngineLike, type Visitor } from './event-counter';
import { readVideoTarget, videoLocation, VIDEO_LINK_PREFIX } from './video-links';
import { ladderPlaceholders, shouldSaveLadder } from './ladder-snapshot-policy';
import {
  setEntityDataProbe,
  buildPageSeo,
  buildLlmsTxt,
  isSitemapLocale,
  buildRobotsTxt,
  buildLocaleSitemapXml,
  buildSitemapIndexXml,
  injectSeoIntoHtml,
  isPagePath,
  offbeatRowPath,
  retiredPbeRedirect,
  type SeoSyncInfo,
} from '../src/lib/seo/page-seo';
import { getEntityLocaleTable } from '../src/lib/i18n/entity-locale-tables';

// Entity pages are indexable in a locale only when that locale has entity data for the live set
// Tables marked partial (names only, or a language without page guides) localize the page but stay noindex
setEntityDataProbe((lang, setNumber) => {
  const table = getEntityLocaleTable(lang, setNumber);
  return table !== null && !table.partial;
});
import { isIndexablePlayer, listIndexablePlayers, loadPlayerSeoData, refreshIndexablePlayers } from '../src/lib/seo/player-seo-data';
import { canonicalRedirectPath, parseSitePath, retiredDetailFallbackPath } from '../src/lib/seo/site-routes';
import { DEFAULT_SITE_ORIGIN, SITE_LANGS, isSiteLang, normalizeOrigin, type SiteLang } from '../src/lib/seo/site-config';
import {
  handleAssistantChat,
  handleAssistantReport,
  isSameOriginRequest,
  readCappedJson,
  type AssistantHandlerEnv,
} from '../src/lib/assistant/assistant-api-handlers';
import { escapeTelegramHtml, sendTelegramMessage } from '../src/lib/assistant/telegram-notify';
import { formatSplusTelegram, readSplusResult, runDailySplus } from '../src/lib/consensus/daily-splus-job';
import { pivotFit, slamHolderChampId } from '../src/lib/tools/spot-pivot-fit';
import { d1AiAnswerBudget } from '../src/lib/assistant/ai-answer-budget';
import {
  parseRegionCode,
  parseStatsRegion,
  redactRiotSecrets,
  RiotApiClient,
  RiotApiHttpError,
  RiotApiRateLimitError,
  sanitizeRiotKey,
  SUPPORTED_REGIONS,
} from '../src/lib/riot/client';
import { regionFromUrlParam } from '../src/types/tft';
import type {
  LeaderboardEntry,
  MetaComp,
  MetaSyncStatus,
  PlayerProfile,
  RegionCode,
  SpotAnalysisRequest,
  SpotAnalysisResult,
  StatsEntityType,
  StatsRegion,
  TftItem,
} from '../src/types/tft';

/** Default patch number derived from the active dataset instead of a hardcoded value. */

/**
 * Sync status as served to the public: data-volume counts the UI never shows (ladder size,
 * participant totals) are dropped so they cannot be read from DevTools either, and so is the last crawl
 * error (audit P3-4: Riot / D1 messages are for the owner, who gets them by Telegram and /api/health).
 */
function publicSync(sync: MetaSyncStatus): MetaSyncStatus {
  const { ladderPlayers: _l, participantsSampled: _p, matchesTotal: _t, lastError: _e, ...rest } = sync as MetaSyncStatus & {
    ladderPlayers?: number;
    participantsSampled?: number;
    matchesTotal?: number;
  };
  return rest as MetaSyncStatus;
}

export interface WorkerEnv {
  DB: D1DatabaseLike;
  /** Version metadata binding (wrangler.jsonc): `id` changes with every deploy */
  CF_VERSION_METADATA?: { id: string; tag?: string; timestamp?: string };
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  RIOT_API_KEY?: string;
  /** Epoch ms when scripts/set-riot-key.sh uploaded the current dev key (drives the expiry reminder) */
  RIOT_KEY_SET_AT?: string;
  RIOT_KEY_TIER?: 'dev' | 'prod';
  /**
   * Bearer token for POST /api/tft/sync (wrangler secret put ADMIN_SYNC_TOKEN). Without it the
   * endpoint is closed: the 15-min cron does the syncing, and the public must not spend the Riot key.
   */
  ADMIN_SYNC_TOKEN?: string;
  /**
   * Salt of the stored visitor hashes (Choncc conversation id, /bai-di like voter): wrangler secret put
   * CHATLOG_SALT. Unset = ADMIN_SYNC_TOKEN, as before (worker/admin-auth.ts visitorHashSalt).
   */
  CHATLOG_SALT?: string;
  /** Stored matches per day across all servers (default DEFAULT_DAILY_MATCH_CAP; D1 write allowance) */
  CRAWL_DAILY_MATCH_CAP?: string;
  GEMINI_API_KEY?: string;
  /** Paid fallback model(s) for article jobs after Gemini (comma-separated), see src/lib/articles/article-llm.ts */
  WORKERS_AI_ARTICLE_MODEL?: string;
  /** '1' = let the news cron fall back to Workers AI when Gemini fails (off: shared neuron allowance) */
  ARTICLE_WORKERS_AI?: string;
  /** VietAPI key (same account as cv-app): news cron fallback after Gemini */
  VIETAPI_KEY?: string;
  /** VietAPI model override for the news cron (default deepseek-v4-flash) */
  VIETAPI_ARTICLE_MODEL?: string;
  /** VietAPI model override for Choncc's fallback after Workers AI; comma-separated chain (default deepseek-v4-flash) */
  VIETAPI_CHAT_MODEL?: string;
  /** Optional chat model override; comma-separated chain (default gemini-3.8-flash → gemini-2.5-flash). */
  GEMINI_CHAT_MODEL?: string;
  /** Cloudflare Workers AI for the assistant (same vars as Anfield Daily; wrangler secret put …). */
  CF_AIG_ACCOUNT_ID?: string;
  CF_AIG_TOKEN?: string;
  CF_AIG_GATEWAY_ID?: string;
  /** Optional Workers AI model override, comma-separated chain (default @cf/google/gemma-4-26b-a4b-it). */
  WORKERS_AI_CHAT_MODEL?: string;
  /** Bot + chat that receive user reports (wrangler secret put …). */
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  /** Public Telegram channel for article + weekly top-comps posts (same bot token). See docs/distribution.md. */
  TELEGRAM_CHANNEL_ID?: string;
  /** Discord channel webhook for the same posts. */
  DISCORD_WEBHOOK_URL?: string;
  /** Cloudflare rate limiting binding for the assistant (wrangler.jsonc `ratelimits`). */
  ASSISTANT_RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /**
   * Per-IP (IPv6 /64) limit for endpoints that spend the Riot key or heavy D1 work: ladder misses and
   * crawler profile reads (`riot:`), filtered /api/tft/stats misses (`stats:`), /api/og renders (`og:`).
   */
  RIOT_RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** Player lookups by visitors (~5 a minute per IP, audit P2-16): each new one costs up to ~22 Riot calls */
  PLAYER_LOOKUP_RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** POST /api/tft/offbeat-likes: per IP, so one script cannot flood the likes table */
  LIKE_RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** Action counter (POST /api/e, /v/<slug>): where counts go, and how many requests one IP may send */
  EVENTS?: AnalyticsEngineLike;
  EVENT_RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** Canonical public origin, e.g. https://example.vn (falls back to the request origin) */
  SITE_URL?: string;
}

function resolveSiteOrigin(env: WorkerEnv, requestUrl: string): string {
  return (
    normalizeOrigin(env.SITE_URL) ||
    normalizeOrigin(DEFAULT_SITE_ORIGIN) ||
    new URL(requestUrl).origin
  );
}

type WaitUntilContext = { waitUntil(promise: Promise<unknown>): void };

/**
 * Lets a request read the finished tier list from its stored row (src/lib/clustering/served-comps.ts). Undefined
 * without a version id (dev, tests) or a context to finish the write in: the list is then computed.
 */
function servedOption(env: WorkerEnv, ctx: WaitUntilContext | undefined): ServedOption | undefined {
  const codeVersion = env.CF_VERSION_METADATA?.id;
  return codeVersion && ctx ? { codeVersion, waitUntil: (work) => ctx.waitUntil(work) } : undefined;
}

async function loadSeoComps(env: WorkerEnv, ctx: WaitUntilContext | undefined): Promise<MetaComp[]> {
  return (await loadSeoContext(env, ctx)).comps;
}

/** Runs `fn`, retrying once after a short pause: D1 sheds load under crawler bursts. */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch {
    await new Promise((r) => setTimeout(r, 250));
    return fn();
  }
}

/**
 * failed: comps could not be read at all. degraded: the page can render, but something it quotes
 * (entity stats) failed — such a render is served but never edge-cached, so a D1 hiccup can't pin a
 * thinner page for the whole stale window.
 */
type SeoContext = { comps: MetaComp[]; sync: SeoSyncInfo | null; failed?: boolean; degraded?: boolean };
type EntityStatKind = 'units' | 'items' | 'augments';
type EntityStatRows = Awaited<ReturnType<typeof computeEntityStats>>['rows'];

// One context per isolate for a minute: every uncached page miss otherwise re-reads the comps and,
// for the pages that quote them, the entity stats; a crawler burst of misses overloads D1. Data only
// changes on the cron, so a 60 s copy is never meaningfully stale.
const SEO_CONTEXT_TTL_MS = 60_000;
// Only settled values are shared: a Worker request may not await another request's pending I/O
let seoContextMemo: { at: number; value: SeoContext } | null = null;
/** Keyed `${region}:${kind}`: the SSR pages read SSR_STATS_REGION, the assistant keeps GLOBAL */
const entityStatsMemo = new Map<string, { at: number; rows: EntityStatRows }>();

/**
 * Server whose numbers the server-rendered pages quote (audit P2-14). The app shows one server's tier
 * list, and a visitor with no saved choice or country cookie, which includes every crawler, gets VN2
 * (App.tsx regionForVisitor; the link without ?region= is VN2 too). Rendering GLOBAL made Googlebot's
 * <head> disagree with the page it renders (Top 4 61.7% vs 53.1% on 10/12). The dev server
 * (server/apiPlugin.ts) and the FAQ (HomeFaq.tsx) already read VN2.
 */
const SSR_STATS_REGION: StatsRegion = 'VN2';

/**
 * Comps + latest sync for SSR pages, sitemap lastmod and llms.txt. Entity stats are opt-in: only
 * /faq (all three) and item pages (items) quote them, and the augments aggregate alone takes ~2.5 s,
 * so loading them for every page made each cache miss (every page after a deploy, per data centre)
 * wait that long for numbers it never printed.
 */
async function loadSeoContext(
  env: WorkerEnv,
  ctx: WaitUntilContext | undefined,
  options: { entityStats?: readonly EntityStatKind[] } = {}
): Promise<SeoContext> {
  let base: SeoContext;
  if (seoContextMemo && Date.now() - seoContextMemo.at < SEO_CONTEXT_TTL_MS) {
    base = seoContextMemo.value;
  } else {
    try {
      base = await withRetry(() => loadSeoContextUncached(env, ctx));
      seoContextMemo = { at: Date.now(), value: base };
    } catch {
      // Not memoized: the next request tries D1 again
      return { comps: [], sync: null, failed: true };
    }
  }
  const kinds = options.entityStats ?? [];
  // Bootstrap (no live data) entity rows are synthetic — never quote them
  if (!kinds.length || !base.sync || base.sync.matchesSampled <= 0) return base;
  const rows = await Promise.all(kinds.map((kind) => loadEntityStatRows(env, kind)));
  const entityStats = { units: [] as EntityStatRows, items: [] as EntityStatRows, augments: [] as EntityStatRows };
  kinds.forEach((kind, i) => (entityStats[kind] = rows[i] ?? []));
  return { ...base, degraded: rows.some((r) => r === null), sync: { ...base.sync, entityStats } };
}

/** null = the query failed (the page renders without the numbers but is not cached). */
async function loadEntityStatRows(
  env: WorkerEnv,
  kind: EntityStatKind,
  region: StatsRegion = SSR_STATS_REGION
): Promise<EntityStatRows | null> {
  const key = `${region}:${kind}`;
  const hit = entityStatsMemo.get(key);
  if (hit && Date.now() - hit.at < SEO_CONTEXT_TTL_MS) return hit.rows;
  try {
    const rows = (await computeEntityStats(createD1Adapter(env.DB), { type: kind, region })).rows;
    entityStatsMemo.set(key, { at: Date.now(), rows });
    return rows;
  } catch {
    return null;
  }
}

async function loadSeoContextUncached(env: WorkerEnv, ctx: WaitUntilContext | undefined): Promise<SeoContext> {
  const { comps, sync } = await getClusteredMetaComps(createD1Adapter(env.DB), {
    region: SSR_STATS_REGION,
    served: servedOption(env, ctx),
  });
  return {
    comps,
    sync: sync
      ? {
          matchesSampled: sync.matchesSampled,
          lastSyncAt: sync.lastSyncAt,
          windowDays: sync.windowDays ?? null,
          weightedWindow: sync.weightedWindow,
          ladderPlayers: sync.ladderPlayers,
          // Pages name the server their numbers come from ('(máy chủ VN2)', sample sentence)
          region: SSR_STATS_REGION,
        }
      : null,
  };
}

/** Entity stats a page quotes in its server-rendered text (see loadSeoContext). */
function entityStatsForPath(pathname: string): readonly EntityStatKind[] {
  const route = parseSitePath(pathname);
  if (route?.faq) return ['units', 'items', 'augments'];
  if (route?.detail?.kind === 'item') return ['items'];
  return [];
}

type PlayerRefList = Array<{ region: string; riotId: string }>;

// The sitemap's player set (most active PLAYER_INDEX_LIMIT players), shared by /sitemaps/*.xml,
// /leaderboards and every profile render that decides index vs noindex. The cron builds it
// (refreshIndexablePlayers, quiet tick :20/:50); a request only reads that one row, kept per isolate 10 minutes.
const INDEXABLE_PLAYERS_TTL_MS = 10 * 60_000;
let indexablePlayersMemo: { at: number; value: PlayerRefList } | null = null;

async function loadIndexablePlayers(env: WorkerEnv): Promise<PlayerRefList> {
  if (indexablePlayersMemo && Date.now() - indexablePlayersMemo.at < INDEXABLE_PLAYERS_TTL_MS) {
    return indexablePlayersMemo.value;
  }
  try {
    const value = await withRetry(() => listIndexablePlayers(createD1Adapter(env.DB)));
    indexablePlayersMemo = { at: Date.now(), value };
    return value;
  } catch (err) {
    // The list this isolate read last is better than a 503 for every profile and sitemap (audit P2-29)
    if (indexablePlayersMemo) return indexablePlayersMemo.value;
    throw err;
  }
}

/** Edge cache for rendered HTML pages / sitemap — TTL matches the 15-min cron. */
const SEO_CACHE_TTL_SECONDS = 900;
/**
 * Page HTML stays in the edge cache this long, but is "fresh" only for SEO_CACHE_TTL_SECONDS:
 * after that a hit is served at once and re-rendered in the background (stale-while-revalidate),
 * so visitors almost never wait on the D1 queries of a miss (1.4–1.9 s cold vs ~0.2 s hit).
 */
const SEO_CACHE_STALE_SECONDS = 86_400;
/** When the cached copy was rendered (ms epoch); internal, stripped before reaching the browser. */
const RENDERED_AT_HEADER = 'X-Rendered-At';
// Cache keys being re-rendered by this isolate, so a burst of stale hits refreshes a page once
const seoRefreshing = new Set<string>();

function getEdgeCache(): Cache | null {
  const store = (globalThis as unknown as { caches?: { default?: Cache } }).caches;
  return store?.default ?? null;
}

/** Default Riot tag per platform, used when a search has no '#TAG'. */
const DEFAULT_TAG_BY_REGION: Partial<Record<RegionCode, string>> = {
  VN2: 'VN2',
  KR: 'KR1',
  NA1: 'NA1',
  EUW1: 'EUW',
  OC1: 'OC1',
  JP1: 'JP1',
};

function validateWorkerRiotId(
  rawRiotId: string,
  fallbackRegion: RegionCode
): { valid: boolean; gameName: string; tagLine: string; error?: string; tagAssumed?: boolean } {
  // NFC: a Vietnamese name typed with combining marks must match the precomposed one Riot stores
  const trimmed = String(rawRiotId || '').normalize('NFC').trim();
  if (!trimmed || trimmed.length > 44 || /[/\\<>%`\x00-\x1f\x7f]|\.\./.test(trimmed)) {
    return { valid: false, gameName: '', tagLine: '', error: 'Riot ID không hợp lệ.' };
  }
  const parts = trimmed.split('#');
  if (parts.length > 2) {
    return { valid: false, gameName: '', tagLine: '', error: 'Riot ID chỉ được chứa một dấu #.' };
  }
  const gameName = parts[0].trim();
  // No '#': Riot's default tag for the region (KR → KR1, EUW1 → EUW), not the region code itself
  const tagLine = (parts.length === 2 ? parts[1] : DEFAULT_TAG_BY_REGION[fallbackRegion] ?? fallbackRegion).trim();
  if (gameName.length < 1 || gameName.length > 24 || !/^[\p{L}\p{N}]{2,8}$/u.test(tagLine)) {
    return { valid: false, gameName: '', tagLine: '', error: 'Định dạng Tên#TAG không hợp lệ.' };
  }
  return { valid: true, gameName, tagLine, ...(parts.length === 1 ? { tagAssumed: true } : {}) };
}

function formatCompsForLang(comps: MetaComp[], lang: 'vi' | 'en'): MetaComp[] {
  if (lang !== 'en') return comps;
  return comps.map((c) => ({
    ...c,
    name: c.nameEn || c.name,
    subtitle: c.subtitleEn || c.subtitle,
  }));
}

function computeWorkerSpotHeuristic(req: SpotAnalysisRequest): SpotAnalysisResult {
  const { spot } = req;
  const itemMap = new Map(tftData.items.map((i) => [i.apiName, i]));
  const champMap = new Map(tftData.champions.map((c) => [c.apiName, c]));
  const recipeLookup = new Map<string, TftItem>();
  for (const it of tftData.items) {
    if (it.composition.length === 2) {
      const k = [...it.composition].sort().join('+');
      if (!recipeLookup.has(k) || it.category === 'emblem') recipeLookup.set(k, it);
    }
  }

  const candidateSlams = new Map<string, { item: TftItem; pair: [string, string] }>();
  for (let i = 0; i < spot.components.length; i++) {
    for (let j = i + 1; j < spot.components.length; j++) {
      const k = [spot.components[i], spot.components[j]].sort().join('+');
      const crafted = recipeLookup.get(k);
      if (crafted && !candidateSlams.has(crafted.apiName)) {
        candidateSlams.set(crafted.apiName, {
          item: crafted,
          pair: [spot.components[i], spot.components[j]],
        });
      }
    }
  }

  // What the player holds; the match % is min(share of it the comp uses, share of the comp it covers):
  // the raw score clamped to 99 put every line at 99% from three components on (audit P2-19)
  const held = {
    champs: new Set(spot.currentChamps.filter((id) => champMap.has(id))),
    slams: new Set(candidateSlams.keys()),
    components: spot.components,
  };
  const scored = META_COMPS.map((comp) => {
    const fit = pivotFit(comp, held, itemMap);
    const score = fit.baseScore + (comp.tier === 'S+' || comp.tier === 'S' ? 8 : comp.tier === 'A' ? 4 : 0);
    return { comp, score, compMatches: fit.compMatches, matchScore: fit.matchScore };
  }).sort((a, b) => b.score - a.score || a.comp.avgPlace - b.comp.avgPlace);

  // Each slam goes to the held champion that carries it in the top pivots; else the priciest held one
  const holder =
    spot.currentChamps
      .map((id) => champMap.get(id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.cost - a.cost)[0]?.name || 'Tướng giữ đồ tạm 2★';
  const pivots = scored.slice(0, 3).map((s) => s.comp);
  const holderOf = (itemApiName: string) => {
    const id = slamHolderChampId(itemApiName, pivots, held.champs);
    return (id && champMap.get(id)?.name) || holder;
  };

  const slamRecommendations = Array.from(candidateSlams.values())
    .sort((a, b) => a.item.avgPlace - b.item.avgPlace)
    .slice(0, 3)
    .map(({ item, pair }) => ({
      itemApiName: item.apiName,
      itemName: item.name,
      componentsUsed: pair,
      holderSuggestion: holderOf(item.apiName),
      reason: `Ghép ngay giúp giữ máu tốt${bundledStatsObserved() ? ` (#${item.avgPlace.toFixed(2)} TB)` : ''}.`,
    }));

  const action: 'ROLL' | 'LEVEL' | 'ECON' =
    spot.hp <= 38 ? 'ROLL' : spot.gold >= 44 && spot.level < 8 ? 'LEVEL' : 'ECON';

  return {
    source: 'heuristic-set18',
    boardDiagnosis: `Vòng ${spot.stage} · Cấp ${spot.level} · ${spot.hp} Máu · ${spot.gold}v.`,
    tempoCall: {
      action,
      headline:
        action === 'ROLL'
          ? `Xả vàng ổn định khung 2★ tại Cấp ${spot.level}`
          : action === 'LEVEL'
            ? `Đẩy Cấp ${spot.level + 1} mở tỉ lệ tướng chủ lực`
            : 'Giữ lợi tức 50v nuôi nhịp lên cấp kế tiếp',
      reason: `Tối ưu kinh tế dựa trên ngưỡng ${spot.hp} HP và ${spot.gold} vàng.`,
    },
    slamRecommendations,
    pivotLines: scored.slice(0, 3).map(({ comp, compMatches, matchScore }) => ({
      compId: comp.id,
      compName: comp.name,
      tier: comp.tier,
      // 0-99, spot-pivot-fit.ts
      matchScore,
      reason: `Khớp ${compMatches} mảnh BiS (${comp.playstyle})${hasObservedSample(comp) ? `, Top 4 ${comp.top4Rate}%` : ''}.`,
    })),
  };
}

const app = new Hono<{ Bindings: WorkerEnv }>();

// The PBE set (for /pbe and its SEO), when there is one, is a lazy chunk in the browser build; load
// it once per isolate before serving. The imports are bundled into the Worker, so no I/O happens
// here. The live set is a static import and an archive set is only ever shown in the browser.
let allSetsLoaded = false;
app.use('*', async (_c, next) => {
  if (!allSetsLoaded) {
    await loadSetBundles(SETS.filter((s) => s.status === 'pbe').map((s) => s.setNumber));
    allSetsLoaded = true;
  }
  await next();
});

// www.metatft.cc → metatft.cc (301, path + query kept) so search engines index one host only
app.use('*', async (c, next) => {
  const url = new URL(c.req.url);
  if (url.hostname.startsWith('www.')) {
    url.hostname = url.hostname.slice(4);
    return c.redirect(url.toString(), 301);
  }
  await next();
});

// Aggregated stats change only when a cron tick (every 10 min) rebuilds them, so they are cached at the
// edge for one tick (10 min; was 2 min, 09/12: each miss re-reads D1 and spends Worker CPU) and in the
// browser (1 min, then served stale for 5 min while revalidating).
const SERVER_STATUS_PATH = '/api/tft/server-status';
const DISABLED_AUGMENTS_PATH = '/api/tft/disabled-augments';
const PATCH_CHANGES_PATH = '/api/tft/patch-changes';
const TIER_CHANGES_PATH = '/api/tft/tier-changes';
const LADDER_COMPS_PATH = '/api/tft/ladder-comps';
const OFFBEAT_LIKES_PATH = '/api/tft/offbeat-likes';
const EDGE_CACHED_API = new Set(['/api/tft/comps', '/api/tft/stats', INSIGHTS_PATH, '/api/riot/leaderboard', SERVER_STATUS_PATH, DISABLED_AUGMENTS_PATH, PATCH_CHANGES_PATH, TIER_CHANGES_PATH, LADDER_COMPS_PATH, OFFBEAT_LIKES_PATH]);
const EDGE_API_TTL_SECONDS = 600;
/** The Challenger ladder costs up to ~30 Riot calls per build and moves slowly: 10 min at the edge, so
 *  ladder views can't drain the shared (dev-key) budget the cron and profile lookups need. */
// Ladder: the answer is the D1 snapshot (cheap), so a short edge TTL keeps "updated N min ago" honest
const EDGE_TTL_BY_PATH: Record<string, number> = { '/api/riot/leaderboard': 120, [SERVER_STATUS_PATH]: 300, [DISABLED_AUGMENTS_PATH]: 600, [PATCH_CHANGES_PATH]: 600, [TIER_CHANGES_PATH]: 600, [OFFBEAT_LIKES_PATH]: 30 };
/** Set by a handler whose 200 answer must not be cached (e.g. a partially filled ladder). */
const NO_EDGE_CACHE_HEADER = 'X-No-Edge-Cache';
/**
 * News list / article / mid-patch sections (audit P2-13): the navbar asks for the list on every page load
 * and a new article lands at most hourly, so two minutes at the edge saves those D1 reads while a fresh
 * article still shows up quickly. Only the slug forms the handlers accept, so junk paths are not stored.
 */
const NEWS_EDGE_TTL_SECONDS = 120;
const EDGE_CACHED_NEWS = /^\/api\/news\/(?:articles(?:\/[a-z0-9-]{1,101})?|midpatch\/[a-z0-9-]{1,101})$/;

/** Edge (Cache API) TTL of a GET API path, null when that path is never stored at the edge. */
function edgeApiTtlSeconds(path: string): number | null {
  if (EDGE_CACHED_API.has(path)) return EDGE_TTL_BY_PATH[path] ?? EDGE_API_TTL_SECONDS;
  return EDGE_CACHED_NEWS.test(path) ? NEWS_EDGE_TTL_SECONDS : null;
}

app.use('/api/*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'no-referrer');
  // Image proxies set their own (year-long) caching
  if (c.req.path.startsWith(PROFILE_ICON_PREFIX)) return;
  // robots.txt lets crawlers fetch the data pages render with (CRAWLABLE_API_PREFIXES): the JSON
  // itself is never a search result
  c.header('X-Robots-Tag', 'noindex');
  const cacheable = c.res.status === 200 && !c.res.headers.get(NO_EDGE_CACHE_HEADER);
  // Internal flag between the handler and edgeCachedApi, not for the browser
  c.header(NO_EDGE_CACHE_HEADER, undefined);
  if (c.req.path.startsWith('/api/og')) {
    // A card for a day; an error (onError's 500, a 429) keeps its own no-store: it used to be stamped
    // with the day-long header too, and an edge or browser kept the failure (audit P1-1 #4)
    if (c.res.status === 200) c.header('Cache-Control', `public, max-age=${OG_CARD_CACHE_SECONDS}`);
    else if (!c.res.headers.get('Cache-Control')) c.header('Cache-Control', 'no-store');
  } else if (cacheable && edgeApiTtlSeconds(c.req.path) !== null) {
    c.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  } else if (!c.res.headers.get('Cache-Control')) {
    // Only when the handler set nothing: a handler's own policy stands (a failed news read says no-store
    // itself; the official news list its own TTL). It used to be overwritten here (audit P2-13).
    c.header('Cache-Control', 'no-store');
  }
});

/**
 * Riot profile icons through our own domain: fetched from CommunityDragon once, then kept a year at the
 * edge (an icon id never changes its art). The ladder shows 30 per view; hot-linking cost ~0.25s each.
 */
const PROFILE_ICON_PREFIX = '/api/img/profile-icon/';
const PROFILE_ICON_TTL_SECONDS = 365 * 24 * 3600;
app.get(`${PROFILE_ICON_PREFIX}:file`, async (c) => {
  const id = /^(\d{1,7})\.jpg$/.exec(c.req.param('file'))?.[1];
  if (!id) return c.text('Not found', 404, { 'Cache-Control': 'public, max-age=3600' });
  const cache = (globalThis.caches as unknown as { default?: Cache } | undefined)?.default;
  // Keyed by the icon id alone: a query string (?cb=…) must not store the same picture again (P1-1 #2)
  const key = new Request(new URL(`${PROFILE_ICON_PREFIX}${id}.jpg`, c.req.url).toString(), { method: 'GET' });
  const hit = cache ? await cache.match(key) : undefined;
  if (hit) return hit;
  const upstream = await fetch(
    `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/profile-icons/${id}.jpg`
  ).catch(() => null);
  if (!upstream?.ok) return c.text('Not found', 404, { 'Cache-Control': 'public, max-age=3600' });
  const res = new Response(upstream.body, {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': `public, max-age=${PROFILE_ICON_TTL_SECONDS}, immutable`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
  if (cache) c.executionCtx.waitUntil(cache.put(key, res.clone()));
  return res;
});

/**
 * Edge cache (Cache API) in front of the aggregated stats and news endpoints. Keyed by the request URL,
 * which handleFetch has already reduced to the parameters the handler reads (worker/edge-cache-key.ts).
 */
const edgeCachedApi: MiddlewareHandler<{ Bindings: WorkerEnv }> = async (c, next) => {
  const cache = (globalThis.caches as unknown as { default?: Cache } | undefined)?.default;
  const ttl = edgeApiTtlSeconds(c.req.path);
  if (!cache || c.req.method !== 'GET' || ttl === null) return next();
  const key = new Request(c.req.url, { method: 'GET' });
  const hit = await cache.match(key);
  if (hit) {
    const res = new Response(hit.body, hit);
    res.headers.set('X-Edge-Cache', 'HIT');
    return res;
  }
  await next();
  if (c.res.status !== 200 || c.res.headers.get(NO_EDGE_CACHE_HEADER)) return;
  const stored = new Response(c.res.clone().body, c.res);
  stored.headers.set('Cache-Control', `public, s-maxage=${ttl}`);
  c.executionCtx.waitUntil(cache.put(key, stored));
};
app.use('/api/tft/comps', edgeCachedApi);
app.use('/api/tft/stats', edgeCachedApi);
app.use(INSIGHTS_PATH, edgeCachedApi);
// Registered before the Riot rate limit below: a cached ladder answers without spending a request
app.use('/api/riot/leaderboard', edgeCachedApi);
app.use(SERVER_STATUS_PATH, edgeCachedApi);
app.use(DISABLED_AUGMENTS_PATH, edgeCachedApi);
app.use(PATCH_CHANGES_PATH, edgeCachedApi);
app.use(TIER_CHANGES_PATH, edgeCachedApi);
app.use(LADDER_COMPS_PATH, edgeCachedApi);

// Tier list change log (daily snapshots in tier-history.ts): one api_snapshots read, 10 min at the edge
app.get(TIER_CHANGES_PATH, async (c) => {
  const region = parseStatsRegion(c.req.query('region'));
  if (!region) return c.json({ days: [] }, 400);
  return c.json({ days: await readTierChangeLog(createD1Adapter(c.env.DB), region) });
});

// Likes on /bai-di (src/lib/offbeat/offbeat-likes.ts): counts cached 30 s at the edge (GET only); a like is a
// same-origin POST, rate-limited per IP. The browser keeps which comps it liked.
app.use(OFFBEAT_LIKES_PATH, edgeCachedApi); // GET only: the middleware passes POST through
app.get(OFFBEAT_LIKES_PATH, async (c) => c.json(await readOffbeatLikeCounts(createD1Adapter(c.env.DB))));
app.post(OFFBEAT_LIKES_PATH, async (c) => {
  if (!isSameOriginRequest(c.req.header('Origin') ?? null, c.req.url)) return c.json({ error: 'forbidden' }, 403);
  if (await overLimit(c.env.LIKE_RATE_LIMITER, `like:${clientIpKey(workerClientIp(c.req.raw))}`)) {
    return c.json({ error: 'too many requests' }, 429, { 'Retry-After': '60' });
  }
  // The voter hash keys IPv6 by its /64 itself (offbeat-likes.ts); likes stored under the admin-token salt
  // before CHATLOG_SALT can still be taken back
  const out = await setOffbeatLike(createD1Adapter(c.env.DB), await c.req.json().catch(() => null), {
    ip: workerClientIp(c.req.raw),
    salt: visitorHashSalt(c.env),
    legacySalts: [c.env.ADMIN_SYNC_TOKEN],
  });
  return c.json(out.body, out.status as 200);
});

const visitorOf = (req: Request): Visitor => ({
  ip: workerClientIp(req),
  userAgent: req.headers.get('User-Agent') ?? '',
  country: req.headers.get('CF-IPCountry') ?? '',
});

// The site's own count of what visitors do (event-counter.ts). Always 204: a counter has nothing to tell the page.
app.post('/api/e', async (c) => {
  const done = () => c.body(null, 204);
  if (!isSameOriginRequest(c.req.header('Origin') ?? null, c.req.url)) return done();
  const visitor = visitorOf(c.req.raw);
  if (await overLimit(c.env.EVENT_RATE_LIMITER, `e:${clientIpKey(visitor.ip)}`)) return done();
  const read = await readCappedJson(c.req.raw, MAX_COUNT_BODY_BYTES);
  const body = read.ok ? readCountBody(read.body) : null;
  if (body) await writeCounts(c.env.EVENTS, body.rows, { path: body.path, referrer: body.referrer, visitor, salt: visitorHashSalt(c.env) });
  return done();
});

// metatft.cc/v/<slug>: the link of one video (video-links.ts)
app.get(`${VIDEO_LINK_PREFIX}:slug`, async (c) => {
  const target = await readVideoTarget(createD1Adapter(c.env.DB), c.req.param('slug'));
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
  if (!target) return c.body(null, 302, { ...headers, Location: '/' });
  const visitor = visitorOf(c.req.raw);
  const referrer = c.req.header('Referer') ?? '';
  // Over the limit the link still works, it is only not counted
  if (!isBot(visitor.userAgent) && !(await overLimit(c.env.EVENT_RATE_LIMITER, `v:${clientIpKey(visitor.ip)}`))) {
    const row = { name: 'video_open' as const, item: target.slug, place: '', detail: '' };
    await writeCounts(c.env.EVENTS, [row], { path: target.to, referrer, visitor, salt: visitorHashSalt(c.env) });
  }
  return c.body(null, 302, { ...headers, Location: videoLocation(target, sourceOf(referrer, visitor.userAgent)) });
});

// Augments Riot switched off in the current patch notes (read by the patch-notes cron): pages mark them
// "Đang tắt". One api_snapshots row, 10 min at the edge.
app.get(DISABLED_AUGMENTS_PATH, async (c) => {
  const snap = await readDisabledAugments(createD1Adapter(c.env.DB));
  return c.json(snap ?? { patch: '', ids: [], sourceUrl: '' });
});

// What the current patch changed per unit, trait, item and augment, in the reader's language (written by the
// same cron). One api_snapshots row, 10 min at the edge.
app.get(PATCH_CHANGES_PATH, async (c) => {
  const lang = c.req.query('lang');
  const snap = await readPatchChanges(createD1Adapter(c.env.DB)).catch(() => {
    c.header(NO_EDGE_CACHE_HEADER, '1');
    return null;
  });
  return c.json(patchChangesFor(snap, isSiteLang(lang) ? lang : 'vi'));
});

// Maintenance / incident banner. One Riot call per region + language per 5 min (edge cache). When
// Riot can't be reached the answer is just "no notices": the banner stays hidden, nothing breaks.
app.get(SERVER_STATUS_PATH, async (c) => {
  const region = parseRegionCode(c.req.query('region'), 'VN2');
  if (!region) return c.json({ notices: [] }, 400);
  const riotClient = new RiotApiClient({
    apiKey: c.env.RIOT_API_KEY || '',
    tier: c.env.RIOT_KEY_TIER === 'prod' ? 'prod' : 'dev',
  });
  try {
    const data = await riotClient.getPlatformStatus(region);
    return c.json({ region, notices: toServerStatusNotices(data, newsLang(c.req.query('lang'))) });
  } catch {
    return c.json({ region, notices: [] });
  }
});

// Auto-written articles (D1), merged with the bundled ones by the client
/** ?lang= of the news API: a known site language, else Vietnamese. */
function newsLang(raw: string | undefined): SiteLang {
  return raw && (SITE_LANGS as readonly string[]).includes(raw) ? (raw as SiteLang) : 'vi';
}

/**
 * A news read that hit a D1 error (audit P2-30): stored nowhere, so the next request reads again. With
 * nothing to show the answer is a 503 (the app keeps what it has and retries; a crawler comes back), never
 * a 404 or an empty 200 that would read as "no articles". Successful answers get the edge TTL above.
 */
const NEWS_PARTIAL_HEADERS = { 'Cache-Control': 'no-store', [NO_EDGE_CACHE_HEADER]: '1' };
const NEWS_UNAVAILABLE_HEADERS = { ...NEWS_PARTIAL_HEADERS, 'Retry-After': '60' };

app.use('/api/news/*', edgeCachedApi); // list, article and mid-patch GETs only (edgeApiTtlSeconds)

app.get('/api/news/articles', async (c) => {
  const { articles: items, failed } = await listLocalizedAutoArticlesResult(createD1Adapter(c.env.DB), newsLang(c.req.query('lang')));
  if (failed && !items.length) return c.json({ items: [] }, 503, NEWS_UNAVAILABLE_HEADERS);
  // failed with items: the list in Vietnamese because the translated titles could not be read
  return c.json({ items }, 200, failed ? NEWS_PARTIAL_HEADERS : undefined);
});

// Body in ?lang= when that translation exists; the answer's `lang` says which one it is
app.get('/api/news/articles/:slug', async (c) => {
  const slug = c.req.param('slug');
  if (!/^[a-z0-9-]{1,101}$/.test(slug)) return c.json({ error: 'not found' }, 404);
  const { article, failed } = await loadLocalizedAutoArticle(createD1Adapter(c.env.DB), slug, newsLang(c.req.query('lang')));
  if (!article) return failed ? c.json({ error: 'unavailable' }, 503, NEWS_UNAVAILABLE_HEADERS) : c.json({ error: 'not found' }, 404);
  // failed with an article: the Vietnamese text because the translation could not be read
  return c.json(article, 200, failed ? NEWS_PARTIAL_HEADERS : undefined);
});

// Mid-patch (B/C patch) sections of a patch article, in ?lang= (only sections written in that language)
app.get('/api/news/midpatch/:slug', async (c) => {
  const slug = c.req.param('slug');
  if (!/^[a-z0-9-]{1,101}$/.test(slug)) return c.json({ items: [] }, 404);
  const { items, failed } = await loadMidPatchAddenda(createD1Adapter(c.env.DB), slug, newsLang(c.req.query('lang')));
  if (failed && !items.length) return c.json({ items: [] }, 503, NEWS_UNAVAILABLE_HEADERS);
  // failed with items: the sections without their article links (that lookup failed)
  return c.json({ items }, 200, failed ? NEWS_PARTIAL_HEADERS : undefined);
});

// Runs the auto-article pipeline now (the cron does it hourly). ?key= forces one Riot post.
app.post('/api/news/sync', async (c) => {
  if (!(await bearerMatches(c.req.header('authorization'), c.env.ADMIN_SYNC_TOKEN))) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  // ?patch=1: run the Riot patch notes watch + mid-patch sections now (same as the 30-min cron)
  if (c.req.query('patch')) {
    const env = c.env;
    return c.json(
      await runPatchNotesCron(createD1Adapter(env.DB), {
        llm: articleLlm(env),
        siteOrigin: env.SITE_URL || 'https://metatft.cc',
        notify: (html) => sendTelegramMessage({ botToken: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID }, html),
      })
    );
  }
  // ?translate=1: run only the translation step (up to ?jobs=, default 2) instead of writing articles
  if (c.req.query('translate')) {
    const jobs = Math.min(8, Math.max(1, Number(c.req.query('jobs')) || 2));
    return c.json(await runAutoTranslationStep(createD1Adapter(c.env.DB), { llm: articleLlm(c.env), maxJobs: jobs }));
  }
  const result = await runAutoNewsPipeline(createD1Adapter(c.env.DB), {
    llm: articleLlm(c.env),
    onlyKey: c.req.query('key') || undefined,
  });
  await notifyAutoNews(c.env, result);
  return c.json(result);
});

// Newest official Riot TFT articles for the /news page (titles, dates, covers; links go to Riot)
app.get('/api/news/official', async (c) => {
  const q = c.req.query('lang');
  const lang = isSiteLang(q) ? q : 'vi';
  const items = await listOfficialNews(lang).catch(() => []);
  return c.json({ items }, 200, {
    // An empty list (Riot down) is cached briefly so the next request retries
    'Cache-Control': items.length ? 'public, max-age=600, s-maxage=1800' : 'public, max-age=60',
  });
});

/** Servers + GLOBAL whose default tier list the cron rebuilds (runDataUpkeep) */
const HEALTH_REGIONS = [...SUPPORTED_REGIONS, 'GLOBAL'] as const;
/** One health read per isolate (and database binding) per 30 s: monitors and polls can't turn it into D1 load */
const HEALTH_TTL_MS = 30_000;
const healthMemo = new WeakMap<object, { at: number; value: HealthReport }>();

async function loadHealth(env: WorkerEnv): Promise<HealthReport> {
  const hit = healthMemo.get(env.DB);
  if (hit && Date.now() - hit.at < HEALTH_TTL_MS) return hit.value;
  const value = await computeHealth(createD1Adapter(env.DB), HEALTH_REGIONS);
  healthMemo.set(env.DB, { at: Date.now(), value });
  return value;
}

// Data health (audit P1-5): newest match, aggregate watermark, oldest default rebuild, Riot key. 200 with
// `ok` true/false (the deploy smoke test, scripts/ci-smoke.mjs, reads the JSON and only warns on false);
// `?strict=1` answers 503 when a check fails, for an uptime monitor that only looks at status codes.
app.get('/api/health', async (c) => {
  const health = await loadHealth(c.env);
  const status = !health.ok && c.req.query('strict') === '1' ? 503 : 200;
  return c.json(health, status, { 'Cache-Control': 'no-store' });
});

// Status stays 200 while the Worker answers (the deploy smoke test reads it); `ok` is the data health,
// no longer `true` whatever happened (it was green through the 6-hour crawl outage of 09/12)
app.get('/api/status', async (c) => {
  const db = createD1Adapter(c.env.DB);
  const [sync, health] = await Promise.all([getMetaSyncStatus(db, 'GLOBAL'), loadHealth(c.env)]);
  return c.json({
    ok: health.ok,
    liveRiot: Boolean(sanitizeRiotKey(c.env.RIOT_API_KEY)),
    patchLabel: tftData.patchLabel,
    sync: { lastSyncAt: sync.lastSyncAt, isSyncing: sync.isSyncing, patchLabel: sync.patchLabel },
  });
});

app.get('/api/tft/sync', async (c) => {
  const region = parseStatsRegion(c.req.query('region'));
  if (!region) return c.json({ error: 'Khu vực không hợp lệ.' }, 400);
  const db = createD1Adapter(c.env.DB);
  const sync = await getMetaSyncStatus(db, region);
  return c.json({ ok: true, sync: publicSync(sync) });
});

app.post('/api/tft/sync', async (c) => {
  if (!(await bearerMatches(c.req.header('authorization'), c.env.ADMIN_SYNC_TOKEN))) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  const body = (await c.req.json().catch(() => ({}))) as {
    region?: string;
    sampleSize?: number;
    /** Re-cluster stored matches without crawling (e.g. after importing a seed into D1). */
    rebuild?: boolean;
  };
  const region = parseRegionCode(body.region, 'VN2');
  if (!region) return c.json({ error: 'Khu vực không hợp lệ.' }, 400);
  const sampleSize = Math.max(1, Math.min(32, Number(body.sampleSize) || 12));
  const db = createD1Adapter(c.env.DB);
  if (body.rebuild) {
    const { sync } = await rebuildAllBrackets(db, region);
    await rebuildAllBrackets(db, 'GLOBAL');
    return c.json({ ok: true, rebuilt: [region, 'GLOBAL'], sync });
  }
  const riotClient = new RiotApiClient({
    apiKey: c.env.RIOT_API_KEY || '',
    tier: c.env.RIOT_KEY_TIER === 'prod' ? 'prod' : 'dev',
  });
  const { addedMatches, sync } = await syncRegionMatches(db, riotClient, region, sampleSize);
  return c.json({ ok: true, addedMatches, sync });
});

/** Admin: today's S+ result (scores + third-party votes; never public). POST re-runs the job now. */
app.get('/api/tft/splus', async (c) => {
  if (!(await bearerMatches(c.req.header('authorization'), c.env.ADMIN_SYNC_TOKEN))) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  return c.json({ ok: true, result: await readSplusResult(createD1Adapter(c.env.DB)) });
});

app.post('/api/tft/splus', async (c) => {
  if (!(await bearerMatches(c.req.header('authorization'), c.env.ADMIN_SYNC_TOKEN))) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  const body = (await c.req.json().catch(() => ({}))) as { notify?: boolean };
  const result = await runDailySplusAndNotify(c.env, body.notify === true);
  return c.json({ ok: true, result });
});

app.get('/api/tft/comps', async (c) => {
  const region = parseStatsRegion(c.req.query('region'));
  if (!region) return c.json({ error: 'Khu vực không hợp lệ.' }, 400);
  const tier = (c.req.query('tier') || 'AUTO').toUpperCase();
  const lang = c.req.query('lang') === 'en' ? 'en' : 'vi';
  const db = createD1Adapter(c.env.DB);
  // `ranks`: a free rank pick ("4,7"), see src/lib/rank-set.ts
  const query = { region, tier, lang, ranks: c.req.query('ranks') ?? null, served: servedOption(c.env, c.executionCtx) } as const;
  const [{ compsJson, sync }, bracketBuiltAt] = await Promise.all([
    // Vietnamese is the list as stored: passed on as text. English rewrites a few fields of each comp
    lang === 'vi'
      ? getServedCompsJson(db, query)
      : getClusteredMetaComps(db, query).then((r) => ({ compsJson: JSON.stringify(formatCompsForLang(r.comps, lang)), sync: r.sync })),
    // Per-bracket build times for the rank picker's "old data" marks (P1-6); a failed read just leaves them out
    readBracketBuiltAt(db, region).catch(() => null),
  ]);
  const syncJson = JSON.stringify({
    ...publicSync(sync),
    ...(bracketBuiltAt && Object.keys(bracketBuiltAt).length ? { bracketBuiltAt } : {}),
  });
  return c.body(`{"comps":${compsJson},"sync":${syncJson}}`, 200, { 'Content-Type': 'application/json' });
});

app.get('/api/tft/stats', async (c) => {
  const region = parseStatsRegion(c.req.query('region'));
  if (!region) return c.json({ error: 'Khu vực không hợp lệ.' }, 400);
  const rawType = (c.req.query('type') || 'units').toLowerCase();
  const validTypes: StatsEntityType[] = ['units', 'items', 'traits', 'augments'];
  const entityType: StatsEntityType = validTypes.includes(rawType as StatsEntityType)
    ? (rawType as StatsEntityType)
    : 'units';
  const filters = {
    withUnit: c.req.query('withUnit') || undefined,
    withTrait: c.req.query('withTrait') || undefined,
    withItem: c.req.query('withItem') || undefined,
  };
  // A filter re-reads thousands of boards (no precomputed table): only for names this set has, and only
  // so often per client. Edge-cached answers return before this handler, so they never count.
  const unknown = unknownStatsFilter(filters);
  if (unknown) return c.json({ error: `Bộ lọc ${unknown} không có trong dữ liệu mùa này.` }, 400);
  if (filters.withUnit || filters.withTrait || filters.withItem) {
    if (await overLimit(c.env.RIOT_RATE_LIMITER, `stats:${clientIpKey(workerClientIp(c.req.raw))}`)) {
      return c.json({ error: 'Bạn đổi bộ lọc quá nhanh, thử lại sau ít phút.' }, 429, { 'Retry-After': '60' });
    }
  }
  const db = createD1Adapter(c.env.DB);
  const { rows, sync } = await computeEntityStats(db, {
    type: entityType,
    region,
    ...filters,
    tier: c.req.query('tier') || undefined,
  });
  return c.json({ rows, sync: publicSync(sync) });
});

/**
 * Which `with*` filter of /api/tft/stats names nothing in the live set (audit P1-1 #1), resolved the way
 * the stats engine resolves it (computeEntityStatsFromBoards), or null when all are known. An unknown
 * value used to read every board for ~4 s and answer `rows: []`.
 */
function unknownStatsFilter(f: { withUnit?: string; withTrait?: string; withItem?: string }): string | null {
  const unit = f.withUnit?.trim();
  if (unit && (unit.length > 80 || !champById.has(resolveMatchUnitId(unit)))) return 'withUnit';
  const trait = f.withTrait?.trim();
  if (trait && (trait.length > 80 || !(traitByName.has(trait) || traitById.has(resolveMatchTraitId(trait))))) return 'withTrait';
  const item = f.withItem?.trim();
  if (item && (item.length > 80 || !itemById.has(resolveCanonicalItemId(resolveMatchItemId(item))))) return 'withItem';
  return null;
}

// Match-derived insights (item stats per champion, augments by stage, patch impact): one stored-row read each
app.get(INSIGHTS_PATH, async (c) => {
  const { status, body } = await handleInsightsRequest(createD1Adapter(c.env.DB), new URL(c.req.url).searchParams);
  return c.json(body, status === 200 ? 200 : 400);
});

async function handleWorkerPlayerLookup(
  env: WorkerEnv,
  rawRegion?: string,
  rawRiotId?: string,
  /** Crawlers rendering a profile page get the stored games only: no Riot call on the shared dev key */
  storedOnly = false
): Promise<{ status: number; body: Record<string, unknown>; retryAfter?: number }> {
  const region = parseRegionCode(rawRegion, 'VN2');
  if (!region) {
    return {
      status: 400,
      body: { mode: 'error', code: 'invalid', error: 'Khu vực không hợp lệ (VN2, KR, NA1, EUW1, OC1, JP1).' },
    };
  }
  const check = validateWorkerRiotId(rawRiotId || 'YBY1#VN2', region);
  if (!check.valid) {
    return { status: 400, body: { mode: 'error', code: 'invalid', error: check.error } };
  }
  // Which Riot ID was asked for: with no '#TAG' typed, the server's default tag was tried (audit P2-17)
  const riotIdTried = `${check.gameName}#${check.tagLine}`;
  const tried = { riotIdTried, ...(check.tagAssumed ? { tagAssumed: true } : {}) };

  const db = createD1Adapter(env.DB);
  const riotClient = new RiotApiClient({
    // No key = lookupOrFetchPlayerProfile reads the cached profile / stored matches only
    apiKey: storedOnly ? '' : env.RIOT_API_KEY || '',
    tier: env.RIOT_KEY_TIER === 'prod' ? 'prod' : 'dev',
  });

  try {
    const res = await lookupOrFetchPlayerProfile(
      db,
      riotClient,
      region,
      check.gameName,
      check.tagLine
    );
    return { status: 200, body: res as Record<string, unknown> };
  } catch (err) {
    // Each failure keeps its own status and `code` (not_found / rate_limited / riot_error / unavailable), so
    // the page can say which one happened instead of "not found" for all of them
    if (err instanceof RiotApiRateLimitError) {
      return {
        status: 429,
        retryAfter: err.retryAfterSec,
        body: { mode: 'error', code: 'rate_limited', error: err.message, retryAfterSec: err.retryAfterSec, ...tried },
      };
    }
    if (err instanceof RiotApiHttpError && err.status === 404) {
      return {
        status: 404,
        body: {
          mode: 'error',
          code: 'not_found',
          error: check.tagAssumed
            ? `Không tìm thấy "${riotIdTried}" trên ${region}. Bạn chưa nhập #TAG nên máy chủ thử tag mặc định #${check.tagLine}; Riot ID cần đủ Tên#TAG (xem trong client game).`
            : `Không tìm thấy kỳ thủ "${riotIdTried}" trên ${region}.`,
          ...tried,
        },
      };
    }
    if (err instanceof RiotApiHttpError) {
      return {
        status: 502,
        body: { mode: 'error', code: 'riot_error', error: `Lỗi máy chủ Riot ${region} (${err.status}).`, ...tried },
      };
    }
    // Network or database trouble on our side: a retry later can work, and the message stays generic
    console.error('[player-lookup]', redactRiotSecrets(err instanceof Error ? err.message : String(err)));
    return {
      status: 503,
      retryAfter: 30,
      body: { mode: 'error', code: 'unavailable', error: 'Chưa tải được hồ sơ, thử lại sau ít phút.', ...tried },
    };
  }
}

function workerClientIp(req: Request): string {
  return req.headers.get('CF-Connecting-IP') || req.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() || 'unknown';
}

type RateLimiterBinding = { limit(options: { key: string }): Promise<{ success: boolean }> };

/** True when `limiter` refuses one more request under `key`; an unbound limiter (dev, tests) never refuses. */
async function overLimit(limiter: RateLimiterBinding | undefined, key: string): Promise<boolean> {
  if (!limiter) return false;
  return !(await limiter.limit({ key })).success;
}

/** A visitor's player lookup (profile by Riot ID): the requests that spend Riot calls per new profile */
function isPlayerLookupPath(path: string): boolean {
  return path.startsWith('/api/tft/player/') || path === '/api/riot/profile';
}

// Lookups below spend the shared Riot key (dev key: 100 req / 2 min, shared with the cron), so one
// scraper must not be able to drain it. A visitor's profile lookup costs up to ~22 Riot calls, ~6 of them
// emptied VN2's share of the key: ~5 a minute per client (P2-16). Crawlers read stored games only
// (storedOnly, no Riot call) and ladder misses keep the general limit. Keyed by IPv6 /64 (P3-1).
const riotRateLimit: MiddlewareHandler<{ Bindings: WorkerEnv }> = async (c, next) => {
  const ip = clientIpKey(workerClientIp(c.req.raw));
  const lookup = isPlayerLookupPath(c.req.path) && !isLikelyBot(c.req.header('User-Agent'));
  const limited = lookup
    ? await overLimit(c.env.PLAYER_LOOKUP_RATE_LIMITER ?? c.env.RIOT_RATE_LIMITER, `lookup:${ip}`)
    : await overLimit(c.env.RIOT_RATE_LIMITER, `riot:${ip}`);
  if (limited) {
    return c.json(
      { mode: 'error', code: 'rate_limited', error: 'Bạn tra cứu quá nhanh, thử lại sau ít phút.', retryAfterSec: 60 },
      429,
      { 'Retry-After': '60' }
    );
  }
  await next();
};
app.use('/api/tft/player/*', riotRateLimit);
app.use('/api/riot/*', riotRateLimit);

app.get('/api/tft/player/:region/:riotId', async (c) => {
  const rawRegion = c.req.param('region');
  // Hono already decodes path params: decoding again threw on ids containing '%'
  const rawRiotId = c.req.param('riotId') || '';
  const out = await handleWorkerPlayerLookup(c.env, rawRegion, rawRiotId, isLikelyBot(c.req.header('User-Agent')));
  if (out.retryAfter) c.header('Retry-After', String(out.retryAfter));
  return c.json(out.body, out.status as 200);
});

app.get('/api/riot/profile', async (c) => {
  const out = await handleWorkerPlayerLookup(
    c.env,
    c.req.query('region'),
    c.req.query('riotId'),
    isLikelyBot(c.req.header('User-Agent'))
  );
  if (out.retryAfter) c.header('Retry-After', String(out.retryAfter));
  return c.json(out.body, out.status as 200);
});

/** Ladder snapshot (D1 api_snapshots) younger than this is served as is, without asking Riot */
const LADDER_FRESH_MS = 15 * 60_000;

interface LadderSnapshotBody {
  entries: LeaderboardEntry[];
  scope?: 'apex' | 'division';
  empty?: boolean;
  /** Riot's word on the Challenger call (P2-18); absent in copies saved before 10/12/2026 */
  challengerFailed?: boolean;
}

const ladderSnapshotKey = (region: RegionCode) => `leaderboard:${region}`;

/**
 * Builds the ladder from Riot and saves it as the region's snapshot. Names and podium icons already in
 * the previous snapshot are reused, so a refresh only asks Riot for new players. A ladder with placeholder
 * names (a name lookup hit the rate limit) replaces the stored copy only when that is no better or a few
 * hours old (ladder-snapshot-policy.ts). The stored copy is read and written with errors surfaced: a failed
 * read must not look like "no copy" (that let a partial ladder overwrite a complete one), and a failed write
 * must reach the cron alert instead of vanishing. Returns the fresh ladder.
 */
async function refreshLadderSnapshot(env: WorkerEnv, region: RegionCode): Promise<RegionLeaderboard> {
  const db = createD1Adapter(env.DB);
  const riotClient = new RiotApiClient({
    apiKey: env.RIOT_API_KEY || '',
    tier: env.RIOT_KEY_TIER === 'prod' ? 'prod' : 'dev',
  });
  const prev = await readApiSnapshotStrict<LadderSnapshotBody>(db, ladderSnapshotKey(region));
  if (prev?.body.entries?.length) primeLeaderboardCaches(prev.body.entries, prev.updatedAt);
  const lb = await fetchRegionChallengerLeaderboard(riotClient, region);
  if (lb.mode !== 'live') return lb;
  const entries = lb.entries ?? [];
  const stored = prev ? { entries: prev.body.entries, updatedAt: prev.updatedAt } : null;
  if (shouldSaveLadder(entries, stored, Date.now(), lb.challengerFailed === true)) {
    const body: LadderSnapshotBody = {
      entries,
      scope: lb.scope,
      ...(lb.empty ? { empty: true } : {}),
      ...(typeof lb.challengerFailed === 'boolean' ? { challengerFailed: lb.challengerFailed } : {}),
    };
    await db.execute(
      `INSERT INTO api_snapshots (key, body_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET body_json = excluded.body_json, updated_at = excluded.updated_at`,
      [ladderSnapshotKey(region), JSON.stringify(body), Date.now()]
    );
  }
  return lb;
}

/** Servers whose ladder this isolate is rebuilding: a burst of stale views (or a slow cron) starts one */
const ladderRefreshing = new Set<RegionCode>();

/** refreshLadderSnapshot unless one is already running here for that server (then null). */
async function refreshLadderOnce(env: WorkerEnv, region: RegionCode): Promise<RegionLeaderboard | null> {
  if (ladderRefreshing.has(region)) return null;
  ladderRefreshing.add(region);
  try {
    return await refreshLadderSnapshot(env, region);
  } finally {
    ladderRefreshing.delete(region);
  }
}

// What the ladder's players play: stored games only (src/lib/players/ladder-comps.ts), 10 min at the edge. The page
// asks for it next to the ladder and shows the ladder without it when it does not answer.
app.get(LADDER_COMPS_PATH, async (c) => {
  const region = parseRegionCode(c.req.query('region'), 'VN2');
  if (!region) return c.json({ error: 'Khu vực không hợp lệ.' }, 400);
  const db = createD1Adapter(c.env.DB);
  try {
    const snap = await readApiSnapshotStrict<LadderSnapshotBody>(db, ladderSnapshotKey(region));
    // No saved ladder yet: the leaderboard request beside this one is building it
    if (!snap?.body.entries?.length) c.header(NO_EDGE_CACHE_HEADER, '1');
    const names = await loadCompNames(db, region, () =>
      getClusteredMetaComps(db, { region, served: servedOption(c.env, c.executionCtx) })
    );
    return c.json(await loadLadderComps(db, region, (snap?.body.entries ?? []).map((e) => e.riotId), Date.now(), names));
  } catch (err) {
    console.error('[ladder-comps]', region, err instanceof Error ? err.message : err);
    return c.json({ error: 'unavailable' }, 503, { 'Retry-After': '30' });
  }
});

app.get('/api/riot/leaderboard', async (c) => {
  const region = parseRegionCode(c.req.query('region'), 'VN2');
  if (!region) return c.json({ mode: 'error', error: 'Khu vực không hợp lệ.' }, 400);
  const db = createD1Adapter(c.env.DB);
  // The server's own copy first (cron keeps VN2 fresh; other servers refresh on demand): a ladder
  // costs ~45 Riot calls early in a set, far too slow to build on every page view. A failed read is a
  // 503, not "no copy": that would spend those Riot calls on every view while D1 is struggling.
  let snap: ApiSnapshot<LadderSnapshotBody> | null;
  try {
    snap = await readApiSnapshotStrict<LadderSnapshotBody>(db, ladderSnapshotKey(region));
  } catch (err) {
    console.error('[ladder] snapshot read', region, err instanceof Error ? err.message : err);
    return c.json({ mode: 'error', code: 'unavailable', error: 'Chưa tải được BXH, thử lại sau ít phút.' }, 503, {
      'Retry-After': '30',
    });
  }
  const fromSnapshot = (stale: boolean) =>
    c.json({
      mode: 'live',
      entries: snap!.body.entries,
      scope: snap!.body.scope ?? 'apex',
      ...(snap!.body.empty ? { empty: true } : {}),
      ...(typeof snap!.body.challengerFailed === 'boolean' ? { challengerFailed: snap!.body.challengerFailed } : {}),
      ...(stale ? { stale: true } : {}),
      dataUpdatedAt: snap!.updatedAt,
    });
  if (snap && Array.isArray(snap.body.entries)) {
    if (Date.now() - snap.updatedAt < LADDER_FRESH_MS) return fromSnapshot(false);
    // Older copy: answer with it now, rebuild in the background (stale-while-revalidate), once per isolate
    c.executionCtx.waitUntil(
      refreshLadderOnce(c.env, region).catch((err) =>
        console.error('[ladder] background refresh', region, redactRiotSecrets(err instanceof Error ? err.message : String(err)))
      )
    );
    c.header(NO_EDGE_CACHE_HEADER, '1');
    return fromSnapshot(false);
  }
  try {
    const lb = await refreshLadderSnapshot(c.env, region);
    const partial = lb.mode !== 'live' || ladderPlaceholders(lb.entries) > 0;
    if (partial) c.header(NO_EDGE_CACHE_HEADER, '1');
    return c.json({ ...lb, dataUpdatedAt: Date.now() });
  } catch (err) {
    if (err instanceof RiotApiRateLimitError) {
      c.header('Retry-After', String(err.retryAfterSec));
      return c.json({ mode: 'error', error: err.message }, 429);
    }
    return c.json(
      {
        mode: 'error',
        error: redactRiotSecrets(err instanceof Error ? err.message : 'Không thể tải BXH.'),
      },
      502
    );
  }
});

// Rank / LP history for the profile chart. Reads the site's own D1 only (no Riot call), so it sits
// outside the Riot rate limit.
app.get('/api/tft/rank-history', async (c) => {
  const region = parseRegionCode(c.req.query('region'), 'VN2');
  const riotId = (c.req.query('riotId') || '').trim();
  if (!region || !riotId.includes('#') || riotId.length > 80) return c.json({ points: [] }, 400);
  const points = await getRankHistory(createD1Adapter(c.env.DB), region, riotId).catch(() => []);
  return c.json({ points });
});

// Heuristic endpoints: same-origin only, and inputs are bounded before any loop runs over them
// (an oversized array made the component pairing O(n²) on attacker-chosen n)
app.post('/api/ai/spot-analyze', async (c) => {
  if (!isSameOriginRequest(c.req.header('Origin') ?? null, c.req.url)) return c.json({ error: 'forbidden' }, 403);
  const body = (await c.req.json().catch(() => null)) as SpotAnalysisRequest | null;
  if (!body?.spot || typeof body.spot !== 'object') return c.json({ error: 'Thiếu dữ liệu tình huống.' }, 400);
  const spot = body.spot as unknown as Record<string, unknown>;
  // Arrays only (a long string has .length and indexes per char: it bypassed the cap), capped at 15
  if (!Array.isArray(spot.components) || !Array.isArray(spot.currentChamps)) {
    return c.json({ error: 'Dữ liệu tình huống không hợp lệ.' }, 400);
  }
  for (const key of ['components', 'currentChamps', 'items', 'units'] as const) {
    if (spot[key] !== undefined && !Array.isArray(spot[key])) return c.json({ error: 'Dữ liệu tình huống không hợp lệ.' }, 400);
    if (Array.isArray(spot[key])) spot[key] = (spot[key] as unknown[]).slice(0, 15);
  }
  return c.json(computeWorkerSpotHeuristic(body));
});

app.post('/api/ai/leak-finder', async (c) => {
  if (!isSameOriginRequest(c.req.header('Origin') ?? null, c.req.url)) return c.json({ error: 'forbidden' }, 403);
  const body = (await c.req.json().catch(() => null)) as { profile?: PlayerProfile } | null;
  const p = body?.profile;
  if (!p || typeof p !== 'object' || typeof p.avgPlace !== 'number' || !Number.isFinite(p.avgPlace)) {
    return c.json({ error: 'Thiếu dữ liệu hồ sơ.' }, 400);
  }
  if (!Array.isArray(p.matches) || !Array.isArray(p.recentPlacements)) {
    return c.json({ error: 'Dữ liệu hồ sơ không hợp lệ.' }, 400);
  }
  p.matches = p.matches.slice(0, 20);
  p.recentPlacements = p.recentPlacements.slice(0, 20);
  return c.json(computeLeakHeuristic(p, c.req.query('lang') === 'en' ? 'en' : 'vi'));
});

/** Model config for article jobs: Gemini (free) first, Workers AI on the assistant's account as fallback. */
/**
 * Model for the news cron (articles, mid-patch sections, translations): Gemini, then VietAPI's DeepSeek
 * when VIETAPI_KEY is set (Định 09/12/2026: "dùng vietapi trên cv-app"). The Workers AI fallback spends
 * the account's shared 10k-neuron daily allowance that cv-app also uses, so it is off unless
 * ARTICLE_WORKERS_AI=1. When every provider is out of quota the run stops and the next tick retries.
 */
function articleLlm(env: WorkerEnv): ArticleLlmConfig {
  return {
    geminiKey: env.GEMINI_API_KEY?.trim() || undefined,
    // Paid but cheap fallback after Gemini (cv-app's VietAPI account): no Cloudflare neurons
    vietapi: env.VIETAPI_KEY?.trim() ? { key: env.VIETAPI_KEY, model: env.VIETAPI_ARTICLE_MODEL } : undefined,
    workersAi: env.ARTICLE_WORKERS_AI !== '1' ? undefined : {
      accountId: env.CF_AIG_ACCOUNT_ID,
      token: env.CF_AIG_TOKEN,
      gatewayId: env.CF_AIG_GATEWAY_ID,
      model: env.WORKERS_AI_ARTICLE_MODEL,
    },
  };
}

function assistantEnv(env: WorkerEnv, ctx?: WaitUntilContext): AssistantHandlerEnv {
  return {
    workersAi: {
      accountId: env.CF_AIG_ACCOUNT_ID,
      token: env.CF_AIG_TOKEN,
      gatewayId: env.CF_AIG_GATEWAY_ID,
      model: env.WORKERS_AI_CHAT_MODEL,
    },
    geminiKey: env.GEMINI_API_KEY?.trim() || undefined,
    geminiModel: env.GEMINI_CHAT_MODEL,
    // Behind Workers AI in place of Gemini once VIETAPI_KEY is set (P2-26); unset = Gemini, as before
    vietapi: env.VIETAPI_KEY?.trim() ? { key: env.VIETAPI_KEY, model: env.VIETAPI_CHAT_MODEL } : undefined,
    telegram: { botToken: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID },
    // The SSR server reuses the memoized SEO context; any other region reads its own tier list
    loadComps: async (region) =>
      region === SSR_STATS_REGION
        ? loadSeoComps(env, ctx)
        : (await getClusteredMetaComps(createD1Adapter(env.DB), { region, served: servedOption(env, ctx) })).comps,
    fallbackComps: META_COMPS,
    edgeLimiter: env.ASSISTANT_RATE_LIMITER,
    // All servers, as before the SSR pages moved to VN2 (its unit items below are GLOBAL too); same
    // 60 s per-isolate memo as the SSR stats, under its own region key
    loadAugmentStats: async () => (await loadEntityStatRows(env, 'augments', 'GLOBAL')) ?? [],
    loadUnitItems: (unitId) => readUnitItems(createD1Adapter(env.DB), 'GLOBAL', DEFAULT_RANK_BRACKET, unitId),
    // Written after the answer has streamed; waitUntil keeps the Worker alive for the D1 insert, and the
    // returned promise lets the handler release the answer's budget reservation only after it (P1-8)
    logChat: ctx
      ? (entry) => {
          const write = insertAssistantChat(createD1Adapter(env.DB), entry).catch((err) =>
            console.warn('[assistant] chat log failed:', err instanceof Error ? err.message : err)
          );
          ctx.waitUntil(write);
          return write;
        }
      : undefined,
    // Its own secret when set (P0-2): the admin token no longer doubles as the salt of the conversation ids
    chatLogSalt: visitorHashSalt(env),
    countAiAnswersSince: (sinceMs) => countAiAnswersSince(createD1Adapter(env.DB), sinceMs),
    // The day's answer is held in D1 before any model call, across isolates (P1-8)
    reserveAiAnswer: d1AiAnswerBudget(createD1Adapter(env.DB), ctx ? (work) => ctx.waitUntil(work) : undefined),
  };
}

app.post('/api/assistant/chat', async (c) => {
  if (!isSameOriginRequest(c.req.header('Origin') ?? null, c.req.url)) return c.json({ error: 'forbidden' }, 403);
  // Bodies over 32 KB are refused before parsing (P1-8); the handler checks the parsed turns again
  const read = await readCappedJson(c.req.raw);
  if (!read.ok) return c.json({ error: read.status === 413 ? 'input_too_long' : 'bad_request' }, read.status);
  return handleAssistantChat(
    read.body,
    // One client per IPv6 /64 for the assistant's limits and conversation id too (P3-1)
    { ip: clientIpKey(workerClientIp(c.req.raw)), signal: c.req.raw.signal },
    assistantEnv(c.env, c.executionCtx)
  );
});

/** Choncc chat log for the owner: GET ?days=7&limit=200 (newest first), Bearer ADMIN_SYNC_TOKEN. */
app.get('/api/admin/assistant-chats', async (c) => {
  if (!(await bearerMatches(c.req.header('authorization'), c.env.ADMIN_SYNC_TOKEN))) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  const days = Math.min(90, Math.max(0.01, Number(c.req.query('days')) || 7));
  const rows = await readAssistantChats(createD1Adapter(c.env.DB), Date.now() - days * 86_400_000, Number(c.req.query('limit')) || 200);
  return c.json({ ok: true, rows }, 200, { 'Cache-Control': 'no-store' });
});

app.post('/api/assistant/report', async (c) => {
  if (!isSameOriginRequest(c.req.header('Origin') ?? null, c.req.url)) return c.json({ error: 'forbidden' }, 403);
  const body = await c.req.json().catch(() => null);
  return handleAssistantReport(
    body,
    {
      ip: clientIpKey(workerClientIp(c.req.raw)),
      userAgent: c.req.header('User-Agent'),
      siteOrigin: resolveSiteOrigin(c.env, c.req.url),
    },
    assistantEnv(c.env)
  );
});

// Share cards. A render costs ~1-2 s of resvg CPU, so identical cards are drawn once a day per edge location:
// params are normalized into the cache key (an unknown tier, a build that is not a board, a title without a valid
// build are dropped: renderOgCard.ts normalizeOgShareParams), and a miss counts against the per-client limit.
const OG_CARD_CACHE_SECONDS = 86_400;

/** Draws a card with this Worker's own files; the PNG or SVG response is cacheable for a day. */
async function shareCardResponse(env: WorkerEnv, reqUrl: string, params: OgCardParams, statsRegion: StatsRegion, comps: MetaComp[]) {
  const card = await renderOgCard(
    { ...params, region: statsRegion, compsPool: comps },
    {
      wasmSource: resvgWasm,
      readFile: async (path) => {
        const res = await env.ASSETS.fetch(new Request(new URL(path, reqUrl).toString(), { method: 'GET' }));
        return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
      },
    }
  );
  return new Response(new Uint8Array(card.body), {
    status: 200,
    headers: { 'Content-Type': card.contentType, 'Cache-Control': `public, max-age=${OG_CARD_CACHE_SECONDS}` },
  });
}

/** The card the Share dialog shows, copies and downloads (comp page, tier list, team builder). */
app.get('/api/og', async (c) => {
  const q = (k: string) => c.req.query(k);
  const statsRegion = parseStatsRegion(q('region')) || 'GLOBAL';
  const share = normalizeOgShareParams({ compId: q('compId') || q('comp'), build: q('build'), title: q('title') });
  const params = {
    compId: share.compId,
    build: share.build,
    title: share.title,
    tier: acceptedOgTier(q('tier')),
    lang: q('lang') === 'en' ? ('en' as const) : ('vi' as const),
    format: q('format') === 'svg' ? ('svg' as const) : ('png' as const),
  };

  const keyUrl = new URL('/api/og', c.req.url);
  keyUrl.searchParams.set('v', SHARE_CARD_VERSION);
  keyUrl.searchParams.set('region', statsRegion);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) keyUrl.searchParams.set(k, String(v));
  const cache = getEdgeCache();
  const cacheKey = new Request(keyUrl.toString(), { method: 'GET' });
  const hit = cache ? await cache.match(cacheKey) : undefined;
  // Rewrapped: the /api/* middleware sets headers on whatever this returns
  if (hit) return new Response(hit.body, hit);
  if (await overLimit(c.env.RIOT_RATE_LIMITER, `og:${clientIpKey(workerClientIp(c.req.raw))}`)) {
    return c.json({ error: 'Bạn tạo ảnh quá nhanh, thử lại sau ít phút.' }, 429, { 'Retry-After': '60', 'Cache-Control': 'no-store' });
  }

  const { comps } = await getClusteredMetaComps(createD1Adapter(c.env.DB), {
    region: statsRegion,
    served: servedOption(c.env, c.executionCtx),
  });
  const res = await shareCardResponse(c.env, c.req.url, params, statsRegion, comps);
  if (cache) c.executionCtx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
});

/**
 * The picture of a shared link's preview (og:image, share-card-url.ts). Whatever goes wrong, the preview still gets
 * a picture: an unknown comp or board, a refused or a failed render answers with a redirect to the site's image.
 */
app.get(`${SHARE_CARD_PREFIX}*`, async (c) => {
  const siteImage = () =>
    new Response(null, { status: 302, headers: { Location: '/brand/og-default.jpg', 'Cache-Control': 'no-store' } });
  const card = parseShareCardUrl(new URL(c.req.url));
  if (!card) return siteImage();
  const share = normalizeOgShareParams(card.kind === 'comp' ? { compId: card.compId } : { build: card.build, title: card.title });
  if (!share.compId && !share.build) return siteImage();

  // Only what is drawn: a query string added on the way (fbclid…) must not draw the card again
  const keyUrl = new URL(new URL(c.req.url).pathname, c.req.url);
  keyUrl.searchParams.set('v', SHARE_CARD_VERSION);
  if (share.title) keyUrl.searchParams.set('title', share.title);
  const cache = getEdgeCache();
  const cacheKey = new Request(keyUrl.toString(), { method: 'GET' });
  const hit = cache ? await cache.match(cacheKey) : undefined;
  if (hit) return hit;
  try {
    const region = card.kind === 'comp' ? card.region : SSR_STATS_REGION;
    const served = servedOption(c.env, c.executionCtx);
    const comps = card.kind === 'comp' ? (await getClusteredMetaComps(createD1Adapter(c.env.DB), { region, served })).comps : [];
    if (card.kind === 'comp' && !findShareComp(card.compId, comps)) return siteImage();
    if (await overLimit(c.env.RIOT_RATE_LIMITER, `og:${clientIpKey(workerClientIp(c.req.raw))}`)) return siteImage();
    const res = await shareCardResponse(c.env, c.req.url, { ...share, lang: card.lang }, region, comps);
    if (cache) c.executionCtx.waitUntil(cache.put(cacheKey, res.clone()));
    return res;
  } catch (err) {
    console.error('[worker] share card', err instanceof Error ? err.message : String(err));
    return siteImage();
  }
});

app.get('/robots.txt', (c) => {
  const origin = resolveSiteOrigin(c.env, c.req.url);
  return c.text(buildRobotsTxt(origin), 200, { 'Cache-Control': 'public, max-age=3600' });
});

app.get('/llms.txt', (c) =>
  serveDerivedWithEdgeSwr(c.req.raw, c.env, c.executionCtx, 'text/markdown; charset=utf-8', async () => {
    const origin = resolveSiteOrigin(c.env, c.req.url);
    const { comps, sync, failed } = await loadSeoContext(c.env, c.executionCtx);
    // Without live comps the file would list the hand-written seeds as "top comps right now"
    if (failed) return null;
    // Nor a short article list (audit P2-30): serve the previous copy or a 503
    const { articles: autoArticles, failed: newsFailed } = await listAutoArticlesResult(createD1Adapter(c.env.DB));
    if (newsFailed) return null;
    return buildLlmsTxt(origin, comps, autoArticles, sync);
  })
);

app.get('/sitemap.xml', (c) => {
  const origin = resolveSiteOrigin(c.env, c.req.url);
  return c.body(buildSitemapIndexXml(origin), 200, {
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': `public, max-age=${SEO_CACHE_TTL_SECONDS}`,
  });
});

app.get('/sitemaps/:file', (c) => {
  const locale = c.req.param('file').replace(/\.xml$/, '');
  if (!isSitemapLocale(locale)) return c.notFound();
  return serveDerivedWithEdgeSwr(c.req.raw, c.env, c.executionCtx, 'application/xml; charset=utf-8', async () => {
    const origin = resolveSiteOrigin(c.env, c.req.url);
    // A failed read must not publish a shorter sitemap (08/12/2026: vi.xml lost 102 URLs for minutes
    // while D1 was overloaded, and that copy was cached 15 min): 503 so crawlers retry
    let players: PlayerRefList;
    try {
      players = await loadIndexablePlayers(c.env);
    } catch {
      return null;
    }
    const { comps, sync, failed } = await loadSeoContext(c.env, c.executionCtx);
    if (failed) return null;
    // Same for the articles: a D1 error used to publish (and cache) the sitemap without them, P2-30
    const { articles: autoArticles, failed: newsFailed } = await listAutoArticlesResult(createD1Adapter(c.env.DB));
    if (newsFailed) return null;
    return buildLocaleSitemapXml(origin, locale, comps, players, sync, autoArticles);
  });
});

/**
 * Sitemaps and llms.txt used to be rebuilt on every request (vi.xml 1–4 s TTFB: players + comps +
 * articles each time). Edge copy keyed by URL + Worker version: fresh for SEO_CACHE_TTL_SECONDS, then
 * served stale while one background render refreshes it. render() returning null = data unavailable:
 * a stale copy is still served if there is one, otherwise 503 (never cached).
 */
async function serveDerivedWithEdgeSwr(
  request: Request,
  env: WorkerEnv,
  ctx: { waitUntil(promise: Promise<unknown>): void },
  contentType: string,
  render: () => Promise<string | null>
): Promise<Response> {
  const cache = getEdgeCache();
  const keyUrl = new URL(request.url);
  keyUrl.search = '';
  keyUrl.searchParams.set('__v', (env.CF_VERSION_METADATA?.id || 'dev').replace(/[^A-Za-z0-9-]/g, ''));
  const cacheKey = new Request(keyUrl.toString(), { method: 'GET' });
  const toClient = (res: Response) => {
    const out = new Response(request.method === 'HEAD' ? null : res.body, res);
    out.headers.set('Cache-Control', `public, max-age=${SEO_CACHE_TTL_SECONDS}`);
    out.headers.delete(RENDERED_AT_HEADER);
    return out;
  };
  const renderAndStore = async (): Promise<Response | null> => {
    const body = await render();
    if (body == null) return null;
    const res = new Response(body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': `public, max-age=0, s-maxage=${SEO_CACHE_STALE_SECONDS}`,
        [RENDERED_AT_HEADER]: String(Date.now()),
      },
    });
    if (cache) await cache.put(cacheKey, res.clone());
    return res;
  };
  const hit = cache ? await cache.match(cacheKey) : undefined;
  if (hit) {
    const renderedAt = Number(hit.headers.get(RENDERED_AT_HEADER)) || 0;
    if (Date.now() - renderedAt > SEO_CACHE_TTL_SECONDS * 1000 && !seoRefreshing.has(cacheKey.url)) {
      seoRefreshing.add(cacheKey.url);
      ctx.waitUntil(renderAndStore().catch(() => null).finally(() => seoRefreshing.delete(cacheKey.url)));
    }
    return toClient(hit);
  }
  const fresh = await renderAndStore().catch(() => null);
  return fresh ? toClient(fresh) : temporarilyUnavailable();
}

// Any uncaught throw (a D1 hiccup, a bad input that slipped past validation): JSON for the API with no
// caching, instead of Hono's plain-text 500 that the client can't parse and an edge might keep
app.onError((err, c) => {
  console.error('[worker] unhandled', redactRiotSecrets(err instanceof Error ? err.message : String(err)));
  if (c.req.path.startsWith('/api/')) {
    return c.json({ mode: 'error', error: 'Lỗi máy chủ, thử lại sau.' }, 500, { 'Cache-Control': 'no-store' });
  }
  return c.text('Server error', 500, { 'Cache-Control': 'no-store' });
});

// Fallback: static assets, or server-rendered SEO HTML for page routes (+ share OG for ?comp= / ?build=)
app.all('*', async (c) => {
  const reqUrl = new URL(c.req.url);
  if ((c.req.method === 'GET' || c.req.method === 'HEAD') && isPagePath(reqUrl.pathname)) {
    return renderSeoPage(c.env, c.req.raw, reqUrl, c.executionCtx);
  }
  // iPhones and in-app browsers ask for the icon under its old names (…-precomposed.png, …-120x120.png) and
  // never read the <link>: ~200 misses a day from Vietnam, each a saved shortcut without our icon
  const asset = APPLE_ICON_ALIAS.test(reqUrl.pathname)
    ? await c.env.ASSETS.fetch(new Request(new URL('/apple-touch-icon.png', reqUrl), c.req.raw))
    : await c.env.ASSETS.fetch(c.req.raw);
  // A missing file (/foo.txt, /wp-login.php) gets the SPA shell from the asset store's
  // single-page-application fallback: answer 404 instead, so crawlers don't see a soft 404
  if (asset.status === 200 && !/\.html?$/i.test(reqUrl.pathname) && (asset.headers.get('content-type') || '').startsWith('text/html')) {
    return c.text('Not found', 404, { 'Cache-Control': 'public, max-age=300' });
  }
  return asset;
});

const APPLE_ICON_ALIAS = /^\/apple-touch-icon(?:-\d+x\d+)?(?:-precomposed)?\.png$/;

async function renderSeoPage(
  env: WorkerEnv,
  request: Request,
  reqUrl: URL,
  ctx: WaitUntilContext
): Promise<Response> {
  // /pbe is an indexed URL: with no set on the PBE it goes to the tier list, not a 404
  // (checked before the trailing-slash rule so /pbe/ is one hop)
  const pbeGone = retiredPbeRedirect(reqUrl.pathname);
  if (pbeGone) return Response.redirect(new URL(pbeGone, reqUrl).toString(), 302);

  // Trailing-slash normalization → one canonical URL per page
  if (reqUrl.pathname.length > 1 && reqUrl.pathname.endsWith('/')) {
    const target = new URL(reqUrl);
    target.pathname = reqUrl.pathname.replace(/\/+$/, '') || '/';
    return Response.redirect(target.toString(), 301);
  }
  // Bài dị live on one list page; the row can leave it, so temporary
  const offbeatRow = offbeatRowPath(reqUrl.pathname);
  if (offbeatRow) return Response.redirect(new URL(offbeatRow, reqUrl).toString(), 302);
  // Aliases (/comps, /units/ahri), legacy Vietnamese segments, "/vi" and wrong letter case → 301
  const canonicalPath = canonicalRedirectPath(reqUrl.pathname);
  if (canonicalPath) {
    const target = new URL(reqUrl);
    target.pathname = canonicalPath;
    return Response.redirect(target.toString(), 301);
  }

  // The SPA shell is fetched first (cheap, served from the asset store) so its ETag can be part of
  // the cache key: every deploy changes hashed /assets/* names, and a key without the build
  // version would keep serving HTML that points at deleted bundles for up to the TTL.
  // The Worker version id joins it: a deploy that only changes SSR code (titles, sitemap) leaves the
  // shell untouched, and without it the old rendering stayed cached.
  const shellRes = await env.ASSETS.fetch(new Request(new URL('/', reqUrl).toString(), { method: 'GET' }));
  const buildTag = `${shellRes.headers.get('etag') || ''}${env.CF_VERSION_METADATA?.id || ''}`.replace(/[^A-Za-z0-9]/g, '');
  // Rendered from, and cached under, the path + the few parameters a server render reads (P1-1 #2):
  // utm_*, fbclid, zarsrc or a cache buster no longer make (and store for a day) another copy
  const pageUrl = canonicalPageUrl(reqUrl, parseSitePath(reqUrl.pathname)?.detail?.kind === 'comp');
  const cacheUrl = new URL(pageUrl);
  cacheUrl.searchParams.set('__build', buildTag);
  const cache = getEdgeCache();
  const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });
  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) {
      const renderedAt = Number(hit.headers.get(RENDERED_AT_HEADER)) || 0;
      const stale = Date.now() - renderedAt > SEO_CACHE_TTL_SECONDS * 1000;
      if (stale && !seoRefreshing.has(cacheKey.url)) {
        seoRefreshing.add(cacheKey.url);
        // Fresh shell response: this one's body is unread but belongs to the visitor's request
        const refresh = env.ASSETS.fetch(new Request(new URL('/', reqUrl).toString(), { method: 'GET' }))
          .then((shell) => renderSeoMiss(env, ctx, cacheKey, new URL(pageUrl), shell, cache))
          .catch((err) => console.error('[ssr] background render', err instanceof Error ? err.message : err))
          .finally(() => seoRefreshing.delete(cacheKey.url));
        ctx.waitUntil(refresh);
      }
      if (request.method === 'HEAD') return withBrowserHtmlCaching(new Response(null, hit), request);
      return withBrowserHtmlCaching(hit, request);
    }
  }

  const response = await renderSeoMiss(env, ctx, request, pageUrl, shellRes, request.method === 'GET' ? cache : null, cacheKey);
  // Redirects and 503s keep their own headers, as before
  return (response.headers.get('content-type') || '').startsWith('text/html') ? withBrowserHtmlCaching(response, request) : response;
}

/**
 * Renders a page from D1 data. A 200 GET is stored in the edge cache under `cacheKey` (defaults to
 * the request itself, as for background refreshes) with its render time for the SWR check above.
 */
async function renderSeoMiss(
  env: WorkerEnv,
  ctx: WaitUntilContext,
  request: Request,
  reqUrl: URL,
  shellRes: Response,
  cache: Cache | null,
  cacheKey: Request = request
): Promise<Response> {
  const shellHtml = await shellRes.text();
  const origin = resolveSiteOrigin(env, reqUrl.toString());
  const {
    comps,
    sync,
    failed: seoContextFailed,
    degraded: seoContextDegraded,
  } = await loadSeoContext(env, ctx, {
    entityStats: entityStatsForPath(reqUrl.pathname),
  });
  // No live comps: the page would fall back to the hand-written seeds. Crawlers get a 503 (retry
  // later) instead of indexing that; visitors still get the shell, whose app loads its own data.
  if (seoContextFailed && isLikelyBot(request.headers.get('user-agent'))) return temporarilyUnavailable();
  const playerRef = parseSitePath(reqUrl.pathname)?.player;
  // A failed lookup must not render as "no data" (that page is noindex and would be edge-cached):
  // answer 503 so crawlers come back later instead of dropping the profile from the index
  let player: Awaited<ReturnType<typeof loadPlayerSeoData>> | undefined;
  let playerIndexable: boolean | undefined;
  if (playerRef) {
    try {
      const [data, indexable] = await Promise.all([
        withRetry(() => loadPlayerSeoData(createD1Adapter(env.DB), playerRef.region, playerRef.riotId)),
        loadIndexablePlayers(env),
      ]);
      player = data;
      playerIndexable = isIndexablePlayer(indexable, playerRef);
    } catch {
      return temporarilyUnavailable();
    }
  }
  // /leaderboards links the most active high-elo profiles we hold; the live ladder loads client-side
  let leaderboardFailed = false;
  const leaderboardPlayers = parseSitePath(reqUrl.pathname)?.leaderboard
    ? await loadIndexablePlayers(env).then(
        (list) => list.slice(0, 60),
        () => {
          leaderboardFailed = true;
          return [];
        }
      )
    : undefined;
  const { newsFailed = false, articleFailed = false, ...newsSeo } = await loadNewsSsrData(
    createD1Adapter(env.DB),
    reqUrl.pathname
  );
  // D1 failed behind a /news page (audit P2-30). An auto article that could not be read is not a 404
  // (that page is noindex: a crawler would drop it), so 503 for everyone. A hub missing its newest
  // articles, or an article missing its translation or mid-patch sections, is served to visitors
  // (never cached, see `complete`) but a crawler gets a 503 and comes back for the whole page.
  if (articleFailed || (newsFailed && isLikelyBot(request.headers.get('user-agent')))) return temporarilyUnavailable();
  const seo = buildPageSeo({
    pathname: reqUrl.pathname,
    origin,
    comps,
    entityTables: (locale) => getEntityLocaleTable(locale, tftData.setNumber),
    player,
    playerIndexable,
    leaderboardPlayers,
    ...newsSeo,
    sync,
  });
  // A comp this render can't find but the app can, from another server's or set's data
  const leftToApp = seo.status === 404 && compLeftToApp(reqUrl);
  // A detail page that no longer exists (champion rotated out with the set, comp fell out of the
  // meta) hands its rankings to the closest list page instead of a 404
  if (seo.status === 404) {
    // Without live comps every comp URL looks unknown: that is an outage, not a retired page
    if (seoContextFailed) return temporarilyUnavailable();
    const fallback = leftToApp ? null : retiredDetailFallbackPath(reqUrl.pathname);
    if (fallback) return Response.redirect(new URL(fallback.path, reqUrl).toString(), fallback.permanent ? 301 : 302);
  }
  let html = injectSeoIntoHtml(shellHtml, leftToApp ? { ...seo, clientResolves: true } : seo, origin);

  const hasShareParams =
    reqUrl.searchParams.has('comp') ||
    reqUrl.searchParams.has('compId') ||
    reqUrl.searchParams.has('build');
  if (hasShareParams) {
    // The link names a server: its own numbers, the ones its card shows (they were always SSR_STATS_REGION's, under
    // the other server's name)
    const shared = regionFromUrlParam(reqUrl.searchParams.get('region')) ?? SSR_STATS_REGION;
    const pool =
      shared === SSR_STATS_REGION
        ? comps
        : (await getClusteredMetaComps(createD1Adapter(env.DB), { region: shared, served: servedOption(env, ctx) })).comps;
    html = injectDynamicOgMeta(html, reqUrl.toString(), pool);
  }

  const response = new Response(request.method === 'HEAD' ? null : html, {
    status: seo.status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // Stored with the page, so cached copies carry it too (worker/csp-report-only.ts, audit P3-5)
      'Content-Security-Policy-Report-Only': await cspReportOnlyFor(shellRes.headers.get('etag') || '', shellHtml),
      // Edge copy lives s-maxage (fresh for SEO_CACHE_TTL_SECONDS, then served stale while it
      // re-renders); max-age=0 so the zone's Browser Cache TTL can't stretch it
      'Cache-Control': `public, max-age=0, s-maxage=${SEO_CACHE_STALE_SECONDS}`,
      'X-Content-Type-Options': 'nosniff',
      [RENDERED_AT_HEADER]: String(Date.now()),
    },
  });
  // A render missing live data is served once, never kept: the next request renders again
  const complete = !seoContextFailed && !seoContextDegraded && !leaderboardFailed && !newsFailed;
  if (cache && complete && seo.status === 200 && request.method === 'GET') {
    await cache.put(cacheKey, response.clone());
  }
  return response;
}

/**
 * A comp page reloaded while the visitor views another server (?region=KR, App.tsx keeps the region in
 * the URL) or another set (?set=18, an archive or PBE set's bundled guides, set-registry.ts): the comp
 * may be in that data and not in the SSR_STATS_REGION live list the page was rendered from. It gets the
 * 404 render without the client 404 marker (PageSeo.clientResolves), so the app loads it from that data
 * instead of showing its 404 view, and no redirect sends the visitor to the tier list (a past set's id
 * would even get a permanent 301). Still HTTP 404 + noindex, never cached; robots.txt blocks ?region=
 * and ?set= URLs and the sitemaps list neither.
 */
function compLeftToApp(reqUrl: URL): boolean {
  if (parseSitePath(reqUrl.pathname)?.detail?.kind !== 'comp') return false;
  const viewed = regionFromUrlParam(reqUrl.searchParams.get('region'));
  if (viewed !== null && viewed !== SSR_STATS_REGION) return true;
  const setNumber = Number(reqUrl.searchParams.get('set'));
  return SETS.some((s) => s.setNumber === setNumber && s.status !== 'live');
}

/** 503 + Retry-After for a page whose data failed to load; never cached at the edge. */
function temporarilyUnavailable(): Response {
  return new Response('Temporarily unavailable, please retry shortly.', {
    status: 503,
    headers: { 'Retry-After': '120', 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

/**
 * Browsers always revalidate page HTML: every deploy renames the hashed /assets chunks and deletes
 * the old ones, so an HTML copy kept in the browser (the zone default stretched it to 4 h) would
 * load a blank app. The edge copy (s-maxage, keyed by build) still absorbs the traffic.
 */
function withBrowserHtmlCaching(res: Response, request: Request): Response {
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', 'no-cache');
  out.headers.delete(RENDERED_AT_HEADER);
  // Visitor country for first-visit language/server defaults (src/lib/geo/visitor-geo.ts). Added after
  // the edge cache, so cached HTML stays shared; crawlers get none and keep the URL's language.
  const country = normalizeCountry((request as Request & { cf?: { country?: string } }).cf?.country);
  if (country && !isLikelyBot(request.headers.get('user-agent'))) {
    out.headers.append('Set-Cookie', `${COUNTRY_COOKIE}=${country}; Path=/; Max-Age=86400; SameSite=Lax; Secure`);
  }
  return out;
}

/** Headers for every response the Worker answers (static /assets get theirs from public/_headers). */
const SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  // No script/style allow-list here: the app loads CDragon / Data Dragon art, self-hosted fonts and Google
  // Analytics (gtag.js). The script allow-list it would enforce is sent report-only on pages first
  // (worker/csp-report-only.ts). This one blocks framing, plugin objects and <base> hijacks, and upgrades
  // stray http:// subresources.
  'Content-Security-Policy': "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; upgrade-insecure-requests",
};

/**
 * Vite's content-hashed /assets/* files: a hit is cached for a year (the name changes with the content),
 * a miss must not be. Served from the asset store directly (public/_headers would stamp the year-long
 * immutable header on the 404 too, and a browser that kept that 404 for a chunk right after a deploy
 * stayed broken until a hard reload).
 */
async function serveHashedAsset(request: Request, env: WorkerEnv): Promise<Response> {
  const res = await env.ASSETS.fetch(request);
  if (res.status === 404) {
    return new Response('Not found', {
      status: 404,
      headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  if (res.ok && !(res.headers.get('Cache-Control') || '').includes('immutable')) {
    const out = new Response(res.body, res);
    out.headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    return out;
  }
  return res;
}

async function handleFetch(request: Request, env: WorkerEnv, ctx: unknown): Promise<Response> {
  const url = new URL(request.url);
  // Plain http:// is answered by a redirect only (the zone has no "Always Use HTTPS"). The visitor's
  // scheme comes from Cloudflare's edge headers; wrangler dev sends neither, so local http works.
  const visitorScheme =
    request.headers.get('x-forwarded-proto') || (request.headers.get('cf-visitor')?.includes('"http"') ? 'http' : '');
  if (visitorScheme === 'http') {
    url.protocol = 'https:';
    return Response.redirect(url.toString(), 301);
  }
  if (url.pathname.startsWith('/assets/')) return serveHashedAsset(request, env);
  // Edge-cached GET APIs answer (and are cached) under a URL holding only what their handler reads
  // (worker/edge-cache-key.ts): junk parameters no longer make a miss and a stored copy each (P1-1 #2)
  if (request.method === 'GET' || request.method === 'HEAD') {
    const canonical = url.pathname.startsWith('/api/') ? canonicalApiUrl(url) : null;
    if (canonical && canonical.href !== url.href) request = new Request(canonical.href, request);
  }
  const res = await app.fetch(request, env, ctx as never);
  // Upgrade / opaque responses can't be rewrapped
  if (res.status === 101 || res.webSocket) return res;
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    if (!out.headers.has(k)) out.headers.set(k, v);
  }
  return out;
}

interface ScheduledControllerLike {
  scheduledTime: number;
  cron: string;
}

interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

export default {
  fetch: handleFetch,
  scheduled(
    controller: ScheduledControllerLike,
    env: WorkerEnv,
    ctx: ExecutionContextLike
  ): void {
    const now = controller.scheduledTime || Date.now();
    const tickSlot = Math.floor(now / CRON_TICK_MS);
    const slowTick = tickSlot % SLOW_JOB_EVERY_TICKS === 0;
    // News is hourly (Định 09/12/2026: "dễ gì có 1 bài news mới"): Riot posts a few times per two-week
    // patch, and every patch notes watch is ~25 requests to Riot's site (~18k/month hourly vs ~108k
    // every 10 minutes). A new post or mid-patch shows up within the hour.
    const newsTick = tickSlot % NEWS_EVERY_TICKS === 0;
    // A second delivery of the same tick does nothing (claimCronTick: two runs of 00:10 on 15/12/2026)
    ctx.waitUntil(
      claimCronTick(createD1Adapter(env.DB), tickSlot).then(async (first) => {
        if (!first) {
          console.warn('[cron] tick', tickSlot, 'already running: duplicate delivery skipped');
          return;
        }
        // News runs on its own promise: a slow or dead match crawl must not delay new articles.
        // Rank history + channel posts: independent of the crawl, and a failure here never reaches it
        await Promise.allSettled([
          newsTick ? runNewsCron(env, now) : null,
          runCrawlTick(env, now),
          runCronExtras(env, now, slowTick),
        ]);
      })
    );
  },
};

/** Cron cadence: every 10 minutes (wrangler.jsonc triggers). Slot maths and reminder windows follow it. */
const CRON_TICK_MS = 10 * 60_000;
/** Older jobs (news, channel posts, ladder snapshot) keep their 30-minute rhythm */
const SLOW_JOB_EVERY_TICKS = 3;
/** News cron (Riot patch notes watch, auto articles, translations): every 6th tick = hourly */
const NEWS_EVERY_TICKS = 6;
/** Ticks per hour: hourly jobs, and the hourly fallback of alerts whose dedupe mark D1 refused */
const TICKS_PER_HOUR = Math.max(1, Math.round(3_600_000 / CRON_TICK_MS));
/**
 * Stored matches per day across all servers. ~18 written rows each (+~16 when retention deletes it after
 * 7 days) plus scheduled rebuilds keeps D1 near 2/3 of its 50M rows/month allowance; 7 days × 25k matches
 * × ~22 KB stays under 5 GB.
 */
const DEFAULT_DAILY_MATCH_CAP = 25_000;

const telegramOwner = (env: WorkerEnv) => ({ botToken: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID });

/**
 * Handler for a failed cron step (audit P1-5): logged to Workers Logs with the step name and, when the
 * tick collects problems, added to that tick's alert. Used where `.catch(() => …)` used to drop the error;
 * the step's caller carries on exactly as before.
 */
function cronStepFailed(step: string, problems?: CronProblem[]): (err: unknown) => void {
  return (err) => {
    const message = redactRiotSecrets(err instanceof Error ? err.message : String(err));
    console.error(`[${step}]`, message);
    problems?.push(cronProblem(`${step}: ${message}`));
  };
}

/** Telegram alert for this tick's new problems (worker/cron-alerts.ts: first occurrence, deduped in D1) */
async function sendCronAlerts(env: WorkerEnv, db: ReturnType<typeof createD1Adapter>, nowMs: number, problems: CronProblem[]): Promise<void> {
  if (problems.length === 0) return;
  await alertCronProblems({
    db,
    telegram: telegramOwner(env),
    problems,
    nowMs,
    hourlySlot: Math.floor(nowMs / CRON_TICK_MS) % TICKS_PER_HOUR === 0,
  });
}

/**
 * Riot patch notes in every locale + mid-patch (B/C patch) sections for /news (Telegram to the owner), and
 * the auto-article writer followed by a few translations: two chains side by side, model calls only when
 * there is work. A chain that throws is logged and alerted; the other one is unaffected.
 */
async function runNewsCron(env: WorkerEnv, now: number): Promise<void> {
  const problems: CronProblem[] = [];
  const notify = (html: string) => sendTelegramMessage(telegramOwner(env), html);
  await Promise.all([
    runPatchNotesCron(createD1Adapter(env.DB), {
      llm: articleLlm(env),
      siteOrigin: env.SITE_URL || 'https://metatft.cc',
      notify,
    }).catch(cronStepFailed('patch notes', problems)),
    runAutoNewsPipeline(createD1Adapter(env.DB), { llm: articleLlm(env) })
      .then((result) => notifyAutoNews(env, result))
      .catch(cronStepFailed('auto news', problems))
      // Then a few translations of the newest auto articles (all site languages over a few runs; 4 an hour
      // keeps the pace of the former 2 per half hour). Not more: a job can take up to 4 tries of 240 s,
      // and this chain already runs after the article writer. A language given up on goes to Telegram.
      .then(() => runAutoTranslationStep(createD1Adapter(env.DB), { llm: articleLlm(env), maxJobs: 4, notify }))
      .catch(cronStepFailed('translations', problems)),
  ]);
  await sendCronAlerts(env, createD1Adapter(env.DB), now, problems);
}

/**
 * Crawl paced by a daily match cap (D1 write allowance), spread over the day's ticks and split by server
 * share; running totals, retention and rebuilds follow (src/lib/stats/data-pipeline-tick.ts). Problems go
 * to Telegram on the tick that first sees them, a rejected Riot key included (P0-1: the dead dev key of
 * 09/12 was reported 5 hours late).
 */
async function runCrawlTick(env: WorkerEnv, now: number): Promise<void> {
  const db = createD1Adapter(env.DB);
  const key = sanitizeRiotKey(env.RIOT_API_KEY);
  if (!key) {
    // Nothing crawls (and nothing below runs, as before): say so instead of going quiet
    await sendCronAlerts(env, db, now, [
      cronProblem('RIOT_API_KEY chưa đặt hoặc sai định dạng: crawl, tra cứu kỳ thủ và BXH không chạy. Gõ riotkey để đặt lại.', {
        key: 'riot-key-missing',
        repeatMs: RIOT_KEY_REPEAT_MS,
      }),
    ]);
    return;
  }
  const riotClient = new RiotApiClient({
    apiKey: key,
    tier: env.RIOT_KEY_TIER === 'prod' ? 'prod' : 'dev',
    // A cron tick can afford to wait out Riot's 2-minute window instead of giving up after 8s
    maxQueueWaitMs: 30_000,
  });
  const problems: CronProblem[] = [];
  const dailyCap = Math.max(0, Number(env.CRAWL_DAILY_MATCH_CAP) || DEFAULT_DAILY_MATCH_CAP);
  let plan: Awaited<ReturnType<typeof crawlBudgetsForTick>> = { budgets: [], today: 0 };
  try {
    plan = await crawlBudgetsForTick(db, now, dailyCap, CRON_TICK_MS);
  } catch (err) {
    cronStepFailed('crawl budget', problems)(err);
  }
  let added = 0;
  const keyRejected: string[] = [];
  let keyStatus = '';
  // One server failing (Riot outage, D1 hiccup) must not skip the others
  for (const [region, regionBudget] of plan.budgets) {
    try {
      const res = await syncRegionMatches(db, riotClient, region, regionBudget, { rebuild: false });
      added += res.addedMatches;
      const stop = res.sync.lastError || '';
      if (/key rejected/i.test(stop)) {
        keyRejected.push(region);
        keyStatus ||= /HTTP (\d{3})/.exec(stop)?.[1] ?? '401';
      } else if (stop && !/rate limit/i.test(stop)) {
        // Any other stop (a D1 error mid-crawl, an unexpected Riot answer) used to stay silent. The rate
        // limit is the normal end of a busy tick.
        problems.push(cronProblem(`${region} crawl: ${redactRiotSecrets(stop)}`));
      }
    } catch (err) {
      cronStepFailed(`${region} crawl`, problems)(err);
    }
  }
  if (keyRejected.length > 0) problems.unshift(riotKeyRejectedProblem(keyRejected, keyStatus));
  await recordCrawledMatches(db, now, added, plan.today).catch(cronStepFailed('crawl-day counter', problems));
  problems.push(...(await runDataUpkeep(db, now)));
  await sendCronAlerts(env, db, now, problems);
}

/** Running totals, scheduled rebuilds and retention — each step isolated so one failing never skips the rest */
async function runDataUpkeep(db: ReturnType<typeof createD1Adapter>, now: number): Promise<CronProblem[]> {
  const problems: CronProblem[] = [];
  // A failed fold leaves the tier list totals behind (it catches up later): reported, no longer swallowed
  await foldNewMatchesIntoDayStats(db).catch(cronStepFailed('aggregate fold', problems));
  // Detail blocks (stars, builds, items) over every stored match, not only the newest-boards sample
  await foldNewMatchesIntoDetails(db).catch(cronStepFailed('detail fold', problems));
  // Retention before the rebuilds: it is small and bounded, while a rebuild can run for minutes and get cut
  // off with the rest of the tick. After them it was skipped often enough that raw payloads 4 days old
  // were still stored on 08/12 (it keeps 3), and its errors were swallowed.
  await pruneOldMatches(db, now).catch(cronStepFailed('retention', problems));
  // Stale tier lists (with the last rebuild error) go into the cron alert instead of vanishing
  const rebuildProblems = await runRebuildSchedule(db, [...SUPPORTED_REGIONS, 'GLOBAL'], now, (region, bracket) =>
    rebuildRegionAnalytics(db, region, bracket)
  )
    // Plus the scheduler's own breakdowns (state not read/saved, a rebuild cut off): those stopped every
    // rebuild for 10 hours on 07-08/12 without a word. One-off rebuild errors stay out (they retry)
    .then((r) => [...r.stale, ...r.failed.filter((f) => /rebuild-state|cut off/.test(f))])
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[rebuild schedule]', message);
      return [`rebuild schedule: ${message}`];
    });
  // Keyed on the line's head: the hours, try counts and the error text change from tick to tick
  problems.push(...rebuildProblems.map((text) => rebuildProblem(text)));
  return problems;
}

/**
 * Appended cron step. Snapshots Master+ ladder standings into rank_snapshots (no Riot calls), then
 * posts new articles / the weekly top comps to Telegram + Discord when those secrets are set.
 * Each part is isolated so one failing never skips the other, and nothing here can throw; a failing part
 * is logged and alerted (the VN ladder refresh included, audit P2-18).
 */
async function runCronExtras(env: WorkerEnv, scheduledTime: number, slowTick: boolean): Promise<void> {
  const problems: CronProblem[] = [];
  await remindRiotKeyExpiry(env, scheduledTime).catch(cronStepFailed('riot key reminder'));
  const db = createD1Adapter(env.DB);
  // Hourly is plenty: roster rows only change every ~6h, and the copy scans the roster tables
  if (Math.floor(scheduledTime / CRON_TICK_MS) % TICKS_PER_HOUR === 0) {
    await snapshotCrawlRoster(db).catch(cronStepFailed('rank snapshots', problems));
  }
  // Channel posts and the VN ladder copy keep their 30-minute rhythm
  if (slowTick) await runDistribution(db, env, scheduledTime).catch(cronStepFailed('channel posts', problems));
  // The sitemap's player list: a scan of player_games, rebuilt here once it is 3 h old so no page request
  // runs it; a failed scan keeps the previous list and the next quiet tick tries again. Quiet ticks are
  // :20 and :50, never :00 / :30 where news, channel posts, the VN ladder and the roster copy run too
  // (14/12/2026: the scan there failed 19:00–20:00 three times and D1 overload took the ladder and patch
  // notes with it). It now reads one server at a time with pauses (player-seo-data.ts).
  const quietTick = Math.floor(scheduledTime / CRON_TICK_MS) % SLOW_JOB_EVERY_TICKS === SLOW_JOB_EVERY_TICKS - 1;
  if (quietTick) await refreshIndexablePlayers(db, scheduledTime).catch(cronStepFailed('sitemap players', problems));
  // Daily S+ pick at 06:00 Vietnam time (23:00 UTC tick): our numbers + public tier-list consensus
  const at = new Date(scheduledTime);
  // ...and again at 18:00 (site tiers nudge ours twice a day; Telegram only in the morning)
  const firstTickOfHour = at.getUTCMinutes() < CRON_TICK_MS / 60_000;
  if (firstTickOfHour && (at.getUTCHours() === 23 || at.getUTCHours() === 11)) {
    await runDailySplusAndNotify(env, at.getUTCHours() === 23).catch(cronStepFailed('daily S+', problems));
  }
  // Keep the Vietnam ladder ready so /leaderboards opens instantly (other servers refresh on demand).
  // Its failures used to vanish while the page said "updated 7 hours ago"
  if (slowTick) {
    const ladder = await refreshLadderOnce(env, 'VN2').catch(cronStepFailed('BXH VN2', problems));
    // The ladder then starts at Grandmaster and the page says Challenger did not load (P2-18)
    if (ladder?.challengerFailed) problems.push(cronProblem('BXH VN2: Riot không trả bậc Thách Đấu, bảng bắt đầu từ Đại Cao Thủ'));
  }
  await sendCronAlerts(env, db, scheduledTime, problems);
}

/** Daily S+ job over the pooled (all servers) tier list; Telegram summary when asked */
async function runDailySplusAndNotify(env: WorkerEnv, notify: boolean) {
  const db = createD1Adapter(env.DB);
  const { comps } = await getClusteredMetaComps(db, { region: 'GLOBAL' });
  const result = await runDailySplus(db, comps);
  // Morning run: snapshot every server's tier list (after today's S+ and site nudges) for the up/down arrows
  if (notify) {
    for (const region of [...SUPPORTED_REGIONS, 'GLOBAL'] as const) {
      const { comps: list } = await getClusteredMetaComps(db, { region }).catch((err: unknown) => {
        cronStepFailed(`tier snapshot ${region}`)(err);
        return { comps: [] as MetaComp[] };
      });
      if (list.length > 0) await captureTierSnapshot(db, region, list).catch(cronStepFailed(`tier snapshot ${region}`));
    }
  }
  if (notify) {
    await sendTelegramMessage(telegramOwner(env), formatSplusTelegram(result, env.SITE_URL || 'https://metatft.cc')).catch(() => false);
  }
  return result;
}

/** Riot development keys die 24h after they are generated */
const RIOT_DEV_KEY_TTL_MS = 24 * 3_600_000;
/** Remind at these key ages; each falls in exactly one 15-min cron tick, so it is sent once */
const RIOT_KEY_REMIND_AT_MS = [22 * 3_600_000, 23.5 * 3_600_000];

/**
 * Telegram reminder before the dev key expires, so it can be refreshed (bash scripts/set-riot-key.sh)
 * before the crawler stops. Production keys (RIOT_KEY_TIER=prod) never expire: no reminder.
 */
async function remindRiotKeyExpiry(env: WorkerEnv, scheduledTime: number): Promise<void> {
  if (env.RIOT_KEY_TIER === 'prod') return;
  const setAt = Number(env.RIOT_KEY_SET_AT);
  if (!Number.isFinite(setAt) || setAt <= 0) return;
  // For the owner's admin, which reads D1 and cannot read this Worker's secrets. Written once per key
  await env.DB.prepare(
    `INSERT INTO api_snapshots (key, body_json, updated_at) VALUES ('riot-key-set-at', ?, ?)
     ON CONFLICT(key) DO UPDATE SET body_json = excluded.body_json, updated_at = excluded.updated_at
     WHERE api_snapshots.body_json <> excluded.body_json`
  ).bind(JSON.stringify({ at: setAt }), scheduledTime).run().catch(cronStepFailed('riot key time'));
  const age = scheduledTime - setAt;
  const tick = CRON_TICK_MS;
  if (!RIOT_KEY_REMIND_AT_MS.some((at) => age >= at && age < at + tick)) return;
  const leftMin = Math.max(0, Math.round((RIOT_DEV_KEY_TTL_MS - age) / 60_000));
  const left = leftMin >= 60 ? `${Math.floor(leftMin / 60)}h${String(leftMin % 60).padStart(2, '0')}` : `${leftMin} phút`;
  await sendTelegramMessage(
    { botToken: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID },
    `<b>metatft.cc: key Riot hết hạn sau ${left}</b>\ndeveloper.riotgames.com → Regenerate → Copy, rồi gõ <code>riotkey</code>`
  ).catch(() => false);
}

/** Telegram ping for every auto article published, and for each failed attempt (so it can be fixed). */
async function notifyAutoNews(env: WorkerEnv, result: AutoNewsResult): Promise<void> {
  if (result.status === 'idle') return;
  const cfg = { botToken: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID };
  const origin = env.SITE_URL || 'https://metatft.cc';
  const html =
    result.status === 'published'
      ? `<b>metatft.cc: bài mới tự động</b>\n${escapeTelegramHtml(result.title || '')}\n${origin}/news/${result.slug}`
      : `<b>metatft.cc: chưa viết được bài</b>\n${escapeTelegramHtml(result.title || result.riotKey || '')}\n${escapeTelegramHtml((result.error || '').slice(0, 300))}`;
  await sendTelegramMessage(cfg, html).catch(() => false);
}
