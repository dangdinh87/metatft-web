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
    border: '#11B288',
    barBg: '#0E3B30',
    pillBg: '#0A2C24',
    text: '#6EE7B7',
    glow: 'rgba(17,178,136,0.32)',
  },
  3: {
    border: '#207AC7',
    barBg: '#103256',
    pillBg: '#0C2540',
    text: '#93C5FD',
    glow: 'rgba(32,122,199,0.34)',
  },
  4: {
    border: '#C440DA',
    barBg: '#3D134B',
    pillBg: '#2D0E38',
    text: '#F5D0FE',
    glow: 'rgba(196,64,218,0.36)',
  },
  5: {
    border: '#FFB93B',
    barBg: '#4D3309',
    pillBg: '#382406',
    text: '#FEF08A',
    glow: 'rgba(255,185,59,0.40)',
  },
  // Cost 7: pearl frame + blue-violet bar, like the in-game shop card (see COST_HUES[7])
  7: {
    border: '#ECE8D2',
    barBg: '#2B3470',
    pillBg: '#20264D',
    text: '#DCE3FF',
    glow: 'rgba(122,144,240,0.45)',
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
