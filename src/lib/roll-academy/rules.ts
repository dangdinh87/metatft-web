import { POOL_SIZE_BY_COST, SHOP_ODDS_BY_LEVEL, XP_PURCHASE, XP_TO_NEXT_LEVEL } from '../tft-shop';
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

/**
 * Latest patch whose notes were checked against these rules: 19.2 (16/12 and 18/12/2026) leaves shop odds, XP per
 * level, reroll cost and pool sizes alone. `rules.patch` stays 19.1: it keys the reviewed item art and replays.
 */
export const SET19_RULES_REVIEWED_PATCH = '19.2';

// Prior-set numbers are a reproducible training configuration pending a complete Set 19 source.
// Each row and its source are catalogued in docs/ai/roll-academy/SIMULATION_RULES.md.
export const SET19_ACADEMY_RULES: AcademyRules = {
  setNumber: 19,
  patch: '19.1',
  version: 'roll-academy-19.1-training-r2',
  experimental: true,
  minLevel: 3,
  maxLevel: 10,
  shopSlots: 5,
  benchSlots: 9,
  boardSlots: 28,
  refreshCost: 2,
  xpCost: XP_PURCHASE.gold,
  xpPerPurchase: XP_PURCHASE.xp,
  // 19.1 notes: Lv 7→8 back to 60 ("returning XP cost from level 7 to 8 to pre-Enchanted Wilds levels").
  // One table with the /tools roll-odds calculator (lib/tft-shop.ts).
  xpToNextLevel: XP_TO_NEXT_LEVEL,
  oddsByLevel: SHOP_ODDS_BY_LEVEL,
  poolByCost: POOL_SIZE_BY_COST,
  economy: SET19_ECONOMY,
};
