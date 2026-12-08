/**
 * POST /api/assistant/chat and POST /api/assistant/report, written once against Web
 * Request/Response so the Cloudflare Worker (Hono) and the Vite dev middleware share them.
 *
 * Chat: validates + windows the history, grounds the prompt in site data, streams Gemini text
 * back as `text/plain`. Without a key (or when Gemini fails before streaming) it answers with a
 * deterministic link list so the widget never dead-ends.
 * Report: validates reasons/note and forwards to Telegram (pattern from cv-app).
 */
import type { EntityStatRow, MetaComp, StatsRegion } from '../../types/tft';
import { parseStatsRegion } from '../riot/client';
import type { UnitItemInsight } from '../stats/insights-types';
import { buildAssistantKnowledge, buildFallbackReply, champName } from './assistant-knowledge';
import {
  buildAugmentFocusBlock,
  buildFocusBlock,
  buildItemFocusBlock,
  buildTraitFocusBlock,
  findFocusAugments,
  findFocusChampions,
  findFocusItems,
  findFocusTraits,
  guessUnclearChampions,
} from './assistant-focus';
import { detectReplyLanguage } from './reply-language';
import { buildAssistantSystemPrompt } from './assistant-prompt';
import { conversationKey, teeAnswerText, type AssistantChatLogEntry } from './assistant-chat-log';
import {
  ANSWER_REPORT_REASONS,
  ASSISTANT_LIMITS,
  REPORT_LIMITS,
  SITE_REPORT_REASONS,
  type AssistantChatMessage,
  type AssistantErrorCode,
} from './assistant-shared-types';
import { streamGeminiChat } from './gemini-chat-stream';
import { needsOfficialNews } from './official-news-intent';
import { loadOfficialNews, type OfficialNews } from './riot-official-news';
import { isWorkersAiConfigured, streamWorkersAiChat, type WorkersAiConfig } from './workers-ai-chat-stream';
import { checkChatSpam, checkReportSpam, type EdgeRateLimiter, type SpamVerdict } from './assistant-spam-guard';
import {
  formatReportMessage,
  isTelegramConfigured,
  sendTelegramMessage,
  type TelegramConfig,
} from './telegram-notify';

export interface AssistantHandlerEnv {
  /** Primary provider: Cloudflare Workers AI (account id + API token, optional AI Gateway). */
  workersAi?: WorkersAiConfig;
  /** Fallback provider. */
  geminiKey?: string;
  geminiModel?: string;
  telegram: TelegramConfig;
  /** Live comps of a stats region (D1 / SQLite), as the tier list shows them; bundled META_COMPS when empty. */
  loadComps: (region: StatsRegion) => Promise<MetaComp[]>;
  fallbackComps: MetaComp[];
  /** Optional live augment stats (computeEntityStats type 'augments'); failures are ignored. */
  loadAugmentStats?: () => Promise<EntityStatRow[]>;
  /** Optional live best items / builds of one champion (precomputed insights); failures are ignored. */
  loadUnitItems?: (unitId: string) => Promise<UnitItemInsight | null>;
  /** Cloudflare `ratelimits` binding (Worker only); in-memory limits still apply without it. */
  edgeLimiter?: EdgeRateLimiter;
  /** Stores each answered question (assistant-chat-log). Must not throw; the caller keeps it alive. */
  logChat?: (entry: AssistantChatLogEntry) => void;
  /** Server secret salting the conversation key, so it can't be traced back to an IP. */
  chatLogSalt?: string;
  /** AI answers written site-wide since `sinceMs` (the chat log); unset = no daily budget. */
  countAiAnswersSince?: (sinceMs: number) => Promise<number>;
}

/**
 * Site-wide AI answers per UTC day. Workers AI gives 10,000 free neurons a day (reset 00:00 UTC) and a
 * Choncc answer costs ~75–80, so ~125 fit; 100 leaves room for the other apps on the same account.
 * Past it, readers get the bundled reply (no model call) until the next UTC day.
 */
export const AI_ANSWERS_PER_DAY = 100;

export interface AssistantRequestMeta {
  ip: string;
  signal?: AbortSignal;
}


