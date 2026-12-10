/**
 * Choncc's reply language when the question's script says nothing (reply-language.ts returns null for
 * plain Latin text): the language of the page the reader is on. Before this the widget sent only
 * 'vi' | 'en', so a reader on /es, /pt-br or /id got answers in English or Vietnamese (audit P2-32).
 *
 * vi and en need no instruction (the prompt's own vi/en rule covers them), so they map to null.
 */
import { isSiteLang, type SiteLang } from '../seo/site-config';

export interface LocaleReplyLanguage {
  /** BCP-47-ish code, for logs and tests */
  code: string;
  /** Name the model is told to reply in, with the endonym so it cannot drift */
  name: string;
  /** Unicode scripts the reply is written in besides Latin: the stream filter keeps them (llm-stream-utils) */
  scripts: string[];
}

const BY_LOCALE: Partial<Record<SiteLang, LocaleReplyLanguage>> = {
  ko: { code: 'ko', name: 'Korean (한국어)', scripts: ['Hangul'] },
  ja: { code: 'ja', name: 'Japanese (日本語)', scripts: ['Hiragana', 'Katakana', 'Han'] },
  'zh-tw': { code: 'zh-TW', name: 'Traditional Chinese (繁體中文)', scripts: ['Han'] },
  th: { code: 'th', name: 'Thai (ภาษาไทย)', scripts: ['Thai'] },
  id: { code: 'id', name: 'Indonesian (Bahasa Indonesia)', scripts: [] },
  'pt-br': { code: 'pt-BR', name: 'Brazilian Portuguese (português do Brasil)', scripts: [] },
  es: { code: 'es', name: 'Spanish (español)', scripts: [] },
};

/** The site locale a request names, or null when it names none (older widgets send only lang 'vi' | 'en'). */
export function parsePageLocale(raw: unknown): SiteLang | null {
  return typeof raw === 'string' && isSiteLang(raw.toLowerCase()) ? (raw.toLowerCase() as SiteLang) : null;
}

/** Reply language for a page locale; null for vi/en (handled by the prompt's default rule). */
export function pageLocaleReplyLanguage(locale: SiteLang): LocaleReplyLanguage | null {
  return BY_LOCALE[locale] ?? null;
}
