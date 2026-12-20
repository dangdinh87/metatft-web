/**
 * Shapes of the match-derived insights (item stats per champion, augments by stage, patch impact).
 * Shared by the rebuild (writes them), the API (reads them) and the UI. No sample sizes in any
 * shape: reliability thresholds are applied before storing or serving, never shown.
 */

/** A champion's stand-alone item: finishes as `avgPlace` when the champion holds it. */
export interface UnitItemStat {
  id: string;
  avgPlace: number;
  top4Rate: number;
  /** Avg place minus the champion's own average (negative = better). */
  placeDelta: number;
  /** Share (%) of the champion's appearances in which it held this item. */
  pickRate: number;
}

/** Three finished items on one champion. */
export interface UnitBuildStat {
  items: string[];
  avgPlace: number;
  top4Rate: number;
  placeDelta: number;
  pickRate: number;
}

/** One bucket of a champion's boards (a star level, or a number of finished items held). */
export interface UnitSpreadStat {
  /** Star level (1–3) or finished items held (0–3) */
  key: number;
  /** % of the champion's boards in this bucket */
  share: number;
  avgPlace: number;
}

export interface UnitItemInsight {
  unit: string;
  /** The champion's average place over every board it appears on. */
  avgPlace: number;
  items: UnitItemStat[];
  builds: UnitBuildStat[];
  /** Two items held together (any third), for champions whose exact 3-item builds are too spread to list. */
  pairs?: UnitBuildStat[];
  /** Boards by star level and by finished items held. */
  stars?: UnitSpreadStat[];
  itemCounts?: UnitSpreadStat[];
  /**
   * placeDelta of items / pairs / builds is against the champion holding the SAME number of items (a board where
   * it holds three items already places far better: an item read "better" whatever it was, 21/12/2026). Payloads
   * stored before carry no flag: their delta is against the champion's overall average.
   */
  adjusted?: boolean;
}

/** An item pooled over every champion of one role (see role-item-insights.ts). */
export interface RoleItemStat {
  id: string;
  /** Weighted avg of (avg place with the item − that champion's own avg); negative = better. */
  placeDelta: number;
  top4Rate: number;
}

export interface RoleItemInsight {
  items: RoleItemStat[];
}

/** A champion holding a given item: its numbers with the item vs its own average (no counts). */
export interface ItemHolderStat {
  unit: string;
  placeDelta: number;
  top4Rate: number;
  /** Share (%) of the champion's boards in which it held the item. */
  pickRate: number;
}

export interface ItemHolderInsight {
  units: ItemHolderStat[];
}

export type AugmentStage = '2-1' | '3-2' | '4-2';
/** Augments are picked in this order, so pick N happens at stage AUGMENT_STAGES[N]. */
export const AUGMENT_STAGES: readonly AugmentStage[] = ['2-1', '3-2', '4-2'];

export interface AugmentStageStat {
  stage: AugmentStage;
  avgPlace: number;
  top4Rate: number;
  /** Share (%) of boards that took this augment at this stage. */
  pickRate: number;
}

export interface AugmentStageInsight {
  augment: string;
  stages: AugmentStageStat[];
}

/** One champion or comp moving between two patches. */
export interface PatchMover {
  id: string;
  avgPlace: number;
  prevAvgPlace: number;
  /** avgPlace - prevAvgPlace (negative = placing higher on the new patch). */
  delta: number;
}

export interface PatchMovers {
  risers: PatchMover[];
  fallers: PatchMover[];
}

export interface PatchImpact {
  patch: string;
  prevPatch: string;
  units: PatchMovers;
  comps: PatchMovers;
}

export interface UnitPatchTrend {
  unit: string;
  /** Oldest first, newest last. */
  points: Array<{ patch: string; avgPlace: number }>;
}

/** entity_stats_by_rank.entity_type values the insights are stored under. */
export const INSIGHT_ENTITY = {
  unitItems: 'unit_items',
  augmentStages: 'augment_stages',
  /** entity_id = patch label ("18.7"); payload = StoredPatchSnapshot */
  patchStats: 'patch_stats',
} as const;

/** Per-entity numbers in a stored patch snapshot: [games, avgPlace, top4Rate]. */
export type PatchEntityTuple = [number, number, number];

export interface StoredPatchSnapshot {
  patch: string;
  units: Record<string, PatchEntityTuple>;
  comps: Record<string, PatchEntityTuple>;
}
