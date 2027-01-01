/**
 * Persistence for the insights. They are computed inside the analytics rebuild (from boards it
 * already loaded) and stored in entity_stats_by_rank under their own entity types, so a request
 * costs one or two primary-key reads and the existing schema needs no migration.
 */
import { META_COMPS } from '../../data/metaComps';
import { topPlayedItems } from '../game-item-suggestions';
import {
  getRecentRegionEntityStats,
  getRegionEntityStat,
  getRegionEntityStats,
  GLOBAL_REGION,
  replaceRegionEntityStats,
  upsertRegionEntityStats,
  type DbAdapter,
} from '../db/adapter';
import type { EntityStatDbRow } from '../db/schema';
import {
  comparePatch,
  computeAugmentStageInsights,
  computePatchImpact,
  computePatchSnapshots,
  computeUnitItemInsights,
  computeUnitPatchTrend,
  PATCH_MIN_GAMES,
  type InsightBoard,
} from './insights-compute';
import { aggregateRoleItems, itemHolders, type RoleItemSource } from './role-item-insights';
import {
  INSIGHT_ENTITY,
  type AugmentStageInsight,
  type ItemHolderInsight,
  type RoleItemInsight,
  type PatchImpact,
  type StoredPatchSnapshot,
  type UnitItemInsight,
  type UnitPatchTrend,
} from './insights-types';

/** Patch snapshots read back per request: the newest few, ordered by when they were last written. */
const PATCH_SNAPSHOTS_READ = 10;

const STATIC_COMP_IDS: ReadonlySet<string> = new Set(META_COMPS.map((c) => c.id));

function statRow(region: string, type: string, id: string, payload: unknown, games: number, nowMs: number): EntityStatDbRow {
  return {
    region,
    entity_type: type,
    entity_id: id,
    payload_json: JSON.stringify(payload),
    games,
    // Column is NOT NULL and means nothing for insight rows
    avg_place: 4.5,
    updated_at: nowMs,
  };
}

/**
 * Recompute and store every insight of one region and rank bracket. Never throws: the core rebuild
 * must not fail because an insight step did (e.g. a transient D1 error).
 *
 * `minGames` is the per-entity floor for item, build and augment-stage rows (the engine's MIN_RELIABLE_GAMES).
 */
export async function rebuildInsights(
  db: DbAdapter,
  region: string,
  bracket: string,
  boards: InsightBoard[],
  minGames: number,
  nowMs: number
): Promise<void> {
  const step = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (err) {
      console.warn(`insights: ${name} failed for ${region}/${bracket}`, err);
    }
  };

  await step('unit-items', async () => {
    const rows = computeUnitItemInsights(boards, minGames).map(({ games, ...insight }) =>
      statRow(region, INSIGHT_ENTITY.unitItems, insight.unit, insight, games, nowMs)
    );
    await replaceRegionEntityStats(db, region, bracket, INSIGHT_ENTITY.unitItems, rows);
  });

  await step('augment-stages', async () => {
    const rows = computeAugmentStageInsights(boards, minGames).map(({ games, ...insight }) =>
      statRow(region, INSIGHT_ENTITY.augmentStages, insight.augment, insight, games, nowMs)
    );
    await replaceRegionEntityStats(db, region, bracket, INSIGHT_ENTITY.augmentStages, rows);
  });

  await step('patch-stats', async () => {
    const snaps = computePatchSnapshots(boards, STATIC_COMP_IDS, PATCH_MIN_GAMES);
    if (snaps.length === 0) return;
    const stored = await getRecentRegionEntityStats(db, region, bracket, INSIGHT_ENTITY.patchStats, PATCH_SNAPSHOTS_READ);
    const storedGames = new Map(stored.map((r) => [r.entity_id, r.games]));
    const newest = [...snaps.map((s) => s.patch), ...stored.map((r) => r.entity_id)].reduce((a, b) =>
      comparePatch(a, b) >= 0 ? a : b
    );
    // The newest patch is always rewritten. An older one is kept once stored, unless this window holds
    // more of its boards: the analysis window slides on, so a later rebuild only sees its tail end.
    const rows = snaps
      .filter((s) => s.patch === newest || s.games > (storedGames.get(s.patch) ?? 0))
      .map(({ games, ...snapshot }) => statRow(region, INSIGHT_ENTITY.patchStats, snapshot.patch, snapshot, games, nowMs));
    await upsertRegionEntityStats(db, region, bracket, rows);
  });
}

/* ==================== READS ==================== */

