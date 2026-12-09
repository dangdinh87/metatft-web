/**
 * Server-side article data shared by the Worker and the Vite dev server: what the /news SSR needs
 * (hand-written body from the bundle, or an auto-written one from the DB), in the page's language
 * when a translation exists, and the auto-article list. DB problems degrade to "hand-written
 * articles only" / "Vietnamese only", never to a broken page.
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
import { mergeMidPatchAddenda, withMidpatchKinds } from './midpatch-addendum-merge';
import { getMidPatchAddenda } from './midpatch-addendum-store';
import {
  getAutoTranslation,
  getPublishedAutoArticle,
  listAutoTranslationMeta,
  listPublishedAutoArticles,
} from './auto-article-store';

type LocalizedMap = Record<string, Pick<LocalizedArticleMeta, 'title' | 'description' | 'coverLabel'>>;

export async function listAutoArticlesSafe(db: DbAdapter): Promise<ArticleMeta[]> {
  return listPublishedAutoArticles(db).catch(() => []);
}

/** Auto articles with their title/description in `lang` where translated (GET /api/news/articles?lang=). */
export async function listLocalizedAutoArticlesSafe(db: DbAdapter, lang: SiteLang): Promise<ArticleMeta[]> {
  const list = await listAutoArticlesSafe(db);
  if (lang === 'vi' || !list.length) return list;
  const tr = await listAutoTranslationMeta(db, lang).catch(() => ({}) as LocalizedMap);
  return list.map((a) => (tr[a.slug] ? { ...a, ...tr[a.slug] } : a));
}

/** One auto article for GET /api/news/articles/{slug}?lang=: translated when possible. */
export async function getLocalizedAutoArticleSafe(
  db: DbAdapter,
  slug: string,
  lang: SiteLang
): Promise<{ meta: ArticleMeta; body: string; lang: SiteLang } | null> {
  const article = await getPublishedAutoArticle(db, slug).catch(() => null);
  if (!article) return null;
  if (lang !== 'vi') {
    const tr = await getAutoTranslation(db, slug, lang).catch(() => null);
    if (tr) return { meta: { ...article.meta, ...tr.meta }, body: tr.body, lang };
  }
  return { ...article, lang: 'vi' };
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
}

/** Empty for non-/news paths, so other pages pay no DB query. */
/** Body plus the mid-patch sections written in the body's language (see midpatch-addendum-merge.ts). */
async function withMidPatch(db: DbAdapter, slug: string, markdown: string, lang: SiteLang, meta?: ArticleMeta | null): Promise<string> {
  // A mid-patch article has no sections of its own, only buff/nerf badges from its metadata
  if (meta?.midpatch) return withMidpatchKinds(markdown, meta.midpatch, lang);
  return mergeMidPatchAddenda(markdown, await getMidPatchAddenda(db, slug, lang), lang);
}

export async function loadNewsSsrData(db: DbAdapter, pathname: string): Promise<NewsSsrData> {
  const route = parseSitePath(pathname);
  const news = route?.news;
  if (!route || !news) return {};
  const lang = route.lang;
  const [autoArticles, bundledMeta, autoMeta] = await Promise.all([
    listAutoArticlesSafe(db),
    bundledLocalizedMeta(lang),
    lang === 'vi' ? Promise.resolve({} as LocalizedMap) : listAutoTranslationMeta(db, lang).catch(() => ({}) as LocalizedMap),
  ]);
  const articleLocalizedMeta = { ...autoMeta, ...bundledMeta };
  if (!news.slug) return { autoArticles, articleLocalizedMeta };

  if (articleBySlug(news.slug)) {
    const translated = lang !== 'vi' && Boolean(bundledMeta[news.slug]);
    const md = await (translated ? loadLocalizedArticleBody(news.slug, lang) : loadArticleBody(news.slug)).catch(() => null);
    const articleTranslated = translated && md != null;
    // Only patch notes carry mid-patch sections (a guide citing the same Riot notes must not)
    const isPatch = articleBySlug(news.slug)?.category === 'patch';
    const articleMarkdown = md == null ? null : isPatch ? await withMidPatch(db, news.slug, md, articleTranslated ? lang : 'vi') : md;
    return { autoArticles, articleLocalizedMeta, articleMarkdown, articleTranslated };
  }
  const auto = await getLocalizedAutoArticleSafe(db, news.slug, lang);
  const base =
    autoArticles.find((a) => a.slug === news.slug) ??
    (auto ? (await getPublishedAutoArticle(db, news.slug).catch(() => null))?.meta : undefined);
  const autoTranslated = auto?.lang === lang && lang !== 'vi';
  return {
    autoArticles,
    articleLocalizedMeta,
    articleMarkdown: auto?.body == null ? null : await withMidPatch(db, news.slug, auto.body, autoTranslated ? lang : 'vi', base),
    // Untranslated Vietnamese metadata (with langs), the translated one is in articleLocalizedMeta
    articleMeta: base ?? null,
    articleTranslated: autoTranslated,
  };
}
