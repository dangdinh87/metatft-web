/**
 * UI dictionaries for locales beyond the built-in VI/EN ones in LanguageContext.
 * Lookup order in t(): locale dictionary → content-language (VI/EN) dictionary → VI → key.
 */
import type { SiteLang } from '../../seo/site-config';
import type { TranslationKey } from '../LanguageContext';
import { JA_DICTIONARY } from './ja';
import { KO_DICTIONARY } from './ko';
import { ES_DICTIONARY } from './es';
import { ID_DICTIONARY } from './id';
import { PT_BR_DICTIONARY } from './pt-br';
import { TH_DICTIONARY } from './th';
import { ZH_TW_DICTIONARY } from './zh-tw';

export const EXTRA_DICTIONARIES: Partial<Record<SiteLang, Partial<Record<TranslationKey, string>>>> = {
  ko: KO_DICTIONARY,
  ja: JA_DICTIONARY,
  'zh-tw': ZH_TW_DICTIONARY,
  th: TH_DICTIONARY,
  id: ID_DICTIONARY,
  'pt-br': PT_BR_DICTIONARY,
  es: ES_DICTIONARY,
};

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
