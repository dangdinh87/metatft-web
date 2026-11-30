/**
 * Self-hosted Set 19 art (public/art/splash, public/art/square, public/tft/set19). Static paths, so
 * the hero and the home teaser paint before the Set 19 dataset chunk arrives.
 */

/** Same file-key rule as scripts/build-art-thumbs.mjs and gameData.artKey. */
const artKey = (apiName: string) => apiName.replace(/[^A-Za-z0-9_-]/g, '_');

/** 640x360 WebP splash of a Set 19 champion. */
export const splashSrc = (apiName: string) => `/art/splash/${artKey(apiName)}.webp`;

/** Square portrait. */
export const squareSrc = (apiName: string) => `/art/square/${artKey(apiName)}.webp`;

/** Key art used as the stage backdrop (official Riot "Prismatic Tour" overview). */
export const SET19_STAGE_ART = { narrow: '/art/ambient/set19-640.webp', wide: '/art/ambient/set19-1320.webp' };

/** Official Prismatic Tour key art with the TFT logo (hero of /set-19, home teaser thumbnail). */
export const SET19_KEY_ART = { wide: '/art/set19/prismatic-tour-keyart.webp', narrow: '/art/set19/prismatic-tour-keyart-800.webp' };

/** Cover of the Set 19 overview article (also the share image of the landing page). */
export const SET19_ARTICLE_SLUG = 'dtcl-mua-19-nhac-hoi-muon-mau';
export const SET19_ARTICLE_COVER = '/art/news/dtcl-mua-19-nhac-hoi-muon-mau.webp';

export const traitIconSrc = (slug: string) => `/tft/set19/traits/${slug}.svg`;
