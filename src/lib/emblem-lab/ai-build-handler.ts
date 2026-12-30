/**
 * POST /api/emblem-lab/ai-build: Emblem Lab "Tự xếp đội" › "AI ráp". Body `{ emblems: string[] (≤ 3), region, tier, lang }`.
 *
 * Same model plumbing as the assistant Choncc (src/lib/assistant): Workers AI (Gemma, AI Gateway) first, then VietAPI
 * when configured, else Gemini, each a stream read to its end. The model chooses among boards the site's builder found
 * (ai-build.ts): holders, traits and items are always the builder's.
 *
 * Neurons: an identical request (same emblems in any order, server, patch, language) is answered from this isolate's
 * cache for CACHE_MS, before any limit; a new one passes the edge limiter (the assistant's binding, its own key), the
 * per-IP windows and an isolate-wide ceiling, and the whole model call has DEADLINE_MS.
 */
import { SlidingWindowRateLimiter } from '../assistant/sliding-window-rate-limiter';
import type { EdgeRateLimiter } from '../assistant/assistant-spam-guard';
import { streamGeminiChat } from '../assistant/gemini-chat-stream';
import { isVietApiConfigured, streamVietApiChat, type VietApiChatConfig } from '../assistant/vietapi-chat-stream';
import { isWorkersAiConfigured, streamWorkersAiChat, type WorkersAiConfig } from '../assistant/workers-ai-chat-stream';
import { getObservedLivePatch } from '../../data/gameData';
import { LIVE_SET_NUMBER } from '../../data/set-registry';
import { parseStatsRegion } from '../riot/client';
import { rankQuery } from '../rank-set';
import type { MetaComp, StatsRegion } from '../../types/tft';
import { aiBuildOptions, aiBuildPool, buildAiPrompt, parsePicks, readAiAnswer, type AiBuildError, type AiBuildResponse, type AiBuiltComp } from './ai-build';
import { getEmblemRules } from './emblem-rules';

export interface AiBuildEnv {
  workersAi?: WorkersAiConfig;
  vietapi?: VietApiChatConfig;
  geminiKey?: string;
  geminiModel?: string;
  /** The tier list's comps of a server, for the page's rank (`rank` left out or AUTO = the server's default bracket) */
  loadComps: (region: StatsRegion, rank?: AiBuildRank) => Promise<MetaComp[]>;
  edgeLimiter?: EdgeRateLimiter;
  /** Tests: stands in for the providers (system, user) → the model's whole text */
  complete?: (system: string, user: string, signal: AbortSignal) => Promise<string>;
  /** Tests: a shorter deadline than AI_BUILD_LIMITS.deadlineMs */
  deadlineMs?: number;
}

/** The rank the page shows: `/api/tft/comps`' own tier (+ `ranks` for a free pick), see src/lib/rank-set.ts */
export interface AiBuildRank {
  tier: string;
  ranks?: string;
}

const NAMED_TIERS = new Set(['AUTO', 'ALL', 'IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER']);

/** The page's rank filter ('GOLD', 'RANKS:4,7') as the comps query; anything else = the server's default (AUTO) */
export function parseAiRank(value: unknown): AiBuildRank {
  const raw = typeof value === 'string' ? value.trim().toUpperCase().slice(0, 40) : '';
  if (!raw) return { tier: 'AUTO' };
  const q = rankQuery(raw);
  if (!NAMED_TIERS.has(q.tier)) return { tier: 'AUTO' };
  if (q.ranks !== undefined && !/^[0-9]{1,2}(,[0-9]{1,2}){0,9}$/.test(q.ranks)) return { tier: 'AUTO' };
  return q.ranks ? { tier: q.tier, ranks: q.ranks } : { tier: q.tier };
}

const rankKey = (rank: AiBuildRank) => (rank.ranks ? `${rank.tier}~${rank.ranks}` : rank.tier);

