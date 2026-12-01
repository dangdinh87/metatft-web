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
}

export interface AcademyUnit {
  championId: string;
  stars: AcademyStars;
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

export type AcademyAction =
  | { type: 'advance' | 'refresh' | 'toggleLock' | 'buyXp' | 'finish' }
  | { type: 'buy' | 'skip'; slot: number; expectedToken?: number }
  | { type: 'sell'; at: UnitLocation; expectedUnit?: AcademyUnit }
  | { type: 'move'; from: UnitLocation; to: UnitLocation; expectedUnit?: AcademyUnit };

export type ActionFailure = 'gold' | 'bench' | 'board' | 'empty' | 'invalid' | 'finished' | 'maxLevel' | 'staleOffer' | 'staleUnit';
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
  kind: 'roll' | 'buy' | 'sell' | 'xp';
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
