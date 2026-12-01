import type { SiteLang } from '../../lib/seo/site-config';
import { buildSitePath, type SiteRoute } from '../../lib/seo/site-routes';

/** The Vietnamese how-to article (src/content/articles/posts/huong-dan-luyen-roll-dtcl.ts). */
export const ACADEMY_GUIDE_SLUG = 'huong-dan-luyen-roll-dtcl';

export function academyGuideHref(locale: SiteLang): string {
  return buildSitePath({ lang: locale, tab: 'comps', detail: null, news: { slug: ACADEMY_GUIDE_SLUG } } as SiteRoute).pathname;
}
