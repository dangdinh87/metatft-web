/**
 * Cover panels of a mid-patch article (CoverCollage): the in-game "hero" art of the champions the
 * update changed (meta.midpatch.art, set by the cron). Hero = the 512×512 mobile splash of the set's
 * skin; /art/splash/* is an upscaled League splash of another skin, and the "splash" kind is 256 px.
 */
import type { ArticleMeta } from '../../content/articles/article-types';
import { getChampionArt } from '../../data/gameData';

/** Panel image URLs, or undefined for a plain cover (fewer than two champions). */
export function coverArtUrls(meta: Pick<ArticleMeta, 'midpatch'>): string[] | undefined {
  const art = meta.midpatch?.art;
  return art && art.length >= 2 ? art.slice(0, 3).map((a) => getChampionArt(a, 'hero')) : undefined;
}
