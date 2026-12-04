/**
 * Comp tier moves ("lên / xuống bậc so với hôm qua").
 *
 * Once a day (06:00 VN, with the S+ job) each server's default tier list is snapshotted into one
 * api_snapshots row per server (comp id → tier, last HISTORY_DAYS days). Reads compare the live tier with
 * the newest snapshot from an earlier Vietnam day (only the direction is shown). Cost: 7 rows written a
 * day; reads are cached.
 */
import type { DbAdapter } from '../db/adapter';
import { readApiSnapshot, writeApiSnapshot } from '../db/api-snapshots';
import type { MetaComp, TierRank } from '../../types/tft';

const HISTORY_DAYS = 8;
const READ_CACHE_MS = 10 * 60_000;

interface TierHistory {
  /** Vietnam calendar day (YYYY-MM-DD) → comp id → tier */
  days: Record<string, Record<string, TierRank>>;
}

const historyKey = (region: string) => `tier-history:${region}`;
const cache = new Map<string, { at: number; history: TierHistory }>();

/** Vietnam calendar day of a timestamp */
export function vnDay(ms: number): string {
  return new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
}

export async function captureTierSnapshot(db: DbAdapter, region: string, comps: MetaComp[], nowMs = Date.now()): Promise<void> {
  const prev = (await readApiSnapshot<TierHistory>(db, historyKey(region)))?.body ?? { days: {} };
  const today = vnDay(nowMs);
  const days = { ...prev.days, [today]: Object.fromEntries(comps.map((c) => [c.id, c.tier])) };
  const kept = Object.keys(days).sort().slice(-HISTORY_DAYS);
  const history: TierHistory = { days: Object.fromEntries(kept.map((d) => [d, days[d]])) };
  await writeApiSnapshot(db, historyKey(region), history);
  cache.set(region, { at: nowMs, history });
}

async function readTierHistory(db: DbAdapter, region: string, nowMs: number): Promise<TierHistory | null> {
  const hit = cache.get(region);
  if (hit && nowMs - hit.at < READ_CACHE_MS) return hit.history;
  const history = (await readApiSnapshot<TierHistory>(db, historyKey(region)))?.body ?? null;
  if (history) cache.set(region, { at: nowMs, history });
  return history;
}

const TIER_ORDER: Record<string, number> = { 'S+': 0, S: 1, A: 2, B: 3, C: 4, D: 5 };

/**
 * Mark comps whose tier rose or fell since the newest snapshot of an earlier Vietnam day
 * (tierMove = 'up' | 'down'). New comps and unchanged ones get nothing; no snapshot yet → unchanged.
 */
export async function applyTierMoves(db: DbAdapter, region: string, comps: MetaComp[], nowMs = Date.now()): Promise<MetaComp[]> {
  const history = await readTierHistory(db, region, nowMs).catch(() => null);
  if (!history) return comps;
  const today = vnDay(nowMs);
  const prevDay = Object.keys(history.days).filter((d) => d < today).sort().pop();
  if (!prevDay) return comps;
  const prev = history.days[prevDay];
  return comps.map((c) => {
    const before = prev[c.id];
    if (!before || before === c.tier) return c;
    const delta = (TIER_ORDER[before] ?? 3) - (TIER_ORDER[c.tier] ?? 3);
    return delta === 0 ? c : { ...c, tierMove: delta > 0 ? ('up' as const) : ('down' as const) };
  });
}
