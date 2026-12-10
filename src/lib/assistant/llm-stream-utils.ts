/**
 * Shared plumbing for the assistant's LLM providers (Cloudflare Workers AI, Gemini), written on
 * plain fetch + Web Streams so it runs on the Cloudflare Worker and the Vite dev server alike.
 */

export class UpstreamError extends Error {
  constructor(public status: number, message: string, public retryAfterSec?: number) {
    super(message);
  }
}

/** Statuses worth retrying on another model/provider; 400/401/403 are key or request problems. */
export const RETRYABLE_STATUS = new Set([402, 429, 500, 502, 503, 504]);

/**
 * Cuts non-Latin script runs some models leak into VN/EN replies (CJK, Thai, Cyrillic…) and every
 * emoji (pictographs + skin tones, joiners, variation selectors) — the coach answers in plain
 * text. Arrows like "→" are not pictographs and survive (used in the comp link label).
 */
export function stripForeignScript(text: string, keepScripts: string[] = []): string {
  return text
    // Anything outside Latin/Common/combining marks: Cyrillic, CJK, Thai, Bengali, Arabic… (one
    // reply leaked "https:// ফো.com"). Vietnamese is Latin + combining marks, so it stays.
    // A reader who asks in Korean/Japanese/… is answered in it: their script is kept (reply-language).
    .replace(foreignScriptPattern(keepScripts), '')
    // Emoji: pictographs + skin tones, zero-width joiner, variation selector (and the space before)
    // ★/☆ are kept: comp names use them ("Veigar 3★")
    // The class lists emoji building blocks one by one (ZWJ, VS16, skin tones) on purpose
    // eslint-disable-next-line no-misleading-character-class
    .replace(/ ?(?:(?![\u2605\u2606])[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u200D\uFE0F])+/gu, '');
}

const SCRIPT_NAME = /^[A-Z][a-z]+$/;
const patternCache = new Map<string, RegExp>();

function foreignScriptPattern(keepScripts: string[]): RegExp {
  const keep = ['Latin', 'Common', 'Inherited', ...keepScripts.filter((s) => SCRIPT_NAME.test(s))];
  const key = keep.join(',');
  let re = patternCache.get(key);
  if (!re) {
    re = new RegExp(`[^${keep.map((s) => `\\p{Script=${s}}`).join('')}]+`, 'gu');
    patternCache.set(key, re);
  }
  re.lastIndex = 0;
  return re;
}

// ---------------------------------------------------------------------------
// Model cooldown memory: a model that ran out of daily quota (or hangs) is skipped until it is
// expected back, instead of costing every request a failed round trip. Per isolate / dev server.
// ---------------------------------------------------------------------------

const benchedUntil = new Map<string, number>();

export function isBenched(model: string): boolean {
  const until = benchedUntil.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    benchedUntil.delete(model);
    return false;
  }
  return true;
}

export function bench(model: string, seconds: number): void {
  benchedUntil.set(model, Date.now() + Math.min(Math.max(seconds, 30), 24 * 3600) * 1000);
}

/**
 * fetch() with a bounded wait for response HEADERS: an overloaded model can hold the connection
 * open without answering. The timer is cleared once headers arrive, so a long streamed answer is
 * never cut off. Our own timeout surfaces as UpstreamError(504); a caller abort propagates as-is.
 */
export async function fetchWithHeadersTimeout(
  url: string,
  init: RequestInit,
  signal: AbortSignal | undefined,
  timeoutMs: number,
  label: string
): Promise<Response> {
  const ctrl = new AbortController();
  const onParentAbort = () => ctrl.abort(signal?.reason);
  if (signal?.aborted) ctrl.abort(signal.reason);
  signal?.addEventListener('abort', onParentAbort, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (err) {
    signal?.removeEventListener('abort', onParentAbort);
    if (timedOut) throw new UpstreamError(504, `${label} gave no response in ${timeoutMs}ms`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Appended when the provider's connection dies mid-answer */
export const CUT_MARK = ' …';

/**
 * Turns an SSE body into a UTF-8 text stream; `extract` pulls the text out of each JSON event.
 * `isFinal` marks the last event (e.g. OpenAI `finish_reason`): the stream closes right there
 * instead of waiting on the socket — AI Gateway can hold the connection open for ~20s after
 * `[DONE]`, which left the reader's request hanging and then cut off with an error.
 */
export function sseToTextStream(
  body: ReadableStream<Uint8Array>,
  extract: (event: unknown) => string,
  isFinal?: (event: unknown) => boolean,
  /** Scripts the reply is meant to be written in, besides Latin (reply-language) */
  keepScripts: string[] = []
): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';
  let emittedAny = false;
  let finished = false;
  let enqueuedCount = 0;

  const emitEvents = (controller: ReadableStreamDefaultController<Uint8Array>, flush = false) => {
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = flush ? '' : events.pop() ?? '';
    for (const evt of events) {
      const data = evt
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim())
        .join('');
      if (!data) continue;
      if (data === '[DONE]') {
        finished = true;
        return;
      }
      try {
        const event = JSON.parse(data);
        const text = extract(event);
        if (text) {
          emittedAny = true;
          enqueuedCount += 1;
          controller.enqueue(encoder.encode(stripForeignScript(text, keepScripts)));
        }
        if (isFinal?.(event)) {
          finished = true;
          return;
        }
      } catch {
        // Partial / keep-alive frame — ignore
      }
    }
  };

  const finish = (controller: ReadableStreamDefaultController<Uint8Array>) => {
    controller.close();
    void reader.cancel().catch(() => {});
  };

  return new ReadableStream<Uint8Array>({
    // Keep reading until this pull enqueues text or the stream ends. A pull that resolves without
    // enqueuing is never called again (Web Streams spec), so a first SSE frame with no text (role
    // header, keep-alive) left the reader waiting forever: on Workers, "code had hung".
    async pull(controller) {
      try {
        const enqueuedBefore = enqueuedCount;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) {
            buffer += decoder.decode();
            emitEvents(controller, true);
            controller.close();
            return;
          }
          buffer += decoder.decode(value, { stream: true });
          emitEvents(controller);
          if (finished) {
            finish(controller);
            return;
          }
          // Text went out: hand control back to the consumer
          if (enqueuedCount !== enqueuedBefore) return;
        }
      } catch (err) {
        // The socket died after the answer was already flowing: keep what arrived and end cleanly, with
        // a trailing "…" so the cut answer does not read as a finished one (audit P3-20)
        if (emittedAny) {
          controller.enqueue(encoder.encode(CUT_MARK));
          controller.close();
        } else controller.error(err);
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
}

/** Reads a provider error body once and pulls a retry hint ("54050s", Retry-After) if present. */
export async function readUpstreamError(res: Response, label: string): Promise<UpstreamError> {
  const detail = await res.text().catch(() => '');
  const header = Number(res.headers.get('Retry-After'));
  const hinted = Number(detail.match(/"retryDelay":\s*"(\d+)s"/)?.[1]);
  const retryAfter = Number.isFinite(header) && header > 0 ? header : Number.isFinite(hinted) ? hinted : undefined;
  return new UpstreamError(res.status, `${label} ${res.status}: ${detail.slice(0, 200)}`, retryAfter);
}
