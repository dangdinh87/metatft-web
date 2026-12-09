/**
 * Cron step after the auto-news pipeline: translates published auto-written articles into the other
 * site languages, a couple of translations per run (keeps the cron short and the Gemini quota safe).
 * A translation is redone when the Vietnamese article changed (source hash), and a language that
 * keeps failing the checks is given up after MAX_ATTEMPTS tries of the same version.
 */
import { articleBySlug } from '../../content/articles/articles-index';
import type { DbAdapter } from '../db/adapter';
import { isArticleLlmConfigured, isTransientLlmError, type ArticleLlmConfig } from './article-llm';
import { TRANSLATED_LANGS, sourceHash, translateArticle, type TranslatedLang } from './article-translator';
import {
  getAutoTranslationStates,
  listPublishedAutoArticleBodies,
  recordAutoTranslationFailure,
  saveAutoTranslation,
} from './auto-article-store';

const MAX_ATTEMPTS = 3;
/** Only the newest articles are kept translated; older ones were translated when they were new. */
const NEWEST = 20;

export interface AutoTranslationResult {
  done: string[];
  failed: string[];
}

export async function runAutoTranslationStep(
  db: DbAdapter,
  opts: { llm: ArticleLlmConfig; maxJobs?: number }
): Promise<AutoTranslationResult> {
  const result: AutoTranslationResult = { done: [], failed: [] };
  if (!isArticleLlmConfigured(opts.llm)) return result;
  let budget = opts.maxJobs ?? 2;
  for (const { meta, body } of await listPublishedAutoArticleBodies(db, NEWEST)) {
    if (budget <= 0) break;
    // A hand-written article with the same slug is the one shown; its translations ship in the bundle
    if (articleBySlug(meta.slug)) continue;
    const source = { title: meta.title, description: meta.description, coverLabel: meta.coverLabel, body };
    const hash = sourceHash(source);
    const states = await getAutoTranslationStates(db, meta.slug);
    const todo = TRANSLATED_LANGS.filter((lang) => {
      const st = states.get(lang);
      if (!st || st.hash !== hash) return true;
      return st.status !== 'ok' && st.attempts < MAX_ATTEMPTS;
    });
    for (const lang of todo) {
      if (budget-- <= 0) break;
      try {
        const out = await translateArticle(opts.llm, lang as TranslatedLang, source);
        await saveAutoTranslation(db, meta.slug, lang, hash, {
          meta: { title: out.title, description: out.description, coverLabel: out.coverLabel },
          body: out.body,
        });
        result.done.push(`${lang}/${meta.slug}`);
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        result.failed.push(`${lang}/${meta.slug}: ${error.slice(0, 160)}`);
        // Gemini quota / overload: stop here, nothing recorded, the next run retries
        if (isTransientLlmError(error)) return result;
        await recordAutoTranslationFailure(db, meta.slug, lang, hash, error).catch(() => undefined);
      }
    }
  }
  return result;
}
