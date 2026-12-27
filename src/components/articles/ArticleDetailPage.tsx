/**
 * /news/{slug}: one article. The Markdown body is a lazy chunk rendered with the same renderer the
 * Worker uses for the crawlable HTML, so what readers and Googlebot see is identical.
 */
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import {
  articleBySlug,
  hasArticleTranslation,
  loadArticleBody,
  loadLocalizedArticleBody,
  loadLocalizedArticleMeta,
  localizeArticleMeta,
} from '../../content/articles/articles-index';
import type { ArticleMeta, LocalizedArticleMeta } from '../../content/articles/article-types';
import { fetchAutoArticle, fetchMidPatchAddenda, registerTranslatedTitles, useAllArticles } from './use-all-articles';
import { markPatchArticleRead } from './use-latest-patch-update';
import { coverArtUrls } from './cover-art';
import { mergeMidPatchAddenda, withMidpatchKinds, type MidPatchAddendum } from '../../lib/articles/midpatch-addendum-merge';
import { readingMinutes, renderArticleMarkdown, youtubeEmbedUrl } from '../../lib/articles/article-markdown';
import { localizeArticleHref, localizeArticleSources } from '../../lib/articles/article-sources-locale';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { navigateInApp, resolveAssistantHref } from '../assistant/assistant-navigate';
import { PatchImpactBlock } from '../details/PatchImpactBlock';
import { articleEntityIcon } from '../../lib/articles/article-entity-icon';
import { ArticleHero } from './ArticleHero';
import { ArticleCard, ArticleMetaLine, formatArticleDate, onInAppClick, useArticleHref } from './article-ui';
import { Mascot } from '../common/mascot';
import { DelayedReveal, LoadingStatus, SkeletonLine } from '../primitives/loading-states';

/** Swaps a lite YouTube figure (thumbnail link) for the privacy-enhanced player, which starts playing. */
function mountYoutubeEmbed(figure: HTMLElement): void {
  const id = figure.dataset.yt;
  const link = figure.querySelector('a');
  if (!id || !link) return;
  const iframe = document.createElement('iframe');
  iframe.src = youtubeEmbedUrl(id);
  iframe.title = figure.querySelector('img')?.alt || 'Video YouTube';
  iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
  iframe.allowFullscreen = true;
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  link.replaceWith(iframe);
  iframe.focus();
}

/** Internal links inside the article body navigate in-app, in the reader's locale; video thumbnails play in place. */
function onProseClick(e: MouseEvent<HTMLDivElement>) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  const figure = (e.target as HTMLElement).closest<HTMLElement>('figure[data-yt]');
  if (figure?.querySelector('a')?.contains(e.target as Node)) {
    e.preventDefault();
    mountYoutubeEmbed(figure);
    return;
  }
  const a = (e.target as HTMLElement).closest('a');
  const raw = a?.getAttribute('href');
  if (!a || !raw || !raw.startsWith('/') || raw.startsWith('//')) return;
  const href = resolveAssistantHref(raw);
  if (!href) return;
  e.preventDefault();
  navigateInApp(href);
}

/**
 * Contents: a plain list that sticks under the header; the section being read is the one in white
 * (scroll spy on the article's h2s). No panel, borders, bars or fills.
 */
