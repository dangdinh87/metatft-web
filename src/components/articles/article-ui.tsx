/**
 * Shared bits for the article pages and the home strip: in-app links, dates and the article card.
 */
import type { MouseEvent, ReactNode } from 'react';
import { articleCategoryLabel, type ArticleMeta } from '../../content/articles/article-types';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { buildSitePath } from '../../lib/seo/site-routes';
import { navigateInApp } from '../assistant/assistant-navigate';
import { ArticleCover } from './ArticleCover';
import { formatPatchUpdateDay, usePatchUpdate } from './use-latest-patch-update';
import { coverArtUrls } from './cover-art';

export function useArticleHref() {
  const { locale } = useLanguage();
  return (slug: string | null) =>
    buildSitePath({ lang: locale, tab: 'comps', detail: null, news: { slug } }).pathname;
}

/** Plain clicks stay in the SPA; modified clicks (new tab, etc.) use the real href. */
export function onInAppClick(e: MouseEvent<HTMLAnchorElement>) {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  navigateInApp(e.currentTarget.getAttribute('href') || '/');
}

export function formatArticleDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return d && m && y ? `${d}/${m}/${y}` : iso;
}

export function categoryLabel(meta: Pick<ArticleMeta, 'category'>, locale: string): string {
  return articleCategoryLabel(meta.category, locale);
}

export function ArticleMetaLine({ meta, extra }: { meta: ArticleMeta; extra?: ReactNode }) {
  const { locale } = useLanguage();
  // The live patch's notes got a mid-patch section after publishing: say so on every card of it
  const { update } = usePatchUpdate();
  const midPatchDay = update?.kind === 'midpatch' && update.parent === meta.slug ? formatPatchUpdateDay(update, locale) : '';
  return (
    <p className="text-[12px] text-[#848B98]">
      <span className="text-[#9CA3AF]">{categoryLabel(meta, locale)}</span>
      <span aria-hidden> · </span>
      <time dateTime={meta.publishedAt}>{formatArticleDate(meta.publishedAt)}</time>
      {midPatchDay && (
        <>
          <span aria-hidden> · </span>
          <span className="font-semibold text-[#F5A623]">{tx('Updated {date}', 'Cập nhật {date}', { date: midPatchDay })}</span>
        </>
      )}
      {extra}
    </p>
  );
}

export function ArticleCard({
  meta,
  showExcerpt = false,
  eager = false,
  headingLevel = 3,
}: {
  meta: ArticleMeta;
  showExcerpt?: boolean;
  eager?: boolean;
  headingLevel?: 2 | 3;
}) {
  const href = useArticleHref()(meta.slug);
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <a href={href} onClick={onInAppClick} className="group block rounded-[10px] outline-none focus-visible:ring-1 focus-visible:ring-white/55">
      <ArticleCover src={meta.cover} label={meta.coverLabel} art={coverArtUrls(meta)} eager={eager} />
      <div className="mt-3">
        <ArticleMetaLine meta={meta} />
        <Heading className="mt-1 text-[15px] font-semibold leading-snug text-[#E4E7EC] line-clamp-2 transition-colors group-hover:text-[#F5D388]">
          {meta.title}
        </Heading>
        {showExcerpt && (
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#9CA3AF] line-clamp-2">{meta.description}</p>
        )}
      </div>
    </a>
  );
}
