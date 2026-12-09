/**
 * Keeps /news in step with Riot: each run looks at Riot's newest vi-vn posts and writes an article
 * for the first one we don't have yet (one per run keeps the cron short and the Gemini quota safe).
 *
 * Only posts from the last FRESH_DAYS are considered, so this never back-fills old seasons, and
 * posts already covered by a hand-written article (its sources link) are skipped. A post that fails
 * the checks is retried on later runs, at most MAX_ATTEMPTS times.
 */
import { ARTICLES } from '../../content/articles/articles-index';
import type { DbAdapter } from '../db/adapter';
import { isArticleLlmConfigured, isTransientLlmError, type ArticleLlmConfig } from './article-llm';
import {
  getAutoArticleState,
  isAutoSlugTaken,
  recordAutoArticleFailure,
  savePublishedAutoArticle,
} from './auto-article-store';
import { planArticle, writeArticleFromRiot } from './auto-article-writer';
import { fetchRiotArticleText, fetchRiotNewsList, type RiotNewsEntry } from './riot-news-source';

const FRESH_DAYS = 14;
const MAX_ATTEMPTS = 3;
/** Riot categories worth an article (esports results and legal notices are skipped). */
const CATEGORIES = new Set(['game-updates', 'dev', 'media']);
const SKIP_TITLE = /chính sách|điều khoản|privacy|terms|người có ảnh hưởng|influencer/i;

export interface AutoNewsResult {
  status: 'published' | 'failed' | 'idle';
  riotKey?: string;
  slug?: string;
  title?: string;
  error?: string;
}

function coveredByStaticArticle(entry: RiotNewsEntry): boolean {
  return ARTICLES.some((a) => a.sources?.some((s) => s.url.replace(/\/+$/, '').endsWith(`/${entry.key}`)));
}

function vnToday(now: number): string {
  return new Date(now + 7 * 3600_000).toISOString().slice(0, 10);
}

export async function runAutoNewsPipeline(
  db: DbAdapter,
  opts: { llm: ArticleLlmConfig; now?: number; onlyKey?: string }
): Promise<AutoNewsResult> {
  if (!isArticleLlmConfigured(opts.llm)) return { status: 'idle', error: 'no article model configured (GEMINI_API_KEY / CF_AIG_*)' };
  const now = opts.now ?? Date.now();
  const list = await fetchRiotNewsList();

  let candidate: RiotNewsEntry | undefined;
  for (const entry of list) {
    if (opts.onlyKey ? entry.key !== opts.onlyKey : false) continue;
    if (!opts.onlyKey) {
      const age = now - Date.parse(entry.publishedAt);
      if (!(age >= 0 && age <= FRESH_DAYS * 86_400_000)) continue;
      if (!CATEGORIES.has(entry.category) || SKIP_TITLE.test(entry.title)) continue;
    }
    if (coveredByStaticArticle(entry)) continue;
    const state = await getAutoArticleState(db, entry.key);
    if (state?.status === 'published') continue;
    if (state && state.attempts >= MAX_ATTEMPTS && !opts.onlyKey) continue;
    candidate = entry;
    break;
  }
  if (!candidate) return { status: 'idle' };

  try {
    const plan = planArticle(candidate);
    const staticTaken = ARTICLES.some((a) => a.slug === plan.slug);
    if (staticTaken || (await isAutoSlugTaken(db, plan.slug, candidate.key))) {
      throw new Error(`slug ${plan.slug} already used`);
    }
    const text = await fetchRiotArticleText(candidate);
    const article = await writeArticleFromRiot(opts.llm, candidate, text, vnToday(now));
    await savePublishedAutoArticle(db, candidate.key, article.meta, article.body);
    return { status: 'published', riotKey: candidate.key, slug: article.meta.slug, title: article.meta.title };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    // Gemini quota / overload: try the same post again next run, no attempt spent, no failure notice
    if (isTransientLlmError(error)) return { status: 'idle' };
    await recordAutoArticleFailure(db, candidate.key, error).catch(() => undefined);
    return { status: 'failed', riotKey: candidate.key, title: candidate.title, error };
  }
}
