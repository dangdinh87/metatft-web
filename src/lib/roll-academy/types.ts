export type AcademyCost = 1 | 2 | 3 | 4 | 5;
export type AcademyStars = 1 | 2 | 3;
export type AcademyOdds = readonly [number, number, number, number, number];
export type LobbyPreset = 'free' | 'realistic' | 'contested' | 'dynamic' | 'custom';
export type TrainingMode = 'reaction' | 'reroll' | 'rolldown' | 'contested' | 'daily';
export type AcademyDifficulty = 'easy' | 'standard' | 'hard';

export interface AcademyChampion {
  id: string;
  setNumber: number;
  cost: AcademyCost;
}

/** Between-round income. Optional so older rule objects keep compiling; `interestFor` falls back to the Set 19 defaults. */
export interface AcademyEconomy {
  /** Gold banked per 1 gold of interest. */
  interestStepGold: number;
  /** Interest ceiling per round. */
  interestMax: number;
  /** Streak bonus tiers, ascending by `minStreak`; the highest tier reached applies. */
  streak: readonly { minStreak: number; gold: number }[];
}

export interface AcademyRules {
  setNumber: number;
  patch: string;
  version: string;
  experimental: boolean;
  minLevel: number;
  maxLevel: number;
  shopSlots: number;
  benchSlots: number;
  boardSlots: number;
  refreshCost: number;
  xpCost: number;
  xpPerPurchase: number;
  xpToNextLevel: Readonly<Partial<Record<number, number>>>;
  oddsByLevel: Readonly<Record<number, AcademyOdds>>;
  poolByCost: Readonly<Record<AcademyCost, number>>;
  economy?: AcademyEconomy;
}

export type AcademyItemCategory = 'component' | 'completed' | 'radiant' | 'artifact' | 'support' | 'emblem' | 'consumable' | 'special';

export interface AcademyItemDefinition {
  id: string;
  setNumber: number;
  patch: string;
  category: AcademyItemCategory;
  name: string;
  nameEn: string;
  description?: string;
  descriptionEn?: string;
  icon?: string;
  stats?: Readonly<Record<string, number | string>>;
  recipe?: readonly [string, string];
  slots?: 1 | 2 | 3;
  unique?: boolean;
  effect?: 'magnetic-remover' | 'golden-item-remover' | 'reforger';
  supported?: boolean;
  /** False if item consumables must leave this equipment on its holder. */
  removable?: boolean;
  requiresChampionId?: string;
  excludesChampionIds?: readonly string[];
}

export interface AcademyLootRewardSetup {
  itemIds?: readonly string[];
  gold?: number;
}

export interface AcademyLootOrbSetup {
  id: string;
  label: string;
  labelEn?: string;
  kind: 'orb' | 'box';
  reward?: AcademyLootRewardSetup;
  rewards?: readonly AcademyLootRewardSetup[];
}

export type AcademyArmoryKind = 'component' | 'completed' | 'radiant' | 'artifact' | 'support' | 'special';

export interface AcademyArmorySetup {
  id: string;
  label: string;
  labelEn?: string;
  kind: AcademyArmoryKind;
  itemIds: readonly string[];
  offerCount?: number;
}

export interface AcademyArmory {
  id: string;
  label: string;
  labelEn?: string;
  kind: AcademyArmoryKind;
  options: readonly string[];
  status: 'ready' | 'open' | 'resolved';
  chosenItemId?: string;
  provenance: 'scenario';
}

export interface AcademyEquipmentTarget {
  championId: string;
  itemIds: readonly string[];
  minStars?: AcademyStars;
}

