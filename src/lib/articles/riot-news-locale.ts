/**
 * Riot's TFT news site locale for each site language, shared by the Worker (feed of official news)
 * and the /news page (its "more on Riot's site" link). Spanish follows es-mx, like the Set 19 names.
 */
import type { SiteLang } from '../seo/site-config';

export const RIOT_NEWS_ORIGIN = 'https://teamfighttactics.leagueoflegends.com';

export const RIOT_NEWS_LOCALE: Record<SiteLang, string> = {
  vi: 'vi-vn',
  en: 'en-us',
  ko: 'ko-kr',
  ja: 'ja-jp',
  'zh-tw': 'zh-tw',
  th: 'th-th',
  id: 'id-id',
  'pt-br': 'pt-br',
  es: 'es-mx',
};

/** Riot's TFT news index in the reader's language. */
export function riotNewsIndexUrl(lang: SiteLang): string {
  return `${RIOT_NEWS_ORIGIN}/${RIOT_NEWS_LOCALE[lang]}/news/`;
}
