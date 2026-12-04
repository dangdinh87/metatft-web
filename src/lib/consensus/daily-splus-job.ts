/**
 * Daily S+ job: fetch the public tier lists, score them against our pooled (GLOBAL) comps, store the
 * result in D1 (api_snapshots key SPLUS_SNAPSHOT_KEY). Reads are cached per isolate for a few minutes.
 */
import type { DbAdapter } from '../db/adapter';
import { readApiSnapshot, writeApiSnapshot } from '../db/api-snapshots';
import type { MetaComp } from '../../types/tft';
import { fetchAllExternalTiers } from './external-tier-sources';
import { scoreSplus, type SplusDailyResult } from './consensus-splus-scoring';
import { escapeTelegramHtml } from '../assistant/telegram-notify';

export const SPLUS_SNAPSHOT_KEY = 'splus:daily';
/** A pick older than this is dropped (the job stopped running): S+ must never go stale silently */
const MAX_PICK_AGE_MS = 3 * 86_400_000;
const READ_CACHE_MS = 5 * 60_000;

let cache: { at: number; picks: string[] } | null = null;

export async function runDailySplus(db: DbAdapter, globalComps: MetaComp[]): Promise<SplusDailyResult> {
  const prev = await readApiSnapshot<SplusDailyResult>(db, SPLUS_SNAPSHOT_KEY);
  const sources = await fetchAllExternalTiers();
  const reachable = sources.filter((s) => s.comps.length > 0).length;
  const result = scoreSplus(globalComps, sources, prev?.body.picks ?? []);
  // Fewer than 3 sources answering: keep yesterday's picks rather than judge on a thin vote
  if (reachable < 3 && prev) {
    return { ...result, picks: prev.body.picks };
  }
  await writeApiSnapshot(db, SPLUS_SNAPSHOT_KEY, result);
  cache = { at: Date.now(), picks: result.picks };
  return result;
}

export async function readSplusResult(db: DbAdapter): Promise<SplusDailyResult | null> {
  const snap = await readApiSnapshot<SplusDailyResult>(db, SPLUS_SNAPSHOT_KEY);
  return snap?.body ?? null;
}

/** Today's S+ comp ids ([] when the job never ran or its last result is too old). Never throws. */
export async function readSplusPicks(db: DbAdapter): Promise<string[]> {
  const now = Date.now();
  if (cache && now - cache.at < READ_CACHE_MS) return cache.picks;
  const snap = await readApiSnapshot<SplusDailyResult>(db, SPLUS_SNAPSHOT_KEY);
  const picks = snap && now - snap.body.computedAt < MAX_PICK_AGE_MS ? snap.body.picks : [];
  cache = { at: now, picks };
  return picks;
}

/** One-line-per-pick Telegram summary (HTML) */
export function formatSplusTelegram(result: SplusDailyResult, siteUrl: string): string {
  const srcLine = result.sources.map((s) => (s.error ? `${s.source} ✗` : `${s.source} ${s.comps}`)).join(' · ');
  const picked = result.candidates.filter((c) => c.splus);
  const near = result.candidates.filter((c) => !c.splus).slice(0, 3);
  const line = (c: SplusDailyResult['candidates'][number]) =>
    `${escapeTelegramHtml(c.name)} — mình ${c.ours.toFixed(2)} · đồng thuận ${c.consensus.toFixed(2)} · tổng ${c.combined.toFixed(2)}` +
    (c.reason ? ` (${c.reason})` : '');
  return [
    `<b>metatft.cc: S+ ngày ${result.day}</b>`,
    picked.length ? picked.map((c) => `💎 ${line(c)}`).join('\n') : 'Hôm nay không đội nào đạt S+.',
    near.length ? `\nSát nút:\n${near.map((c) => `• ${line(c)}`).join('\n')}` : '',
    `\nNguồn: ${srcLine}`,
    siteUrl,
  ]
    .filter(Boolean)
    .join('\n');
}
