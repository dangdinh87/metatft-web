/**
 * Addresses of the link-preview pictures (og:image): a comp's card, or the card of a board someone built.
 * Region and language are in the path: robots.txt blocks /api/ and any URL with ?region= or ?lang=, and the
 * crawlers that build previews obey it.
 */
import type { StatsRegion } from '../../types/tft';

/** Part of the edge cache key: raise it when the drawing changes, or yesterday's cards stay for a day */
export const SHARE_CARD_VERSION = '1';

export const SHARE_CARD_PREFIX = '/og/';

export function compCardPath(compId: string, region: string, lang: 'vi' | 'en'): string {
  return `${SHARE_CARD_PREFIX}comp/${lang}/${region}/${encodeURIComponent(compId)}.png`;
}

export function buildCardPath(build: string, title: string | undefined, lang: 'vi' | 'en'): string {
  return `${SHARE_CARD_PREFIX}build/${lang}/${encodeURIComponent(build)}.png${title ? `?title=${encodeURIComponent(title)}` : ''}`;
}

const COMP_RE = /^\/og\/comp\/(vi|en)\/(GLOBAL|VN2|KR|NA1|EUW1|OC1|JP1)\/([A-Za-z0-9_-]{1,64})\.png$/;
const BUILD_RE = /^\/og\/build\/(vi|en)\/([A-Za-z0-9_-]{1,2048})\.png$/;

export type ShareCardRequest =
  | { kind: 'comp'; compId: string; region: StatsRegion; lang: 'vi' | 'en' }
  | { kind: 'build'; build: string; title: string | null; lang: 'vi' | 'en' };

export function parseShareCardUrl(url: URL): ShareCardRequest | null {
  const comp = COMP_RE.exec(url.pathname);
  if (comp) return { kind: 'comp', lang: comp[1] as 'vi' | 'en', region: comp[2] as StatsRegion, compId: comp[3] };
  const build = BUILD_RE.exec(url.pathname);
  return build ? { kind: 'build', lang: build[1] as 'vi' | 'en', build: build[2], title: url.searchParams.get('title') } : null;
}
