/**
 * "Bài viết mới nhất" row under the tier list: the four newest articles, linking into /news.
 * Vietnamese pages only, since the articles are written in Vietnamese.
 */
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { ArticleCard, onInAppClick, useArticleHref } from './article-ui';
import { useAllArticles } from './use-all-articles';

export function LatestArticlesStrip() {
  const { locale } = useLanguage();
  const href = useArticleHref();
  const { articles: ARTICLES } = useAllArticles();
  if (locale !== 'vi' || ARTICLES.length === 0) return null;
  return (
    <section className="mt-12 border-t border-white/[0.06] pt-8" aria-labelledby="latest-articles">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="latest-articles" className="font-tft-display text-[20px] text-[#F3F4F6]">
          Bài viết mới nhất
        </h2>
        <a href={href(null)} onClick={onInAppClick} className="text-[12px] text-[#9CA3AF] hover:text-[#F3F4F6]">
          Xem tất cả →
        </a>
      </div>
      <div className="mt-4 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {ARTICLES.filter((a) => !a.unfeatured).slice(0, 4).map((a) => (
          <ArticleCard key={a.slug} meta={a} />
        ))}
      </div>
    </section>
  );
}
