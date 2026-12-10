/**
 * Gemini `streamGenerateContent` client: the chat's fallback behind Workers AI only when VIETAPI_KEY is
 * not set (assistant-api-handlers.ts). On the free tier Google may use the content for training and
 * requires a paid tier for EEA/UK users, so VietAPI takes its place whenever it can (audit P2-26).
 *
 * Free-tier keys get ~20 requests/day PER MODEL, so the chain spreads load over several models;
 * a model that returns 429/quota (or hangs) is benched until Google says it is back
 * (`retryDelay`), and later requests skip it without a round trip.
 */
import type { AssistantChatMessage } from './assistant-shared-types';
import {
  bench,
  fetchWithHeadersTimeout,
  isBenched,
  readUpstreamError,
  RETRYABLE_STATUS,
  sseToTextStream,
  UpstreamError,
} from './llm-stream-utils';

/** Tried in order. Override with GEMINI_CHAT_MODEL (comma-separated for a custom chain). */
export const DEFAULT_GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-2.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash-lite',
] as const;

/** Max wait for response headers from one model before moving down the chain. */
const MODEL_HEADERS_TIMEOUT_MS = 10_000;
/** A model that hung is skipped for this long. */
const HANG_BENCH_SEC = 120;

export interface GeminiChatOptions {
  apiKey: string;
  /** Single model id or comma-separated chain, e.g. "gemini-3.8-flash,gemini-2.5-flash". */
  model?: string;
  system: string;
  messages: AssistantChatMessage[];
  signal?: AbortSignal;
  /** Scripts to keep in the reply besides Latin (the reader wrote in Korean, Thai…) */
  keepScripts?: string[];
  maxOutputTokens?: number;
  temperature?: number;
}

interface GeminiStreamChunk {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> }; finishReason?: string }>;
}

/**
 * Short chat answers don't need deep reasoning. 2.x takes a token budget (0 = off);
 * 3.x takes a level and cannot be fully turned off.
 */
function thinkingConfigFor(model: string): Record<string, unknown> {
  return /^gemini-2\./.test(model) ? { thinkingBudget: 0 } : { thinkingLevel: 'low' };
}

/** Resolves once a model answered 200 (callers can still fall back before streaming starts). */
export async function streamGeminiChat(opts: GeminiChatOptions): Promise<ReadableStream<Uint8Array>> {
  const custom = (opts.model ?? '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  const chain = (custom.length ? custom : [...DEFAULT_GEMINI_MODELS]).filter((m) => !isBenched(m));
  if (!chain.length) throw new UpstreamError(429, 'all Gemini models are benched (quota / overload)');

  let lastError: unknown;
  for (const model of chain) {
    try {
      return await openModelStream(model, opts);
    } catch (err) {
      lastError = err;
      if (opts.signal?.aborted) throw err;
      if (!(err instanceof UpstreamError) || !RETRYABLE_STATUS.has(err.status)) throw err;
      // Daily quota → bench until Google's retryDelay; overload/hang → short bench
      bench(model, err.status === 429 && err.retryAfterSec ? err.retryAfterSec : HANG_BENCH_SEC);
      console.warn(`[assistant] ${model} unavailable (${err.status}), trying next model`);
    }
  }
  throw lastError;
}

async function openModelStream(model: string, opts: GeminiChatOptions): Promise<ReadableStream<Uint8Array>> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:streamGenerateContent?alt=sse`;

  const res = await fetchWithHeadersTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': opts.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: opts.messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        generationConfig: {
          temperature: opts.temperature ?? 0.4,
          // Thinking tokens count against this cap: with thinking on, 2.5-flash spent 863 of 900
          // tokens thinking and the reply was cut mid-sentence. Vietnamese is token-heavy, so the
          // cap also sits well above what a short answer needs.
          maxOutputTokens: opts.maxOutputTokens ?? 1500,
          thinkingConfig: thinkingConfigFor(model),
        },
      }),
    },
    opts.signal,
    MODEL_HEADERS_TIMEOUT_MS,
    model
  );

  if (!res.ok || !res.body) throw await readUpstreamError(res, `Gemini ${model}`);

  return sseToTextStream(res.body, (event) =>
    ((event as GeminiStreamChunk).candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join(''),
    (event) => Boolean((event as GeminiStreamChunk).candidates?.[0]?.finishReason),
    opts.keepScripts
  );
}
