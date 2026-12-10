/**
 * Browser side of GET /api/tft/insights. Every call resolves to the data or null (request failed or
 * timed out, numbers missing or too thin): callers render nothing, or their static fallback, on null.
 * Answers are kept for a few minutes so remounts and rank/region flips back and forth are instant.
 */
import { ACTIVE_SET_NUMBER, LIVE_SET_NUMBER } from '../../data/set-registry';
import { fetchWithTimeout } from '../../utils/apiClient';
import type { StatsRegion } from '../../types/tft';
import type {
  AugmentStageInsight,
  PatchImpact,
  ItemHolderInsight,
  RoleItemInsight,
  UnitItemInsight,
  UnitPatchTrend,
} from './insights-types';

const TTL_MS = 3 * 60_000;
const cache = new Map<string, { at: number; value: Promise<unknown> }>();

function request<T>(params: Record<string, string>, region?: StatsRegion, tier?: string): Promise<T | null> {
  // The server only holds the live set's matches; another set (PBE) never mixes in live numbers
  if (ACTIVE_SET_NUMBER !== LIVE_SET_NUMBER) return Promise.resolve(null);

  const qs = new URLSearchParams(params);
  qs.set('region', region || 'GLOBAL');
  const rank = (tier || 'AUTO').toUpperCase();
  if (rank !== 'AUTO') qs.set('tier', rank);
  qs.sort();
  const key = qs.toString();

  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value as Promise<T | null>;

  // With a deadline: a hung request sat in the cache below, and every remount within the TTL waited on it
  const value = fetchWithTimeout(`/api/tft/insights?${key}`)
    .then(async (res) => {
      if (!res.ok) return null;
      const body = (await res.json()) as { data?: T | null };
      return body.data ?? null;
    })
    .catch(() => null)
    .then((data) => {
      // Failures are not kept: the next mount retries
      if (data === null) cache.delete(key);
      return data;
    });
  cache.set(key, { at: Date.now(), value });
  return value;
}

export const fetchUnitItems = (unit: string, region?: StatsRegion, tier?: string) =>
  request<UnitItemInsight>({ kind: 'unit-items', unit }, region, tier);

/** Flex items pooled over the given champions (one role). Sorted ids keep the cache key stable. */
export const fetchRoleItems = (units: readonly string[], region?: StatsRegion, tier?: string) =>
  request<RoleItemInsight>({ kind: 'role-items', units: [...units].sort().join(',') }, region, tier);

/** Champions that place best holding `item` (their own stats with vs without it). */
export const fetchItemHolders = (item: string, region?: StatsRegion, tier?: string) =>
  request<ItemHolderInsight>({ kind: 'item-holders', item }, region, tier);

export const fetchUnitPatchTrend = (unit: string, region?: StatsRegion, tier?: string) =>
  request<UnitPatchTrend>({ kind: 'patch-trend', unit }, region, tier);

/** One augment's stage stats (null when none), via the list the server answers. */
export async function fetchAugmentStages(
  augment: string,
  region?: StatsRegion,
  tier?: string
): Promise<AugmentStageInsight | null> {
  const list = await request<AugmentStageInsight[]>({ kind: 'augment-stages', augment }, region, tier);
  return list?.[0] ?? null;
}

/** Stage stats of every augment that has any (for pickers that rank many augments at once). */
export const fetchAllAugmentStages = (region?: StatsRegion, tier?: string) =>
  request<AugmentStageInsight[]>({ kind: 'augment-stages' }, region, tier);

/** Impact of a patch against the one before it; omit `patch` for the newest. */
export const fetchPatchImpact = (patch?: string, region?: StatsRegion, tier?: string) =>
  request<PatchImpact>(patch ? { kind: 'patch-impact', patch } : { kind: 'patch-impact' }, region, tier);
