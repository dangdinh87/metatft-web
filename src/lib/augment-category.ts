/** What an augment is about, and the word each language's pages use for it. */
import type { Augment } from '../types/tft';
import { tx } from './i18n/tx';

export type AugmentCategory = 'economy' | 'items' | 'combat' | 'traits';

/** From the data's own English word: no language's table writes over it */
export function augmentCategory(aug: Pick<Augment, 'category' | 'categoryEn'>): AugmentCategory {
  const raw = (aug.categoryEn || aug.category || '').toLowerCase();
  if (raw.includes('econ') || raw.includes('kinh tế')) return 'economy';
  if (raw.includes('item') || raw.includes('trang bị')) return 'items';
  if (raw.includes('trait') || raw.includes('tộc')) return 'traits';
  return 'combat';
}

export function augmentCategoryLabel(aug: Pick<Augment, 'category' | 'categoryEn'>): string {
  switch (augmentCategory(aug)) {
    case 'economy': return tx('Economy', 'Kinh tế');
    case 'items': return tx('Items', 'Trang bị');
    case 'traits': return tx('Traits', 'Tộc/Hệ');
    default: return tx('Combat', 'Giao tranh');
  }
}
