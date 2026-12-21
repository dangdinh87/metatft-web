/**
 * The "Vũ trụ ĐTCL" collection data (src/data/tft-cosmetics.json, built by scripts/build-tft-cosmetics.mjs): its types,
 * the lazy import, and the labels the list and the detail dialog share.
 */
import { tx } from '../../lib/i18n/tx';

export type Kind = 'legend' | 'chibi' | 'breakout';
export type CollectionKind = 'tacticians' | 'arenas' | 'booms';

export interface CosmeticEntry {
  id: number;
  name: string;
  nameEn: string;
  desc: string;
  descEn: string;
  rarity: string;
  icon: string;
  kind?: string;
  series?: string;
  seriesEn?: string;
  /** Month it first appeared in the game data ("2026-11"), or "before-2023" */
  since: string;
  /** Levels merged into one entry (Little Legend stars, evolving booms) */
  stars?: number;
  /** Each level's picture, level 1 first */
  levelIcons?: string[];
}
export interface CosmeticsData {
  builtAt: string;
  tacticians: CosmeticEntry[];
  arenas: CosmeticEntry[];
  booms: CosmeticEntry[];
}

/** One import for every mount: the chunk is fetched once per page load */
let loading: Promise<CosmeticsData> | null = null;
export const loadCosmetics = () => (loading ??= import('../../data/tft-cosmetics.json').then((m) => m.default as CosmeticsData));
/** After a failed load, let the next mount try again */
export const resetCosmeticsLoad = () => {
  loading = null;
};

export const KIND_LABEL: Record<Kind, () => string> = {
  legend: () => tx('Little Legend', 'Linh Thú'),
  chibi: () => tx('Chibi', 'Tí Nị'),
  breakout: () => tx('Unbound', 'Đột Phá'),
};

/** "2026-11" → "11/2026"; "before-2023" → the label */
export const sinceLabel = (since: string) => {
  if (since === 'before-2023') return tx('Before 2023', 'Trước 2023');
  const [y, m] = since.split('-');
  return y && m ? `${m}/${y}` : '';
};
export const yearOf = (since: string) => (since === 'before-2023' ? 'pre' : since.slice(0, 4));
