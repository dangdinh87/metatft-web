/**
 * What a server's tier list calls each comp today, as one small row (cluster id → listed id and name), so the
 * ladder names its games with one D1 read instead of loading the whole list (43 rows, ~580 KB on VN2).
 *
 * Built from the served list, so the ladder and the tier list speak of the same comps. Refreshed by the first reader
 * after MAX_AGE_MS: names only move when the comp's real carry does.
 */
import type { MetaComp, StatsRegion } from '../../types/tft';
import type { DbAdapter } from '../db/adapter';
import { readApiSnapshot, writeApiSnapshot } from '../db/api-snapshots';

/** Cluster id → the tier list's row holding it: that row's id and its Vietnamese name */
export type CompNames = Readonly<Record<string, { id: string; name: string }>>;

const MAX_AGE_MS = 3 * 60 * 60 * 1000;
export const compNamesKey = (region: StatsRegion) => `comp-names:${region}`;

export function compNamesOf(comps: ReadonlyArray<Pick<MetaComp, 'id' | 'name' | 'clusterIds'>>): CompNames {
  const out: Record<string, { id: string; name: string }> = {};
  for (const c of comps) for (const id of new Set([c.id, ...(c.clusterIds ?? [])])) out[id] ??= { id: c.id, name: c.name };
  return out;
}

/** Never throws: without names a board is named after its cluster's own words */
export async function loadCompNames(
  db: DbAdapter,
  region: StatsRegion,
  loadList: () => Promise<{ comps: MetaComp[] }>,
  nowMs = Date.now()
): Promise<CompNames> {
  const stored = await readApiSnapshot<CompNames>(db, compNamesKey(region));
  if (stored && nowMs - stored.updatedAt < MAX_AGE_MS) return stored.body;
  try {
    const names = compNamesOf((await loadList()).comps);
    if (Object.keys(names).length > 0) {
      await writeApiSnapshot(db, compNamesKey(region), names);
      return names;
    }
  } catch (err) {
    console.error('[comp-names]', region, err instanceof Error ? err.message : err);
  }
  return stored?.body ?? {};
}
