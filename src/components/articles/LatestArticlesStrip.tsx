/**
 * "Bài viết mới nhất" row under the tier list: the four newest articles, linking into /news.
 * Every language: only articles that can be read in it, with their translated titles (use-all-articles).
 * Current-set (Mùa 19) articles go first; the rest keep their date order behind them. One mid-patch
 * card per patch, with its patch notes right after it.
 */
import { tx } from '../../lib/i18n/tx';
import { ArticleCard, onInAppClick, useArticleHref } from './article-ui';
import { useAllArticles } from './use-all-articles';
import { orderDate } from '../../content/articles/articles-index';
import { newestMidpatchOnly, orderWithMidPatch } from '../../lib/articles/midpatch-addendum-merge';
import { usePatchUpdate } from './use-latest-patch-update';
import type { ArticleMeta } from '../../content/articles/article-types';

/** True for articles about the current set: a 19.x patch, or tagged "Mùa 19". */
function isCurrentSet(a: ArticleMeta): boolean {
  return a.patch?.startsWith('19') === true || (a.tags ?? []).some((t) => /mùa 19/i.test(t));
}

/** Featured articles, current set first (stable: each group keeps its date order). */
function homeArticles(all: readonly ArticleMeta[]): ArticleMeta[] {
  const featured = newestMidpatchOnly(all.filter((a) => !a.unfeatured));
  return [...featured.filter(isCurrentSet), ...featured.filter((a) => !isCurrentSet(a))].slice(0, 4);
}

export function LatestArticlesStrip() {
  const href = useArticleHref();
  const { articles: ARTICLES } = useAllArticles();
  // Same order as /news: patch notes that just got a mid-patch section count as updated
  const { update: patchUpdate } = usePatchUpdate();
  const midPatch = patchUpdate?.kind === 'midpatch' ? patchUpdate : null;
  if (ARTICLES.length === 0) return null;
  return (
    <section className="mt-12 pt-8" aria-labelledby="latest-articles">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="latest-articles" className="font-tft-display text-[20px] text-[#F3F4F6]">
          {tx('Latest articles', 'Bài viết mới nhất')}
        </h2>
        <a href={href(null)} onClick={onInAppClick} className="text-[12px] text-[#9CA3AF] hover:text-[#F3F4F6]">
          {tx('See all', 'Xem tất cả')} →
        </a>
      </div>
      <div className="mt-4 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {homeArticles(orderWithMidPatch(ARTICLES, orderDate, midPatch?.slug, midPatch?.at.slice(0, 10))).map((a) => (
          <ArticleCard key={a.slug} meta={a} />
        ))}
      </div>
    </section>
  );
}
