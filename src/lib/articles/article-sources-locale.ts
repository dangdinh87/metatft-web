/**
 * An article's links in the reader's language, shared by the SPA page (ArticleDetailPage) and the
 * Worker's server render (page-seo.ts) so both show the same thing:
 *   - "Official sources": translated pages listed Riot's Vietnamese titles linking to /vi-vn/ (SEO audit
 *     10/12/2026). Riot's TFT site serves the same slug in every locale, so the link moves to the
 *     reader's Riot locale; the title becomes Riot's English one, since localized titles are not stored.
 *   - internal links inside the body: /news/x in a translated body points to the same page in that
 *     language (/en/news/x), as the server render does.
 * Client-safe: no server imports.
 */
import type { SiteLang } from '../seo/site-config';
import { buildSitePath, parseSitePath } from '../seo/site-routes';
import { RIOT_NEWS_LOCALE, RIOT_NEWS_ORIGIN } from './riot-news-locale';

export interface ArticleSource {
  title: string;
  url: string;
}

/** Riot's en-us titles of the non-patch pages our articles cite (read from Riot's pages, 10/12/2026). */
const RIOT_EN_TITLES: Record<string, string> = {
  'faq-tft-unreal-migration': 'FAQ TFT Unreal Migration',
  'new-client-set-19-tease-and-compensation-rewards': 'TFT Dev: Client, Next Set Sneak Peek & Appreciation Missions',
  'tft-set-19-prismatic-tour-overview': 'TFT Set 19 Prismatic Tour Overview',
  'roles-revamped-and-item-changes': 'Roles Revamped and Item Changes',
};

/** Other cited pages with a Vietnamese title (the YouTube video is the Vietnamese channel's). */
const EN_TITLES_BY_URL: Record<string, string> = {
  'https://www.youtube.com/watch?v=wJT7IFCofN8': 'TFT Dev Schedule: Prismatic Tour (Riot Games, YouTube, Vietnamese)',
};

/** Riot slugs that exist only on the Vietnamese site (en-us answers 404 for them). */
const VI_ONLY_SLUG = /(?:^|-)(?:dau-truong-chan-ly|thong-tin|ban-cap-nhat|phien-ban|cap-nhat)(?:-|$)/;

/** Any Vietnamese tone or vowel mark (the titles are ours or Riot's vi-vn ones). */
const VIETNAMESE = /[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i;

const RIOT_VI = `${RIOT_NEWS_ORIGIN}/vi-vn/`;

/** "teamfight-tactics-patch-14-15-notes" or a Vietnamese title "… Bản Cập Nhật 14.15" → "14.15". */
function patchOf(slug: string, title: string): string | null {
  const m = /(?:patch|ban-cap-nhat)-(\d{1,2})-(\d{1,2})(?:-|$)/.exec(slug);
  if (m) return `${m[1]}.${m[2]}`;
  const t = /(?:cập nhật|phiên bản)[^\d]{0,20}(\d{1,2}\.\d{1,2})/i.exec(title);
  return t ? t[1] : null;
}

/** English label for one cited page: Riot's own title when known, else built from the patch or the slug. */
function englishTitle(url: string, title: string): string {
  const known = EN_TITLES_BY_URL[url];
  if (known) return known;
  const slug = url.replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop() ?? '';
  const riot = url.startsWith(RIOT_NEWS_ORIGIN);
  const name = riot ? RIOT_EN_TITLES[slug] : undefined;
  if (name) return `${name} (Riot Games)`;
  const patch = riot ? patchOf(slug, title) : null;
  if (patch) return `Teamfight Tactics patch ${patch} notes (Riot Games)`;
  const words = slug.replace(/-/g, ' ').trim();
  if (riot && words) return `${words[0].toUpperCase()}${words.slice(1)} (Riot Games)`;
  let host = '';
  try {
    host = new URL(url).hostname.replace(/^www\./, '');
  } catch {
    // not a URL: the label below is enough
  }
  return host ? `${host} (Vietnamese)` : 'Source (Vietnamese)';
}

/**
 * The sources as a reader of `lang` should see them: Riot links in their Riot locale (unless the page only
 * exists in Vietnamese) and English titles in place of Vietnamese ones. Vietnamese pages get them as written.
 */
export function localizeArticleSources(sources: readonly ArticleSource[] | null | undefined, lang: SiteLang): ArticleSource[] {
  if (!sources?.length) return [];
  if (lang === 'vi') return [...sources];
  return sources.map(({ title, url }) => {
    const slug = url.replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop() ?? '';
    const shared = url.startsWith(RIOT_VI) && !VI_ONLY_SLUG.test(slug);
    const localUrl = shared ? `${RIOT_NEWS_ORIGIN}/${RIOT_NEWS_LOCALE[lang]}/${url.slice(RIOT_VI.length)}` : url;
    if (!VIETNAMESE.test(title)) return { title, url: localUrl };
    const label = englishTitle(url, title);
    // A page that only exists in Vietnamese says so, the reader lands on it anyway
    return { title: url.startsWith(RIOT_VI) && !shared ? label.replace(/ \(Riot Games\)$/, ' (Riot Games, Vietnamese)') : label, url: localUrl };
  });
}

/** Site path → the same page in `lang` ("/news/x" → "/en/news/x"); other links unchanged. Same as the server render. */
export function localizeArticleHref(href: string, lang: SiteLang): string {
  if (lang === 'vi') return href;
  const [path, rest = ''] = href.split(/(?=[?#])/);
  const route = parseSitePath(path);
  return route ? `${buildSitePath({ ...route, lang }).pathname}${rest}` : href;
}
