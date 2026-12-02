import type { AcademyEconomy, AcademyRules } from './types';

/**
 * Round income. Sources below (the research report they came from was never committed).
 * - Interest: 19.1 localization "Save 10g to gain 1g of interest", "Interest (max 5)" (medium-high confidence).
 * - Streak: Set 18 TFTStreakData (map22 `{4cb79a04}`); 19.1 text matches the first two tiers: 2-4 +1, 5 +2, 6+ +3.
 * Display only for now: the practice round has no multi-round economy, so nothing here changes a session.
 */
export const SET19_ECONOMY: AcademyEconomy = {
  interestStepGold: 10,
  interestMax: 5,
  streak: [{ minStreak: 2, gold: 1 }, { minStreak: 5, gold: 2 }, { minStreak: 6, gold: 3 }],
};

/** Interest the player banks at the next round for `gold` saved (1 per 10 gold, capped). Pure. */
export function interestFor(gold: number, rules: Pick<AcademyRules, 'economy'> = {}): number {
  const { interestStepGold, interestMax } = rules.economy ?? SET19_ECONOMY;
  if (!Number.isFinite(gold) || gold <= 0) return 0;
  return Math.min(interestMax, Math.floor(gold / interestStepGold));
}

/** Win or loss streak bonus gold for a streak of `streak` rounds (0 below the first tier). Pure. */
export function streakGoldFor(streak: number, rules: Pick<AcademyRules, 'economy'> = {}): number {
  let gold = 0;
  for (const tier of (rules.economy ?? SET19_ECONOMY).streak) if (streak >= tier.minStreak) gold = tier.gold;
  return gold;
}

// Prior-set numbers are a reproducible training configuration pending a complete Set 19 source.
// Each row and its source are catalogued in docs/ai/roll-academy/SIMULATION_RULES.md.
export const SET19_ACADEMY_RULES: AcademyRules = {
  setNumber: 19,
  patch: '19.1',
  version: 'roll-academy-v1-experimental',
  experimental: true,
  minLevel: 3,
  maxLevel: 10,
  shopSlots: 5,
  benchSlots: 9,
  boardSlots: 28,
  refreshCost: 2,
  xpCost: 4,
  xpPerPurchase: 4,
  // 19.1 notes: Lv 7→8 back to 60 ("returning XP cost from level 7 to 8 to pre-Enchanted Wilds levels")
  xpToNextLevel: { 3: 6, 4: 10, 5: 20, 6: 36, 7: 60, 8: 68, 9: 68 },
  oddsByLevel: {
    3: [75, 25, 0, 0, 0],
    4: [55, 30, 15, 0, 0],
    5: [45, 33, 20, 2, 0],
    6: [30, 40, 25, 5, 0],
    7: [19, 30, 40, 10, 1],
    8: [15, 20, 32, 30, 3],
    9: [10, 17, 25, 33, 15],
    10: [5, 10, 20, 40, 25],
  },
  poolByCost: { 1: 30, 2: 25, 3: 18, 4: 10, 5: 9 },
  economy: SET19_ECONOMY,
};
