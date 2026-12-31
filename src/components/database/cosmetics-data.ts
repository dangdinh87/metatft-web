/**
 * The "Vũ trụ ĐTCL" collection data (src/data/tft-cosmetics.json, built by scripts/build-tft-cosmetics.mjs): its types,
 * the lazy import, and the labels the list and the detail dialog share.
 */
import { tx } from '../../lib/i18n/tx';

export type Kind = 'legend' | 'chibi' | 'breakout';
export type CollectionKind = 'tacticians' | 'arenas' | 'booms' | 'portals';

export interface CosmeticEntry {
  id: number;
  name: string;
  nameEn: string;
  desc: string;
  descEn: string;
  rarity: string;
  icon: string;
  /** A larger picture for the detail dialog (portals) */
  iconLarge?: string;
  kind?: string;
  series?: string;
  seriesEn?: string;
  /** Month it first appeared in the game data ("2026-11"), "before-2023", or empty when unknown */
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
  portals: CosmeticEntry[];
}

/** One import for every mount: the chunk is fetched once per page load */
let loading: Promise<CosmeticsData> | null = null;
export const loadCosmetics = () => (loading ??= import('../../data/tft-cosmetics.json').then((m) => m.default as CosmeticsData));
/** Riot's names in the other site languages: id → [name, description(, arena series)] per collection */
export type CosmeticNames = Record<'t' | 'a' | 'b' | 'p', Record<string, [string, string, string?]>>;
const NAME_FILES = import.meta.glob<{ default: CosmeticNames }>('../../data/cosmetics-i18n/*.json');
const namesLoading = new Map<string, Promise<CosmeticNames | null>>();
/** The locale's names (ko, ja, zh-tw, th, id, pt-br, es); null for vi / en, which the main file carries */
export function loadCosmeticNames(locale: string): Promise<CosmeticNames | null> {
  const load = NAME_FILES[`../../data/cosmetics-i18n/${locale}.json`];
  if (!load) return Promise.resolve(null);
  if (!namesLoading.has(locale)) namesLoading.set(locale, load().then((m) => m.default, () => (namesLoading.delete(locale), null)));
  return namesLoading.get(locale)!;
}
export const NAME_KEY: Record<CollectionKind, 't' | 'a' | 'b' | 'p'> = { tacticians: 't', arenas: 'a', booms: 'b', portals: 'p' };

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
