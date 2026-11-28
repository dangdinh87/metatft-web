/**
 * Article metadata. Bodies are Markdown strings in ./posts/{slug}.ts, loaded on demand so the
 * main bundle only carries this metadata (the list page, home strip and client <head> need it).
 */

export type ArticleCategory = 'patch' | 'set' | 'guide' | 'news';

export interface ArticleMeta {
  /** URL slug: /news/{slug}. Lowercase ASCII, words joined by "-". Never change once published. */
  slug: string;
  title: string;
  /** Meta description and card excerpt, ~150 characters. */
  description: string;
  category: ArticleCategory;
  /** ISO date (YYYY-MM-DD) the article went live. */
  publishedAt: string;
  /**
   * Date of the patch/announcement the article covers (Riot's publish date). Orders the list so
   * summaries written later still sit in patch order. Not shown as our publish date.
   */
  coversDate?: string;
  /** ISO date of the last meaningful edit (sitemap lastmod, Article dateModified). */
  updatedAt?: string;
  /** Byline. Defaults to the site name. */
  author?: string;
  /** Cover art: site-relative path (/art/…) or absolute https URL. */
  cover: string;
  /** Short caps text on the cover band, e.g. "Cập nhật ĐTCL 18.7". */
  coverLabel: string;
  /** Patch the article is about (shown as a tag, used for related links). */
  patch?: string;
  tags?: string[];
  /** Evergreen side guide: stays in /news and the sitemap, but is left off the home strip and llms.txt. */
  unfeatured?: boolean;
  /** Official sources the article summarizes (rendered as a "Nguồn" block). */
  sources?: Array<{ title: string; url: string }>;
}

export const ARTICLE_CATEGORY_LABEL: Record<ArticleCategory, { vi: string; en: string }> = {
  patch: { vi: 'Cập nhật', en: 'Patch notes' },
  set: { vi: 'Mùa mới', en: 'New set' },
  guide: { vi: 'Hướng dẫn', en: 'Guides' },
  news: { vi: 'Tin tức', en: 'News' },
};
