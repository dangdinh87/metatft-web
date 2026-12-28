import type { AugmentTier } from '../../lib/cheat-sheet/cheat-sheet-data';
import { tx } from '../../lib/i18n/tx';

export const AUGMENT_TIER_COLOR: Record<AugmentTier, string> = { silver: '#C3CAD6', gold: '#F5C451', prismatic: '#CEB4FF' };
export const augmentTierLabel = (tier: AugmentTier) =>
  tier === 'silver' ? tx('Silver', 'Bạc') : tier === 'gold' ? tx('Gold', 'Vàng') : tx('Prismatic', 'Kim Cương');
