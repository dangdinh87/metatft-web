/** Builds the posts: new articles and the Monday top-5 comps. Pure, no I/O. */
import { absoluteCover } from '../../content/articles/articles-index';
import type { ArticleMeta } from '../../content/articles/article-types';
import type { MetaComp } from '../../types/tft';
import type { DistributionPost } from './types';

const DAY_MS = 86_400_000;
/** Only articles this fresh are announced, so switching the channel on never replays the archive. */
const ARTICLE_WINDOW_DAYS = 3;
/** Patch summaries back-filled from older Riot posts carry the old date here and stay quiet. */
const COVERED_WINDOW_DAYS = 7;

/** Vietnam has no DST: Asia/Saigon is a fixed UTC+7. */
const SAIGON_OFFSET_MS = 7 * 3_600_000;

export function saigonClock(nowMs: number): { date: string; weekday: number; hour: number } {
  const d = new Date(nowMs + SAIGON_OFFSET_MS);
  return { date: d.toISOString().slice(0, 10), weekday: d.getUTCDay(), hour: d.getUTCHours() };
}

/** Monday 09:00 (Asia/Saigon) or later on that Monday; returns the week's post key, else null. */
export function weeklyPostKey(nowMs: number): string | null {
  const c = saigonClock(nowMs);
  return c.weekday === 1 && c.hour >= 9 ? `weekly:${c.date}` : null;
}

export const articlePostKey = (slug: string): string => `article:${slug}`;

/** Articles new enough to announce, oldest first (so the channel reads in publishing order). */
export function announceableArticles(articles: readonly ArticleMeta[], nowMs: number): ArticleMeta[] {
  const fresh = (iso: string | undefined, days: number): boolean => {
    const t = iso ? Date.parse(iso) : NaN;
    return Number.isFinite(t) && nowMs - t <= days * DAY_MS && t - nowMs <= DAY_MS;
  };
  return articles
    .filter((a) => fresh(a.publishedAt, ARTICLE_WINDOW_DAYS) && (!a.coversDate || fresh(a.coversDate, COVERED_WINDOW_DAYS)))
    .sort((a, b) => a.publishedAt.localeCompare(b.publishedAt) || a.slug.localeCompare(b.slug));
}

export function buildArticlePost(article: ArticleMeta, origin: string): DistributionPost {
  return {
    title: article.title,
    body: article.description,
    url: `${origin}/news/${article.slug}`,
    linkLabel: 'Đọc bài viết',
    imageUrl: article.cover ? absoluteCover(article.cover, origin) : undefined,
  };
}

const WEEKLY_COUNT = 5;

/**
 * Top comps of the live tier list. Seed comps (no live data yet) and low-confidence ones are left
 * out, and no match counts appear anywhere: only tier, average place and top 4 rate.
 * Returns null when there is nothing worth posting.
 */
export function buildWeeklyTopCompsPost(comps: readonly MetaComp[], origin: string, patch: string): DistributionPost | null {
  const top = comps.filter((c) => c.isLiveClustered && !c.lowSample).slice(0, WEEKLY_COUNT);
  if (top.length < 3) return null;
  const lines = top.map(
    (c, i) => `${i + 1}. ${c.name} (${c.tier}): hạng TB ${c.avgPlace.toFixed(2)}, top 4 ${c.top4Rate.toFixed(1)}%`
  );
  return {
    title: `Top ${top.length} đội hình ĐTCL tuần này${patch ? ` (bản ${patch})` : ''}`,
    body: lines.join('\n'),
    url: `${origin}/`,
    linkLabel: 'Xem bảng xếp hạng đội hình đầy đủ',
  };
}
