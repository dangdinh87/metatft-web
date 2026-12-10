/**
 * Anti-spam policy for the assistant endpoints, in one place.
 *
 * Two layers:
 *  1. Cloudflare Workers Rate Limiting binding (optional, `ratelimits` in wrangler.jsonc): counts
 *     across isolates at the edge location, so a client cannot dodge the limit by landing on a
 *     fresh isolate. Absent in Vite dev → skipped.
 *  2. In-memory sliding windows (per isolate / per dev server): burst, minute, hour, day caps
 *     per IP, a global per-minute ceiling that protects the Gemini budget, and a duplicate guard
 *     (the same question hammered over and over).
 */
import { SlidingWindowRateLimiter } from './sliding-window-rate-limiter';

/** Shape of a Cloudflare `ratelimits` binding. */
export interface EdgeRateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export type SpamVerdict =
  | { ok: true }
  | { ok: false; reason: 'rate' | 'daily' | 'duplicate' | 'busy'; retryAfter: number };

const limiter = new SlidingWindowRateLimiter();

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Per-IP chat windows: [key suffix, max requests, window]. */
const CHAT_WINDOWS: Array<[string, number, number]> = [
  ['burst', 3, 8_000],
  ['min', 10, MIN],
  ['hour', 30, HOUR],
];
/** One reader can't use up the site-wide daily AI budget (AI_ANSWERS_PER_DAY) alone. */
const CHAT_DAILY_MAX = 30;
/** Whole-isolate ceiling so a botnet of IPs cannot drain the AI quota in a minute. */
const CHAT_GLOBAL_PER_MIN = 300;
/** Same question this many times inside the window → blocked until it ages out. */
const DUPLICATE_MAX = 3;
const DUPLICATE_WINDOW = 10 * MIN;

const REPORT_WINDOWS: Array<[string, number, number]> = [
  ['burst', 1, 10_000],
  ['10min', 8, 10 * MIN],
];
const REPORT_DAILY_MAX = 30;
/**
 * Reports a day from everyone together (per isolate), so a botnet of IPs cannot flood the Telegram
 * chat the cron alerts share (audit P3-2). Real traffic is a handful a day.
 */
export const REPORT_GLOBAL_DAILY_MAX = 50;

/** Case/space/punctuation-insensitive fingerprint so "Ahri lên đồ gì??" == "ahri  lên đồ gì". */
function fingerprint(text: string): string {
  const norm = text.toLowerCase().normalize('NFC').replace(/[\s\p{P}\p{S}]+/gu, ' ').trim();
  let h = 2166136261;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

async function edgeAllows(edge: EdgeRateLimiter | undefined, key: string): Promise<boolean> {
  if (!edge) return true;
  try {
    return (await edge.limit({ key })).success;
  } catch {
    return true; // a limiter outage must not take the chat down
  }
}

/** Call once per chat request, before any model work. `question` is the latest user message. */
export async function checkChatSpam(ip: string, question: string, edge?: EdgeRateLimiter): Promise<SpamVerdict> {
  // First: a repeated question is refused on its own and uses up none of the reader's other limits, so
  // every other question still goes through (audit P3-19; the widget blocks only that question)
  const dup = limiter.hit(`chat:dup:${ip}:${fingerprint(question)}`, DUPLICATE_MAX, DUPLICATE_WINDOW);
  if (dup) return { ok: false, reason: 'duplicate', retryAfter: dup };

  if (!(await edgeAllows(edge, `chat:${ip}`))) return { ok: false, reason: 'rate', retryAfter: 60 };

  for (const [suffix, max, windowMs] of CHAT_WINDOWS) {
    const wait = limiter.hit(`chat:${suffix}:${ip}`, max, windowMs);
    if (wait) return { ok: false, reason: 'rate', retryAfter: wait };
  }
  const daily = limiter.hit(`chat:day:${ip}`, CHAT_DAILY_MAX, DAY);
  if (daily) return { ok: false, reason: 'daily', retryAfter: daily };

  const global = limiter.hit('chat:global', CHAT_GLOBAL_PER_MIN, MIN);
  if (global) return { ok: false, reason: 'busy', retryAfter: global };
  return { ok: true };
}

/** Call once per report. A repeated identical report is reported as duplicate (caller answers 200, sends nothing). */
export async function checkReportSpam(ip: string, signature: string, edge?: EdgeRateLimiter): Promise<SpamVerdict> {
  if (!(await edgeAllows(edge, `report:${ip}`))) return { ok: false, reason: 'rate', retryAfter: 60 };
  for (const [suffix, max, windowMs] of REPORT_WINDOWS) {
    const wait = limiter.hit(`report:${suffix}:${ip}`, max, windowMs);
    if (wait) return { ok: false, reason: 'rate', retryAfter: wait };
  }
  const daily = limiter.hit(`report:day:${ip}`, REPORT_DAILY_MAX, DAY);
  if (daily) return { ok: false, reason: 'daily', retryAfter: daily };
  const dup = limiter.hit(`report:dup:${ip}:${fingerprint(signature)}`, 1, HOUR);
  if (dup) return { ok: false, reason: 'duplicate', retryAfter: dup };
  // Last, so a duplicate or a per-IP refusal never uses up the shared allowance
  const global = limiter.hit('report:global:day', REPORT_GLOBAL_DAILY_MAX, DAY);
  if (global) return { ok: false, reason: 'busy', retryAfter: global };
  return { ok: true };
}
