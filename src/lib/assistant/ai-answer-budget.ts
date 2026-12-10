/**
 * Choncc's daily AI budget (AI_ANSWERS_PER_DAY), reserved BEFORE the model is called (audit P1-8).
 * Counting answers only after their stream ended let parallel requests all pass the check and overshoot
 * the cap. A reservation is a placeholder row in the chat log table (source 'reserved'), inserted by one
 * statement that only lands while the day's count is under the cap; D1 runs statements one at a time,
 * so two isolates can never both take the last slot. countAiAnswersSince already counts every
 * non-fallback row, reservations included. The row is deleted once the answer's own log row is written
 * (the handler awaits logChat's insert before releasing) or the model failed; one left behind by an isolate that died mid-answer still counts for its day
 * (never more answers than the cap) and is swept after STALE_RESERVATION_MS.
 */
import type { DbAdapter } from '../db/adapter';

export const RESERVED_SOURCE = 'reserved';
/** A reservation older than this was abandoned (no answer streams for 15 minutes) */
export const STALE_RESERVATION_MS = 15 * 60_000;
/** Sweep abandoned reservations on roughly 1 reservation in this many */
const SWEEP_EVERY = 20;

/** One of today's AI answers, held. `release()` frees it; safe to call more than once. */
export interface AiAnswerSlot {
  release(): void;
}

/** Takes a slot when fewer than `cap` AI answers (or reservations) exist since `dayStartMs`; null when spent. */
export async function reserveAiAnswerRow(
  db: DbAdapter,
  dayStartMs: number,
  cap: number,
  now = Date.now(),
  sweep = Math.random() * SWEEP_EVERY < 1
): Promise<number | null> {
  if (sweep) {
    await db.execute('DELETE FROM assistant_chats WHERE source = ? AND created_at < ?', [RESERVED_SOURCE, now - STALE_RESERVATION_MS]);
  }
  const row = await db.queryFirst<{ id: number }>(
    `INSERT INTO assistant_chats (created_at, conv, turn, lang, region, path, question, answer, source, ms, complete)
     SELECT ?, '', 0, '', '', '', '', '', ?, 0, 0
     WHERE (SELECT COUNT(*) FROM assistant_chats WHERE created_at >= ? AND source <> 'fallback') < ?
     RETURNING id`,
    [now, RESERVED_SOURCE, dayStartMs, cap]
  );
  return row && Number.isFinite(Number(row.id)) ? Number(row.id) : null;
}

export async function releaseAiAnswerRow(db: DbAdapter, id: number): Promise<void> {
  await db.execute('DELETE FROM assistant_chats WHERE id = ? AND source = ?', [id, RESERVED_SOURCE]);
}

/**
 * `reserveAiAnswer` for AssistantHandlerEnv backed by the chat log table. `keepAlive` (the Worker's
 * ctx.waitUntil) keeps the isolate up for the release write after the response has ended.
 */
export function d1AiAnswerBudget(
  db: DbAdapter,
  keepAlive?: (work: Promise<unknown>) => void
): (dayStartMs: number, cap: number) => Promise<AiAnswerSlot | null> {
  return async (dayStartMs, cap) => {
    const id = await reserveAiAnswerRow(db, dayStartMs, cap);
    if (id === null) return null;
    let released = false;
    return {
      release() {
        if (released) return;
        released = true;
        const work = releaseAiAnswerRow(db, id).catch((err) =>
          console.warn('[assistant] budget release failed:', err instanceof Error ? err.message : err)
        );
        keepAlive?.(work);
      },
    };
  };
}
