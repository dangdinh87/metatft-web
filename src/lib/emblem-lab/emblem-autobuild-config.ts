/** Sizes and score weights of Emblem Lab's suggested comps (emblem-autobuild.ts says what they are for) */

export const AUTOBUILD = {
  /** Board size the answer is built for: the level most comps spend the mid game at */
  level: 8,
  /** Comps returned, at most */
  maxComps: 3,
  /** Units swapped out of the seed lineup, at most (one more with three distinct emblems) */
  maxSwaps: 2,
  /** 5-costs on a level-8 board before each extra one costs */
  maxFiveCosts: 2,
  /** Boards kept per seed between swap rounds */
  beam: 6,
  /** Units tried in per swap, most relevant first */
  maxCandidates: 14,
  /** Sample (games) that weighs as much as the prior when shrinking a comp's avg place */
  compPriorGames: 300,
  /** Listed avg place from which a frame is a losing comp (AUTOBUILD_WEIGHTS.weakFrame) */
  weakFrom: 4.55,
  /** Boards that weigh as much as the prior for a trait tier's value */
  tierPriorGames: 400,
  /** Prior value of one more trait tier, in places */
  tierPriorStep: 0.12,
  /** A tier's step over the one below, after shrinking: never under / over these */
  tierStepMin: 0.04,
  tierStepMax: 0.22,
  /** A real lineup seen on fewer boards is chance: used only when the comp has none above it (comp-signals.ts UNIT_MIN_BOARDS) */
  lineupMinGames: 15,
  /** A holder of the emblem on this comp counts as players' choice from this part of its copies, and this many */
  wearerShare: 0.1,
  wearerCopies: 5,
  /** The unit joins at least this part of the comp's real level-9 boards: an emblem may wait for it (Smeech, Ấn Đồ Tể) */
  nineShare: 0.3,
  /** ...and from this part it is a real choice for the ninth unit */
  nineSeen: 0.05,
  /** Two answers with this many of the eight units in common are one answer */
  sameLineup: 6,
  /** A second or third suggestion this much worse than the first is left out: one good comp beats three with two bad */
  maxGap: 0.9,
} as const;

/** Score weights, in places better than an average board (emblem-autobuild.ts) */
export const AUTOBUILD_WEIGHTS = {
  /** The seed's own strength (4.5 − its shrunk avg place) */
  base: 1.0,
  /** Each place the comp's listed avg place is worse than AUTOBUILD.weakFrom, on top of `base`: the shrinking hides a bad
   *  comp with few games (Heartsteel Lucian, 5.47, was a first suggestion), and the row names the comp */
  weakFrame: 1.5,
  /** A copy that lifts a trait to a new tier (on top of that tier's value) */
  liftBonus: 0.15,
  /** ...a trait the comp did not have on at all. Real level-8 boards: players wear an emblem that deepens a tier on 8.4%
   *  of boards, one that opens a trait from nothing on 2.9% (four servers, 31/12/2026) */
  newTrait: -0.3,
  /** ...and flat, in place of the bonus and the tier's value, when nobody on the board uses the tier (EmblemTraitRule.use) */
  noUser: -0.8,
  /** ...and when it waits for the level-9 unit and does nothing at level 8 */
  idleAtEight: -0.2,
  /** A copy whose own bonus sits on a unit built for it, lifting nothing. Such a board also ranks after every board
   *  whose copies all lift a tier; neither when players put the emblem on that very unit (Vệ Sĩ Jax, Seraphine) */
  ownBonus: -1,
  /** A copy on a unit the emblem does not suit, times 1 − its fit (emblem-holder-fit.ts); none for players' own holder */
  misfit: 0.35,
  /** ...and flat when it is the wrong holder: the board is refused, the beam may still walk through it */
  wrongHolder: 0.4,
  /** A damage emblem on a tank players do put it on (Ngoại Đạo on Ekko): a swap that brings a damage dealer to wear it
   *  comes first (owner 31/12/2026: "tank mà đeo ấn dame") */
  damageOnTank: 0.5,
  /** Players already wear the emblem on this comp (tab 1 data) and one of its real wearers is on the board */
  usedBonus: 0.45,
  /** A copy lifting one of the seed's own traits (going deeper into the comp's vertical) */
  identityBonus: 0.45,
  /** A copy doing nothing, per unit still missing to its next tier (lets the beam walk toward it) */
  deadPerMissing: 0.32,
  deadFlat: 0.25,
  /** Finished items one unit gives up for its emblems: two, three (one is what any emblem costs a carry) */
  twoItemsLost: 0.4,
  threeItemsLost: 1,
  /** Each swap, plus this much times the swapped-out unit's presence on the comp's boards (0..1) */
  swapBase: 0.15,
  swapPresence: 0.25,
  /** The unit players put the emblem on is swapped out (Cổ Điển Jhin without Mel, who wears Ấn Cổ Điển there) */
  wearerOut: 0.3,
  /**
   * log(strength in / strength out) of a swap, strength = cost × 3^(stars − 1) at the stars a newcomer arrives with.
   * Backtest on 213 real board pairs that differ by one unit (24/12/2026, four servers, each scored with the other
   * three's evidence): trait tiers both ways plus this called the better board 64.6% of the time (58.7% cross-validated,
   * folds chose 0.15–0.5); the units' own avg place called it 50.9%, a coin flip, and is not used.
   */
  powerEdge: 0.15,
  /**
   * Each tier a swap takes from the comp's own play: a trait it is named after or its first carry's trait, then any
   * other trait it runs (on top of the tier's value). A rule, not a measurement (31/12/2026): the pool holds 56 pairs of
   * real lineups of one comp, too few to price a lost tier. The board is refused when the main trait drops a tier
   * (Pentakill Kayle without Pentakill, the first suggestion for some pairs until then).
   */
  lostCore: 0.3,
  lostSide: 0.08,
  /** Each 5-cost over AUTOBUILD.maxFiveCosts */
  extraFiveCost: 0.3,
  /** Fewer than this many tanks on the board, per missing one (a guard: no suggestion needs it today) */
  minTanks: 2,
  missingTank: 0.2,
} as const;
