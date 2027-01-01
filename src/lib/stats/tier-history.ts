/**
 * Comp tier moves ("lên / xuống bậc so với hôm qua").
 *
 * Once a day (06:00 VN, with the S+ job) each server's default tier list is snapshotted into one
 * api_snapshots row per server (comp id → tier, last HISTORY_DAYS days). The arrows on the list are the
 * newest change-log entry (newest snapshot vs the one before), see tierMovesFromHistory. Cost: 7 rows
 * written a day; reads are cached.
 *
 * The same history feeds the tier list's change log ("Nhật ký tier list"): what moved between two
 * consecutive snapshots, with the average placement and names saved alongside (older rows have only tiers).
 */
import type { DbAdapter } from '../db/adapter';
import { readApiSnapshot, readApiSnapshotStrict, writeApiSnapshot } from '../db/api-snapshots';
import type { MetaComp, TierRank } from '../../types/tft';

const HISTORY_DAYS = 30;
const READ_CACHE_MS = 10 * 60_000;

export interface TierHistory {
  /** Vietnam calendar day (YYYY-MM-DD) → comp id → tier */
  days: Record<string, Record<string, TierRank>>;
  /** Same days → comp id → average placement that day (snapshots from the change-log release on) */
  avg?: Record<string, Record<string, number>>;
  /** Comp id → its names, kept so a comp that left the list still has a name in the log */
  names?: Record<string, { vi: string; en: string }>;
}

export const tierHistoryKey = (region: string) => `tier-history:${region}`;
const cache = new Map<string, { at: number; history: TierHistory }>();

/** Vietnam calendar day of a timestamp */
export function vnDay(ms: number): string {
  return new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
}

export async function captureTierSnapshot(db: DbAdapter, region: string, comps: MetaComp[], nowMs = Date.now()): Promise<void> {
  const prev = (await readApiSnapshot<TierHistory>(db, tierHistoryKey(region)))?.body ?? { days: {} };
  const today = vnDay(nowMs);
  // Only comps the tier list shows (thin samples stay hidden there, so they don't log moves either)
  comps = comps.filter((c) => (!c.lowSample || c.curated) && !c.offbeat);
  const days = { ...prev.days, [today]: Object.fromEntries(comps.map((c) => [c.id, c.tier])) };
  const avg = { ...(prev.avg ?? {}), [today]: Object.fromEntries(comps.map((c) => [c.id, Math.round(c.avgPlace * 100) / 100])) };
  const kept = Object.keys(days).sort().slice(-HISTORY_DAYS);
  const names = { ...(prev.names ?? {}) };
  for (const c of comps) names[c.id] = { vi: c.name, en: c.nameEn || c.name };
  // Names of comps no longer in any kept day are dropped
  const live = new Set(kept.flatMap((d) => Object.keys(days[d])));
  const history: TierHistory = {
    days: Object.fromEntries(kept.map((d) => [d, days[d]])),
    avg: Object.fromEntries(kept.filter((d) => avg[d]).map((d) => [d, avg[d]])),
    names: Object.fromEntries(Object.entries(names).filter(([id]) => live.has(id))),
  };
  await writeApiSnapshot(db, tierHistoryKey(region), history);
  cache.set(region, { at: nowMs, history });
}

/**
 * First Vietnam day whose snapshot was taken with today's way of counting. On 14/12/2026 the tier list changed
 * method several times (rows with the same units merged, letters from our own numbers only, S+ only on an
 * S-level number, Fast 8/9 from all boards): set against the 06:00 snapshot, half the list read ↓ (Jhin, Ashe,
 * Senna, Vayne…) for a change of method, not of the meta (owner: "check lại hết luôn"). Arrows and the change
 * log only compare snapshots from this day on; bump it after the next change of method (20/12/2026: variants of
 * one comp merged whatever their placement gap, S / A from 1% of boards — archetype-merge.ts).
 */
export const TIER_METHOD_EPOCH_DAY = '2026-12-20';

/** The history without the days taken before TIER_METHOD_EPOCH_DAY */
export function sinceMethodEpoch(history: TierHistory | null): TierHistory | null {
  if (!history) return null;
  const keep = (d: string) => d >= TIER_METHOD_EPOCH_DAY;
  const pick = <T,>(o: Record<string, T> | undefined) => (o ? Object.fromEntries(Object.entries(o).filter(([d]) => keep(d))) : undefined);
  return { ...history, days: pick(history.days) ?? {}, avg: pick(history.avg) };
}

async function readTierHistory(db: DbAdapter, region: string, nowMs: number): Promise<TierHistory | null> {
  const hit = cache.get(region);
  if (hit && nowMs - hit.at < READ_CACHE_MS) return sinceMethodEpoch(hit.history);
  const history = (await readApiSnapshot<TierHistory>(db, tierHistoryKey(region)))?.body ?? null;
  if (history) cache.set(region, { at: nowMs, history });
  return sinceMethodEpoch(history);
}

const TIER_ORDER: Record<string, number> = { 'S+': 0, S: 1, A: 2, B: 3, C: 4, D: 5 };
/**
 * The arrows read S+ as S: S+ is the daily pick laid on an S comp, not a step above it. Gaining or losing the
 * pick is no rise or fall: Ngoại Đạo Qiyana, first on the list, showed ↓ for S+ (06:00) → S (owner 14/12/2026:
 * "đang top 1 mà show giảm là sao"). B → S+ still shows ↑ (B → S).
 */
const ARROW_ORDER: Record<string, number> = { ...TIER_ORDER, 'S+': TIER_ORDER.S };

