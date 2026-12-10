export const EMBLEM_ALGORITHM_VERSION = 'emblem-beam-v2';

export type EmblemLevel = 5 | 6 | 7 | 8 | 9 | 10;
export const EMBLEM_LEVELS = [5, 6, 7, 8, 9, 10] as const;
export type EmblemSearchMode = 'v1' | 'v2';
export type EmblemBudget = 'low' | 'standard';
export type EmblemRole = 'carry' | 'tank' | 'fighter' | 'support' | 'unknown';
export type EmblemStrategy = 'overall' | 'emblem-value' | 'stable-top-four' | 'high-ceiling' | 'budget' | 'creative';

export interface EmblemScope {
  setNumber: number;
  patch: string;
  rulesVersion: string;
}

export interface EmblemLabel {
  id: string;
  name: string;
  nameEn?: string;
  icon?: string;
}

export interface EmblemUnit extends EmblemLabel {
  traitIds: readonly string[];
  cost: number;
  slots: number;
  itemSlots?: number;
  role: EmblemRole;
  damage?: 'physical' | 'magic' | 'mixed';
  utility?: readonly ('control' | 'healing' | 'shred' | 'sunder')[];
  /** Alternative forms can share one legal roster identity. */
  uniqueGroup?: string;
  requiredLevel?: number;
  unlockCondition?: string;
  unlockConditionEn?: string;
}

export interface EmblemTrait extends EmblemLabel {
  breakpoints: readonly { count: number; style: number; questOnly?: boolean }[];
  /** For star-counted traits this planner assumes one-star units. */
  countBy?: 'units' | 'stars';
}

export interface EmblemDefinition extends EmblemLabel {
  traitId: string;
  /** Validated restrictions are in addition to native-trait and duplicate-holder checks. */
  allowedUnitIds?: readonly string[];
  excludedUnitIds?: readonly string[];
  preferredRoles?: readonly EmblemRole[];
  preferredUnitIds?: readonly string[];
  /** Verified holder effect that applies even without a new trait breakpoint. */
  directEffect?: string;
  directEffectEn?: string;
}

export interface EmblemEquipment extends EmblemLabel {
  slots?: number;
  unique?: boolean;
  allowedUnitIds?: readonly string[];
  excludedUnitIds?: readonly string[];
  preferredRoles?: readonly EmblemRole[];
  preferredUnitIds?: readonly string[];
}

export interface EmblemSeedUnit {
  unitId: string;
  itemIds?: readonly string[];
}

/** A reviewed aggregate or exact observation from the app's Ranked pipeline. */
export interface EmblemRankedEvidence {
  setNumber: number;
  patch: string;
  region: string;
  rank: string;
  sample: number;
  /** Only a proven exact observed board may be labeled as observed for the recommendation. */
  exactBoard?: boolean;
}

export interface EmblemSeed {
  id: string;
  name: string;
  nameEn?: string;
  kind: 'guide' | 'ranked';
  units: readonly EmblemSeedUnit[];
  carryIds?: readonly string[];
  tankIds?: readonly string[];
  tier?: 'S+' | 'S' | 'A' | 'B' | 'C' | 'D';
  ranked?: EmblemRankedEvidence;
}

/** Set-scoped, serializable input. No mutable active-set lookups in Worker code. */
export interface EmblemRules extends EmblemScope {
  units: readonly EmblemUnit[];
  traits: readonly EmblemTrait[];
  emblems: readonly EmblemDefinition[];
  items: readonly EmblemEquipment[];
  seeds: readonly EmblemSeed[];
  /** A ranked sample is usable only when matching this selected evidence slice. */
  rankedScope?: { region: string; rank: string; minimumSample: number };
  limitations?: readonly string[];
}

export interface EmblemRequest {
  emblemIds: readonly string[];
  level: EmblemLevel;
  mode?: EmblemSearchMode;
  requiredUnitIds?: readonly string[];
  excludedUnitIds?: readonly string[];
  itemIds?: readonly string[];
  preferredCarryId?: string;
  unlockedUnitIds?: readonly string[];
  /** Explicitly owned units may bypass shop odds, but not unlock or minimum-level requirements. */
  ownedUnitIds?: readonly string[];
  includeProgression?: boolean;
  budget?: EmblemBudget;
}

export interface EmblemPlanUnit {
  unitId: string;
  emblemIds: string[];
  /** Owned items only. Recommendations are separately marked and use remaining eligible slots. */
  itemIds: string[];
  suggestedItemIds: string[];
  role: EmblemRole;
  position: 'front' | 'back';
}

