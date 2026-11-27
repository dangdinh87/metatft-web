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
