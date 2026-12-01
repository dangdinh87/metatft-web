/**
 * "Bài viết mới nhất" row under the tier list: the four newest articles, linking into /news.
 * Vietnamese pages only, since the articles are written in Vietnamese.
 * Current-set (Mùa 19) articles go first; the rest keep their date order behind them.
 */
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { ArticleCard, onInAppClick, useArticleHref } from './article-ui';
import { useAllArticles } from './use-all-articles';
import type { ArticleMeta } from '../../content/articles/article-types';

/** True for articles about the current set: a 19.x patch, or tagged "Mùa 19". */
function isCurrentSet(a: ArticleMeta): boolean {
  return a.patch?.startsWith('19') === true || (a.tags ?? []).some((t) => /mùa 19/i.test(t));
}

/** Featured articles, current set first (stable: each group keeps its date order). */
function homeArticles(all: readonly ArticleMeta[]): ArticleMeta[] {
  const featured = all.filter((a) => !a.unfeatured);
  return [...featured.filter(isCurrentSet), ...featured.filter((a) => !isCurrentSet(a))].slice(0, 4);
}

export function LatestArticlesStrip() {
  const { locale } = useLanguage();
  const href = useArticleHref();
  const { articles: ARTICLES } = useAllArticles();
  if (locale !== 'vi' || ARTICLES.length === 0) return null;
  return (
    <section className="mt-12 pt-8" aria-labelledby="latest-articles">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="latest-articles" className="font-tft-display text-[20px] text-[#F3F4F6]">
          Bài viết mới nhất
        </h2>
        <a href={href(null)} onClick={onInAppClick} className="text-[12px] text-[#9CA3AF] hover:text-[#F3F4F6]">
          Xem tất cả →
        </a>
      </div>
      <div className="mt-4 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {homeArticles(ARTICLES).map((a) => (
          <ArticleCard key={a.slug} meta={a} />
        ))}
      </div>
    </section>
  );
}
