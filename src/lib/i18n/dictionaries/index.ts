/**
 * UI dictionaries for locales beyond the built-in VI/EN ones in LanguageContext.
 * Lookup order in t(): locale dictionary → content-language (VI/EN) dictionary → VI → key.
 */
import type { SiteLang } from '../../seo/site-config';
import type { TranslationKey } from '../LanguageContext';

type ExtraDictionary = Partial<Record<TranslationKey, string>>;

/**
 * One chunk per locale, fetched at boot for the page's locale only (main.tsx awaits it before the
 * first render). The locale never changes inside a document: switching language is a navigation.
 */
const LOADERS: Partial<Record<SiteLang, () => Promise<ExtraDictionary>>> = {
  ko: () => import('./ko').then((m) => m.KO_DICTIONARY),
  ja: () => import('./ja').then((m) => m.JA_DICTIONARY),
  'zh-tw': () => import('./zh-tw').then((m) => m.ZH_TW_DICTIONARY),
  th: () => import('./th').then((m) => m.TH_DICTIONARY),
  id: () => import('./id').then((m) => m.ID_DICTIONARY),
  'pt-br': () => import('./pt-br').then((m) => m.PT_BR_DICTIONARY),
  es: () => import('./es').then((m) => m.ES_DICTIONARY),
};

const loaded: Partial<Record<SiteLang, ExtraDictionary>> = {};

/** Loads the UI dictionary for a locale once. Resolves at once for vi/en (built in). */
export async function loadExtraDictionary(locale: SiteLang): Promise<void> {
  const load = LOADERS[locale];
  if (!load || loaded[locale]) return;
  try {
    loaded[locale] = await load();
  } catch {
    // Network hiccup: keys fall back to the VI/EN dictionaries for this session
  }
}

/** The loaded dictionary for a locale (undefined for vi/en or before loadExtraDictionary). */
export function extraDictionary(locale: SiteLang): ExtraDictionary | undefined {
  return loaded[locale];
}

/**
 * The extra dictionaries spell out the set number and name of the set they were written for. When a
 * different set (or a PBE/archived one) is active, these keys fall back to the VI/EN dictionaries,
 * which follow the active set, instead of naming the wrong set.
 */
export const EXTRA_DICTIONARIES_SET = 19;
export const SET_SPECIFIC_KEYS: ReadonlySet<string> = new Set([
  'nav.database',
  'footer.tagline',
  'set18.name',
  'set18.fullTitle',
  'sync.bootstrap',
  'cmd.sectionComps',
  'cmd.sectionChamps',
  'cmd.sectionWisps',
  'comps.title',
  'db.sub.wisps',
]);
