/**
 * Cloudflare Workers AI chat client — the assistant's primary provider (same setup as
 * Anfield Daily's `lib/ai/workers-ai.ts`): OpenAI-compatible `/ai/v1/chat/completions` on the
 * account, optional AI Gateway routing, Gemma 4 with thinking switched off so latency and
 * token use stay predictable. Plain fetch, so it runs on the Worker and the Vite dev server.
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

/** Tried in order. Override with WORKERS_AI_CHAT_MODEL (comma-separated). */
export const DEFAULT_WORKERS_AI_MODELS = ['@cf/google/gemma-4-26b-a4b-it'] as const;

const MODEL_HEADERS_TIMEOUT_MS = 12_000;
const HANG_BENCH_SEC = 60;

export interface WorkersAiConfig {
  accountId?: string;
  token?: string;
  /** AI Gateway id: adds caching/analytics/limits in the Cloudflare dashboard when set. */
  gatewayId?: string;
  model?: string;
}

export function isWorkersAiConfigured(cfg: WorkersAiConfig | undefined): cfg is WorkersAiConfig {
  return Boolean(cfg?.accountId?.trim() && cfg?.token?.trim());
}

interface OpenAiChunk {
  choices?: Array<{ delta?: { content?: string | null }; finish_reason?: string | null }>;
}

export async function streamWorkersAiChat(
  cfg: WorkersAiConfig,
  opts: {
    system: string;
    messages: AssistantChatMessage[];
    signal?: AbortSignal;
    maxTokens?: number;
    temperature?: number;
    /**
     * Sent as `x-session-affinity`: requests with the same key land on the model instance that
     * already holds the cached prompt prefix (Workers AI prefix caching), so prefill is skipped.
     */
    cacheKey?: string;
    /** Scripts to keep in the reply besides Latin (the reader wrote in Korean, Thai…) */
    keepScripts?: string[];
  }
): Promise<ReadableStream<Uint8Array>> {
  const custom = (cfg.model ?? '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  const chain = (custom.length ? custom : [...DEFAULT_WORKERS_AI_MODELS]).filter((m) => !isBenched(m));
  if (!chain.length) throw new UpstreamError(429, 'all Workers AI models are benched');

  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfg.accountId!.trim())}/ai/v1/chat/completions`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${cfg.token!.trim()}`,
  };
  if (opts.cacheKey) headers['x-session-affinity'] = opts.cacheKey;
  if (cfg.gatewayId?.trim()) {
    headers['cf-aig-gateway-id'] = cfg.gatewayId.trim();
    headers['cf-aig-metadata'] = JSON.stringify({ feature: 'metatft-assistant' });
  }

  let lastError: unknown;
  for (const model of chain) {
    try {
      const res = await fetchWithHeadersTimeout(
        url,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model,
            stream: true,
            temperature: opts.temperature ?? 0.4,
            max_tokens: opts.maxTokens ?? 900,
            // Gemma 4 thinks by default; hidden reasoning would eat the token budget
            chat_template_kwargs: { enable_thinking: false },
            messages: [{ role: 'system', content: opts.system }, ...opts.messages],
          }),
        },
        opts.signal,
        MODEL_HEADERS_TIMEOUT_MS,
        model
      );
      if (!res.ok || !res.body) throw await readUpstreamError(res, `Workers AI ${model}`);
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
      bench(model, err.retryAfterSec ?? HANG_BENCH_SEC);
      console.warn(`[assistant] ${model} unavailable (${err.status}), trying next model`);
    }
  }
  throw lastError;
}
