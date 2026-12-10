/**
 * VietAPI chat client: OpenAI-compatible `/v1/chat/completions` streamed as SSE, the same proxy and
 * model the news cron falls back to (article-llm.ts) and cv-app uses. Choncc's fallback behind Workers
 * AI when VIETAPI_KEY is set, in place of Gemini's free tier: Google may use free-tier content for
 * training, its terms bar users under 18 and require a paid tier for EEA/UK users (audit P2-26).
 * Plain fetch, so it runs on the Worker and the Vite dev server.
 */
import { ARTICLE_VIETAPI_MODEL } from '../articles/article-llm';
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

const VIETAPI_CHAT_URL = 'https://api.vietapi.tech/v1/chat/completions';

/** Tried in order. Override with VIETAPI_CHAT_MODEL (comma-separated). */
export const DEFAULT_VIETAPI_CHAT_MODELS = [ARTICLE_VIETAPI_MODEL] as const;

/**
 * deepseek-v4 reasons before it answers and that hidden reasoning counts against max_tokens (cv-app,
 * cv-model-request.ts: an answer cut off mid-JSON). A chat answer is short, so a smaller allowance than
 * the news cron's 12k still leaves the reply its full budget.
 */
const REASONING_ALLOWANCE = 4_000;
const MODEL_HEADERS_TIMEOUT_MS = 15_000;
const HANG_BENCH_SEC = 60;

export interface VietApiChatConfig {
  key?: string;
  /** Single model id or comma-separated chain */
  model?: string;
}

export function isVietApiConfigured(cfg: VietApiChatConfig | undefined): cfg is VietApiChatConfig & { key: string } {
  return Boolean(cfg?.key?.trim());
}

interface OpenAiChunk {
  choices?: Array<{ delta?: { content?: string | null }; finish_reason?: string | null }>;
}

/** Bench keys are shared with the other providers' models: keep VietAPI's apart. */
const benchKey = (model: string) => `vietapi:${model}`;

/** Resolves once a model answered 200 (the caller can still fall back before streaming starts). */
export async function streamVietApiChat(
  cfg: VietApiChatConfig & { key: string },
  opts: {
    system: string;
    messages: AssistantChatMessage[];
    signal?: AbortSignal;
    maxTokens?: number;
    temperature?: number;
    /** Scripts to keep in the reply besides Latin (the reader wrote in Korean, Thai…) */
    keepScripts?: string[];
  }
): Promise<ReadableStream<Uint8Array>> {
  const custom = (cfg.model ?? '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  const chain = (custom.length ? custom : [...DEFAULT_VIETAPI_CHAT_MODELS]).filter((m) => !isBenched(benchKey(m)));
  if (!chain.length) throw new UpstreamError(429, 'all VietAPI models are benched');

  let lastError: unknown;
  for (const model of chain) {
    try {
      const res = await fetchWithHeadersTimeout(
        VIETAPI_CHAT_URL,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.key.trim()}` },
          body: JSON.stringify({
            model,
            stream: true,
            temperature: opts.temperature ?? 0.4,
            max_tokens: (opts.maxTokens ?? 900) + REASONING_ALLOWANCE,
            messages: [{ role: 'system', content: opts.system }, ...opts.messages],
          }),
        },
        opts.signal,
        MODEL_HEADERS_TIMEOUT_MS,
        `VietAPI ${model}`
      );
      if (!res.ok || !res.body) throw await readUpstreamError(res, `VietAPI ${model}`);
      // Reasoning arrives as delta.reasoning_content and is never shown: only delta.content is the answer
      return sseToTextStream(
        res.body,
        (event) => (event as OpenAiChunk).choices?.[0]?.delta?.content ?? '',
        (event) => Boolean((event as OpenAiChunk).choices?.[0]?.finish_reason),
        opts.keepScripts
      );
    } catch (err) {
      lastError = err;
      if (opts.signal?.aborted) throw err;
      if (!(err instanceof UpstreamError) || !RETRYABLE_STATUS.has(err.status)) throw err;
      bench(benchKey(model), err.retryAfterSec ?? HANG_BENCH_SEC);
      console.warn(`[assistant] VietAPI ${model} unavailable (${err.status}), trying next model`);
    }
  }
  throw lastError;
}
