/**
 * Central SEO / brand configuration.
 * Brand name and production origin live here so a rename or domain switch is a one-line change.
 */
import { SOCIAL_CHANNEL_URLS } from '../social-channels';

/** Brand suffix in <title> ("… | MetaTFT.cc") and og:site_name. */
export const BRAND_NAME = 'MetaTFT.cc';

/** Entity name in WebSite / Organization JSON-LD. */
export const SITE_ENTITY_NAME = 'MetaTFT.cc';

/**
 * Other names of this entity. Not "MetaTFT" / "Meta TFT": those are metatft.com, a different site —
 * claiming them told Google (and AI answers) the two are one entity, and the 4K+ impressions they
 * brought were people looking for metatft.com (CTR 0.2%, GSC 08/12/2026).
 */
// The "cc" spellings people type (GSC 06–12/12: "meta tft.cc" 59 impressions at ~6, "metatft cc" 11 at ~3) so
// Google ties them to this site (13/12/2026: "meta tft.cc" had dropped off page one) — still never bare "MetaTFT"
// Never the bare domain in lowercase: Google reads "metatft.cc" in alternateName as "showing the domain is fine" (its
// site-names doc); results showed "metatft.cc" instead of the name MetaTFT.cc (owner 24/12/2026)
export const SITE_ALTERNATE_NAMES: readonly string[] = ['metatft cc', 'Meta TFT CC', 'Meta TFT.cc', 'Meta ĐTCL'];

/** Organization.disambiguatingDescription: what this site is, and what it is not. */
export const SITE_DISAMBIGUATION: Record<'vi' | 'en', string> = {
  vi: 'Trang thống kê Đấu Trường Chân Lý độc lập tại tên miền metatft.cc, không liên quan tới metatft.com và không được Riot Games bảo trợ.',
  en: 'Independent Teamfight Tactics stats site at metatft.cc; not affiliated with metatft.com and not endorsed by Riot Games.',
};

/**
 * Public profiles of this site (Organization.sameAs). Add each official social page here when it is
 * created: Google uses them to tie brand searches to this entity. Community channels come from
 * lib/social-channels.ts, so a channel added there lands here too.
 */
// Instagram is linked to the Facebook Page (cross-posted reels) but has no footer button: listed here only
export const SITE_SAME_AS: readonly string[] = ['https://github.com/dangdinh87/metatft-web', ...SOCIAL_CHANNEL_URLS, 'https://www.instagram.com/metatft.cc/'];

/**
 * Production origin (no trailing slash). Canonicals, hreflang, sitemap and OG URLs always use it,
 * so previews/workers.dev never compete with the real domain. The Worker's SITE_URL env var
 * overrides it; set it to '' to fall back to the request origin.
 */
export const DEFAULT_SITE_ORIGIN = 'https://metatft.cc';

/**
 * Site locales. Vietnamese lives at the root; every other locale gets a path prefix ("/ko/...").
 * Entity names (champions, traits, items, augments) only exist in VI and EN for the current set,
 * so each locale declares which of those it borrows (`contentLang`).
 */
export type SiteLang = 'vi' | 'en' | 'ko' | 'ja' | 'zh-tw' | 'th' | 'id' | 'pt-br' | 'es';

/** Languages the game dataset is localized in. */
export type ContentLang = 'vi' | 'en';

export const SITE_LANGS: readonly SiteLang[] = ['vi', 'en', 'ko', 'ja', 'zh-tw', 'th', 'id', 'pt-br', 'es'];

export interface LocaleMeta {
  /** BCP-47 value for <link hreflang> */
  hreflang: string;
  /** <html lang> */
  htmlLang: string;
  /** og:locale */
  ogLocale: string;
  /** Name shown in the language picker */
  nativeName: string;
  /** Short code shown in the navbar */
  shortLabel: string;
  /** Which dataset language supplies entity names / descriptions */
  contentLang: ContentLang;
  /**
   * Whether Google may index this locale (it then appears in hreflang + sitemap). Requires localized
   * game data for the live set (src/data/i18n/set{N}/{locale}.json via scripts/build-entity-locales.mjs);
   * without it pages would be half English, so set false for such a locale.
   */
  indexable: boolean;
}

