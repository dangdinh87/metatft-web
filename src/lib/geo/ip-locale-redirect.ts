/**
 * First-visit language move by IP country (main.tsx), as a pure rule so it is tested
 * (scripts/test-ip-locale-redirect.ts).
 *
 * Audit 10/12/2026 P2-31: a Vietnamese reader abroad (a Zalo link opened in Japan) was moved from
 * /comps/... to /ja/comps/... by the IP alone. A browser or app that says it reads Vietnamese is never
 * moved: the country only picks the language for visitors who gave no language signal of their own.
 *
 * The other way round (26/12/2026): Google answers searches from Vietnam with /en (28% of its visits from
 * Vietnam landed there, 19–26/12). A reader in Vietnam whose browser reads Vietnamese and who never picked a
 * language goes to the Vietnamese page. Both signals are required, so a foreigner in Vietnam and a Vietnamese
 * reader abroad keep the page they opened.
 */
import { langForCountry, regionForCountry } from './visitor-geo';
import type { StatsRegion } from '../../types/tft';
import { langFromPathname, swapLocalePrefix, type SiteLang } from '../seo/site-config';

export interface IpLocaleInput {
  pathname: string;
  search: string;
  /** localStorage 'metatft_lang' (an explicit pick); `undefined` when storage is blocked */
  savedLang: string | null | undefined;
  /** Visitor country from the Worker cookie (null for bots / unknown) */
  country: string | null;
  /** navigator.languages (or [navigator.language]) */
  languages: readonly string[];
  userAgent: string;
}

/** The browser or the in-app webview says the reader uses Vietnamese (Zalo puts its UI language in the UA). */
export function readsVietnamese(languages: readonly string[], userAgent: string): boolean {
  return languages.some((l) => /^vi(?:-|$)/i.test(String(l).trim())) || /ZaloLanguage\/(?:vn|vi)\b/i.test(userAgent);
}

/** The locale to move to, or null to stay on the URL's own language. */
export function ipLocaleTarget(input: IpLocaleInput): SiteLang | null {
  const { pathname, search, savedLang, country, languages, userAgent } = input;
  if (new URLSearchParams(search).has('lang')) return null;
  // An explicit choice wins; blocked storage means we cannot tell, so stay
  if (savedLang === undefined || savedLang) return null;
  if (!country) return null;
  if (langFromPathname(pathname) !== 'vi') {
    return country === 'VN' && readsVietnamese(languages, userAgent) ? 'vi' : null;
  }
  const lang = langForCountry(country);
  if (lang === 'vi') return null;
  if (readsVietnamese(languages, userAgent)) return null;
  return lang;
}

/** Full URL to replace the current one with, or null. */
export function ipLocaleRedirectUrl(href: string, input: IpLocaleInput): string | null {
  const lang = ipLocaleTarget(input);
  if (!lang) return null;
  const url = new URL(href);
  url.pathname = swapLocalePrefix(input.pathname, lang);
  return url.toString();
}

/**
 * Stats server for a visitor who never picked one (no ?region=, nothing saved). A reader whose browser or
 * webview reads Vietnamese gets VN2 wherever the IP is (P2-31: a Zalo link opened in Japan showed JP1);
 * otherwise the IP country's server, and VN2 when the country is unknown (bots).
 */
export function defaultRegionForVisitor(country: string | null, languages: readonly string[], userAgent: string): StatsRegion {
  if (readsVietnamese(languages, userAgent)) return 'VN2';
  return country ? regionForCountry(country) : 'VN2';
}
