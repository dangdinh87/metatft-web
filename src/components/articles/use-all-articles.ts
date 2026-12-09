/**
 * Hand-written articles (bundled) + auto-written ones (GET /api/news/articles, fetched once per
 * page load and shared). Until the fetch lands — or if it fails — the bundled list is used.
 * In another language each article shows its translated title/description when one exists
 * (hand-written: lazy i18n chunk; auto-written: the API answers in ?lang=).
 */
import { useEffect, useMemo, useState } from 'react';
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
import type { MidPatchAddendum } from '../../lib/articles/midpatch-addendum-merge';

/** The page's language (fixed per page load; switching languages reloads). */
function pageLang(): SiteLang {
  return typeof window === 'undefined' ? 'vi' : langFromPathname(window.location.pathname);
}

let autoPromise: Promise<ArticleMeta[]> | null = null;
let autoCache: ArticleMeta[] | null = null;

let autoFetchedAt = 0;

/** `recheck`: fetch again when the list is over 30 minutes old (a tab left open across a patch). */
export function loadAutoArticles(recheck = false): Promise<ArticleMeta[]> {
  const lang = pageLang();
  if (recheck && autoFetchedAt && Date.now() - autoFetchedAt > 30 * 60 * 1000) autoPromise = null;
  if (!autoPromise) autoFetchedAt = Date.now();
  autoPromise ??= fetch(lang === 'vi' ? '/api/news/articles' : `/api/news/articles?lang=${lang}`)
    .then((r) => (r.ok ? (r.json() as Promise<{ items?: ArticleMeta[] }>) : { items: [] }))
    .then((d: { items?: ArticleMeta[] }) => (autoCache = Array.isArray(d.items) ? d.items : []))
    .catch(() => (autoCache = []));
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
  const [auto, setAuto] = useState<ArticleMeta[] | null>(autoCache);
  const [localized, setLocalized] = useState<Record<string, LocalizedArticleMeta> | null>(
    locale === 'vi' ? {} : localizedCache?.lang === locale ? localizedCache.meta : null
  );
  useEffect(() => {
    if (autoCache) return;
    let alive = true;
    void loadAutoArticles().then((items) => alive && setAuto(items));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (locale === 'vi' || localizedCache?.lang === locale) return;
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
  const articles = useMemo(
    () => (locale === 'vi' || !localized ? mergeArticles(auto) : mergeArticles(auto).map((a) => localizeArticleMeta(a, localized[a.slug]))),
    [auto, localized, locale]
  );
  return { articles, ready: auto !== null && localized !== null };
}

/** Body + metadata of an auto-written article, or null when the slug is unknown. */
/** Mid-patch (B/C patch) sections of a patch article in `lang` ([] when none or offline). */
export async function fetchMidPatchAddenda(slug: string, lang: SiteLang): Promise<MidPatchAddendum[]> {
  try {
    const res = await fetch(`/api/news/midpatch/${encodeURIComponent(slug)}?lang=${lang}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: MidPatchAddendum[] };
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function fetchAutoArticle(
  slug: string,
  lang: SiteLang = 'vi'
): Promise<{ meta: ArticleMeta; body: string; translated: boolean } | null> {
  const q = lang === 'vi' ? '' : `?lang=${lang}`;
  const res = await fetch(`/api/news/articles/${encodeURIComponent(slug)}${q}`);
  if (!res.ok) return null;
  const data = (await res.json()) as { meta?: ArticleMeta; body?: string; lang?: string };
  return data.meta && typeof data.body === 'string'
    ? { meta: data.meta, body: data.body, translated: lang !== 'vi' && data.lang === lang }
    : null;
}