function json(status: number, body: unknown, extra?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

function fail(status: number, error: AssistantErrorCode, extra?: Record<string, string>): Response {
  return json(status, { error }, extra);
}

/** 429 with Retry-After + machine-readable reason so the widget can show a countdown. */
function rateLimited(v: Exclude<SpamVerdict, { ok: true }>): Response {
  return json(
    429,
    { error: 'too_many_requests', reason: v.reason, retryAfter: v.retryAfter },
    { 'Retry-After': String(v.retryAfter) }
  );
}

/** [id, tier, avgPlace] of the comps the model saw, so the widget's comp cards show the SAME numbers. */
type CompSnapshot = Array<[string, string, number]>;

function compSnapshot(comps: MetaComp[]): CompSnapshot {
  return [...comps]
    .sort((a, b) => a.avgPlace - b.avgPlace)
    .slice(0, 16)
    .map((c) => [c.id, c.tier, Math.round(c.avgPlace * 100) / 100]);
}

function textResponse(
  body: ReadableStream<Uint8Array> | string,
  source: 'ai' | 'fallback',
  sources?: OfficialNews['sources'],
  comps?: CompSnapshot
): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Assistant-Source': source,
  };
  // Official Riot pages the answer drew on; URI-encoded JSON (headers must stay ASCII)
  if (sources?.length) headers['X-Assistant-Sources'] = encodeURIComponent(JSON.stringify(sources));
  if (comps?.length) headers['X-Assistant-Comps'] = encodeURIComponent(JSON.stringify(comps));
  return new Response(body, { status: 200, headers });
}

function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

/** Same-origin guard for browsers (Origin header present). Server-to-server calls have none. */
export function isSameOriginRequest(originHeader: string | null, requestUrl: string): boolean {
  if (!originHeader) return true;
  try {
    return new URL(originHeader).host === new URL(requestUrl).host;
  } catch {
    return false;
  }
}

function sanitizeMessages(raw: unknown): AssistantChatMessage[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > ASSISTANT_LIMITS.maxMessages) return null;
  const out: AssistantChatMessage[] = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object') return null;
    const { role, content } = m as { role?: unknown; content?: unknown };
    // Never accept client-supplied system turns
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') return null;
    const text = content.trim();
    if (!text) continue;
    out.push({
      role,
      content: role === 'assistant' ? text.slice(0, ASSISTANT_LIMITS.maxHistoryReplyChars) : text,
    });
  }
  return out;
}

/**
 * Grounding data is recomputed from the match DB (clustering + augment stats), which took several
 * seconds per question. Cache it per isolate for 5 minutes (the site syncs every 30) and load both
 * in parallel.
 */
const GROUNDING_TTL_MS = 5 * 60_000;
type Grounding = { comps: MetaComp[]; augmentStats?: EntityStatRow[] };
// Cache the RESOLVED data, never a pending Promise: on Cloudflare Workers a request that awaits a
// promise created by another request hangs until the runtime cancels it ("code had hung"), which
// broke every chat question for 5 minutes after the first one.
/** Per stats region; settled values only (a failed load is retried on the next question) */
const grounding = new Map<StatsRegion, { at: number; data: Grounding }>();

async function loadGrounding(env: AssistantHandlerEnv, region: StatsRegion): Promise<Grounding> {
  const hit = grounding.get(region);
  if (hit && Date.now() - hit.at < GROUNDING_TTL_MS) return hit.data;
  const [live, augmentStats] = await Promise.all([
    env.loadComps(region).catch(() => [] as MetaComp[]),
    env.loadAugmentStats ? env.loadAugmentStats().catch(() => undefined) : Promise.resolve(undefined),
  ]);
  const data: Grounding = { comps: live.length ? live : env.fallbackComps, augmentStats };
  // Nothing live: serve bundled comps but retry the DB on the next question
  if (live.length) grounding.set(region, { at: Date.now(), data });
  else grounding.delete(region);
  return data;
}

const UNIT_ITEMS_TTL_MS = 10 * 60_000;
/** A focus champion's items may not hold the answer up longer than this: it is extra, not required. */
const FOCUS_LOAD_BUDGET_MS = 1_200;
// Settled values only, same rule as `grounding` above
const unitItemsCache = new Map<string, { at: number; data: UnitItemInsight | null }>();

async function loadFocusInsights(ids: string[], env: AssistantHandlerEnv): Promise<Map<string, UnitItemInsight | null>> {
  const out = new Map<string, UnitItemInsight | null>();
  const load = env.loadUnitItems;
  if (!ids.length || !load) return out;
  const pending = ids.filter((id) => {
    const hit = unitItemsCache.get(id);
    if (hit && Date.now() - hit.at < UNIT_ITEMS_TTL_MS) {
      out.set(id, hit.data);
      return false;
    }
    return true;
  });
  if (!pending.length) return out;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<null>((r) => (timer = setTimeout(() => r(null), FOCUS_LOAD_BUDGET_MS)));
  await Promise.all(
    pending.map(async (id) => {
      const data = await Promise.race([load(id).catch(() => null), budget]);
      out.set(id, data);
      if (data) unitItemsCache.set(id, { at: Date.now(), data });
    })
  );
  clearTimeout(timer);
  return out;
}

