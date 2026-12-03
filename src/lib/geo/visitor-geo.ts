/**
 * First-visit defaults from the visitor's country (Cloudflare's `request.cf.country`).
 *
 * The Worker copies the country into a short-lived, script-readable cookie on every HTML response
 * (see withBrowserHtmlCaching in worker/index.ts), so the client can pick a language and a server
 * before its first render without an extra request. Crawlers get no cookie and are never redirected:
 * Googlebot crawls from US addresses, and an IP redirect would hide the Vietnamese root pages from it.
 */
import type { SiteLang } from '../seo/site-config';
import type { StatsRegion } from '../../types/tft';

export const COUNTRY_COOKIE = 'mt_cc';

/** Crawlers, link unfurlers and headless audit tools: they must see the URL's own language. */
const BOT_UA = /bot|crawl|spider|slurp|facebookexternalhit|embedly|preview|lighthouse|headless|pagespeed|inspectiontool|prerender/i;

export function isLikelyBot(userAgent: string | null | undefined): boolean {
  return !userAgent || BOT_UA.test(userAgent);
}

/** Two-letter ISO country, or null for unknown / Tor (`XX`, `T1`). */
export function normalizeCountry(raw: string | null | undefined): string | null {
  const cc = (raw || '').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(cc) && cc !== 'XX' ? cc : null;
}

const SPANISH = new Set(['ES', 'MX', 'AR', 'CO', 'CL', 'PE', 'VE', 'EC', 'GT', 'CU', 'BO', 'DO', 'HN', 'PY', 'SV', 'NI', 'CR', 'PA', 'UY']);

/** Site language for a country; English wherever we have no translation of our own. */
export function langForCountry(cc: string): SiteLang {
  if (cc === 'VN') return 'vi';
  if (cc === 'KR') return 'ko';
  if (cc === 'JP') return 'ja';
  if (cc === 'TW' || cc === 'HK' || cc === 'MO') return 'zh-tw';
  if (cc === 'TH') return 'th';
  if (cc === 'ID') return 'id';
  if (cc === 'BR' || cc === 'PT') return 'pt-br';
  if (SPANISH.has(cc)) return 'es';
  return 'en';
}

const EUROPE = new Set([
  'GB', 'IE', 'FR', 'DE', 'ES', 'PT', 'IT', 'NL', 'BE', 'LU', 'CH', 'AT', 'DK', 'NO', 'SE', 'FI', 'IS',
  'PL', 'CZ', 'SK', 'HU', 'RO', 'BG', 'GR', 'HR', 'SI', 'RS', 'BA', 'ME', 'MK', 'AL', 'EE', 'LV', 'LT',
  'MT', 'CY', 'UA', 'MD',
]);

/** Riot server for a country; GLOBAL when the site has no server for it. */
export function regionForCountry(cc: string): StatsRegion {
  if (cc === 'VN') return 'VN2';
  if (cc === 'KR') return 'KR';
  if (cc === 'JP') return 'JP1';
  if (cc === 'US' || cc === 'CA') return 'NA1';
  if (cc === 'AU' || cc === 'NZ') return 'OC1';
  if (EUROPE.has(cc)) return 'EUW1';
  return 'GLOBAL';
}

/** The visitor's country from the Worker's cookie (null for bots, local dev, or no cookie). */
export function readVisitorCountry(): string | null {
  if (typeof document === 'undefined' || isLikelyBot(navigator.userAgent)) return null;
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${COUNTRY_COOKIE}=([A-Za-z0-9]{2})`));
  return normalizeCountry(match?.[1]);
}
