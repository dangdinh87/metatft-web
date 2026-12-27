/**
 * /news: our articles (newest one as a wide hero, the rest in a grid) plus the latest official Riot
 * posts, which link out to Riot's site (titles and covers only, nothing copied).
 */
import { TftSearchInput } from '../primitives/TftSearchInput';
import { useDebouncedSearch } from '../../lib/ui/use-debounced-search';
import { foldSearch } from '../../lib/search/fold-search';
import { useEffect, useMemo, useState } from 'react';
import type { ArticleCategory } from '../../content/articles/article-types';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { riotNewsIndexUrl } from '../../lib/articles/riot-news-locale';
import type { SiteLang } from '../../lib/seo/site-config';
import { TftSegmented } from '../primitives/TftSegmented';
import { DelayedReveal, LoadingStatus, Skeleton, SkeletonLine } from '../primitives/loading-states';
import { ArticleCover } from './ArticleCover';
import { useAllArticles } from './use-all-articles';
import { orderDate } from '../../content/articles/articles-index';
import { orderWithMidPatch } from '../../lib/articles/midpatch-addendum-merge';
import { coverArtUrls } from './cover-art';
import { usePatchUpdate } from './use-latest-patch-update';
import { ArticleCard, ArticleMetaLine, categoryLabel, formatArticleDate, onInAppClick, useArticleHref } from './article-ui';

interface OfficialNewsItem {
  title: string;
  url: string;
  publishedAt: string;
  category: string;
  description: string;
  image?: string;
}

type Filter = 'all' | ArticleCategory;

const LIST_WAIT_MS = 2500;

/** The lead story and the first cards, at their real sizes and at least a screen tall. */
function ListSkeleton() {
  return (
    <div className="mt-6 min-h-svh" aria-busy="true">
      <LoadingStatus label={tx('Loading page', 'Đang tải trang')} />
      <DelayedReveal>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:items-center" aria-hidden>
        <Skeleton className="aspect-video rounded-[10px]" />
        <div className="space-y-3">
          {['w-1/3', 'w-full', 'w-11/12', 'w-2/3'].map((w) => (
            <SkeletonLine key={w} className={w} />
          ))}
        </div>
      </div>
      <div className="mt-8 grid gap-x-5 gap-y-8 pt-8 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
        {[0, 1, 2].map((i) => (
          <div key={i}>
            <Skeleton className="aspect-video rounded-[10px]" />
            <SkeletonLine className="mt-3 w-2/3" />
          </div>
        ))}
      </div>
      </DelayedReveal>
    </div>
  );
}

function useOfficialNews(lang: SiteLang) {
  const [items, setItems] = useState<OfficialNewsItem[] | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/news/official?lang=${lang}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d: { items?: OfficialNewsItem[] }) => setItems(d.items ?? []))
      .catch(() => {
        if (!ctrl.signal.aborted) setItems([]);
      });
    return () => ctrl.abort();
  }, [lang]);
  return items;
}