export async function handleAssistantChat(
  body: unknown,
  meta: AssistantRequestMeta,
  env: AssistantHandlerEnv
): Promise<Response> {
  const startedAt = Date.now();
  const payload = (body ?? {}) as { messages?: unknown; path?: unknown; lang?: unknown; region?: unknown };
  const all = sanitizeMessages(payload.messages);
  if (!all?.length) return fail(400, 'bad_request');

  const latest = all[all.length - 1];
  if (latest.role !== 'user' || latest.content.length < ASSISTANT_LIMITS.minPromptChars) {
    return fail(400, 'bad_request');
  }
  if (latest.content.length > ASSISTANT_LIMITS.maxPromptChars) return fail(413, 'input_too_long');

  const verdict = await checkChatSpam(meta.ip, latest.content, env.edgeLimiter);
  if (!verdict.ok) return rateLimited(verdict);

  // Gemini requires the conversation to open with a user turn
  let windowed = all.slice(-ASSISTANT_LIMITS.historyWindow);
  while (windowed.length && windowed[0].role !== 'user') windowed = windowed.slice(1);

  // The language of the question beats the site language: a Korean question on the English site is
  // answered in Korean (with English DATA names), a Vietnamese one on the English site in Vietnamese.
  const replyLanguage = detectReplyLanguage(latest.content);
  const keepScripts = replyLanguage?.scripts ?? [];
  const lang = replyLanguage ? (replyLanguage.code === 'vi' ? 'vi' : 'en') : payload.lang === 'en' ? 'en' : 'vi';
  const path = str(payload.path, 200).replace(/[^\w\-/.%~]/g, '') || '/';
  // The server the reader is viewing (tier list numbers differ per region); GLOBAL when unknown
  const region = parseStatsRegion(payload.region) ?? 'GLOBAL';
  // Unsure which champion a misspelt word means: load every candidate and let the model ask back
  const unclearIds = guessUnclearChampions(windowed);
  const focusIds = [...new Set([...findFocusChampions(windowed, path), ...unclearIds])];
  // Site data, the asked champions' item stats and (for patch/news questions) Riot's posts, in parallel
  const [{ comps, augmentStats }, focusInsights, news] = await Promise.all([
    loadGrounding(env, region),
    loadFocusInsights(focusIds, env),
    needsOfficialNews(latest.content)
      ? loadOfficialNews(latest.content, lang).catch((err) => {
          console.warn('[assistant] Riot news unavailable:', err instanceof Error ? err.message : err);
          return null;
        })
      : Promise.resolve(null),
  ]);

  const system = buildAssistantSystemPrompt({
    lang,
    replyLanguage: replyLanguage && replyLanguage.code !== 'vi' ? replyLanguage.name : undefined,
    path,
    knowledge: buildAssistantKnowledge(comps, lang, augmentStats),
    focus: [buildFocusBlock(focusIds, comps, focusInsights, lang), buildItemFocusBlock(findFocusItems(windowed), comps, lang), buildTraitFocusBlock(findFocusTraits(windowed), lang), buildAugmentFocusBlock(findFocusAugments(windowed), lang, augmentStats)]
      .filter(Boolean)
      .join('\n'),
    unclearNames: unclearIds.map((id) => champName(id, lang)),
    officialNews: news?.block,
  });

  // Providers in order; each resolves only once its model answered 200, so a failure before the
  // first byte simply moves on. Workers AI first (same setup as Anfield Daily), Gemini behind it.
  const providers: Array<[name: string, open: () => Promise<ReadableStream<Uint8Array>>]> = [];
  if (isWorkersAiConfigured(env.workersAi)) {
    const cfg = env.workersAi;
    providers.push(['workers-ai', () => streamWorkersAiChat(cfg, { system, messages: windowed, signal: meta.signal, cacheKey: `metatft-assistant-${lang}`, keepScripts })]);
  }
  if (env.geminiKey) {
    const apiKey = env.geminiKey;
    providers.push(['gemini', () => streamGeminiChat({ apiKey, model: env.geminiModel, system, messages: windowed, signal: meta.signal, keepScripts })]);
  }

  // Chat log: one row per answer, written once the stream has ended (or the reader left)
  const users = all.filter((m) => m.role === 'user');
  const log = env.logChat
    ? async (source: string, answer: string, complete: boolean) => {
        env.logChat?.({
          conv: await conversationKey(env.chatLogSalt ?? '', meta.ip, users[0].content),
          turn: users.length,
          lang,
          region,
          path,
          question: latest.content,
          answer,
          source,
          focus: focusIds,
          unclear: unclearIds,
          ms: Date.now() - startedAt,
          complete,
        });
      }
    : null;

  // Daily site-wide budget, counted from the chat log so every isolate sees the same number.
  // A failed count never blocks the chat.
  const dayStart = Math.floor(Date.now() / 86_400_000) * 86_400_000;
  const usedToday = env.countAiAnswersSince ? await env.countAiAnswersSince(dayStart).catch(() => 0) : 0;
  if (usedToday >= AI_ANSWERS_PER_DAY) {
    const capped = buildFallbackReply(latest.content, comps, lang, 'budget');
    void log?.('fallback', capped, true).catch(() => {});
    return textResponse(capped, 'fallback', news?.sources, compSnapshot(comps));
  }

  for (const [name, open] of providers) {
    try {
      const stream = await open();
      const body = log ? teeAnswerText(stream, (text, complete) => void log(name, text, complete).catch(() => {})) : stream;
      return textResponse(body, 'ai', news?.sources, compSnapshot(comps));
    } catch (err) {
      if (meta.signal?.aborted) break;
      console.warn(`[assistant] ${name} failed:`, err instanceof Error ? err.message : err);
    }
  }
  const fallback = buildFallbackReply(latest.content, comps, lang);
  void log?.('fallback', fallback, true).catch(() => {});
  return textResponse(fallback, 'fallback', news?.sources, compSnapshot(comps));
}

