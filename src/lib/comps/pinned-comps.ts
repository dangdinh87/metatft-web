/**
 * Pinned comps that outlive the daily rebuild. A comp's id is not forever: in the week to 28/12/2026, 7 of the 37
 * comps listed on VN2 lost theirs, and a pin on one of them simply vanished. So a pin also keeps the lineup it was
 * made on: when the id is gone, the listed comp closest to that lineup takes its place. It also keeps the tier and
 * average place of the last visit, so the row can say what moved since.
 *
 * Pure (the hook that reads and writes localStorage is components/comps/use-pinned-comps.ts).
 */
import { champById } from '../../data/gameData';
import type { MetaComp, TierRank } from '../../types/tft';
import { nearestComps, type ComparableComp } from './nearest-comps';

/** Readings closer than this belong to one visit */
export const VISIT_GAP_MS = 6 * 3_600_000;
/** An average place moves by a few hundredths every day: smaller than this is noise */
const AVG_STEP = 0.1;
/** A stand-in shares this much of the pinned lineup, or there is none */
const MIN_SHARED = 5;
const MIN_SHARED_PART = 0.6;

export interface PinReading {
  tier: TierRank;
  avg: number;
  /** ms */
  at: number;
}

export interface PinRecord {
  units: string[];
  name: string;
  nameEn: string;
  /** Server and rank the readings are of: two servers' numbers are never compared */
  scope: string;
  last: PinReading;
  /** The visit before this one */
  prev?: PinReading;
}

export type PinRecords = Record<string, PinRecord>;
type ListedComp = ComparableComp & Pick<MetaComp, 'name' | 'nameEn' | 'tier' | 'avgPlace' | 'mergedIds'>;

/** Pinned id → the listed comp that shows it now; pins with none are left out (and stay stored) */
export function resolvePins<T extends ListedComp>(
  pins: readonly string[],
  records: PinRecords,
  comps: readonly T[],
  bundledUnits: (id: string) => readonly string[] | undefined
): Map<string, T> {
  const out = new Map<string, T>();
  for (const id of pins) {
    const listed = comps.find((c) => c.id === id) ?? comps.find((c) => c.mergedIds?.includes(id));
    if (listed) {
      out.set(id, listed);
      continue;
    }
    // Summons are never counted as shared (nearestComps), so they do not count as missing either
    const units = [...new Set(records[id]?.units ?? bundledUnits(id) ?? [])].filter((u) => !champById.get(u)?.isSummon);
    const [nearest] = nearestComps(units, comps, 1);
    if (nearest && nearest.have >= MIN_SHARED && nearest.have / units.length >= MIN_SHARED_PART) out.set(id, nearest.comp);
  }
  return out;
}

/** The pin's record after seeing `comp` now: a reading older than a visit becomes "the visit before" */
export function seePin(record: PinRecord | undefined, comp: ListedComp, scope: string, now: number): PinRecord {
  const reading: PinReading = { tier: comp.tier, avg: Math.round(comp.avgPlace * 100) / 100, at: now };
  const face = { units: [...new Set(comp.units.map((u) => u.champId))], name: comp.name, nameEn: comp.nameEn || comp.name };
  if (!record) return { ...face, scope, last: reading };
  if (record.scope !== scope) return record;
  return now - record.last.at < VISIT_GAP_MS ? record : { ...face, scope, last: reading, prev: record.last };
}

export interface PinChange {
  since: number;
  tier?: { from: TierRank; to: TierRank };
  avg?: { from: number; to: number };
}

/** What moved since the visit before, or null when nothing worth a line did */
export function pinChange(record: PinRecord | undefined, comp: Pick<MetaComp, 'tier' | 'avgPlace'>, scope: string): PinChange | null {
  const prev = record?.prev;
  if (!prev || record.scope !== scope) return null;
  const to = Math.round(comp.avgPlace * 100) / 100;
  const tier = prev.tier !== comp.tier ? { from: prev.tier, to: comp.tier } : undefined;
  const avg = Math.abs(to - prev.avg) >= AVG_STEP - 1e-9 ? { from: prev.avg, to } : undefined;
  return tier || avg ? { since: prev.at, ...(tier ? { tier } : {}), ...(avg ? { avg } : {}) } : null;
}
