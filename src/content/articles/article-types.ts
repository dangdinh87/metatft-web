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
  /**
   * Auto-written articles only (filled by the server from D1): languages besides Vietnamese it has
   * a checked translation in. Hand-written ones list theirs in i18n/index.ts instead.
   */
  langs?: string[];
  /**
   * A mid-patch (B/C patch) published as its own article (midpatch-article.ts): the patch notes it
   * belongs to, Riot's date heading, whether it changed balance (not only bug fixes), and buff/nerf
   * per change row (added at render time, so translations of the body stay plain Markdown), and the
   * champions (apiNames) whose in-game art makes up its cover (midpatch-cover-art.ts).
   */
  midpatch?: { of: string; heading: string; balance: boolean; kinds?: Array<'buff' | 'nerf' | 'adjust'>; art?: string[] };
}

export const ARTICLE_CATEGORY_LABEL: Record<ArticleCategory, { vi: string; en: string }> = {
  patch: { vi: 'Cập nhật', en: 'Patch notes' },
  set: { vi: 'Mùa mới', en: 'New set' },
  guide: { vi: 'Hướng dẫn', en: 'Guides' },
  news: { vi: 'Tin tức', en: 'News' },
};

/** Category label in every site language (keys are SiteLang; kept as string to avoid an import cycle). */
export const ARTICLE_CATEGORY_LABELS: Record<ArticleCategory, Record<string, string>> = {
  patch: { vi: 'Cập nhật', en: 'Patch notes', ko: '패치 노트', ja: 'パッチノート', 'zh-tw': '更新資訊', th: 'แพตช์โน้ต', id: 'Catatan patch', 'pt-br': 'Notas de atualização', es: 'Notas del parche' },
  set: { vi: 'Mùa mới', en: 'New set', ko: '새 시즌', ja: '新セット', 'zh-tw': '新賽季', th: 'เซ็ตใหม่', id: 'Set baru', 'pt-br': 'Novo set', es: 'Nuevo set' },
  guide: { vi: 'Hướng dẫn', en: 'Guides', ko: '가이드', ja: 'ガイド', 'zh-tw': '攻略', th: 'คู่มือ', id: 'Panduan', 'pt-br': 'Guias', es: 'Guías' },
  news: { vi: 'Tin tức', en: 'News', ko: '소식', ja: 'ニュース', 'zh-tw': '新聞', th: 'ข่าว', id: 'Berita', 'pt-br': 'Notícias', es: 'Noticias' },
};

export function articleCategoryLabel(category: ArticleCategory, lang: string): string {
  return ARTICLE_CATEGORY_LABELS[category][lang] ?? ARTICLE_CATEGORY_LABELS[category].en;
}

/** Translated title/description/cover label of a hand-written article (src/content/articles/i18n). */
export interface LocalizedArticleMeta {
  title: string;
  description: string;
  coverLabel: string;
  /** sourceHash() of the Vietnamese article it was translated from (stale when it differs). */
  hash: string;
}
