/**
 * Server-side article data shared by the Worker and the Vite dev server: what the /news SSR needs
 * (hand-written body from the bundle, or an auto-written one from the DB), in the page's language
 * when a translation exists, and the auto-article list. DB problems degrade to "hand-written
 * articles only" / "Vietnamese only", never to a broken page, and are reported (`failed`) so the
 * Worker can skip the edge cache or answer 503 instead of caching a short list or serving a 404.
 */
import {
  ARTICLES,
  articleBySlug,
  hasArticleTranslation,
  loadArticleBody,
  loadLocalizedArticleBody,
  loadLocalizedArticleMeta,
} from '../../content/articles/articles-index';
import type { ArticleMeta, LocalizedArticleMeta } from '../../content/articles/article-types';
import type { DbAdapter } from '../db/adapter';
import type { SiteLang } from '../seo/site-config';
import { parseSitePath } from '../seo/site-routes';
import { latestAddendumSeenAt, mergeMidPatchAddenda, withMidpatchKinds } from './midpatch-addendum-merge';
import { loadMidPatchAddenda } from './midpatch-addendum-store';
import {
  getAutoTranslation,
  getPublishedAutoArticle,
  listAutoTranslationMeta,
  listPublishedAutoArticles,
  type AutoTranslation,
} from './auto-article-store';

type LocalizedMap = Record<string, Pick<LocalizedArticleMeta, 'title' | 'description' | 'coverLabel'>>;

export interface AutoArticlesResult {
  articles: ArticleMeta[];
  /** D1 failed: `articles` is short or empty; a sitemap, list or page built from it must not be cached */
  failed: boolean;
}

export async function listAutoArticlesResult(db: DbAdapter): Promise<AutoArticlesResult> {
  try {
    return { articles: await listPublishedAutoArticles(db), failed: false };
  } catch {
    return { articles: [], failed: true };
  }
}

/** Never throws; [] on a D1 error (callers that publish or cache the list use listAutoArticlesResult). */
export async function listAutoArticlesSafe(db: DbAdapter): Promise<ArticleMeta[]> {
  return (await listAutoArticlesResult(db)).articles;
}

/** Auto articles with their title/description in `lang` where translated (GET /api/news/articles?lang=). */
export async function listLocalizedAutoArticlesResult(db: DbAdapter, lang: SiteLang): Promise<AutoArticlesResult> {
  const list = await listAutoArticlesResult(db);
  if (lang === 'vi' || !list.articles.length) return list;
  try {
    const tr = await listAutoTranslationMeta(db, lang);
    return { articles: list.articles.map((a) => (tr[a.slug] ? { ...a, ...tr[a.slug] } : a)), failed: list.failed };
  } catch {
    return { articles: list.articles, failed: true };
  }
}

export async function listLocalizedAutoArticlesSafe(db: DbAdapter, lang: SiteLang): Promise<ArticleMeta[]> {
  return (await listLocalizedAutoArticlesResult(db, lang)).articles;
}

export interface LocalizedAutoArticle {
  meta: ArticleMeta;
  body: string;
  lang: SiteLang;
}

/** The Vietnamese article and its translation in `lang`, each null when missing; `failed` on a D1 error. */
async function readAutoArticle(
  db: DbAdapter,
  slug: string,
  lang: SiteLang
): Promise<{ vi: { meta: ArticleMeta; body: string } | null; tr: AutoTranslation | null; failed: boolean }> {
  let vi: { meta: ArticleMeta; body: string } | null;
  try {
    vi = await getPublishedAutoArticle(db, slug);
  } catch {
    return { vi: null, tr: null, failed: true };
  }
  if (!vi || lang === 'vi') return { vi, tr: null, failed: false };
  try {
    return { vi, tr: await getAutoTranslation(db, slug, lang), failed: false };
  } catch {
    return { vi, tr: null, failed: true };
  }
}

const localize = (vi: { meta: ArticleMeta; body: string }, tr: AutoTranslation | null, lang: SiteLang): LocalizedAutoArticle =>
  tr ? { meta: { ...vi.meta, ...tr.meta }, body: tr.body, lang } : { ...vi, lang: 'vi' };

/**
 * One auto article for GET /api/news/articles/{slug}?lang=: translated when possible.
 * article null + failed: D1 error, answer 503 (never 404: a crawler would drop the page);
 * article set + failed: the Vietnamese text because the translation could not be read, do not cache.
 */
export async function loadLocalizedAutoArticle(
  db: DbAdapter,
  slug: string,
  lang: SiteLang
): Promise<{ article: LocalizedAutoArticle | null; failed: boolean }> {
  const { vi, tr, failed } = await readAutoArticle(db, slug, lang);
  return { article: vi ? localize(vi, tr, lang) : null, failed };
}

/** Same article, null when missing or on a D1 error (callers that answer 404 use loadLocalizedAutoArticle). */
export async function getLocalizedAutoArticleSafe(db: DbAdapter, slug: string, lang: SiteLang): Promise<LocalizedAutoArticle | null> {
  return (await loadLocalizedAutoArticle(db, slug, lang)).article;
}