export default function NewsListPage() {
  const { locale } = useLanguage();
  const href = useArticleHref();
  const [filter, setFilter] = useState<Filter>('all');
  // Search by title / summary (owner 22/12/2026: "cần bổ sung ô search ở các chỗ")
  const [searchInput, setSearch] = useState('');
  const search = foldSearch(useDebouncedSearch(searchInput));
  const official = useOfficialNews(locale);
  const { articles: ARTICLES, ready } = useAllArticles();
  // Until the auto-written articles are in, the list would open on an older lead story and swap it for the newest one
  // under the reader (CLS 0.20, 28/12/2026). A slow answer does not hold the page: the bundled list shows after 2.5 s.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setWaited(true), LIST_WAIT_MS);
    return () => window.clearTimeout(id);
  }, []);
  const showList = ready || waited;

  // Only categories that have at least one article get a filter pill
  const filters = useMemo(() => {
    const present = new Set(ARTICLES.map((a) => a.category));
    const order: ArticleCategory[] = ['patch', 'set', 'guide', 'news'];
    return [
      { value: 'all' as Filter, label: tx('All', 'Tất cả') },
      ...order.filter((c) => present.has(c)).map((c) => ({ value: c as Filter, label: categoryLabel({ category: c }, locale) })),
    ];
  }, [locale, ARTICLES]);

  // A mid-patch counts as an update: the patch notes that just changed lead the list (and its category)
  const { update: patchUpdate } = usePatchUpdate();
  const midPatch = patchUpdate?.kind === 'midpatch' ? patchUpdate : null;
  const ordered = useMemo(
    () => orderWithMidPatch(ARTICLES, orderDate, midPatch?.slug, midPatch?.at.slice(0, 10)),
    [ARTICLES, midPatch]
  );
  const byCategory = filter === 'all' ? ordered : ordered.filter((a) => a.category === filter);
  const list = search ? byCategory.filter((a) => foldSearch(`${a.title} ${a.description}`).includes(search)) : byCategory;
  // While searching every hit is a card (no big lead story)
  const hero = search ? undefined : list[0];
  const rest = search ? list : list.slice(1);

  return (
    <div className="py-2">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-tft-display text-[24px] text-[#F3F4F6]">{tx('Latest articles', 'Bài viết mới nhất')}</h1>
          <p className="mt-1 text-[13px] text-[#9CA3AF]">
            {tx(
              'Patch summaries, new sets and guides.',
              'Tóm tắt bản cập nhật, mùa mới và hướng dẫn chơi ĐTCL.'
            )}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <TftSearchInput
            value={searchInput}
            onChange={setSearch}
            size="sm"
            wrapperClassName="w-full sm:w-60"
            placeholder={tx('Search articles', 'Tìm bài viết')}
            aria-label={tx('Search articles', 'Tìm bài viết')}
          />
          {filters.length > 2 && (
            <TftSegmented value={filter} options={filters} onChange={setFilter} ariaLabel={tx('Category', 'Chuyên mục')} />
          )}
        </div>
      </header>

      {!showList && <ListSkeleton />}

      {showList && search && list.length === 0 && (
        <p className="mt-8 text-[13px] text-[#9CA3AF]">{tx('No article matches.', 'Không có bài viết nào khớp.')}</p>
      )}

      {showList && hero && (
        <a
          href={href(hero.slug)}
          onClick={onInAppClick}
          className="group mt-6 grid gap-5 rounded-[10px] outline-none focus-visible:ring-1 focus-visible:ring-white/55 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:items-center"
        >
          <ArticleCover src={hero.cover} label={hero.coverLabel} art={coverArtUrls(hero)} eager />
          <div>
            <ArticleMetaLine meta={hero} />
            <h2 className="mt-2 font-tft-display text-[22px] leading-snug text-[#F3F4F6] transition-colors group-hover:text-[#F5D388]">
              {hero.title}
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-[#C9CDD4]">{hero.description}</p>
            <span className="mt-3 inline-block text-[13px] font-semibold text-[#F5D388]">{tx('Read more', 'Đọc bài')} →</span>
          </div>
        </a>
      )}

      {showList && rest.length > 0 && (
        <div className={`grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 ${hero ? 'mt-8 pt-8' : 'mt-6'}`}>
          {rest.map((a) => (
            <ArticleCard key={a.slug} meta={a} showExcerpt headingLevel={2} />
          ))}
        </div>
      )}

      <section className="mt-12 pt-8" aria-labelledby="official-news">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="official-news" className="text-[17px] font-semibold text-[#F3F4F6]">
            {tx('Official news from Riot', 'Tin chính thức từ Riot')}
          </h2>
          <a
            href={riotNewsIndexUrl(locale)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[12px] text-[#9CA3AF] hover:text-[#F3F4F6]"
          >
            teamfighttactics.leagueoflegends.com ↗
          </a>
        </div>
        {official === null ? (
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i}>
                <div className="aspect-video rounded-[10px] bg-[#181B22] animate-pulse motion-reduce:animate-none" />
                <div className="mt-3 h-3 w-2/3 rounded bg-[#181B22]" />
              </div>
            ))}
          </div>
        ) : official.length === 0 ? (
          <p className="mt-3 text-[13px] text-[#848B98]">
            {tx("The system couldn't load the news right now.", 'Hệ thống chưa tải được tin, thử lại sau nhé.')}
          </p>
        ) : (
          <ul className="mt-4 grid gap-x-5 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
            {official.map((n) => (
              <li key={n.url}>
                <a href={n.url} target="_blank" rel="noopener noreferrer" className="group block">
                  <div className="aspect-video overflow-hidden rounded-[10px] bg-[#181B22]">
                    {n.image && (
                      <img
                        src={n.image}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
                      />
                    )}
                  </div>
                  <p className="mt-2.5 text-[12px] text-[#848B98]">
                    {n.publishedAt ? formatArticleDate(n.publishedAt.slice(0, 10), locale) : ''} · Riot Games ↗
                  </p>
                  <h3 className="mt-1 text-[14px] font-semibold leading-snug text-[#D1D5DB] line-clamp-2 group-hover:text-[#F3F4F6]">
                    {n.title}
                  </h3>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