export interface AcademyItemSetup {
  catalog: readonly AcademyItemDefinition[];
  startingItems?: readonly string[];
  startingUnits?: readonly { championId: string; stars: AcademyStars; at: UnitLocation; itemIds?: readonly string[] }[];
  loot?: readonly AcademyLootOrbSetup[];
  armories?: readonly AcademyArmorySetup[];
  /** Scenario drop times in elapsed milliseconds, keyed by orb or armory ID. */
  arenaLoot?: Readonly<Record<string, number>>;
  reforgePools?: Readonly<Record<string, readonly string[]>>;
  goldenRemoverConvertsTo?: string;
  equipmentTargets?: readonly AcademyEquipmentTarget[];
  allowInventoryCombine?: boolean;
}

export interface AcademyItemInstance {
  id: string;
  itemId: string;
  category: AcademyItemCategory;
  setNumber: number;
  patch: string;
  source: 'starting' | 'loot' | 'crafted' | 'armory' | 'reforged' | 'converted';
  reforgeHistory?: readonly string[];
}

export interface AcademyLootOrb {
  id: string;
  label: string;
  labelEn?: string;
  kind: 'orb' | 'box';
  collected: boolean;
  reward: { itemIds: readonly string[]; gold: number };
}

export interface AcademyItemMetrics {
  orbsCollected: number;
  lootGold: number;
  itemsCombined: number;
  itemsEquipped: number;
  itemsRemoved: number;
  starsGained: number;
  invalidActions: number;
  invalidEquips: number;
  resourceRefusals: number;
  unitMoves: number;
  armoriesOpened: number;
  armoryItemsChosen: number;
  reforges: number;
  goldenRemoverUses: number;
  consumableUses: number;
}

export interface AcademyItemsState {
  definitions: Readonly<Record<string, AcademyItemDefinition>>;
  recipes: Readonly<Record<string, string>>;
  inventory: AcademyItemInstance[];
  equipped: Record<string, AcademyItemInstance[]>;
  orbs: AcademyLootOrb[];
  armories: AcademyArmory[];
  pickups: readonly { id: string; elapsedMs: number }[];
  reforgePools: Readonly<Record<string, readonly string[]>>;
  goldenRemoverConvertsTo?: string;
  metrics: AcademyItemMetrics;
  inventoryCapacity: number;
  nextItemId: number;
  nextUnitId: number;
}

export interface ScenarioDraft {
  mode?: TrainingMode;
  lobby?: LobbyPreset;
  seed?: string;
  level?: number;
  gold?: number;
  targetIds: readonly string[];
  targetStars?: AcademyStars;
  ownedCopies?: Readonly<Record<string, number>>;
  removedCopies?: Readonly<Record<string, number>>;
  durationMs?: number | null;
  opponentCount?: number;
  difficulty?: AcademyDifficulty;
  autoRefreshMs?: number;
  progressive?: boolean;
  /** Little Legend shown as the player's lobby avatar. Optional: falls back to the first legend. */
  tacticianId?: string;
  itemSetup?: AcademyItemSetup;
}

export interface TrainingScenario {
  mode: TrainingMode;
  lobby: LobbyPreset;
  seed: string;
  level: number;
  gold: number;
  targetIds: readonly string[];
  targetStars: AcademyStars;
  ownedCopies: Readonly<Record<string, number>>;
  removedCopies: Readonly<Record<string, number>>;
  durationMs: number | null;
  opponentCount: number;
  difficulty: AcademyDifficulty;
  autoRefreshMs?: number;
  progressive: boolean;
  tacticianId?: string;
  itemSetup?: AcademyItemSetup;
}

export interface AcademyUnit {
  championId: string;
  stars: AcademyStars;
  instanceId?: string;
}

export interface ShopOffer {
  championId: string;
  token: number;
  shownAt: number;
  skipped: boolean;
}

export type AcademyArchetype = 'reroll1' | 'reroll2' | 'reroll3' | 'fast8' | 'fast9' | 'flex' | 'contester';

export interface Actor {
  id: string;
  level: number;
  xp: number;
  gold: number;
  shopVersion: number;
  shop: (ShopOffer | null)[];
  bench: (AcademyUnit | null)[];
  board: (AcademyUnit | null)[];
  locked: boolean;
  archetype?: AcademyArchetype;
  targetIds: readonly string[];
  nextActionAt: number | null;
  turnsRemaining: number;
  randomState: number;
}

