/**
 * Telegram alerts from the cron (audit P0-1, P1-5).
 *
 * Alerts used to go out on one tick in 36 (every 6 hours) with only that tick's problems: the dead dev
 * key of 09/12 stopped the crawl at 12:51 UTC and the first word came at 18:00. Now each problem has a key
 * and goes out on the first tick that sees it, then again only after its repeat window (an expired Riot key
 * every hour, the rest every 6 hours) while it lasts.
 *
 * The "already sent" mark lives in D1 (a Worker isolate's memory does not outlive the tick): one
 * api_snapshots row per problem key, claimed by a conditional upsert, so two overlapping ticks can't both
 * send it. A D1 error here is not swallowed into "never sent" (that would page every 10 minutes during an
 * outage): unclaimable problems go out on the first tick of each hour only, flagged as such.
 */
import type { DbAdapter } from '../src/lib/db/adapter';
import { escapeTelegramHtml, isTelegramConfigured, sendTelegramMessage, type TelegramConfig } from '../src/lib/assistant/telegram-notify';

export interface CronProblem {
  /** Stable identity of the problem (dedupe); the text may change from tick to tick */
  key: string;
  /** What the alert says (plain text, escaped when sent) */
  text: string;
  /** While the problem lasts, it is sent again after this long */
  repeatMs: number;
}

export const DEFAULT_REPEAT_MS = 6 * 3_600_000;
/** An expired / rejected Riot key stops the crawl, lookups and ladders: remind every hour (P0-1) */
export const RIOT_KEY_REPEAT_MS = 3_600_000;
/** Sent marks older than this are deleted (longer than any repeat window) */
const MARK_KEEP_MS = 24 * 3_600_000;
/** api_snapshots keys of the sent marks: `cron-alert:<hash of the problem key>` */
const MARK_PREFIX = 'cron-alert:';
/** Upper bound for a range scan over the marks (';' sorts right after ':') */
const MARK_PREFIX_END = 'cron-alert;';
const MAX_LINE = 300;

/**
 * Dedupe key of a free-text problem: digits and whitespace normalized, so "VN2|ALL tier list 4h old" and
 * the same line an hour later ("5h old") are one problem, while different servers / steps stay apart.
 */
export function problemKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/\d+(?:[.,]\d+)*/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

export function cronProblem(text: string, opts: { key?: string; repeatMs?: number } = {}): CronProblem {
  return { key: opts.key ?? problemKey(text), text, repeatMs: opts.repeatMs ?? DEFAULT_REPEAT_MS };
}

/**
 * A rebuild-scheduler line ('VN2|ALL tier list 5h old — err', 'GLOBAL|MASTER rebuild stuck: failing 26h,
 * 4 tries in a row, next try in ~22h — err', 'rebuild schedule: err'): keyed on its head (before ': ' and
 * ' — '), so a changing error text or retry estimate is still one problem per key.
 */
export function rebuildProblem(text: string): CronProblem {
  const head = text.split(' — ')[0].split(': ')[0];
  return cronProblem(text, { key: problemKey(head) });
}

/** One problem for every server that stopped on a rejected key (401/403), with what to do about it. */
export function riotKeyRejectedProblem(regions: readonly string[], status: string): CronProblem {
  return cronProblem(
    `Key Riot bị từ chối (HTTP ${status}) ở ${regions.join(', ')}: crawl, tra cứu kỳ thủ và BXH đang dừng. ` +
      'developer.riotgames.com → Regenerate → Copy, rồi gõ riotkey',
    { key: 'riot-key-rejected', repeatMs: RIOT_KEY_REPEAT_MS }
  );
}

async function markKey(problem: CronProblem): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(problem.key));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${MARK_PREFIX}${hex.slice(0, 32)}`;
}

/**
 * Claims the right to send `problem` now: true when it was never sent or its repeat window has passed.
 * One statement, so two ticks racing on the same problem can't both win. Throws on a D1 error.
 */
async function claimProblem(db: DbAdapter, mark: string, problem: CronProblem, nowMs: number): Promise<boolean> {
  const res = await db.execute(
    `INSERT INTO api_snapshots (key, body_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET body_json = excluded.body_json, updated_at = excluded.updated_at
     WHERE api_snapshots.updated_at <= ?`,
    [mark, JSON.stringify({ key: problem.key.slice(0, 160), text: problem.text.slice(0, MAX_LINE) }), nowMs, nowMs - problem.repeatMs]
  );
  return res.changes > 0;
}

export interface AlertOutcome {
  /** Problem keys that went out in this message */
  sent: string[];
  /** Claimed but the message failed: the claims were given back so the next tick retries */
  released: string[];
}

/**
 * Sends the problems that are due (first seen, or past their repeat window) in one Telegram message.
 * `hourlySlot`: this is the first tick of an hour, when problems whose mark could not be read/written in D1
 * still go out. Never throws.
 */
export async function alertCronProblems(opts: {
  db: DbAdapter;
  telegram: TelegramConfig;
  problems: readonly CronProblem[];
  nowMs: number;
  hourlySlot: boolean;
  send?: (cfg: TelegramConfig, html: string) => Promise<boolean>;
}): Promise<AlertOutcome> {
  const { db, telegram, nowMs, hourlySlot } = opts;
  const send = opts.send ?? sendTelegramMessage;
  const outcome: AlertOutcome = { sent: [], released: [] };
  if (opts.problems.length === 0 || !isTelegramConfigured(telegram)) return outcome;
  // One entry per key (two servers can report the same line)
  const problems = [...new Map(opts.problems.map((p) => [p.key, p])).values()];

  const claimed: Array<{ problem: CronProblem; mark: string }> = [];
  const unclaimable: CronProblem[] = [];
  for (const problem of problems) {
    const mark = await markKey(problem);
    try {
      if (await claimProblem(db, mark, problem, nowMs)) claimed.push({ problem, mark });
    } catch (err) {
      console.error('[cron-alert] dedupe mark not written', err instanceof Error ? err.message : err);
      unclaimable.push(problem);
    }
  }
  const due = [...claimed.map((c) => c.problem), ...(hourlySlot ? unclaimable : [])];
  if (due.length === 0) return outcome;

  const ongoing = problems.length - due.length;
  const lines = due.map((p) => `• ${escapeTelegramHtml(p.text.slice(0, MAX_LINE))}`);
  if (ongoing > 0) lines.push(`(+${ongoing} lỗi đã báo trước đó, vẫn còn)`);
  if (unclaimable.length > 0 && hourlySlot) lines.push('(D1 không ghi được dấu chống lặp: lỗi này nhắc mỗi giờ)');
  const delivered = await send(telegram, `<b>metatft.cc cron</b>\n${lines.join('\n')}`).catch(() => false);
  if (delivered) {
    outcome.sent = due.map((p) => p.key);
  } else {
    // Not delivered (Telegram down, bad token): give the claims back so the next tick tries again
    for (const { problem, mark } of claimed) {
      await db
        .execute('DELETE FROM api_snapshots WHERE key = ? AND updated_at = ?', [mark, nowMs])
        .then(() => outcome.released.push(problem.key))
        .catch((err: unknown) => console.error('[cron-alert] claim not released', err instanceof Error ? err.message : err));
    }
  }
  if (hourlySlot) {
    await db
      .execute('DELETE FROM api_snapshots WHERE key >= ? AND key < ? AND updated_at < ?', [MARK_PREFIX, MARK_PREFIX_END, nowMs - MARK_KEEP_MS])
      .catch((err: unknown) => console.error('[cron-alert] old marks not pruned', err instanceof Error ? err.message : err));
  }
  return outcome;
}
