/**
 * Server-side article data shared by the Worker and the Vite dev server: what the /news SSR needs
 * (hand-written body from the bundle, or an auto-written one from the DB) and the auto-article list.
 * DB problems degrade to "hand-written articles only", never to a broken page.
 */
import { articleBySlug, loadArticleBody } from '../../content/articles/articles-index';
import type { ArticleMeta } from '../../content/articles/article-types';
import type { DbAdapter } from '../db/adapter';
import { parseSitePath } from '../seo/site-routes';
import { getPublishedAutoArticle, listPublishedAutoArticles } from './auto-article-store';

export async function listAutoArticlesSafe(db: DbAdapter): Promise<ArticleMeta[]> {
  return listPublishedAutoArticles(db).catch(() => []);
}

export interface NewsSsrData {
  articleMarkdown?: string | null;
  articleMeta?: ArticleMeta | null;
  autoArticles?: ArticleMeta[];
}

/** Empty for non-/news paths, so other pages pay no DB query. */
export async function loadNewsSsrData(db: DbAdapter, pathname: string): Promise<NewsSsrData> {
  const news = parseSitePath(pathname)?.news;
  if (!news) return {};
  const autoArticles = await listAutoArticlesSafe(db);
  if (!news.slug) return { autoArticles };
  if (articleBySlug(news.slug)) {
    return { autoArticles, articleMarkdown: await loadArticleBody(news.slug).catch(() => null) };
  }
  const auto = await getPublishedAutoArticle(db, news.slug).catch(() => null);
  return { autoArticles, articleMarkdown: auto?.body ?? null, articleMeta: auto?.meta ?? null };
}