const REASON_LABELS: Record<string, string> = {
  bug: 'Lỗi chức năng',
  data: 'Sai dữ liệu',
  ui: 'Lỗi giao diện',
  idea: 'Góp ý / tính năng',
  wrong: 'Trả lời sai',
  incomplete: 'Thiếu ý',
  bad_link: 'Link sai',
  off_topic: 'Lạc đề',
  other: 'Khác',
};

export async function handleAssistantReport(
  body: unknown,
  meta: AssistantRequestMeta & { userAgent?: string; siteOrigin?: string },
  env: Pick<AssistantHandlerEnv, 'telegram' | 'edgeLimiter'>
): Promise<Response> {
  const payload = (body ?? {}) as Record<string, unknown>;
  const kind = payload.kind === 'answer' ? 'answer' : 'site';
  const allowed: readonly string[] = kind === 'answer' ? ANSWER_REPORT_REASONS : SITE_REPORT_REASONS;
  const reasons = Array.isArray(payload.reasons)
    ? [...new Set(payload.reasons.filter((r): r is string => typeof r === 'string' && allowed.includes(r)))]
    : [];
  const note = str(payload.note, REPORT_LIMITS.maxNote);
  if (!reasons.length && !note) return fail(400, 'empty_report');

  const verdict = await checkReportSpam(
    meta.ip,
    `${kind}|${reasons.join(',')}|${note}|${str(payload.answer, 200)}`,
    env.edgeLimiter
  );
  // Same report twice: answer OK so the reader isn't nagged, but don't ping Telegram again
  if (!verdict.ok && verdict.reason === 'duplicate') return json(200, { ok: true, duplicate: true });
  if (!verdict.ok) return rateLimited(verdict);

  if (!isTelegramConfigured(env.telegram)) {
    console.warn('[assistant] report dropped: TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID not set');
    return fail(503, 'report_unconfigured');
  }

  const page = str(payload.page, REPORT_LIMITS.maxPage);
  const message = formatReportMessage(kind === 'answer' ? 'Báo lỗi câu trả lời trợ lý' : 'Báo lỗi từ người dùng', {
    'Lý do': reasons.map((r) => REASON_LABELS[r] ?? r).join(', '),
    'Mô tả': note,
    'Trang': page ? `${meta.siteOrigin ?? ''}${page}` : '',
    'Hỏi': str(payload.question, REPORT_LIMITS.maxSnippet),
    'Đáp': str(payload.answer, REPORT_LIMITS.maxSnippet),
    'Liên hệ': str(payload.contact, REPORT_LIMITS.maxContact),
    'Trình duyệt': str(meta.userAgent, 160),
    'Lúc': new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }),
  });

  const delivered = await sendTelegramMessage(env.telegram, message);
  if (!delivered) return fail(502, 'upstream_failed');
  return json(200, { ok: true });
}