export const LOCALES: Record<SiteLang, LocaleMeta> = {
  vi: { hreflang: 'vi-VN', htmlLang: 'vi', ogLocale: 'vi_VN', nativeName: 'Tiếng Việt', shortLabel: 'VI', contentLang: 'vi', indexable: true },
  en: { hreflang: 'en', htmlLang: 'en', ogLocale: 'en_US', nativeName: 'English', shortLabel: 'EN', contentLang: 'en', indexable: true },
  ko: { hreflang: 'ko', htmlLang: 'ko', ogLocale: 'ko_KR', nativeName: '한국어', shortLabel: 'KO', contentLang: 'en', indexable: true },
  ja: { hreflang: 'ja', htmlLang: 'ja', ogLocale: 'ja_JP', nativeName: '日本語', shortLabel: 'JA', contentLang: 'en', indexable: true },
  'zh-tw': { hreflang: 'zh-Hant-TW', htmlLang: 'zh-Hant-TW', ogLocale: 'zh_TW', nativeName: '繁體中文', shortLabel: '繁中', contentLang: 'en', indexable: true },
  th: { hreflang: 'th', htmlLang: 'th', ogLocale: 'th_TH', nativeName: 'ไทย', shortLabel: 'TH', contentLang: 'en', indexable: true },
  id: { hreflang: 'id', htmlLang: 'id', ogLocale: 'id_ID', nativeName: 'Bahasa Indonesia', shortLabel: 'ID', contentLang: 'en', indexable: true },
  'pt-br': { hreflang: 'pt-BR', htmlLang: 'pt-BR', ogLocale: 'pt_BR', nativeName: 'Português (BR)', shortLabel: 'PT', contentLang: 'en', indexable: true },
  es: { hreflang: 'es', htmlLang: 'es', ogLocale: 'es_ES', nativeName: 'Español', shortLabel: 'ES', contentLang: 'en', indexable: true },
};

/** Players with at least this many games in our DB get an indexable /players/… page. */
export const PLAYER_INDEX_MIN_GAMES = 5;

/**
 * Only the this-many most active players (by games in our DB) are indexable and in the sitemap.
 * A profile is a short list of numbers: Google crawled ~1,100 of them and indexed none ("Crawled –
 * currently not indexed"), and a mass of thin pages drags down how it rates the whole site. The
 * rest still render for visitors, as noindex.
 */
export const PLAYER_INDEX_LIMIT = 100;

/** Locales that appear in hreflang + sitemap. */
export const INDEXABLE_LANGS: readonly SiteLang[] = SITE_LANGS.filter((l) => LOCALES[l].indexable);

/** URL prefix per language. Vietnamese is the default (root) locale. */
export const LANG_PATH_PREFIX: Record<SiteLang, string> = Object.fromEntries(
  SITE_LANGS.map((l) => [l, l === 'vi' ? '' : `/${l}`])
) as Record<SiteLang, string>;

export function isSiteLang(value: string | null | undefined): value is SiteLang {
  return value != null && (SITE_LANGS as readonly string[]).includes(value);
}

/** Locale from a URL pathname: "/ko/champions/ahri" → "ko", anything unprefixed → "vi". */
export function langFromPathname(pathname: string): SiteLang {
  const first = pathname.split('/')[1]?.toLowerCase() ?? '';
  return first !== 'vi' && isSiteLang(first) ? first : 'vi';
}

/** Same path under another locale: swapLocalePrefix('/ko/stats', 'ja') → '/ja/stats'. */
export function swapLocalePrefix(pathname: string, next: SiteLang): string {
  const current = langFromPathname(pathname);
  const rest = current === 'vi' ? pathname : pathname.slice(LANG_PATH_PREFIX[current].length) || '/';
  return `${LANG_PATH_PREFIX[next]}${rest === '/' ? '' : rest}` || '/';
}

/** Dataset language for a locale (entity names, ability text). */
export function contentLangOf(lang: SiteLang): ContentLang {
  return LOCALES[lang].contentLang;
}

/** Normalizes an origin string: strips trailing slashes, returns '' when invalid. */
export function normalizeOrigin(raw: string | undefined | null): string {
  if (!raw) return '';
  try {
    const u = new URL(raw);
    return `${u.protocol}//${u.host}`;
  } catch {
    return '';
  }
}
