/**
 * Choncc chat log: every answered question with the answer that was streamed back, so the owner can
 * read what players ask and fix what Choncc gets wrong. Before this the only record was the AI
 * Gateway log (shared with other apps, read by hand from the Cloudflare dashboard).
 *
 * Privacy: no IP, account or user agent is stored. `conv` is a salted hash (salt = a server secret)
 * of the client IP + the conversation's first question + the UTC day; it only groups the turns of
 * one conversation and can't be reversed without the secret. Rows older than RETENTION_DAYS are
 * pruned now and then on write.
 */
import type { DbAdapter } from '../db/adapter';

export const RETENTION_DAYS = 90;
const MAX_QUESTION = 1000;
const MAX_ANSWER = 4000;
/** Prune on roughly 1 write in this many: retention needs no cron, and costs ~nothing per chat. */
const PRUNE_EVERY = 50;

export interface AssistantChatLogEntry {
  conv: string;
  turn: number;
  lang: string;
  region: string;
  path: string;
  question: string;
  answer: string;
  source: string;
  focus: string[];
  unclear: string[];
  ms: number;
  complete: boolean;
}

export interface AssistantChatRow {
  id: number;
  created_at: number;
  conv: string;
  turn: number;
  lang: string;
  region: string;
  path: string;
  question: string;
  answer: string;
  source: string;
  focus: string | null;
  unclear: string | null;
  ms: number;
  complete: number;
}

/** Salted conversation key (hex, 16 chars). Same reader + same opening question + same day → same key. */
export async function conversationKey(salt: string, ip: string, firstQuestion: string, now = Date.now()): Promise<string> {
  const day = Math.floor(now / 86_400_000);
  const data = new TextEncoder().encode(`${salt}|${ip}|${day}|${firstQuestion.trim().toLowerCase()}`);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return [...digest.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function insertAssistantChat(db: DbAdapter, e: AssistantChatLogEntry, now = Date.now()): Promise<void> {
  await db.execute(
    `INSERT INTO assistant_chats (created_at, conv, turn, lang, region, path, question, answer, source, focus, unclear, ms, complete)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      now,
      e.conv,
      e.turn,
      e.lang,
      e.region,
      e.path.slice(0, 200),
      e.question.slice(0, MAX_QUESTION),
      e.answer.slice(0, MAX_ANSWER),
      e.source,
      e.focus.join(',') || null,
      e.unclear.join(',') || null,
      Math.round(e.ms),
      e.complete ? 1 : 0,
    ]
  );
  if (Math.random() * PRUNE_EVERY < 1) {
    await db.execute('DELETE FROM assistant_chats WHERE created_at < ?', [now - RETENTION_DAYS * 86_400_000]);
  }
}

/** Answers the AI model wrote since `sinceMs` (site-wide; bundled fallback replies don't count). */
export async function countAiAnswersSince(db: DbAdapter, sinceMs: number): Promise<number> {
  const row = await db.queryFirst<{ n: number }>(
    "SELECT COUNT(*) AS n FROM assistant_chats WHERE created_at >= ? AND source <> 'fallback'",
    [sinceMs]
  );
  return Number(row?.n ?? 0);
}

/**
 * Newest first. `sinceMs` filters by created_at; `limit` is capped at 500. Budget holds (source 'reserved',
 * ai-answer-budget.ts) are placeholders for answers still streaming, not chats: left out.
 */
export async function readAssistantChats(db: DbAdapter, sinceMs: number, limit: number): Promise<AssistantChatRow[]> {
  return db.queryAll<AssistantChatRow>(
    "SELECT * FROM assistant_chats WHERE created_at >= ? AND source <> 'reserved' ORDER BY created_at DESC LIMIT ?",
    [sinceMs, Math.max(1, Math.min(500, Math.floor(limit) || 100))]
  );
}

/**
 * Passes `stream` through unchanged and collects its text; `onDone(text, complete)` runs once the
 * stream ends (complete = true) or the reader cancels it (complete = false).
 */
export function teeAnswerText(
  stream: ReadableStream<Uint8Array>,
  onDone: (text: string, complete: boolean) => void
): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  let text = '';
  let finished = false;
  const finish = (complete: boolean) => {
    if (finished) return;
    finished = true;
    onDone(text + decoder.decode(), complete);
  };
  const reader = stream.getReader();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          controller.close();
          finish(true);
          return;
        }
        text += decoder.decode(value, { stream: true });
        controller.enqueue(value);
      } catch (err) {
        finish(false);
        controller.error(err);
      }
    },
    cancel(reason) {
      finish(false);
      return reader.cancel(reason);
    },
  });
}
