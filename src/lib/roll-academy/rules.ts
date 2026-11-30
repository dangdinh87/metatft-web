import type { AcademyRules } from './types';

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
  xpToNextLevel: { 3: 6, 4: 10, 5: 20, 6: 36, 7: 56, 8: 68, 9: 68 },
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
};
