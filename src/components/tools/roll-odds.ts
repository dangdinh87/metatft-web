/**
 * /tools roll odds: pure math behind the calculator (exact per-slot DP) and the "roll here or level first"
 * comparison. Shop odds, pool sizes and XP costs come from lib/tft-shop.ts (the same table the Team
 * Builder and Roll Academy use).
 */
import { goldToLevelUp, POOL_SIZE_BY_COST, SHOP_ODDS_BY_LEVEL, shopTier } from '../../lib/tft-shop';

export interface RollCurvePoint {
  gold: number;
  p1: number;
  p2Star: number;
  p3Star: number;
}

export interface RollSimulation {
  /** Shop tier the unit rolls in (a 7-gold unlock rolls as a 5-cost) */
  tier: number;
  tierOddsPct: number;
  remainingTarget: number;
  totalCopies: number;
  rolls: number;
  expectedCopies: number;
  final: RollCurvePoint;
  curve: RollCurvePoint[];
}

/**
 * Probability of hitting copies of one unit while rolling `gold`. Every copy found makes the next one
 * rarer (fewer copies of the unit left, a smaller same-tier pool), so 3★ is 0% when fewer copies remain
 * than are needed. `sameTierShopUnits` counts the units of that tier always in the shop pool; an
 * unlockable target (`targetUnlockable`) adds its own copies, since once unlocked it rolls in your shop too.
 */
export function computeRollSimulation(
  level: number,
  cost: number,
  owned: number,
  contested: number,
  gold: number,
  sameTierShopUnits: number,
  targetUnlockable = false,
): RollSimulation {
  const tier = shopTier(cost);
  const tierOdds = (SHOP_ODDS_BY_LEVEL[level]?.[tier - 1] ?? 0) / 100;
  const totalCopies = POOL_SIZE_BY_COST[tier] ?? 0;
  const remainingTarget = Math.max(0, totalCopies - owned - contested);
  const pool0 = Math.max(0, (sameTierShopUnits + (targetUnlockable ? 1 : 0)) * totalCopies - owned - contested);

  const rolls = Math.floor(Math.max(0, gold) / 2);
  const maxTrack = Math.min(9, remainingTarget);
  /** Chance one shop slot shows the target after k copies were already bought this roll-down. */
  const slotProb = (k: number) => {
    const left = remainingTarget - k;
    const pool = pool0 - k;
    return tierOdds > 0 && left > 0 && pool > 0 ? (tierOdds * left) / pool : 0;
  };

  let dist = Array<number>(maxTrack + 1).fill(0);
  dist[0] = 1;
  const curve: RollCurvePoint[] = [{ gold: 0, p1: 0, p2Star: 0, p3Star: 0 }];
  const needFor2Star = Math.max(0, 3 - owned);
  const needFor3Star = Math.max(0, 9 - owned);
  const sumAtLeast = (target: number) =>
    target <= 0 ? 1 : target > maxTrack ? 0 : dist.slice(target).reduce((a, b) => a + b, 0);

  for (let s = 1; s <= rolls * 5; s++) {
    const next = Array<number>(maxTrack + 1).fill(0);
    for (let k = 0; k <= maxTrack; k++) {
      if (dist[k] === 0) continue;
      const pHit = k < maxTrack ? slotProb(k) : 0;
      next[k] += dist[k] * (1 - pHit);
      if (pHit > 0) next[k + 1] += dist[k] * pHit;
    }
    dist = next;
    if (s % 5 === 0) {
      curve.push({
        gold: (s / 5) * 2,
        p1: Number((sumAtLeast(1) * 100).toFixed(1)),
        p2Star: Number((sumAtLeast(needFor2Star) * 100).toFixed(1)),
        p3Star: Number((sumAtLeast(needFor3Star) * 100).toFixed(1)),
      });
    }
  }

  const final = curve[curve.length - 1];
  const expectedCopies = dist.reduce((acc, p, k) => acc + p * k, 0);
  return {
    tier,
    tierOddsPct: Number((tierOdds * 100).toFixed(1)),
    remainingTarget,
    totalCopies,
    rolls,
    expectedCopies: Number(expectedCopies.toFixed(2)),
    final,
    curve,
  };
}

export type LevelComparison =
  | { kind: 'maxLevel' }
  /** Not enough gold to buy the XP: rolling here is the only option */
  | { kind: 'cannotLevel'; levelCost: number }
  | { kind: 'compare'; levelCost: number; next: RollSimulation; rollHere: boolean };

/**
 * Roll at this level with all the gold, or buy the XP to the next level and roll what is left. The XP cost
 * is the real one for the level and the XP already earned (7 → 8 is 60 XP: 60 gold from 0 XP), not a flat
 * guess; a level the gold cannot buy is never recommended.
 */
export function compareRollOrLevel(
  level: number,
  currentXp: number,
  gold: number,
  here: RollSimulation,
  simulateAt: (level: number, gold: number) => RollSimulation,
): LevelComparison {
  const levelCost = goldToLevelUp(level, currentXp);
  if (levelCost === null) return { kind: 'maxLevel' };
  if (levelCost > gold) return { kind: 'cannotLevel', levelCost };
  const next = simulateAt(level + 1, gold - levelCost);
  return { kind: 'compare', levelCost, next, rollHere: here.final.p2Star >= next.final.p2Star };
}
