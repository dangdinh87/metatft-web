/**
 * Hand-written articles (bundled) + auto-written ones (GET /api/news/articles, fetched once per
 * page load and shared). Until the fetch lands — or if it fails — the bundled list is used.
 */
import { useEffect, useState } from 'react';
import { mergeArticles } from '../../content/articles/articles-index';
import type { ArticleMeta } from '../../content/articles/article-types';

let autoPromise: Promise<ArticleMeta[]> | null = null;
let autoCache: ArticleMeta[] | null = null;

function loadAutoArticles(): Promise<ArticleMeta[]> {
  autoPromise ??= fetch('/api/news/articles')
    .then((r) => (r.ok ? r.json() : { items: [] }))
    .then((d: { items?: ArticleMeta[] }) => (autoCache = Array.isArray(d.items) ? d.items : []))
    .catch(() => (autoCache = []));
  return autoPromise;
}

export function useAllArticles(): { articles: readonly ArticleMeta[]; ready: boolean } {
  const [auto, setAuto] = useState<ArticleMeta[] | null>(autoCache);
  useEffect(() => {
    if (autoCache) return;
    let alive = true;
    void loadAutoArticles().then((items) => alive && setAuto(items));
    return () => {
      alive = false;
    };
  }, []);
  return { articles: mergeArticles(auto), ready: auto !== null };
}

/** Body + metadata of an auto-written article, or null when the slug is unknown. */
export async function fetchAutoArticle(slug: string): Promise<{ meta: ArticleMeta; body: string } | null> {
  const res = await fetch(`/api/news/articles/${encodeURIComponent(slug)}`);
  if (!res.ok) return null;
  const data = (await res.json()) as { meta?: ArticleMeta; body?: string };
  return data.meta && typeof data.body === 'string' ? { meta: data.meta, body: data.body } : null;
}