export interface EmblemPlanTrait {
  traitId: string;
  count: number;
  active: number;
  next: number | null;
  baseline: number;
}

export interface EmblemUnused {
  id: string;
  reason: 'native-or-duplicate' | 'no-eligible-holder' | 'no-item-slots' | 'unknown-emblem';
}

export interface EmblemPlacedValue {
  id: string;
  unitId: string;
  value: 'breakpoint' | 'direct-effect' | 'no-gain';
}

export interface EmblemScore {
  total: number;
  meta: number;
  trait: number;
  emblem: number;
  balance: number;
  achievability: number;
}

export interface EmblemPlan {
  id: string;
  level: EmblemLevel;
  units: EmblemPlanUnit[];
  traits: EmblemPlanTrait[];
  /** Number of new trait tiers unlocked by the assigned emblems. */
  emblemGain: number;
  emblemValues: EmblemPlacedValue[];
  unusedEmblems: EmblemUnused[];
  unusedItemIds: string[];
  carryId?: string;
  tankId?: string;
  score: EmblemScore;
  provenance: {
    kind: 'ranked' | 'guide' | 'meta-variant' | 'discovered';
    seedId?: string;
    ranked?: EmblemRankedEvidence;
  };
  reasons: ('seed-core' | 'emblem-breakpoint' | 'carry-and-tank' | 'preferred-carry' | 'owned-items-fit' | 'unlock-required' | 'partial-board' | 'unused-emblems')[];
}

export interface EmblemProgressionStep {
  level: EmblemLevel;
  plan: EmblemPlan;
  keptUnitIds: string[];
  addedUnitIds: string[];
  removedUnitIds: string[];
  /** Selling these holders returns the recorded copies to inventory. No remover is assumed. */
  releasedEquipment: { unitId: string; emblemIds: string[]; itemIds: string[] }[];
  traitChanges: { traitId: string; from: number; to: number }[];
  carryChange?: EmblemProgressionRoleChange;
  tankChange?: EmblemProgressionRoleChange;
}

interface EmblemProgressionRoleChange {
  from: string;
  to?: string;
  reason: 'ineligible' | 'target-lineup' | 'role-reassigned';
}

export interface EmblemProgression {
  planId: string;
  steps: EmblemProgressionStep[];
  missing: { level: EmblemLevel; reason: 'constraints' | 'progression-budget' | 'timeout' | 'cancelled' | 'no-legal-plan' }[];
}

export type EmblemIssueCode = 'invalid-level' | 'no-emblems' | 'too-many-emblems' | 'unknown-emblem' | 'unsupported-held-item'
  | 'too-many-items' | 'invalid-required-unit' | 'required-unit-conflict' | 'required-units-exceed-level'
  | 'required-unit-level' | 'required-unit-locked' | 'required-unit-unavailable' | 'required-unit-family-conflict'
  | 'invalid-preferred-carry' | 'preferred-carry-unmet' | 'no-legal-plan' | 'budget-exhausted' | 'search-timeout'
  | 'search-reserve-reached' | 'cancelled' | 'progression-incomplete';

export interface EmblemIssue {
  code: EmblemIssueCode;
  ids?: string[];
  requiredLevel?: number;
}

export interface EmblemProgress {
  phase: 'seeds' | 'search' | 'progression' | 'done';
  visited: number;
  maximum: number;
}

export interface EmblemControl {
  /** Synchronous cancellation for host/fixtures. A Worker can also be terminated by its parent. */
  cancelled?: () => boolean;
  now?: () => number;
  /** Absolute time in the supplied clock's units (defaults to performance.now milliseconds). */
  deadlineMs?: number;
  onProgress?: (progress: EmblemProgress) => void;
}

export interface EmblemSearchBudget {
  visited: number;
  maximum: number;
  exhausted: boolean;
  timedOut: boolean;
  cancelled: boolean;
  reserveReached: boolean;
  status: 'completed' | 'exhausted' | 'timed-out' | 'cancelled';
}

export interface EmblemResponse {
  scope: EmblemScope;
  plans: EmblemPlan[];
  /** Stores plan IDs. One certified plan may satisfy multiple strategies. */
  strategies: Partial<Record<EmblemStrategy, string>>;
  /** Convenience alias for the path of the Overall strategy winner. */
  progression: EmblemProgressionStep[];
  progressions: Partial<Record<string, EmblemProgression>>;
  budget: EmblemSearchBudget;
  progressionBudget?: EmblemSearchBudget;
  issues: EmblemIssue[];
}
