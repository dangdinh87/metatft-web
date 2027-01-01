/**
 * Comp names are built from trait and champion names ("Ionic Spark Jinx Aurora"). For locales with a
 * localized entity table, swap each English entity name for the localized one (longest name first,
 * whole words only), so the comp title reads in the page's language with Riot's own names.
 * Pure: shared by the client (entity-locale.ts) and the server SEO renderer (page-seo.ts).
 */
import type { TftSetDataset } from '../../types/tft';

/** English name → the locale's name, longest first. `re` is built the first time a text holds `en`. */
export type NameSwaps = Array<{ en: string; loc: string; re?: RegExp }>;

/**
 * Words the engine writes into a comp's subtitle (meta-engine.ts), as each language's pages say them:
 * "Carries: Gwen, Zeri, Vi" (also seo-copy carriesText) and "Gwen & Zeri • Found in ranked games".
 */
const ENGINE_WORDS: Record<string, Record<string, string>> = {
  ko: { Carries: '메인 딜러', 'Found in ranked games': '랭크 게임에서 발견' },
  ja: { Carries: 'キャリー', 'Found in ranked games': 'ランク戦で発見' },
  'zh-tw': { Carries: '主力', 'Found in ranked games': '來自積分對局' },
  th: { Carries: 'ตัวแครี่', 'Found in ranked games': 'พบในเกมแรงค์' },
  id: { Carries: 'Carry', 'Found in ranked games': 'Ditemukan di game ranked' },
  'pt-br': { Carries: 'Carregadores', 'Found in ranked games': 'Encontrada em partidas ranqueadas' },
  es: { 'Found in ranked games': 'Vista en partidas clasificatorias' },
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Swap list from a dataset whose `nameEn` fields still hold the English names.
 * @param localized apiName → localized name (undefined when the table has none)
 * @param locale adds the locale's ENGINE_WORDS
 */
export function buildNameSwaps(dataset: TftSetDataset, localized: (apiName: string) => string | undefined, locale = ''): NameSwaps {
  const pairs = new Map<string, string>(Object.entries(ENGINE_WORDS[locale] ?? {}));
  for (const e of [...dataset.traits, ...dataset.champions]) {
    const en = e.nameEn;
    const loc = localized(e.apiName);
    if (en && loc && loc !== en && !pairs.has(en)) pairs.set(en, loc);
  }
  return [...pairs.entries()].sort((a, b) => b[0].length - a[0].length).map(([en, loc]) => ({ en, loc }));
}

/**
 * A comp name holds 2–3 of the ~140 names: only those run a pattern (each text used to run all of them, 0.3 s of
 * every cold Korean or Japanese page). `includes` and the pattern are both case-sensitive, so skipping changes nothing.
 */
export function swapNames(text: string, swaps: NameSwaps): string {
  if (!text || !swaps.length) return text;
  let out = text;
  for (const swap of swaps) {
    if (!out.includes(swap.en)) continue;
    // The character before is matched and put back, not looked behind: Safari before 16.4 cannot read `(?<!`
    swap.re ??= new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(swap.en)}(?![\\p{L}\\p{N}])`, 'gu');
    out = out.replace(swap.re, (_match, before: string) => before + swap.loc);
  }
  return out;
}
