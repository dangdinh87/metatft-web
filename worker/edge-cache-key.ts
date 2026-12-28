/**
 * Canonical URLs for the edge cache (audit P1-1 #2).
 *
 * Cache keys used to be the raw request URL, so `?cb=…`, `utm_*`, `fbclid`, Zalo's `zarsrc` or an unused
 * `lang` made a new key: every variant missed, re-read D1 and was stored again (SSR copies 24 h). Now:
 *
 * - The cached GET APIs get a URL with only the parameters their handler reads, normalized the way the
 *   handler parses them (region / rank / language / type), in a fixed order. handleFetch swaps the request
 *   for this URL before routing, so the handler and the cache key see the same thing by construction.
 *   A value the handler rejects is kept as sent: it answers 400, which is never stored.
 * - Page HTML is keyed by the path plus the few parameters a server render reads (share links, a comp
 *   page's server / set), normalized the same way; the render itself is given that URL.
 */
import { DEFAULT_RANK_BRACKET, parseRankBracket } from '../src/lib/rank-brackets';
import { parseRankSet, rankSetParam } from '../src/lib/rank-set';
import { parseRegionCode, parseStatsRegion } from '../src/lib/riot/client';
import { SITE_LANGS } from '../src/lib/seo/site-config';
import { INSIGHTS_PATH } from '../src/lib/stats/insights-api';
import { normalizeOgShareParams } from '../src/lib/og/renderOgCard';
import { SETS } from '../src/data/set-registry';
import { regionFromUrlParam, regionToUrlParam } from '../src/types/tft';

/** Parameter value → canonical value; null drops the parameter (absent = the handler's default). */
type Normalize = (value: string) => string | null;

/** Server or GLOBAL, as parseStatsRegion reads it (absent = GLOBAL) */
const statsRegion: Normalize = (v) => parseStatsRegion(v) ?? v;
/** One server, as parseRegionCode(…, 'VN2') reads it (absent = VN2) */
const serverRegion: Normalize = (v) => parseRegionCode(v, 'VN2') ?? v;
/** Rank bracket (`tier`): parseRankBracket, the default bracket dropped */
const bracket: Normalize = (v) => {
  const b = parseRankBracket(v);
  return b === DEFAULT_RANK_BRACKET ? null : b;
};
/** Free rank pick (`ranks`): canonical "4,7"; dropped when empty or invalid (the handler ignores it then) */
const rankSet: Normalize = (v) => {
  const levels = parseRankSet(v);
  return levels ? rankSetParam(levels) : null;
};
/** Handlers that only know 'en' and 'vi' (default) */
const langEn: Normalize = (v) => (v === 'en' ? 'en' : null);
/** Handlers that read any site language (newsLang): unknown and 'vi' mean 'vi' */
const siteLang: Normalize = (v) => ((SITE_LANGS as readonly string[]).includes(v) && v !== 'vi' ? v : null);
/** /api/tft/stats `type`: units (default) / items / traits / augments */
const statsType: Normalize = (v) => {
  const t = v.toLowerCase();
  return t === 'items' || t === 'traits' || t === 'augments' ? t : null;
};
const trimmed: Normalize = (v) => v.trim() || null;
/** Read verbatim by the handler (it validates the value itself) */
const asSent: Normalize = (v) => (v === '' ? null : v);

/** Parameters each edge-cached GET API reads. Anything else in the query is dropped. */
const API_PARAMS: Record<string, Record<string, Normalize>> = {
  '/api/tft/comps': { lang: langEn, ranks: rankSet, region: statsRegion, tier: bracket },
  // `lang` is sent by the client but not read: one copy for every language
  '/api/tft/stats': { region: statsRegion, tier: bracket, type: statsType, withItem: trimmed, withTrait: trimmed, withUnit: trimmed },
  [INSIGHTS_PATH]: {
    augment: asSent,
    item: asSent,
    kind: asSent,
    patch: asSent,
    region: statsRegion,
    tier: bracket,
    unit: asSent,
    units: asSent,
  },
  '/api/riot/leaderboard': { region: serverRegion },
  '/api/tft/server-status': { lang: siteLang, region: serverRegion },
  '/api/tft/disabled-augments': {},
  '/api/tft/patch-changes': { lang: siteLang },
  '/api/tft/tier-changes': { region: statsRegion },
  '/api/tft/ladder-comps': { region: serverRegion },
  '/api/tft/offbeat-likes': {},
};
const NEWS_PATH = /^\/api\/news\/(?:articles(?:\/[a-z0-9-]{1,101})?|midpatch\/[a-z0-9-]{1,101})$/;
const NEWS_PARAMS: Record<string, Normalize> = { lang: siteLang };

/**
 * The URL an edge-cached GET API is answered and cached under, or null for any other path (left as is).
 * Parameter order is fixed (alphabetical), so `?b=1&a=2` and `?a=2&b=1` share one copy.
 */
export function canonicalApiUrl(url: URL): URL | null {
  const spec = API_PARAMS[url.pathname] ?? (NEWS_PATH.test(url.pathname) ? NEWS_PARAMS : null);
  if (!spec) return null;
  const out = new URL(url.pathname, url.origin);
  for (const name of Object.keys(spec).sort()) {
    const value = spec[name](url.searchParams.get(name) ?? '');
    if (value !== null) out.searchParams.set(name, value);
  }
  return out;
}

/**
 * The URL a page is rendered from and edge-cached under. A server render reads only the path, plus:
 * share links (`comp`/`compId`/`build`/`title`, with `region` + `lang` for their description) and, on a
 * comp page, `region`/`set` (whether the app should resolve the comp, see compLeftToApp). Values are
 * normalized (unknown region or set dropped, title only with a valid build); every other parameter
 * (utm_*, fbclid, gclid, zarsrc, cache busters, tab, …) only matters to the app in the browser, which
 * reads its own location.
 */
export function canonicalPageUrl(url: URL, isCompPage: boolean): URL {
  const out = new URL(url.pathname, url.origin);
  const q = url.searchParams;
  const rawComp = q.get('comp') || q.get('compId') || '';
  const rawBuild = q.get('build') || '';
  // A malformed comp id and a build that is not a board are dropped: such a link renders as the plain page
  const share = rawComp || rawBuild ? normalizeOgShareParams({ compId: rawComp, build: rawBuild, title: q.get('title') }) : {};
  const isShare = Boolean(share.compId || share.build);
  if (share.compId) out.searchParams.set('comp', share.compId);
  if (share.build) out.searchParams.set('build', share.build);
  if (share.title) out.searchParams.set('title', share.title);
  if (isShare && q.get('lang') === 'en') out.searchParams.set('lang', 'en');
  if (isShare || isCompPage) {
    const region = regionFromUrlParam(q.get('region'));
    // The page URL spelling (`all`, a server code); VN2, the default, is left out like the app does
    const spelled = region ? regionToUrlParam(region) : null;
    if (spelled) out.searchParams.set('region', spelled);
  }
  if (isCompPage) {
    const set = Number(q.get('set'));
    if (SETS.some((s) => s.setNumber === set)) out.searchParams.set('set', String(set));
  }
  return out;
}
