/**
 * Daily S+ job: fetch the public tier lists, score them against our pooled (GLOBAL) comps, store the
 * result in D1 (api_snapshots key SPLUS_SNAPSHOT_KEY). Reads are cached per isolate for a few minutes.
 */
import type { DbAdapter } from '../db/adapter';
import { readApiSnapshot, readApiSnapshotStrict, writeApiSnapshot } from '../db/api-snapshots';
import type { MetaComp } from '../../types/tft';
import { fetchAllExternalTiers } from './external-tier-sources';
import { scoreSplus, type SplusDailyResult } from './consensus-splus-scoring';
import { escapeTelegramHtml } from '../assistant/telegram-notify';

export const SPLUS_SNAPSHOT_KEY = 'splus:daily';
/** A pick older than this is dropped (the job stopped running): S+ must never go stale silently */
export const SPLUS_MAX_AGE_MS = 3 * 86_400_000;
const READ_CACHE_MS = 5 * 60_000;

export interface SplusOverlay {
  picks: string[];
  consensus: NonNullable<SplusDailyResult['consensus']>;
  highVotes: NonNullable<SplusDailyResult['highVotes']>;
  archetypes: NonNullable<SplusDailyResult['archetypes']>;
}
const EMPTY_OVERLAY: SplusOverlay = { picks: [], consensus: {}, highVotes: {}, archetypes: [] };

function overlayOf(r: SplusDailyResult): SplusOverlay {
  return { picks: r.picks, consensus: r.consensus ?? {}, highVotes: r.highVotes ?? {}, archetypes: r.archetypes ?? [] };
}

let cache: { at: number; overlay: SplusOverlay } | null = null;

export async function runDailySplus(db: DbAdapter, globalComps: MetaComp[]): Promise<SplusDailyResult> {
  const prev = await readApiSnapshot<SplusDailyResult>(db, SPLUS_SNAPSHOT_KEY);
  const sources = await fetchAllExternalTiers();
  const reachable = sources.filter((s) => s.comps.length > 0).length;
  const scored = scoreSplus(globalComps, sources, prev?.body.picks ?? []);
  // TFT Academy down today: keep grouping variants by its last known comp list rather than un-merge them
  const result =
    scored.archetypes && scored.archetypes.length > 0 ? scored : { ...scored, archetypes: prev?.body.archetypes ?? [] };
  // Fewer than 3 sources answering: keep yesterday's picks rather than judge on a thin vote
  if (reachable < 3 && prev) {
    return { ...result, picks: prev.body.picks };
  }
  await writeApiSnapshot(db, SPLUS_SNAPSHOT_KEY, result);
  cache = { at: Date.now(), overlay: overlayOf(result) };
  return result;
}

export async function readSplusResult(db: DbAdapter): Promise<SplusDailyResult | null> {
  const snap = await readApiSnapshot<SplusDailyResult>(db, SPLUS_SNAPSHOT_KEY);
  return snap?.body ?? null;
}

/**
 * Today's S+ picks and site consensus (empty when the job never ran or its result is too old).
 * A failed D1 read is NOT "no overlay": that turned the tier list into the raw tiers (S=5 instead of
 * S=1 on 08/12/2026) and the edge cached it. On a failed read the last good overlay is kept, even if
 * past READ_CACHE_MS; with none in this isolate the error propagates so the page is not cached.
 * `fresh`: straight from D1, and a failed read always throws (the list is about to be stored: served-comps.ts).
 */
export async function readSplusOverlay(db: DbAdapter, { fresh = false }: { fresh?: boolean } = {}): Promise<SplusOverlay> {
  const now = Date.now();
  if (!fresh && cache && now - cache.at < READ_CACHE_MS) return cache.overlay;
  let snap: Awaited<ReturnType<typeof readApiSnapshotStrict<SplusDailyResult>>> = null;
  try {
    snap = await readApiSnapshotStrict<SplusDailyResult>(db, SPLUS_SNAPSHOT_KEY);
  } catch (err) {
    if (cache && !fresh) return cache.overlay;
    throw err;
  }
  const overlay =
    snap && now - snap.updatedAt < SPLUS_MAX_AGE_MS
      ? overlayOf(snap.body)
      : EMPTY_OVERLAY;
  cache = { at: now, overlay };
  return overlay;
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