/**
 * Mark comps that rose or fell (tierMove = 'up' | 'down'):
 * - the live tier differs from the newest daily snapshot → arrow from that snapshot to the live tier
 *   (owner 12/12/2026 18:10: Prodigy Malzahar B in the 06:00 snapshot, S+ live, no arrow: "tăng hạng mà ko
 *   có mũi tên"; the change-log panel the old rule matched left the home page the same day);
 * - otherwise the newest change-log entry: the newest snapshot against the one before it.
 *
 * Before 11/12/2026 the arrow compared the live tier with the newest snapshot of an earlier Vietnam day:
 * between midnight and the 06:00 snapshot that baseline was the very snapshot holding the logged moves,
 * so every arrow of the log vanished and only intraday drift showed (Zeri ↓ while the log said A → S).
 */
export function tierMovesFromHistory(history: TierHistory | null, comps: MetaComp[]): MetaComp[] {
  if (!history) return comps;
  const days = Object.keys(history.days).sort();
  if (days.length === 0) return comps;
  const latest = history.days[days[days.length - 1]];
  // One snapshot (the first day after TIER_METHOD_EPOCH_DAY): only moves since it
  const before = days.length >= 2 ? history.days[days[days.length - 2]] : {};
  return comps.map((c) => {
    const snap = latest[c.id];
    // Moved since this morning's snapshot: that is the newer news
    const [was, now] = snap && snap !== c.tier ? [snap, c.tier] : [before[c.id], snap];
    if (!was || !now || was === now) return c;
    const delta = (ARROW_ORDER[was] ?? 3) - (ARROW_ORDER[now] ?? 3);
    return delta === 0 ? c : { ...c, tierMove: delta > 0 ? ('up' as const) : ('down' as const) };
  });
}

/** applyTierMoves straight from D1, for a list about to be stored (served-comps.ts): a failed read throws instead of leaving the arrows out. */
export async function applyFreshTierMoves(db: DbAdapter, region: string, comps: MetaComp[]): Promise<MetaComp[]> {
  const history = (await readApiSnapshotStrict<TierHistory>(db, tierHistoryKey(region)))?.body ?? null;
  return tierMovesFromHistory(sinceMethodEpoch(history), comps);
}

export async function applyTierMoves(db: DbAdapter, region: string, comps: MetaComp[], nowMs = Date.now()): Promise<MetaComp[]> {
  const history = await readTierHistory(db, region, nowMs).catch(() => null);
  return tierMovesFromHistory(history, comps);
}

/* ---------------- Change log ---------------- */

export type TierChangeKind = 'up' | 'down' | 'new' | 'gone';

export interface TierChange {
  id: string;
  name: string;
  nameEn: string;
  kind: TierChangeKind;
  from: TierRank | null;
  to: TierRank | null;
  avgFrom: number | null;
  avgTo: number | null;
}

export interface TierChangeDay {
  /** Vietnam day (YYYY-MM-DD) of the snapshot that shows the change */
  day: string;
  changes: TierChange[];
}

const KIND_ORDER: Record<TierChangeKind, number> = { up: 0, new: 1, down: 2, gone: 3 };

/**
 * One entry per snapshot day that differs from the day before it, newest first: tier moves, comps that
 * joined the list and comps that left it. A day with no change is left out. `currentNames` names comps
 * the stored history has no names for (rows saved before names were kept).
 */
export function buildTierChangeLog(history: TierHistory | null, currentNames: ReadonlyMap<string, { vi: string; en: string }> = new Map()): TierChangeDay[] {
  if (!history) return [];
  const days = Object.keys(history.days).sort();
  const out: TierChangeDay[] = [];
  const nameOf = (id: string) => history.names?.[id] ?? currentNames.get(id) ?? null;
  for (let i = 1; i < days.length; i++) {
    const before = history.days[days[i - 1]];
    const after = history.days[days[i]];
    const avgBefore = history.avg?.[days[i - 1]] ?? {};
    const avgAfter = history.avg?.[days[i]] ?? {};
    const changes: TierChange[] = [];
    const push = (id: string, kind: TierChangeKind) => {
      // Unnamed (rows saved before names were kept): the page fills the name from its own comp list
      const n = nameOf(id);
      changes.push({
        id,
        name: n?.vi ?? '',
        nameEn: n?.en ?? '',
        kind,
        from: before[id] ?? null,
        to: after[id] ?? null,
        avgFrom: before[id] ? avgBefore[id] ?? null : null,
        avgTo: after[id] ? avgAfter[id] ?? null : null,
      });
    };
    for (const id of Object.keys(after)) {
      const was = before[id];
      if (!was) push(id, 'new');
      // S+ ↔ S is the daily pick coming or going, not a move (ARROW_ORDER)
      else if ((ARROW_ORDER[was] ?? 3) !== (ARROW_ORDER[after[id]] ?? 3))
        push(id, (ARROW_ORDER[was] ?? 3) > (ARROW_ORDER[after[id]] ?? 3) ? 'up' : 'down');
    }
    for (const id of Object.keys(before)) if (!after[id]) push(id, 'gone');
    if (changes.length) {
      changes.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (TIER_ORDER[a.to ?? 'D'] ?? 5) - (TIER_ORDER[b.to ?? 'D'] ?? 5));
      out.push({ day: days[i], changes });
    }
  }
  return out.reverse();
}

export async function readTierChangeLog(
  db: DbAdapter,
  region: string,
  currentNames: ReadonlyMap<string, { vi: string; en: string }> = new Map(),
  nowMs = Date.now()
): Promise<TierChangeDay[]> {
  const history = await readTierHistory(db, region, nowMs).catch(() => null);
  return buildTierChangeLog(history, currentNames);
}