export interface AiBuildMeta {
  ip: string;
  signal?: AbortSignal;
}

export const AI_BUILD_LIMITS = {
  /** Whole model call, every provider tried included */
  deadlineMs: 25_000,
  cacheMs: 6 * 3600_000,
  cacheEntries: 300,
  /** Per IP: [suffix, requests, window] */
  windows: [
    ['burst', 2, 10_000],
    ['min', 5, 60_000],
    ['hour', 20, 3600_000],
    ['day', 40, 86_400_000],
  ] as Array<[string, number, number]>,
  /** This isolate, every IP: per minute and per day (a botnet cannot drain the neurons) */
  globalPerMin: 30,
  globalPerDay: 400,
} as const;

let limiter = new SlidingWindowRateLimiter();
const cache = new Map<string, { at: number; comps: AiBuiltComp[] }>();
/** Comps per server, for the prompt and the repair (the tier list syncs every 30 min) */
const compsCache = new Map<string, { at: number; pool: MetaComp[] }>();
const COMPS_TTL_MS = 10 * 60_000;

function json(status: number, body: AiBuildResponse, extra?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

function fail(status: number, error: AiBuildError, retryAfter?: number): Response {
  return json(status, { ok: false, error, ...(retryAfter ? { retryAfter } : {}) }, retryAfter ? { 'Retry-After': String(retryAfter) } : undefined);
}

/** Tests only: forget cached answers and limiter windows */
export function resetAiBuildState(): void {
  cache.clear();
  compsCache.clear();
  limiter = new SlidingWindowRateLimiter();
}

async function allowed(ip: string, edge?: EdgeRateLimiter): Promise<{ ok: true } | { ok: false; error: AiBuildError; retryAfter: number }> {
  if (edge) {
    try {
      if (!(await edge.limit({ key: `emblem-ai:${ip}` })).success) return { ok: false, error: 'rate', retryAfter: 60 };
    } catch {
      // a limiter outage must not take the feature down
    }
  }
  for (const [suffix, max, windowMs] of AI_BUILD_LIMITS.windows) {
    const wait = limiter.hit(`emblem-ai:${suffix}:${ip}`, max, windowMs);
    if (wait) return { ok: false, error: 'rate', retryAfter: wait };
  }
  const perMin = limiter.hit('emblem-ai:global:min', AI_BUILD_LIMITS.globalPerMin, 60_000);
  if (perMin) return { ok: false, error: 'busy', retryAfter: perMin };
  const perDay = limiter.hit('emblem-ai:global:day', AI_BUILD_LIMITS.globalPerDay, 86_400_000);
  if (perDay) return { ok: false, error: 'busy', retryAfter: perDay };
  return { ok: true };
}

async function readAll(stream: ReadableStream<Uint8Array>, signal: AbortSignal): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let text = '';
  const abort = () => void reader.cancel().catch(() => {});
  signal.addEventListener('abort', abort, { once: true });
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done || signal.aborted) break;
      text += decoder.decode(value, { stream: true });
      if (text.length > 20_000) break;
    }
  } finally {
    signal.removeEventListener('abort', abort);
  }
  return text + decoder.decode();
}

/** The providers in the assistant's order; the first that answers wins */
async function callModel(env: AiBuildEnv, system: string, user: string, signal: AbortSignal): Promise<string | null> {
  if (env.complete) return env.complete(system, user, signal);
  const messages = [{ role: 'user' as const, content: user }];
  const providers: Array<() => Promise<ReadableStream<Uint8Array>>> = [];
  if (isWorkersAiConfigured(env.workersAi)) {
    const cfg = env.workersAi;
    providers.push(() => streamWorkersAiChat(cfg, { system, messages, signal, maxTokens: 900, temperature: 0.3, cacheKey: 'metatft-emblem-ai' }));
  }
  if (isVietApiConfigured(env.vietapi)) {
    const cfg = env.vietapi;
    providers.push(() => streamVietApiChat(cfg, { system, messages, signal, maxTokens: 900, temperature: 0.3 }));
  } else if (env.geminiKey) {
    const apiKey = env.geminiKey;
    providers.push(() => streamGeminiChat({ apiKey, model: env.geminiModel, system, messages, signal, maxOutputTokens: 900, temperature: 0.3 }));
  }
  for (const open of providers) {
    try {
      return await readAll(await open(), signal);
    } catch (err) {
      if (signal.aborted) return null;
      console.warn('[emblem-ai] provider failed:', err instanceof Error ? err.message : err);
    }
  }
  return null;
}

