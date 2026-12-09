/**
 * The model behind every article job (auto-written /news posts, their translations, mid-patch
 * sections). Gemini first because its tier is free (owner's choice, 2026-12-06); only when every Gemini
 * model fails (daily quota, blocked Cloudflare location, overload) does it fall back to Cloudflare
 * Workers AI (DeepSeek V4.1 Flash through the OpenAI-compatible endpoint and AI Gateway, paid).
 * Each call asks for one JSON object and returns its text; the caller parses and checks it.
 * Plain fetch, so it runs on the Worker, the Vite dev server and Node scripts.
 */
import type { WorkersAiConfig } from '../assistant/workers-ai-chat-stream';

/** Paid fallback after Gemini, tried in order. Override with WORKERS_AI_ARTICLE_MODEL (comma-separated). */
export const ARTICLE_WORKERS_AI_MODELS = ['@cf/deepseek-ai/deepseek-v4.1-flash-1017'];
/** Tried first (free tier): quality first, then the cheaper models. */
const GEMINI_MODELS = ['gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-3.1-flash-lite'];

export interface ArticleLlmConfig {
  /** accountId + token (+ gatewayId); `model` here is the comma-separated article model override */
  workersAi?: WorkersAiConfig;
  geminiKey?: string;
}

export interface ArticleLlmCallOptions {
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}

/**
 * Quota (429), overload (503) or "User location is not supported" (the Worker ran in a Cloudflare
 * location Google blocks; the next cron run usually lands elsewhere): not the article's fault, so no
 * attempt is spent and the run stops; the next cron tick retries. Matters since the news cron is
 * Gemini-only (no Workers AI fallback by default).
 */
export const isTransientLlmError = (message: string) => /\b(429|503)\b|location is not supported/i.test(message);

export function isArticleLlmConfigured(cfg: ArticleLlmConfig | undefined): boolean {
  return Boolean((cfg?.workersAi?.accountId?.trim() && cfg.workersAi.token?.trim()) || cfg?.geminiKey?.trim());
}

/** Google's or Cloudflare's own reason from an error body, short. */
async function reasonOf(res: Response): Promise<string> {
  const body = await res.text().catch(() => '');
  return body.match(/"message":\s*"([^"]{0,120})/)?.[1] ?? '';
}

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await run(ctrl.signal);
  } finally {
    clearTimeout(timer);
  }
}

interface ChatCompletion {
  choices?: Array<{ message?: { content?: string | null }; finish_reason?: string | null }>;
}

async function callWorkersAi(cfg: WorkersAiConfig, model: string, system: string, user: string, opts: ArticleLlmCallOptions): Promise<string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${cfg.token!.trim()}`,
  };
  if (cfg.gatewayId?.trim()) {
    headers['cf-aig-gateway-id'] = cfg.gatewayId.trim();
    headers['cf-aig-metadata'] = JSON.stringify({ feature: 'metatft-articles' });
  }
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfg.accountId!.trim())}/ai/v1/chat/completions`;
  return withTimeout(opts.timeoutMs ?? 150_000, async (signal) => {
    const res = await fetch(url, {
      method: 'POST',
      signal,
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        temperature: opts.temperature ?? 0.5,
        max_tokens: opts.maxOutputTokens ?? 16_000,
        response_format: { type: 'json_object' },
      }),
    });
    if (!res.ok) {
      const reason = await reasonOf(res);
      throw new Error(`${res.status}${reason ? ` (${reason})` : ''}`);
    }
    const data = (await res.json()) as ChatCompletion;
    const choice = data.choices?.[0];
    const text = choice?.message?.content?.trim() ?? '';
    if (choice?.finish_reason === 'length') throw new Error('answer cut off (max tokens)');
    if (!text) throw new Error('empty answer');
    return text;
  });
}

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
}

async function callGeminiModel(apiKey: string, model: string, system: string, user: string, opts: ArticleLlmCallOptions): Promise<string> {
  return withTimeout(opts.timeoutMs ?? 150_000, async (signal) => {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: {
          temperature: opts.temperature ?? 0.5,
          maxOutputTokens: opts.maxOutputTokens ?? 16_000,
          responseMimeType: 'application/json',
          thinkingConfig: /^gemini-2\./.test(model) ? { thinkingBudget: 1024 } : { thinkingLevel: 'low' },
        },
      }),
    });
    if (!res.ok) {
      const reason = await reasonOf(res);
      throw new Error(`${res.status}${reason ? ` (${reason})` : ''}`);
    }
    const data = (await res.json()) as GeminiResponse;
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join('');
    if (!text) throw new Error('empty answer');
    return text;
  });
}

/**
 * One JSON answer from the first model that responds (Gemini, then Workers AI). Throws with every
 * model's reason ("LLM failed: gemini-2.5-flash 429 (…); @cf/… 500 (…)"), so callers can tell quota
 * from bad input.
 */
export async function callArticleLlm(cfg: ArticleLlmConfig, system: string, user: string, opts: ArticleLlmCallOptions = {}): Promise<string> {
  const errors: string[] = [];
  const key = cfg.geminiKey?.trim();
  if (key) {
    for (const model of GEMINI_MODELS) {
      try {
        return await callGeminiModel(key, model, system, user, opts);
      } catch (err) {
        errors.push(`${model} ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }
  const wai = cfg.workersAi;
  if (wai?.accountId?.trim() && wai.token?.trim()) {
    const custom = (wai.model ?? '').split(',').map((m) => m.trim()).filter(Boolean);
    for (const model of custom.length ? custom : ARTICLE_WORKERS_AI_MODELS) {
      try {
        return await callWorkersAi(wai, model, system, user, opts);
      } catch (err) {
        errors.push(`${model} ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }
  throw new Error(`LLM failed: ${errors.join('; ') || 'no model configured'}`);
}
