/// <reference types="vite/client" />
/**
 * Inline UI copy for components: `tx('English text', 'Văn bản tiếng Việt')`.
 *
 * - locale "vi" → Vietnamese argument, "en" → English argument.
 * - every other locale → its phrasebook entry keyed by the exact English text, or English when the
 *   phrase is not translated yet.
 * - Variables use {placeholders}: `tx('{n} games', '{n} trận', { n: count })`.
 *
 * Phrasebooks (src/lib/i18n/phrasebook/{locale}.ts) are generated from the English arguments of
 * every tx() call (scripts/extract-tx-phrases.mjs) and loaded lazily, only for the active locale.
 * Client-only module (uses import.meta.glob) — server/Worker code must not import it.
 */
import { langFromPathname, type SiteLang } from '../seo/site-config';

export type TxParams = Record<string, string | number>;

const books: Partial<Record<SiteLang, Record<string, string>>> = {};

let activeLocale: SiteLang =
  typeof window !== 'undefined' ? langFromPathname(window.location.pathname) : 'vi';

/** Called by LanguageProvider whenever the locale changes (before children render). */
export function setActiveLocale(locale: SiteLang): void {
  activeLocale = locale;
}

function fill(template: string, params?: TxParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    params[key] !== undefined ? String(params[key]) : match
  );
}

export function tx(en: string, vi: string, params?: TxParams): string {
  const locale = activeLocale;
  const raw = locale === 'vi' ? vi : locale === 'en' ? en : books[locale]?.[en] ?? en;
  return fill(raw, params);
}

/** Copy for surfaces that explicitly offer an interactive interface in Vietnamese and English. */
export function txViEn(en: string, vi: string, params?: TxParams): string {
  return fill(activeLocale === 'vi' ? vi : en, params);
}

/** The active locale's translation of a phrase, for text built outside components (home-faq.ts); undefined → English */
export function phraseOf(en: string): string | undefined {
  return books[activeLocale]?.[en];
}

const loaders = import.meta.glob<{ PHRASEBOOK: Record<string, string> }>('./phrasebook/*.ts');

/** Loads the phrasebook for a locale once. Resolves immediately for vi/en or missing books. */
export async function loadPhrasebook(locale: SiteLang): Promise<void> {
  if (locale === 'vi' || locale === 'en' || books[locale]) return;
  const load = loaders[`./phrasebook/${locale}.ts`];
  if (!load) return;
  try {
    books[locale] = (await load()).PHRASEBOOK;
  } catch {
    // Network hiccup: fall back to English text for this session
  }
}