/** Translated metadata of every hand-written article that has a translation (body included) in `lang`. */
async function bundledLocalizedMeta(lang: SiteLang): Promise<LocalizedMap> {
  if (lang === 'vi') return {};
  const all = await loadLocalizedArticleMeta(lang).catch(() => ({}) as LocalizedMap);
  const out: LocalizedMap = {};
  for (const a of ARTICLES) if (all[a.slug] && hasArticleTranslation(a.slug, lang)) out[a.slug] = all[a.slug];
  return out;
}

export interface NewsSsrData {
  articleMarkdown?: string | null;
  articleMeta?: ArticleMeta | null;
  autoArticles?: ArticleMeta[];
  articleLocalizedMeta?: LocalizedMap;
  articleTranslated?: boolean;
  /** A D1 read behind this /news page failed (list, translations, sections): render it, never cache it */
  newsFailed?: boolean;
  /** The requested auto article could not be read (D1 error, not an unknown slug): answer 503, not 404 */
  articleFailed?: boolean;
  /**
   * ISO time the patch notes last changed through a mid-patch section shown on this page (its
   * language), for dateModified / article:modified_time when later than meta.updatedAt.
   */
  articleModifiedAt?: string;
}

/** Body plus the mid-patch sections written in the body's language (see midpatch-addendum-merge.ts). */
async function withMidPatch(
  db: DbAdapter,
  slug: string,
  markdown: string,
  lang: SiteLang,
  meta?: ArticleMeta | null
): Promise<{ markdown: string; failed: boolean; modifiedAt: string | null }> {
  // A mid-patch article has no sections of its own, only buff/nerf badges from its metadata
  if (meta?.midpatch) return { markdown: withMidpatchKinds(markdown, meta.midpatch, lang), failed: false, modifiedAt: null };
  const { items, failed } = await loadMidPatchAddenda(db, slug, lang);
  return { markdown: mergeMidPatchAddenda(markdown, items, lang), failed, modifiedAt: latestAddendumSeenAt(items) };
}

/** Empty for non-/news paths, so other pages pay no DB query. */
export async function loadNewsSsrData(db: DbAdapter, pathname: string): Promise<NewsSsrData> {
  const route = parseSitePath(pathname);
  const news = route?.news;
  if (!route || !news) return {};
  const lang = route.lang;
  const [list, bundledMeta, autoMeta] = await Promise.all([
    listAutoArticlesResult(db),
    bundledLocalizedMeta(lang),
    // null: the translated titles could not be read (the page would show Vietnamese ones)
    lang === 'vi' ? Promise.resolve<LocalizedMap | null>({}) : listAutoTranslationMeta(db, lang).catch(() => null),
  ]);
  const autoArticles = list.articles;
  const failed = list.failed || autoMeta === null;
  const articleLocalizedMeta: LocalizedMap = { ...autoMeta, ...bundledMeta };
  if (!news.slug) return { autoArticles, articleLocalizedMeta, newsFailed: failed };

  if (articleBySlug(news.slug)) {
    const translated = lang !== 'vi' && Boolean(bundledMeta[news.slug]);
    const md = await (translated ? loadLocalizedArticleBody(news.slug, lang) : loadArticleBody(news.slug)).catch(() => null);
    const articleTranslated = translated && md != null;
    // Only patch notes carry mid-patch sections (a guide citing the same Riot notes must not)
    const isPatch = articleBySlug(news.slug)?.category === 'patch';
    const merged = md != null && isPatch ? await withMidPatch(db, news.slug, md, articleTranslated ? lang : 'vi') : null;
    return {
      autoArticles,
      articleLocalizedMeta,
      articleMarkdown: merged ? merged.markdown : md,
      articleTranslated,
      newsFailed: failed || Boolean(merged?.failed),
      ...(merged?.modifiedAt ? { articleModifiedAt: merged.modifiedAt } : {}),
    };
  }
  const auto = await readAutoArticle(db, news.slug, lang);
  const localized = auto.vi ? localize(auto.vi, auto.tr, lang) : null;
  // The list's copy carries meta.langs (indexable languages); the single read is the fallback
  const base = autoArticles.find((a) => a.slug === news.slug) ?? auto.vi?.meta;
  const autoTranslated = localized?.lang === lang && lang !== 'vi';
  const merged = localized ? await withMidPatch(db, news.slug, localized.body, autoTranslated ? lang : 'vi', base) : null;
  return {
    autoArticles,
    articleLocalizedMeta,
    articleMarkdown: merged ? merged.markdown : null,
    // Untranslated Vietnamese metadata (with langs), the translated one is in articleLocalizedMeta
    articleMeta: base ?? null,
    articleTranslated: autoTranslated,
    newsFailed: failed || auto.failed || Boolean(merged?.failed),
    articleFailed: auto.failed && !auto.vi,
    ...(merged?.modifiedAt ? { articleModifiedAt: merged.modifiedAt } : {}),
  };
}
