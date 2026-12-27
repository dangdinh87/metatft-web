/**
 * Hand-written articles (bundled) + auto-written ones (GET /api/news/articles, fetched once per
 * page load and shared). Until the fetch lands — or if it fails — the bundled list is used.
 * In another language the lists hold only the articles that can be read in it (isArticleInLang), each
 * with its translated title/description (hand-written: lazy i18n chunk; auto-written: the API answers
 * in ?lang= and lists each article's translations in meta.langs).
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  loadLocalizedArticleMeta,
  localizeArticleMeta,
  mergeArticles,
} from '../../content/articles/articles-index';
import type { ArticleMeta, LocalizedArticleMeta } from '../../content/articles/article-types';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { langFromPathname, type SiteLang } from '../../lib/seo/site-config';
import { applyClientSeoLazy, registerLocalizedArticleMetaLazy } from '../../lib/seo/apply-client-seo-lazy';
import { parseSitePath } from '../../lib/seo/site-routes';
import { articlesInLang, type MidPatchAddendum } from '../../lib/articles/midpatch-addendum-merge';
import { fetchReadWithRetry } from '../../utils/fetch-with-timeout';

/** The page's language (fixed per page load; switching languages reloads). */
function pageLang(): SiteLang {
  return typeof window === 'undefined' ? 'vi' : langFromPathname(window.location.pathname);
}

let autoPromise: Promise<ArticleMeta[]> | null = null;
let autoCache: ArticleMeta[] | null = null;
const autoListeners = new Set<() => void>();

let autoFetchedAt = 0;

function setAutoCache(items: ArticleMeta[]): ArticleMeta[] {
  autoCache = items;
  autoListeners.forEach((fn) => fn());
  return items;
}

/**
 * The auto list as an external store (useSyncExternalStore): null until the first answer. A hook that
 * copied it into state once and skipped its effect when the list was already there missed a fetch
 * that landed between render and effect (the header starts it when idle), and /news then stayed on
 * the hand-written articles only in ~1/3 of direct visits (audit P1-3, 10/12/2026).
 */
export function subscribeAutoArticles(fn: () => void): () => void {
  autoListeners.add(fn);
  return () => {
    autoListeners.delete(fn);
  };
}

export function autoArticlesSnapshot(): ArticleMeta[] | null {
  return autoCache;
}

/** `recheck`: fetch again when the list is over 30 minutes old (a tab left open across a patch). */
export function loadAutoArticles(recheck = false): Promise<ArticleMeta[]> {
  const lang = pageLang();
  if (recheck && autoFetchedAt && Date.now() - autoFetchedAt > 30 * 60 * 1000) autoPromise = null;
  if (!autoPromise) autoFetchedAt = Date.now();
  autoPromise ??= fetchReadWithRetry(lang === 'vi' ? '/api/news/articles' : `/api/news/articles?lang=${lang}`)
    .then((r) => {
      if (!r.ok) throw new Error(`articles ${r.status}`);
      return r.json() as Promise<{ items?: ArticleMeta[] }>;
    })
    .then((d) => setAutoCache(Array.isArray(d.items) ? d.items : []))
    .catch(() => {
      // Keep what an earlier load got (a failed recheck must not empty the list); the next caller retries
      autoPromise = null;
      return setAutoCache(autoCache ?? []);
    });
  return autoPromise;
}

/**
 * Hands translated titles to the <head> builder and re-syncs the head, so a /ko/news/… page keeps its
 * Korean title after the client takes over (the builder alone only knows the Vietnamese metadata).
 */
export function registerTranslatedTitles(
  lang: SiteLang,
  meta: Record<string, Pick<LocalizedArticleMeta, 'title' | 'description' | 'coverLabel'>>
): void {
  if (lang === 'vi' || !Object.keys(meta).length) return;
  registerLocalizedArticleMetaLazy(lang, meta);
  // Only a /news page shows these titles in its head; elsewhere the next navigation picks them up
  if (parseSitePath(window.location.pathname)?.news) applyClientSeoLazy(window.location.pathname);
}

let localizedCache: { lang: SiteLang; meta: Record<string, LocalizedArticleMeta> } | null = null;

export function useAllArticles(): { articles: readonly ArticleMeta[]; ready: boolean } {
  const { locale } = useLanguage();
  const auto = useSyncExternalStore(subscribeAutoArticles, autoArticlesSnapshot, autoArticlesSnapshot);
  const [localized, setLocalized] = useState<Record<string, LocalizedArticleMeta> | null>(
    locale === 'vi' ? {} : localizedCache?.lang === locale ? localizedCache.meta : null
  );
  useEffect(() => {
    void loadAutoArticles();
  }, []);
  useEffect(() => {
    if (locale === 'vi') return;
    // Same race as the auto list: the titles may have landed after this render read the cache
    if (localizedCache?.lang === locale) {
      setLocalized(localizedCache.meta);
      return;
    }
    let alive = true;
    void loadLocalizedArticleMeta(locale).then((meta) => {
      localizedCache = { lang: locale, meta };
      if (alive) setLocalized(meta);
      registerTranslatedTitles(locale, meta);
    });
    return () => {
      alive = false;
    };
  }, [locale]);
  const articles = useMemo(() => {
    if (locale === 'vi') return mergeArticles(auto);
    // Untranslated articles are left out (their card would carry a Vietnamese title on /en/news)
    const readable = articlesInLang(mergeArticles(auto), locale);
    return localized ? readable.map((a) => localizeArticleMeta(a, localized[a.slug])) : readable;
  }, [auto, localized, locale]);
  return { articles, ready: auto !== null && localized !== null };
}

/**
 * Mid-patch (B/C patch) sections of a patch article in `lang` ([] when none or offline). A section the
 * server found published as its own article in `lang` carries its slug (`article`).
 */
export async function fetchMidPatchAddenda(slug: string, lang: SiteLang): Promise<MidPatchAddendum[]> {
  try {
    const res = await fetchReadWithRetry(`/api/news/midpatch/${encodeURIComponent(slug)}?lang=${lang}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: MidPatchAddendum[] };
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

/** Body + metadata of an auto-written article, or null when the slug is unknown (throws when it could not be loaded). */
export async function fetchAutoArticle(
  slug: string,
  lang: SiteLang = 'vi'
): Promise<{ meta: ArticleMeta; body: string; translated: boolean } | null> {
  const q = lang === 'vi' ? '' : `?lang=${lang}`;
  const res = await fetchReadWithRetry(`/api/news/articles/${encodeURIComponent(slug)}${q}`);
  // Only a 404 means "no such article"; a server or network error must not read as one (the page would
  // say "article not found" to a crawler that could not load it)
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`article ${res.status}`);
  const data = (await res.json()) as { meta?: ArticleMeta; body?: string; lang?: string };
  return data.meta && typeof data.body === 'string'
    ? { meta: data.meta, body: data.body, translated: lang !== 'vi' && data.lang === lang }
    : null;
}