function parseJson<T>(raw: string | undefined | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Run a read for the region, then once more for the pooled view when the region has none. */
async function withGlobalFallback<T>(region: string, read: (r: string) => Promise<T | null>): Promise<T | null> {
  const own = await read(region);
  if (own || region === GLOBAL_REGION) return own;
  return read(GLOBAL_REGION);
}

export function readUnitItems(db: DbAdapter, region: string, bracket: string, unit: string): Promise<UnitItemInsight | null> {
  return withGlobalFallback(region, async (r) =>
    parseJson<UnitItemInsight>((await getRegionEntityStat(db, r, bracket, INSIGHT_ENTITY.unitItems, unit))?.payload_json)
  );
}

/**
 * Flex items for a role: every stored champion item row of the region (one query), keeping the champions
 * the caller names (same role, decided client-side from the set data), pooled by aggregateRoleItems.
 */
export function readRoleItems(db: DbAdapter, region: string, bracket: string, units: readonly string[]): Promise<RoleItemInsight | null> {
  const wanted = new Set(units);
  return withGlobalFallback(region, async (r) =>
    aggregateRoleItems((await readUnitItemSources(db, r, bracket)).filter((s) => wanted.has(s.insight.unit)))
  );
}

/**
 * The most-held items of every champion (topPlayedItems of its stored row, by champion id), for the champion tooltips:
 * one request a visit instead of one per champion hovered (20,106 a day, 01/01/2027).
 */
export function readTopItems(db: DbAdapter, region: string, bracket: string): Promise<Record<string, string[]> | null> {
  return withGlobalFallback(region, async (r) => {
    const sources = await readUnitItemSources(db, r, bracket);
    return sources.length > 0 ? Object.fromEntries(sources.map((s) => [s.insight.unit, topPlayedItems(s.insight)])) : null;
  });
}

/** Champions that do best holding one item, from the same stored rows (one query). */
export function readItemHolders(db: DbAdapter, region: string, bracket: string, item: string): Promise<ItemHolderInsight | null> {
  return withGlobalFallback(region, async (r) => itemHolders(await readUnitItemSources(db, r, bracket), item));
}

/** Every stored champion item row of a region and bracket, with the champion's game count. */
async function readUnitItemSources(db: DbAdapter, region: string, bracket: string): Promise<RoleItemSource[]> {
  const rows = await getRegionEntityStats(db, region, bracket, INSIGHT_ENTITY.unitItems);
  return rows.flatMap((row) => {
    const insight = parseJson<UnitItemInsight>(row.payload_json);
    return insight ? [{ games: row.games, insight }] : [];
  });
}

/** One augment's stage stats, or every augment's when `augment` is omitted. */
export function readAugmentStages(
  db: DbAdapter,
  region: string,
  bracket: string,
  augment?: string
): Promise<AugmentStageInsight[] | null> {
  return withGlobalFallback(region, async (r) => {
    if (augment) {
      const one = parseJson<AugmentStageInsight>(
        (await getRegionEntityStat(db, r, bracket, INSIGHT_ENTITY.augmentStages, augment))?.payload_json
      );
      return one ? [one] : null;
    }
    const rows = await getRegionEntityStats(db, r, bracket, INSIGHT_ENTITY.augmentStages);
    const all = rows.flatMap((row) => parseJson<AugmentStageInsight>(row.payload_json) ?? []);
    return all.length > 0 ? all : null;
  });
}

async function readPatchSnapshots(db: DbAdapter, region: string, bracket: string): Promise<StoredPatchSnapshot[] | null> {
  const rows = await getRecentRegionEntityStats(db, region, bracket, INSIGHT_ENTITY.patchStats, PATCH_SNAPSHOTS_READ);
  const snaps = rows.flatMap((r) => parseJson<StoredPatchSnapshot>(r.payload_json) ?? []);
  return snaps.length > 0 ? snaps : null;
}

export function readPatchImpact(db: DbAdapter, region: string, bracket: string, patch?: string): Promise<PatchImpact | null> {
  return withGlobalFallback(region, async (r) => {
    const snaps = await readPatchSnapshots(db, r, bracket);
    return snaps ? computePatchImpact(snaps, patch) : null;
  });
}

export function readUnitPatchTrend(db: DbAdapter, region: string, bracket: string, unit: string): Promise<UnitPatchTrend | null> {
  return withGlobalFallback(region, async (r) => {
    const snaps = await readPatchSnapshots(db, r, bracket);
    return snaps ? computeUnitPatchTrend(snaps, unit) : null;
  });
}
