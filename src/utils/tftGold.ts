import { champById } from '../data/gameData';

export interface TftShopRarityPalette {
  border: string;
  barBg: string;
  pillBg: string;
  text: string;
  glow: string;
}

export const TFT_SHOP_RARITY: Record<number, TftShopRarityPalette> = {
  1: {
    border: '#7A8699',
    barBg: '#232936',
    pillBg: '#1B202B',
    text: '#E2E8F0',
    glow: 'rgba(122,134,153,0.28)',
  },
  2: {
    border: '#00A741',
    barBg: '#0B3A1E',
    pillBg: '#082A16',
    text: '#86EFAC',
    glow: 'rgba(0,167,65,0.32)',
  },
  3: {
    border: '#2C7FFC',
    barBg: '#0F2D5C',
    pillBg: '#0B2145',
    text: '#93C5FD',
    glow: 'rgba(44,127,252,0.34)',
  },
  4: {
    border: '#EF38FF',
    barBg: '#45104F',
    pillBg: '#330B3B',
    text: '#F5D0FE',
    glow: 'rgba(239,56,255,0.36)',
  },
  5: {
    border: '#F4B71A',
    barBg: '#4D3309',
    pillBg: '#382406',
    text: '#FEF08A',
    glow: 'rgba(244,183,26,0.40)',
  },
  // Cost 7: prismatic like the "Kim Cương" trait tier (see COST7_PRISMATIC in gameData)
  7: {
    border: '#CEB4FF',
    barBg: '#2E2448',
    pillBg: '#241B3A',
    text: '#E9DEFF',
    glow: 'rgba(206,180,255,0.45)',
  },
};

export function getTftShopRarity(cost: number): TftShopRarityPalette {
  if (cost <= 1) return TFT_SHOP_RARITY[1];
  return TFT_SHOP_RARITY[cost] ?? TFT_SHOP_RARITY[5];
}

export function getUnitGoldValue(cost: number, stars: 1 | 2 | 3 = 1): number {
  if (!cost || cost <= 0) return 0;
  return stars === 3 ? cost * 9 : stars === 2 ? cost * 3 : cost;
}

export function calculateBoardGoldCost(
  units: ReadonlyArray<{ champId: string; stars?: 1 | 2 | 3 }>
): number {
  let total = 0;
  for (const u of units) {
    const champ = champById.get(u.champId);
    if (!champ || champ.isSummon) continue;
    total += getUnitGoldValue(champ.cost, u.stars ?? 1);
  }
  return total;
}
