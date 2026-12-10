/**
 * Cron step after the auto-news pipeline: translates published auto-written articles into the other
 * site languages, a few translations per run (keeps the cron short and the Gemini quota safe).
 * A translation is redone when the Vietnamese article changed (source hash); the older one stays served
 * until then, failed retries included (status 'stale', auto-article-store.ts). Order: languages never
 * tried for the current text first (newest article first), then retries, then once-a-day late retries,
 * so a language that keeps failing never holds back the others (SEO audit 10/12/2026: es/pt-br of 8/12
 * burned the hourly budget for three hours while 2/12 waited and was never translated).
 */
import { articleBySlug } from '../../content/articles/articles-index';
import type { DbAdapter } from '../db/adapter';
import { isArticleLlmConfigured, isTransientLlmError, type ArticleLlmConfig } from './article-llm';
import { TRANSLATED_LANGS, sourceHash, translateArticle, type LocalizedArticleText, type TranslatedLang } from './article-translator';
import { listPublishedAutoArticleBodies, recordAutoTranslationFailure, saveAutoTranslation } from './auto-article-store';

const MAX_ATTEMPTS = 3;
/** After the regular tries, one more a day for a few days: a bad model day should not lose a language for good. */
const LATE_RETRIES = 3;
const LATE_RETRY_MS = 24 * 60 * 60 * 1000;
/** Only the newest articles are kept translated; older ones were translated when they were new. */
const NEWEST = 20;

export interface AutoTranslationResult {
  done: string[];
  failed: string[];
  /** "{lang}/{slug}: reason" of jobs that used their last regular or last late attempt this run */
  gaveUp: string[];
}

interface TranslationState {
  status: string;
  attempts: number;
  hash: string;
  updatedAt: number;
}

/** Translation states of these slugs in one query (with the time of the last try, for late retries). */
async function translationStates(db: DbAdapter, slugs: string[]): Promise<Map<string, TranslationState>> {
  if (!slugs.length) return new Map();
  const rows = await db.queryAll<{ slug: string; lang: string; status: string; attempts: number; source_hash: string; updated_at: number | null }>(
    `SELECT slug, lang, status, attempts, source_hash, updated_at FROM auto_article_translations WHERE slug IN (${slugs.map(() => '?').join(', ')})`,
    slugs
  );
  return new Map(rows.map((r) => [`${r.slug}|${r.lang}`, { status: r.status, attempts: r.attempts, hash: r.source_hash, updatedAt: Number(r.updated_at) || 0 }]));
}

interface Job {
  slug: string;
  lang: TranslatedLang;
  source: LocalizedArticleText;
  hash: string;
  /** Attempts already spent on this source text */
  spent: number;
  /** 0 never tried for this text, 1 regular retry, 2 late retry */
  tier: number;
  /** Article position, newest first */
  order: number;
}

/** What is left to do, most useful first. Pure, exported for tests. */
export function planTranslationJobs(
  articles: ReadonlyArray<{ slug: string; source: LocalizedArticleText }>,
  states: ReadonlyMap<string, TranslationState>,
  now: number
): Job[] {
  const jobs: Job[] = [];
  articles.forEach(({ slug, source }, order) => {
    const hash = sourceHash(source);
    for (const lang of TRANSLATED_LANGS) {
      const st = states.get(`${slug}|${lang}`);
      let tier: number | null = null;
      if (!st || st.hash !== hash) tier = 0;
      else if (st.status === 'ok') tier = null;
      else if (st.attempts < MAX_ATTEMPTS) tier = 1;
      else if (st.attempts < MAX_ATTEMPTS + LATE_RETRIES && now - st.updatedAt >= LATE_RETRY_MS) tier = 2;
      if (tier !== null) jobs.push({ slug, lang, source, hash, spent: st && st.hash === hash ? st.attempts : 0, tier, order });
    }
  });
  // Stable: within a tier newest article first, then the site's language order
  return jobs.sort((a, b) => a.tier - b.tier || a.order - b.order);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Telegram for the owner when translations were given up (the cron passes `notify`). */
export function formatTranslationGiveUp(gaveUp: readonly string[]): string {
  return `<b>Dịch bài tự động: bỏ cuộc</b>\n${gaveUp.map((g) => `• ${esc(g)}`).join('\n')}\nKhông có bản dịch cũ thì trang ngôn ngữ đó hiện bản tiếng Việt.`;
}

export async function runAutoTranslationStep(
  db: DbAdapter,
  opts: { llm: ArticleLlmConfig; maxJobs?: number; notify?: (html: string) => Promise<unknown>; now?: number }
): Promise<AutoTranslationResult> {
  const result: AutoTranslationResult = { done: [], failed: [], gaveUp: [] };
  if (!isArticleLlmConfigured(opts.llm)) return result;
  // A hand-written article with the same slug is the one shown; its translations ship in the bundle
  const articles = (await listPublishedAutoArticleBodies(db, NEWEST))
    .filter(({ meta }) => !articleBySlug(meta.slug))
    .map(({ meta, body }) => ({ slug: meta.slug, source: { title: meta.title, description: meta.description, coverLabel: meta.coverLabel, body } }));
  const states = await translationStates(db, articles.map((a) => a.slug));
  const jobs = planTranslationJobs(articles, states, opts.now ?? Date.now()).slice(0, opts.maxJobs ?? 2);
  for (const job of jobs) {
    try {
      const out = await translateArticle(opts.llm, job.lang, job.source);
      await saveAutoTranslation(db, job.slug, job.lang, job.hash, {
        meta: { title: out.title, description: out.description, coverLabel: out.coverLabel },
        body: out.body,
      });
      result.done.push(`${job.lang}/${job.slug}`);
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      result.failed.push(`${job.lang}/${job.slug}: ${error.slice(0, 160)}`);
      // Gemini quota / overload: stop here, nothing recorded, the next run retries
      if (isTransientLlmError(error)) break;
      await recordAutoTranslationFailure(db, job.slug, job.lang, job.hash, error).catch(() => undefined);
      const spent = job.spent + 1;
      if (spent === MAX_ATTEMPTS || spent === MAX_ATTEMPTS + LATE_RETRIES) {
        // A translation of an older text stays served ('stale', recordAutoTranslationFailure)
        const before = states.get(`${job.slug}|${job.lang}`)?.status;
        const notes = [spent === MAX_ATTEMPTS ? 'thử lại mỗi ngày' : '', before === 'ok' || before === 'stale' ? 'giữ bản dịch cũ' : '']
          .filter(Boolean)
          .join(', ');
        result.gaveUp.push(`${job.lang}/${job.slug}${notes ? ` (${notes})` : ''}: ${error.slice(0, 200)}`);
      }
    }
  }
  if (result.gaveUp.length && opts.notify) await opts.notify(formatTranslationGiveUp(result.gaveUp)).catch(() => undefined);
  return result;
}