export interface UnitLocation {
  zone: 'bench' | 'board';
  index: number;
}

export type AcademyItemAction =
  | { type: 'equipItem' | 'useItem'; itemId: string; to: UnitLocation; expectedUnit?: AcademyUnit }
  | { type: 'combineItems'; itemId: string; withItemId: string }
  | { type: 'collectLoot'; orbId: string }
  | { type: 'openArmory'; armoryId: string }
  | { type: 'chooseArmoryItem'; armoryId: string; itemId: string };

export type AcademyAction =
  | { type: 'advance' | 'refresh' | 'toggleLock' | 'buyXp' | 'finish' }
  | { type: 'buy' | 'skip'; slot: number; expectedToken?: number }
  | { type: 'sell'; at: UnitLocation; expectedUnit?: AcademyUnit }
  | { type: 'move'; from: UnitLocation; to: UnitLocation; expectedUnit?: AcademyUnit }
  | AcademyItemAction;

export type ActionFailure =
  | 'gold' | 'bench' | 'board' | 'empty' | 'invalid' | 'finished' | 'maxLevel' | 'staleOffer' | 'staleUnit'
  | 'itemMissing' | 'itemTarget' | 'itemSlots' | 'itemUnique' | 'itemUnsupported' | 'itemRecipe' | 'itemCapacity' | 'lootUnavailable'
  | 'armoryUnavailable' | 'armoryChoice' | 'reforgeUnavailable';
export type ActionResult = { ok: true } | { ok: false; reason: ActionFailure };

export interface TargetCounters {
  appeared: number;
  bought: number;
  /** Offers of this target that were buyable but left behind (a roll, or the end of the round). */
  missed: number;
}

/** One successful player action, kept so the report can draw gold over time. `gold` is the balance after it. */
export interface TimelineEvent {
  t: number;
  kind: 'roll' | 'buy' | 'sell' | 'xp' | 'loot';
  gold: number;
  /** Bought or sold champion. */
  championId?: string;
  /** buy: the champion is a practice target. */
  target?: boolean;
  /** buy of a target: milliseconds from the offer appearing to the purchase. */
  reactionMs?: number;
  /** roll: buyable target offers this roll left behind. */
  missed?: number;
}

export interface SessionMetrics {
  rolls: number;
  goldSpent: number;
  targetsSeen: number;
  targetsBought: number;
  scoredTargetsBought: number;
  targetsMissed: number;
  wrongPurchases: number;
  benchFullAttempts: number;
  insufficientGoldAttempts: number;
  refreshesWithBuyableTarget: number;
  deliberateSkips: number;
  surplusTargetOffers: number;
  unavailableTargetOffers: number;
  reactionTimesMs: number[];
  targets: Record<string, TargetCounters>;
}

export interface Session {
  rules: AcademyRules;
  scenario: TrainingScenario;
  champions: Readonly<Record<string, AcademyChampion>>;
  idsByCost: Readonly<Record<AcademyCost, readonly string[]>>;
  available: Record<string, number>;
  initialAvailable: Readonly<Record<string, number>>;
  player: Actor;
  opponents: Actor[];
  elapsedMs: number;
  nextAutoRefreshAt: number | null;
  status: 'active' | 'finished';
  finishReason?: 'manual' | 'timer';
  lastResult: ActionResult;
  metrics: SessionMetrics;
  timeline: readonly TimelineEvent[];
  items?: AcademyItemsState;
}

export interface PoolEntry {
  championId: string;
  setNumber: number;
  patch: string;
  cost: AcademyCost;
  totalCopies: number;
  availableCopies: number;
  playerCopies: number;
  opponentCopies: number;
  reservedCopies: number;
  removedCopies: number;
}
