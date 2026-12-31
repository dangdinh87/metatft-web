import { RANK_BRACKETS, type RankBracket } from '../rank-brackets';
import { parseRankSet, rankSetParam } from '../rank-set';
import { parseSitePath } from '../seo/site-routes';
import { regionFromUrlParam, regionToUrlParam } from '../../types/tft';

/**
 * `href` with the server and rank of the page being left, where it names none. App.tsx reads a page URL without them as
 * the default server and ranks, so an in-app link that left them out switched a player on Korea to Việt Nam.
 */
export function keepViewFilters(href: string, currentSearch: string): string {
  const hashAt = href.indexOf('#');
  const hash = hashAt < 0 ? '' : href.slice(hashAt);
  const [pathname, query = ''] = (hashAt < 0 ? href : href.slice(0, hashAt)).split('?');
  const current = new URLSearchParams(currentSearch);
  const own = new URLSearchParams(query);
  const kept = new URLSearchParams();
  const region = regionFromUrlParam(current.get('region'));
  // A profile's path carries its own server
  if (region && !own.has('region') && !parseSitePath(pathname)?.player) {
    const value = regionToUrlParam(region);
    if (value) kept.set('region', value);
  }
  if (!own.has('ranks') && !own.has('tier')) {
    const ranks = parseRankSet(current.get('ranks'));
    const tier = current.get('tier')?.toUpperCase();
    if (ranks) kept.set('ranks', rankSetParam(ranks));
    else if (tier && RANK_BRACKETS.includes(tier as RankBracket)) kept.set('tier', tier);
  }
  const search = [kept.toString(), query].filter(Boolean).join('&');
  return `${pathname}${search ? `?${search}` : ''}${hash}`;
}
