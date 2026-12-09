import type { MetaComp } from '../types/tft';

/**
 * The comp an id names, or — for a variant folded into another comp at read time
 * (src/lib/consensus/archetype-merge.ts) — the comp it now belongs to. Kept dependency-free so the
 * comp page can use it without pulling the tier-list fetchers into the client bundle.
 */
export function findCompOrMergeHome<T extends Pick<MetaComp, 'id' | 'mergedIds'>>(comps: readonly T[], id: string): T | undefined {
  return comps.find((c) => c.id === id) ?? comps.find((c) => c.mergedIds?.includes(id));
}