function TableOfContents({ items }: { items: { id: string; text: string }[] }) {
  const [active, setActive] = useState<string | null>(items[0]?.id ?? null);
  useEffect(() => {
    const heads = items.map((h) => document.getElementById(h.id)).filter((el): el is HTMLElement => Boolean(el));
    if (!heads.length) return;
    const onScroll = () => {
      // Last heading that has scrolled above the reading line (header + some air)
      let current = heads[0].id;
      for (const el of heads) if (el.getBoundingClientRect().top <= 140) current = el.id;
      setActive(current);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [items]);

  return (
    <nav aria-label={tx('Contents', 'Mục lục')} className="sticky top-28">
      <p className="text-[12px] text-[#848B98]">{tx('Contents', 'Mục lục')}</p>
      <ul className="mt-3 space-y-2.5 text-[13px] leading-snug">
        {items.map((h) => {
          const on = h.id === active;
          return (
            <li key={h.id}>
              <a
                href={`#${h.id}`}
                aria-current={on ? 'location' : undefined}
                className={`transition-colors ${on ? 'text-[#F3F4F6]' : 'text-[#848B98] hover:text-[#D1D5DB]'}`}
              >
                {h.text}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Placeholder lines for the article's text. */
function TextSkeleton() {
  return (
    <div className="max-w-[760px]">
      <LoadingStatus label={tx('Loading page', 'Đang tải trang')} />
      <DelayedReveal>
        <div className="space-y-3" aria-hidden>
          {['w-11/12', 'w-full', 'w-10/12', 'w-[96%]', 'w-8/12'].map((w) => (
            <SkeletonLine key={w} className={w} />
          ))}
        </div>
      </DelayedReveal>
    </div>
  );
}

export default function ArticleDetailPage({ slug }: { slug: string }) {
  const { locale } = useLanguage();
  const href = useArticleHref();
  const bundled = articleBySlug(slug);
  const [autoMeta, setAutoMeta] = useState<ArticleMeta | null>(null);
  // Translated title/description/cover label for this page's language (null = show Vietnamese)
  const [localMeta, setLocalMeta] = useState<LocalizedArticleMeta | null>(null);
  const baseMeta = bundled ?? autoMeta ?? undefined;
  const meta = baseMeta ? localizeArticleMeta(baseMeta, localMeta) : undefined;
  const [body, setBody] = useState<string | null>(null);
  /** The body shown is in the page's language (false: the Vietnamese original). */
  const [translated, setTranslated] = useState(locale === 'vi');
  /** missing: no such article (404); error: it could not be loaded (network / server), retry offered */
  const [failure, setFailure] = useState<null | 'missing' | 'error'>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const { articles } = useAllArticles();

  // Hand-written body from its chunk (translated one when it exists); otherwise an auto-written
  // article from the API, which answers in the page's language when it has a translation
  useEffect(() => {
    let alive = true;
    setBody(null);
    setFailure(null);
    setAutoMeta(null);
    setLocalMeta(null);
    const load = bundled
      ? (async () => {
          const useTranslation = hasArticleTranslation(slug, locale) && locale !== 'vi';
          const [md, metas] = await Promise.all([
            useTranslation ? loadLocalizedArticleBody(slug, locale) : loadArticleBody(slug),
            useTranslation ? loadLocalizedArticleMeta(locale) : Promise.resolve(null),
          ]);
          if (md == null) return null;
          return { meta: bundled, body: md, translated: locale === 'vi' || (useTranslation && Boolean(metas?.[slug])), local: metas?.[slug] ?? null };
        })()
      : fetchAutoArticle(slug, locale).then((res) => (res ? { ...res, translated: locale === 'vi' || res.translated, local: null } : null));
    load
      .then((res) => {
        if (!alive) return;
        if (!res) return setFailure(bundled ? 'error' : 'missing');
        if (!bundled) setAutoMeta(res.meta);
        setLocalMeta(res.local);
        if (res.local) registerTranslatedTitles(locale, { [slug]: res.local });
        setTranslated(res.translated);
        setBody(res.body);
      })
      .catch(() => alive && setFailure('error'));
    return () => {
      alive = false;
    };
  }, [slug, bundled, locale, reloadKey]);

  // Mid-patch (B/C patch) sections added after publishing, in the body's language; patch articles only
  const [addenda, setAddenda] = useState<MidPatchAddendum[]>([]);
  const bodyLang = translated && locale !== 'vi' ? locale : 'vi';
  const isPatchArticle = baseMeta?.category === 'patch';
  useEffect(() => {
    setAddenda([]);
    if (!isPatchArticle) return;
    let alive = true;
    fetchMidPatchAddenda(slug, bodyLang).then((items) => alive && setAddenda(items));
    return () => {
      alive = false;
    };
  }, [slug, bodyLang, isPatchArticle]);

  // Internal links follow the body's language, like the server render (/en/news/x stays /en/…)
  const rendered = useMemo(
    () =>
      body
        ? renderArticleMarkdown(withMidpatchKinds(mergeMidPatchAddenda(body, addenda, bodyLang), baseMeta?.midpatch, bodyLang), {
            entityIcon: articleEntityIcon,
            localizeHref: (h) => localizeArticleHref(h, bodyLang),
          })
        : null,
    [body, addenda, bodyLang, baseMeta?.midpatch]
  );
  // Opening patch notes clears the "Mới" flag of their newest update (header + tier list)
  useEffect(() => {
    if (isPatchArticle && rendered) markPatchArticleRead(slug);
  }, [slug, isPatchArticle, rendered]);

  // /news/{slug}#section (the tier list and header link to a mid-patch section): the browser cannot
  // jump there itself because the body and its mid-patch sections arrive after load. Once per hash.
  const hashScrolled = useRef<string | null>(null);
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    const key = `${slug}#${id}`;
    if (!rendered || !id || hashScrolled.current === key) return;
    const el = document.getElementById(id);
    if (!el) return;
    hashScrolled.current = key;
    // After navigateInApp's scroll to the top; clears the two-row sticky header
    window.setTimeout(() => {
      window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 112), behavior: 'auto' });
    }, 60);
  }, [rendered, slug]);

  // Same category first, then newest
  const related = useMemo(() => {
    const others = articles.filter((a) => a.slug !== slug && !a.unfeatured);
    const same = meta ? others.filter((a) => a.category === meta.category) : [];
    return [...same, ...others.filter((a) => !same.includes(a))].slice(0, 3);
  }, [articles, slug, meta]);
  // What follows the text waits for it
  const settled = Boolean(rendered || failure);
  const toc = rendered?.headings.filter((h) => h.level === 2) ?? [];
  // Riot links in the reader's Riot locale, English titles instead of Vietnamese ones off /vi
  const sources = useMemo(() => localizeArticleSources(meta?.sources, locale), [meta?.sources, locale]);

  // Same frame as the article below (breadcrumb line, cover, text) and at least a screen tall, so the footer
  // stays out of sight until the text is in: it used to flash up and jump away (CLS p75 0.42, 28/12/2026)
  if (!meta && !failure) {
    return (
      <div className="mx-auto min-h-svh max-w-[1060px] py-2" aria-busy="true">
        <div className="mb-3 h-[18px]" />
        <div className="aspect-video rounded-[10px] bg-[#181B22] sm:aspect-[21/9]" />
        <div className="mt-10">
          <TextSkeleton />
        </div>
      </div>
    );
  }

  if (!meta) {
    return (
      <div className="py-10 text-center">
        <Mascot size={64} mood="surprised" className="mx-auto mb-3" />
        <p className="text-[14px] text-[#9CA3AF]">
          {failure === 'missing'
            ? tx('Article not found.', 'Không tìm thấy bài viết.')
            : tx('This article could not be loaded.', 'Không tải được bài viết.')}
        </p>
        {failure === 'error' && (
          <button type="button" onClick={() => setReloadKey((n) => n + 1)} className="mt-3 mr-4 inline-block text-[13px] font-semibold text-[#F5D388] hover:underline">
            {tx('Retry', 'Thử lại')}
          </button>
        )}
        <a href={href(null)} onClick={onInAppClick} className="mt-3 inline-block text-[13px] text-[#F5D388] hover:underline">
          {tx('All articles', 'Tất cả bài viết')}
        </a>
      </div>
    );
  }

  return (
    <article className="mx-auto max-w-[1060px] py-2">
      <nav aria-label="Breadcrumb" className="mb-3 text-[12px] text-[#848B98]">
        <a href={href(null)} onClick={onInAppClick} className="hover:text-[#F3F4F6]">
          {tx('Articles', 'Bài viết')}
        </a>
        <span aria-hidden> / </span>
        <span className="text-[#9CA3AF]">{meta.coverLabel}</span>
      </nav>

      <ArticleHero
        cover={meta.cover}
        art={coverArtUrls(baseMeta ?? meta)}
        title={meta.title}
        top={
          <div className="text-[12px] sm:text-[13px] sm:[&_*]:text-[#C9CDD4]">
            <ArticleMetaLine
              meta={meta}
              extra={
                rendered ? (
                  <>
                    <span aria-hidden> · </span>
                    {tx('{n} min read', '{n} phút đọc', { n: readingMinutes(rendered.words) })}
                  </>
                ) : null
              }
            />
          </div>
        }
      />
      {locale !== 'vi' && body && (
        <p className="mt-3 text-[12px] text-[#848B98]">
          {translated
            ? tx('Translated from the Vietnamese original by MetaTFT.cc.', '')
            : tx('This article is written in Vietnamese.', '')}
        </p>
      )}

      {/* Article column + contents rail (the rail starts level with the first line of the body) */}
      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_220px] lg:gap-14">
        <div className="min-w-0 max-w-[760px]">
          {failure ? (
            <p className="text-[14px] text-[#9CA3AF]">
              {tx('This article could not be loaded. Refresh to try again.', 'Không tải được bài viết. Tải lại trang để thử lại.')}
            </p>
          ) : rendered ? (
            <div className="article-prose" onClick={onProseClick} dangerouslySetInnerHTML={{ __html: rendered.html }} />
          ) : (
            <div className="min-h-svh" aria-busy="true">
              <TextSkeleton />
            </div>
          )}

          {settled && meta.patch ? <PatchImpactBlock patch={meta.patch} /> : null}

          {settled && sources.length ? (
            <section className="mt-10 pt-5">
              <h2 className="text-[13px] font-semibold text-[#E4E7EC]">{tx('Official sources', 'Nguồn chính thức')}</h2>
              <ul className="mt-2 space-y-1 text-[13px]">
                {sources.map((s) => (
                  <li key={s.url}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-[#F5D388] hover:underline">
                      {s.title} ↗
                    </a>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[12px] text-[#848B98]">
                {tx(
                  'Summarized by MetaTFT.cc. Numbers follow the official source; see the original for the full list.',
                  'Bài viết do MetaTFT.cc tóm tắt. Các con số theo nguồn chính thức, xem bản gốc để có danh sách đầy đủ.'
                )}
                {meta.updatedAt ? ` ${tx('Updated {d}.', 'Cập nhật {d}.', { d: formatArticleDate(meta.updatedAt) })}` : ''}
              </p>
            </section>
          ) : null}
        </div>

        {toc.length > 2 && (
          <aside className="hidden lg:block">
            <TableOfContents items={toc} />
          </aside>
        )}
      </div>

      {settled && related.length > 0 && (
        <section className="mt-12 pt-8" aria-labelledby="related-articles">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="related-articles" className="text-[17px] font-semibold text-[#F3F4F6]">
              {tx('More articles', 'Bài viết khác')}
            </h2>
            <a href={href(null)} onClick={onInAppClick} className="text-[12px] text-[#9CA3AF] hover:text-[#F3F4F6]">
              {tx('All articles', 'Tất cả bài viết')} →
            </a>
          </div>
          <div className="mt-4 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((a) => (
              <ArticleCard key={a.slug} meta={a} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