async function poolFor(env: AiBuildEnv, region: StatsRegion, rank: AiBuildRank): Promise<MetaComp[]> {
  const cacheKey = `${region}|${rankKey(rank)}`;
  const hit = compsCache.get(cacheKey);
  if (hit && Date.now() - hit.at < COMPS_TTL_MS) return hit.pool;
  const pool = aiBuildPool(await env.loadComps(region, rank));
  compsCache.set(cacheKey, { at: Date.now(), pool });
  return pool;
}

export async function handleEmblemAiBuild(body: unknown, meta: AiBuildMeta, env: AiBuildEnv): Promise<Response> {
  const rules = getEmblemRules(LIVE_SET_NUMBER);
  const payload = (body ?? {}) as { emblems?: unknown; region?: unknown; tier?: unknown; lang?: unknown };
  const picked = rules ? parsePicks(rules, payload.emblems) : [];
  if (!rules || !picked.length) return fail(400, 'bad_request');
  const region = parseStatsRegion(payload.region) ?? 'GLOBAL';
  const lang = payload.lang === 'en' ? 'en' : 'vi';
  // The rank the page shows (owner 22/12/2026: "sửa AI theo rank luôn đi"): the AI builds from that rank's comps
  const rank = parseAiRank(payload.tier);

  // Order of the picks does not change the question; the patch does
  const key = [[...picked].sort().join('+'), region, rankKey(rank), getObservedLivePatch() ?? `set${LIVE_SET_NUMBER}`, lang].join('|');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < AI_BUILD_LIMITS.cacheMs) return json(200, { ok: true, comps: hit.comps, cached: true });

  const verdict = await allowed(meta.ip, env.edgeLimiter);
  if (!verdict.ok) return fail(429, verdict.error, verdict.retryAfter);

  let pool: MetaComp[];
  try {
    pool = await poolFor(env, region, rank);
  } catch (err) {
    console.warn('[emblem-ai] comps unavailable:', err instanceof Error ? err.message : err);
    return fail(503, 'unavailable');
  }
  const options = aiBuildOptions(rules, pool, picked);
  if (!options.options.length) return fail(422, 'invalid');
  const { system, user } = buildAiPrompt(rules, options, picked, lang);

  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), env.deadlineMs ?? AI_BUILD_LIMITS.deadlineMs);
  const onLeave = () => deadline.abort();
  meta.signal?.addEventListener('abort', onLeave, { once: true });
  let text: string | null;
  try {
    text = await callModel(env, system, user, deadline.signal);
  } catch (err) {
    console.warn('[emblem-ai] model failed:', err instanceof Error ? err.message : err);
    text = null;
  } finally {
    clearTimeout(timer);
    meta.signal?.removeEventListener('abort', onLeave);
  }
  if (deadline.signal.aborted && !text) return fail(504, 'timeout');
  if (text === null) return fail(503, 'unavailable');

  const comps = readAiAnswer(rules, pool, picked, options, text);
  if (!comps.length) return fail(422, 'invalid');
  if (cache.size >= AI_BUILD_LIMITS.cacheEntries) cache.delete(cache.keys().next().value!);
  cache.set(key, { at: Date.now(), comps });
  return json(200, { ok: true, comps, cached: false });
}
