/**
 * Comp names are built from trait and champion names ("Ionic Spark Jinx Aurora"). For locales with a
 * localized entity table, swap each English entity name for the localized one (longest name first,
 * whole words only), so the comp title reads in the page's language with Riot's own names.
 * Pure: shared by the client (entity-locale.ts) and the server SEO renderer (page-seo.ts).
 */
import type { TftSetDataset } from '../../types/tft';

export type NameSwaps = ReadonlyArray<readonly [RegExp, string]>;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Swap list from a dataset whose `nameEn` fields still hold the English names.
 * @param localized apiName → localized name (undefined when the table has none)
 */
export function buildNameSwaps(dataset: TftSetDataset, localized: (apiName: string) => string | undefined): NameSwaps {
  const pairs = new Map<string, string>();
  for (const e of [...dataset.traits, ...dataset.champions]) {
    const en = e.nameEn;
    const loc = localized(e.apiName);
    if (en && loc && loc !== en && !pairs.has(en)) pairs.set(en, loc);
  }
  return [...pairs.entries()]
    .sort((a, b) => b[0].length - a[0].length)
    // The character before is matched and put back (swapNames), not looked behind: Safari before 16.4 cannot read `(?<!`
    .map(([en, loc]) => [new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(en)}(?![\\p{L}\\p{N}])`, 'gu'), loc] as const);
}

export function swapNames(text: string, swaps: NameSwaps): string {
  if (!text || !swaps.length) return text;
  let out = text;
  for (const [re, loc] of swaps) out = out.replace(re, (_match, before: string) => before + loc);
  return out;
}
