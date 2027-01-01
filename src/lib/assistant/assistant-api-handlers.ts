/**
 * POST /api/assistant/chat and POST /api/assistant/report, written once against Web
 * Request/Response so the Cloudflare Worker (Hono) and the Vite dev middleware share them.
 *
 * Chat: validates + windows the history (prepareChatHistory: per-message and total caps, strict
 * user/assistant turns), grounds the prompt in site data, holds one of the day's AI answers, then streams
 * the model's text back as `text/plain` (Workers AI, then VietAPI when configured, else Gemini). Without a
 * provider, past the daily budget or when every provider fails before streaming, it answers with a
 * deterministic link list so the widget never dead-ends.
 * Report: validates reasons/note and forwards to Telegram (pattern from cv-app).
 */
import type { EntityStatRow, MetaComp, StatsRegion } from '../../types/tft';
import { parseStatsRegion } from '../riot/client';
import type { UnitItemInsight } from '../stats/insights-types';
import { foldSearch } from '../search/fold-search';
import { buildCheatSheetFocus } from './assistant-cheat-sheet';
import { buildAssistantKnowledge, buildFallbackReply, champName, itemName } from './assistant-knowledge';
import {
  asksExodia,
  buildAnyItemFocusBlock,
  compForEmblems,
  buildExodiaBlock,
  entityOfPath,
  findFocusItemsAnyKind,
  type PageEntity,
  traitOfEmblem,
} from './assistant-entity-focus';
import {
  artifactInCompLine,
  asksArtifact,
  asksContested,
  asksPrismaticTraits,
  asksTraitCount,
  compLines,
  compsInFocus,
  countsTraits,
  emblemInCompLine,
  mostTraitsLine,
  prismaticTraitsLine,
  bestTogether,
  compRunningAll,
  compsTogether,
  togetherLine,
  uncontestedLine,
} from './assistant-comp-focus';
import { compareLine } from './assistant-champion-compare';
import { biasLines, heartsteelBonusLine } from './assistant-heartsteel-focus';
import { asksLevel11, asksOffbeat, asksOpening, augmentTierLine, costLine, costsAsked, exodiaChampionLines, level11Line, offbeatInFocus, offbeatLines, offbeatWithLine, unknownAugmentLine, unknownItemLine, unlistedRewardsLine } from './assistant-topic-focus';
import { emblemOfTrait, readQuestion, type QuestionNames } from './assistant-question-reader';
import { champById, tftData, traitByName } from '../../data/gameData';
import {
  buildAugmentFocusBlock,
  buildFocusBlock,
  buildItemFocusBlock,
  buildTraitFocusBlock,
  findFocusAugments,
  findFocusChampions,
  findFocusItems,
  findFocusTraits,
  itemsFromAugment,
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
import type { AiAnswerSlot } from './ai-answer-budget';
import { pageLocaleReplyLanguage, parsePageLocale } from './page-locale-reply-language';
import { isVietApiConfigured, streamVietApiChat, type VietApiChatConfig } from './vietapi-chat-stream';
import {
  formatReportMessage,
  isTelegramConfigured,
  sendTelegramMessage,
  type TelegramConfig,
} from './telegram-notify';

export interface AssistantHandlerEnv {
  /** Primary provider: Cloudflare Workers AI (account id + API token, optional AI Gateway). */
  workersAi?: WorkersAiConfig;
  /**
   * Fallback provider behind Workers AI when set (VIETAPI_KEY; the news cron's paid fallback). Gemini's
   * free tier is then left out of the chat: Google may train on free-tier content (audit P2-26).
   */
  vietapi?: VietApiChatConfig;
  /** Fallback provider when VietAPI is not configured. */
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
  /**
   * Stores each answered question (assistant-chat-log). Must not throw; the caller keeps it alive. Return
   * the write's promise: the answer's budget reservation is released only once it settled, so the day's
   * count never dips between the two rows (ai-answer-budget.ts).
   */
  logChat?: (entry: AssistantChatLogEntry) => void | Promise<unknown>;
  /** Server secret salting the conversation key, so it can't be traced back to an IP. */
  chatLogSalt?: string;
  /** AI answers written site-wide since `sinceMs` (the chat log); unset = no daily budget. */
  countAiAnswersSince?: (sinceMs: number) => Promise<number>;
  /**
   * Holds one of today's AI answers before the model is called, atomically across isolates
   * (ai-answer-budget.ts d1AiAnswerBudget); null = the budget is spent. Without it the handler falls back
   * to countAiAnswersSince plus the answers this isolate has in flight.
   */
  reserveAiAnswer?: (dayStartMs: number, cap: number) => Promise<AiAnswerSlot | null>;
}

/**
 * Site-wide AI answers per UTC day. Workers AI gives 10,000 free neurons a day (reset 00:00 UTC) and a
 * Choncc answer costs ~75–80, so ~125 fit; 100 leaves room for the other apps on the same account.
 * Past it, readers get the bundled reply (no model call) until the next UTC day.
 */
export const AI_ANSWERS_PER_DAY = 100;

/**
 * Whole conversation sent to the model, in characters (audit P1-8). Each user turn is capped at
 * ASSISTANT_LIMITS.maxPromptChars and each kept reply at maxHistoryReplyChars; the oldest turns go first
 * when the sum is over this. A 256k-token context used to accept ~250k tokens per request (~2,270 neurons,
 * the cost of ~30 normal answers).
 */
export const MAX_HISTORY_CHARS = 6_000;
/** Largest chat request body accepted (UTF-8 bytes of the JSON). The widget sends ~25 KB at most. */
export const MAX_CHAT_BODY_BYTES = 32 * 1024;

/** AI answers this isolate is streaming right now (reservation fallback when the env has no reserveAiAnswer) */
let localAnswersInFlight = 0;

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

/**
 * All of them (capped), not the best 16: the widget also uses these to put back a tier / avg placement
 * the model invented for a comp it names (comp-stat-repair). The 14/12 invention was Tốc Kích Zeri,
 * 4.55, outside the best 16. ~3 KB header.
 */
function compSnapshot(comps: MetaComp[]): CompSnapshot {
  return [...comps]
    .sort((a, b) => a.avgPlace - b.avgPlace)
    .slice(0, 60)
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

/** "/comps/x?region=VN2": a path on this site, not "//host" or a scheme, no whitespace or backslash. */
export function isSitePath(page: string): boolean {
  return /^\/(?![/\\])[^\s\\]*$/.test(page);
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

export type PreparedHistory =
  | {
      ok: true;
      /** Every turn the client sent, capped per message, strictly user/assistant alternating, ending on the question */
      all: AssistantChatMessage[];
      /** What the model sees: the last historyWindow turns of `all`, oldest dropped until under MAX_HISTORY_CHARS */
      windowed: AssistantChatMessage[];
    }
  | { ok: false; status: 400 | 413; error: AssistantErrorCode };

/**
 * Validates and bounds the client history (audit P1-8): user/assistant roles only (never a client
 * system turn), every user turn ≤ maxPromptChars (the latest is rejected with 413 when longer, earlier
 * ones are cut), replies ≤ maxHistoryReplyChars, strict alternation (two turns of one role keep the later:
 * the widget drops a failed answer, so a question can follow a question), and the windowed part under
 * MAX_HISTORY_CHARS.
 */
export function prepareChatHistory(raw: unknown): PreparedHistory {
  const bad = { ok: false, status: 400, error: 'bad_request' } as const;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > ASSISTANT_LIMITS.maxMessages) return bad;
  const turns: AssistantChatMessage[] = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object') return bad;
    const { role, content } = m as { role?: unknown; content?: unknown };
    // Never accept client-supplied system turns
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') return bad;
    const text = content.trim();
    if (text) turns.push({ role, content: text });
  }
  const latest = turns[turns.length - 1];
  if (!latest || latest.role !== 'user' || latest.content.length < ASSISTANT_LIMITS.minPromptChars) return bad;
  if (latest.content.length > ASSISTANT_LIMITS.maxPromptChars) return { ok: false, status: 413, error: 'input_too_long' };

  const all: AssistantChatMessage[] = [];
  for (const t of turns) {
    const content = t.content.slice(0, t.role === 'user' ? ASSISTANT_LIMITS.maxPromptChars : ASSISTANT_LIMITS.maxHistoryReplyChars);
    // The conversation opens with a question (Gemini requires it) and turns alternate
    if (!all.length && t.role !== 'user') continue;
    if (all.length && all[all.length - 1].role === t.role) all[all.length - 1] = { role: t.role, content };
    else all.push({ role: t.role, content });
  }

  let windowed = all.slice(-ASSISTANT_LIMITS.historyWindow);
  if (windowed[0]?.role !== 'user') windowed = windowed.slice(1);
  let total = windowed.reduce((n, m) => n + m.content.length, 0);
  // Drop the oldest question + answer pair until it fits; the latest question alone always does
  while (total > MAX_HISTORY_CHARS && windowed.length > 1) {
    total -= windowed[0].content.length + windowed[1].content.length;
    windowed = windowed.slice(2);
  }
  return { ok: true, all, windowed };
}

/** UTF-8 size of a parsed JSON body, as the client sent it (whitespace aside). */
function jsonByteLength(body: unknown): number {
  try {
    return new TextEncoder().encode(JSON.stringify(body) ?? '').length;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

/**
 * Reads a JSON request body, refusing more than `maxBytes` (Content-Length first, then while reading,
 * so an oversized body is never buffered whole). For the Worker route, before handleAssistantChat.
 */
export async function readCappedJson(
  request: Request,
  maxBytes = MAX_CHAT_BODY_BYTES
): Promise<{ ok: true; body: unknown } | { ok: false; status: 400 | 413 }> {
  const declared = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, status: 413 };
  if (!request.body) return { ok: false, status: 400 };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      void reader.cancel().catch(() => {});
      return { ok: false, status: 413 };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.byteLength;
  }
  try {
    return { ok: true, body: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { ok: false, status: 400 };
  }
}

/**
 * Holds one of today's AI answers before any model call, so parallel requests cannot overshoot
 * AI_ANSWERS_PER_DAY (audit P1-8). Uses the env's cross-isolate reservation when it has one, else the
 * logged count plus this isolate's answers in flight. A failing budget store never blocks the chat.
 */
async function holdAnswerSlot(env: AssistantHandlerEnv, dayStart: number): Promise<AiAnswerSlot | null> {
  if (env.reserveAiAnswer) {
    try {
      return await env.reserveAiAnswer(dayStart, AI_ANSWERS_PER_DAY);
    } catch (err) {
      console.warn('[assistant] budget reservation failed:', err instanceof Error ? err.message : err);
    }
  }
  const used = env.countAiAnswersSince ? await env.countAiAnswersSince(dayStart).catch(() => 0) : 0;
  if (used + localAnswersInFlight >= AI_ANSWERS_PER_DAY) return null;
  localAnswersInFlight += 1;
  let released = false;
  return {
    release() {
      if (released) return;
      released = true;
      localAnswersInFlight = Math.max(0, localAnswersInFlight - 1);
    },
  };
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

/** A conversation's length is the client's word: kept within reason */
const MAX_LOGGED_TURN = 200;

/** Entities of one kind given in full: "có ấn A, B, C" is three, more would crowd out the answer */
const MAX_FOCUS_ITEMS = 3;
const MAX_FOCUS_TRAITS = 2;
const MAX_FOCUS_AUGMENTS = 2;

/**
 * Every FOCUS block for this question: champions, items of any kind, traits and augments named in it,
 * the item / augment / trait of the page the reader is on (listed after what the question names), and the
 * "Exodia" comps when the slang is used.
 */
export function buildFocusText(
  windowed: AssistantChatMessage[],
  path: string,
  focusIds: string[],
  comps: MetaComp[],
  focusInsights: Map<string, UnitItemInsight | null>,
  lang: 'vi' | 'en',
  augmentStats?: EntityStatRow[]
): string {
  const onPage = entityOfPath(path);
  const withPage = (ids: string[], kind: 'item' | 'augment' | 'trait', max: number) =>
    page?.kind === kind && !ids.includes(page.id) ? [...ids, page.id].slice(0, Math.max(max, ids.length + 1)) : ids;
  const vi = lang === 'vi';
  const latest = [...windowed].reverse().find((m) => m.role === 'user')?.content ?? '';
  const asksCost = costsAsked(latest).length > 0;
  const names = readQuestion(windowed);
  const read = asksCost && names.earlier ? { ...names, ...NO_NAMES, earlier: false } : names;
  const asked = read.earlier ? NO_NAMES : read;
  // A question that names an item, a trait or an augment of its own is not about the page's, unless it says "món này"
  const page = onPage && isAboutPageEntity(onPage, latest, asked, asksCost || read.unknownItem) ? onPage : null;
  const nothingNamed = read.earlier || !(read.unknownAugment || read.unknownItem || [read.units, read.items, read.traits, read.augments, read.play].some((x) => x.length) || asksCost);

  const named = [...new Set([...findFocusItems(windowed), ...findFocusItemsAnyKind(windowed), ...read.items])].slice(0, MAX_FOCUS_ITEMS);
  const itemIds = withPage(named, 'item', MAX_FOCUS_ITEMS);
  const categoryOf = (id: string) => tftData.items.find((i) => i.apiName === id)?.category;
  const craftableIds = itemIds.filter((id) => categoryOf(id) === 'craftable');
  const emblemIds = named.filter((id) => categoryOf(id) === 'emblem');
  // "Rock" of "ấn rock" is the emblem, not a second question about the trait
  const emblemTraits = new Set(emblemIds.map((id) => traitOfEmblem(id)?.apiName));
  const traitIds = [...new Set([...findFocusTraits(windowed).filter((id) => !emblemTraits.has(id)), ...read.traits])].slice(0, MAX_FOCUS_TRAITS);
  const augmentIds = withPage([...new Set([...findFocusAugments(windowed), ...read.augments])].slice(0, MAX_FOCUS_AUGMENTS), 'augment', MAX_FOCUS_AUGMENTS);
  const compsAsked = compsInFocus(windowed, path, comps, nothingNamed, asked);
  // "jhin đồ tể": he only gets there with the emblem. Not for "Heartsteel Ahri", a comp that fields her
  const lacks = (traitId: string) => focusIds.length > 0 && !focusIds.some((id) => champById.get(id)?.traits.some((n) => traitByName.get(n)?.apiName === traitId));
  const missingEmblems = compsAsked.some((m) => m.units.some((u) => focusIds.includes(u.champId))) ? [] : traitIds.filter(lacks).map(emblemOfTrait).filter((id): id is string => Boolean(id));
  const otherItemIds = [...new Set([...itemIds.filter((id) => !craftableIds.includes(id)), ...missingEmblems])];
  const askedItems = [...named.filter((id) => categoryOf(id) !== 'component'), ...missingEmblems, ...augmentIds.flatMap(itemsFromAugment)];

  const offbeat = offbeatInFocus(windowed, nothingNamed);
  const together = compsTogether({ ...read, units: focusIds, items: named, traits: traitIds }, comps, lang);
  // Emblems and nothing else: Emblem Lab's line says which comps use them all. A comp that only runs their traits is no proof
  const onlyEmblems = emblemIds.length === together.keys.length;
  // One comp has all that was named: its openers, levels and items answer "đầu game thế nào", "ấn cho ai"
  const best = offbeat.length || together.list.some((x) => compsAsked.includes(x.m)) ? undefined : onlyEmblems ? compForEmblems(emblemIds, comps) ?? compRunningAll(emblemIds, comps) : bestTogether(together);

  return [
    ...compsAsked.map((m) => compLines(m, lang).join('\n')),
    ...compsAsked.slice(0, 1).flatMap((m) => named.filter((id) => categoryOf(id) === 'artifact').map((id) => artifactInCompLine(id, m, comps, lang))),
    ...offbeat.map((m) => offbeatLines(m, lang)),
    read.unknownAugment ? unknownAugmentLine(lang) : '',
    read.unknownItem ? unknownItemLine(lang) : '',
    onlyEmblems ? '' : togetherLine(together, lang),
    best ? compLines(best, lang, false).join('\n') : '',
    ...[best ?? compsAsked[0]].flatMap((m) => (m ? emblemIds.slice(0, 2).map((id) => emblemInCompLine(id, m, lang)) : [])),
    compareLine(latest, focusIds, focusInsights, lang),
    biasLines(latest, focusIds, lang),
    buildFocusBlock(focusIds, comps, focusInsights, lang, [...new Set(askedItems)], { withOpening: asksOpening(latest), withArtifacts: asksArtifact(latest) }),
    buildItemFocusBlock(craftableIds, comps, lang),
    buildAnyItemFocusBlock(otherItemIds, comps, lang, focusIds),
    buildTraitFocusBlock(withPage(traitIds, 'trait', MAX_FOCUS_TRAITS), lang, comps),
    buildAugmentFocusBlock(augmentIds, lang, augmentStats, comps),
    asksExodia(windowed) ? [buildExodiaBlock(comps, lang), exodiaChampionLines(focusIds, comps, lang)].filter(Boolean).join('\n') : '',
    buildCheatSheetFocus(windowed, lang),
    asksOffbeat(latest) ? focusIds.map((id) => offbeatWithLine(id, lang)).join('\n') : '',
    asksLevel11(latest) ? level11Line(lang) : '',
    heartsteelBonusLine([...traitIds, ...emblemTraits].filter((id): id is string => Boolean(id)), lang),
    unlistedRewardsLine(latest, traitIds, lang),
    costLine(latest, comps, lang),
    augmentIds.length ? '' : augmentTierLine(latest, lang),
    asksContested(latest, read.play) ? uncontestedLine(comps, lang) : '',
    asksTraitCount(latest) || augmentIds.some(countsTraits) ? mostTraitsLine(comps, lang) : '',
    asksPrismaticTraits(latest) ? prismaticTraitsLine(comps, lang) : '',
    read.earlier
      ? `- ${vi ? 'câu mới không nêu tên gì: các tên trên lấy từ câu hỏi trước, dùng chúng nếu câu mới nói tiếp chuyện đó' : 'the latest question names nothing: the names above are from the question before, use them if it goes on about that'}`
      : '',
    onPage ? `- ${vi ? 'trang đang xem' : 'page the reader is on'}: ${path} → ${pageEntityLabel(onPage, lang)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

const NO_NAMES: QuestionNames = { units: [], items: [], traits: [], augments: [], play: [] };

/** "có 2 lõi vàng thì đi đội gì" on an item's page is not about the item; "chơi bài nào", "món này cho ai" are */
function isAboutPageEntity(page: PageEntity, text: string, names: QuestionNames, asksElse: boolean): boolean {
  if (/(?:^|[^\p{L}])(?:này|nay|this)(?!\p{L})/iu.test(text)) return true;
  if (asksElse || names.items.length || names.traits.length || names.augments.length) return false;
  return page.kind === 'augment' || !/\b(?:loi|augments?)\b/.test(foldSearch(text));
}

function pageEntityLabel(page: PageEntity, lang: 'vi' | 'en'): string {
  if (page.kind === 'item') return itemName(page.id, lang);
  if (page.kind === 'augment') {
    const a = tftData.augments.find((x) => x.apiName === page.id);
    return a ? (lang === 'en' ? a.nameEn || a.name : a.name) : page.id;
  }
  const t = tftData.traits.find((x) => x.apiName === page.id);
  return t ? (lang === 'en' ? t.nameEn || t.name : t.name) : page.id;
}

export async function handleAssistantChat(
  body: unknown,
  meta: AssistantRequestMeta,
  env: AssistantHandlerEnv
): Promise<Response> {
  const startedAt = Date.now();
  if (jsonByteLength(body) > MAX_CHAT_BODY_BYTES) return fail(413, 'input_too_long');
  const payload = (body ?? {}) as { messages?: unknown; path?: unknown; lang?: unknown; locale?: unknown; region?: unknown; opening?: unknown; turn?: unknown };
  const history = prepareChatHistory(payload.messages);
  if (!history.ok) return fail(history.status, history.error);
  const { all, windowed } = history;
  const latest = all[all.length - 1];

  const verdict = await checkChatSpam(meta.ip, latest.content, env.edgeLimiter);
  if (!verdict.ok) return rateLimited(verdict);

  // The language of the question beats the page language: a Korean question on the English site is
  // answered in Korean (with English DATA names), a Vietnamese one on the English site in Vietnamese.
  // A question whose script says nothing (plain Latin) is answered in the page's language: /es in
  // Spanish (audit P2-32). Older widgets send only lang 'vi' | 'en'.
  const pageLocale = parsePageLocale(payload.locale) ?? (payload.lang === 'en' ? 'en' : 'vi');
  const detected = detectReplyLanguage(latest.content);
  const localeReply = pageLocaleReplyLanguage(pageLocale);
  const replyLanguage = detected ?? localeReply;
  // The page's script stays too: a mostly-Latin question on /ko still gets its Korean words back
  const keepScripts = [...new Set([...(detected?.scripts ?? []), ...(localeReply?.scripts ?? [])])];
  // DATA names: Vietnamese for a Vietnamese reply, English for every other language
  const lang = replyLanguage ? (replyLanguage.code === 'vi' ? 'vi' : 'en') : pageLocale === 'en' ? 'en' : 'vi';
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
    focus: buildFocusText(windowed, path, focusIds, comps, focusInsights, lang, augmentStats),
    unclearNames: unclearIds.map((id) => champName(id, lang)),
    officialNews: news?.block,
  });

  // Providers in order; each resolves only once its model answered 200, so a failure before the
  // first byte simply moves on. Workers AI first (same setup as Anfield Daily), then VietAPI when
  // configured, else Gemini (free tier: kept out of the chain whenever VietAPI can take its place).
  const providers: Array<[name: string, open: () => Promise<ReadableStream<Uint8Array>>]> = [];
  if (isWorkersAiConfigured(env.workersAi)) {
    const cfg = env.workersAi;
    providers.push(['workers-ai', () => streamWorkersAiChat(cfg, { system, messages: windowed, signal: meta.signal, cacheKey: `metatft-assistant-${lang}`, keepScripts })]);
  }
  if (isVietApiConfigured(env.vietapi)) {
    const cfg = env.vietapi;
    providers.push(['vietapi', () => streamVietApiChat(cfg, { system, messages: windowed, signal: meta.signal, keepScripts })]);
  } else if (env.geminiKey) {
    const apiKey = env.geminiKey;
    providers.push(['gemini', () => streamGeminiChat({ apiKey, model: env.geminiModel, system, messages: windowed, signal: meta.signal, keepScripts })]);
  }

  // Chat log: one row per answer, written once the stream has ended (or the reader left)
  const users = all.filter((m) => m.role === 'user');
  // The widget sends the last turns only: from the 5th question on, the first one it sends changes every time, and each
  // question was logged as a conversation of its own. So it also says how the conversation opened and how long it is
  const opening = str(payload.opening, ASSISTANT_LIMITS.maxPromptChars).trim();
  const asked = Number.isInteger(payload.turn) && Number(payload.turn) > 0 ? Math.min(Number(payload.turn), MAX_LOGGED_TURN) : 0;
  const log = env.logChat
    ? async (source: string, answer: string, complete: boolean) => {
        await env.logChat?.({
          conv: await conversationKey(env.chatLogSalt ?? '', meta.ip, opening || users[0].content),
          turn: Math.max(users.length, asked),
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

  // Daily site-wide budget: one answer is held BEFORE any model call (released when the model fails,
  // or once the answer's own log row is written), so parallel requests cannot overshoot it.
  const dayStart = Math.floor(Date.now() / 86_400_000) * 86_400_000;
  const slot = providers.length ? await holdAnswerSlot(env, dayStart) : null;
  if (providers.length && !slot) {
    const capped = buildFallbackReply(latest.content, comps, lang, 'budget');
    void log?.('fallback', capped, true).catch(() => {});
    return textResponse(capped, 'fallback', news?.sources, compSnapshot(comps));
  }

  for (const [name, open] of providers) {
    try {
      const stream = await open();
      const body = teeAnswerText(stream, (text, complete) => {
        if (!log) return slot?.release();
        void log(name, text, complete)
          .catch(() => {})
          .finally(() => slot?.release());
      });
      return textResponse(body, 'ai', news?.sources, compSnapshot(comps));
    } catch (err) {
      if (meta.signal?.aborted) break;
      console.warn(`[assistant] ${name} failed:`, err instanceof Error ? err.message : err);
    }
  }
  // No model answered: the held answer goes back to the day's budget
  slot?.release();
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

  // A site path only: anything else ("https://metatft.cc@evil.example", "evil.example/x") would turn the
  // Telegram link into someone else's URL once the origin is put in front (audit P3-2)
  const rawPage = str(payload.page, REPORT_LIMITS.maxPage);
  const page = isSitePath(rawPage) ? rawPage : '';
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
