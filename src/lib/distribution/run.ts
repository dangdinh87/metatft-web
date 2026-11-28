/**
 * Distribution cron step: announces new articles and the Monday top-5 comps on Telegram and
 * Discord. Each channel is on only when its secret exists; with none configured this returns
 * before touching the database. A post is recorded per channel in distribution_state, so a
 * failed channel is retried next tick and nothing is ever posted twice.
 */
import { DEFAULT_SITE_ORIGIN, normalizeOrigin } from '../seo/site-config';
import { mergeArticles } from '../../content/articles/articles-index';
import { tftData } from '../../data/gameData';
import { listAutoArticlesSafe } from '../articles/article-server-data';
import { getClusteredMetaComps } from '../clustering/meta-engine';
import type { DbAdapter } from '../db/adapter';
import { isDiscordConfigured, postToDiscord } from './discord-webhook';
import { announceableArticles, articlePostKey, buildArticlePost, buildWeeklyTopCompsPost, weeklyPostKey } from './messages';
import { loadPosted, markPosted } from './state';
import { isTelegramChannelConfigured, postToTelegramChannel } from './telegram-channel';
import type { DistributionChannel, DistributionEnv, DistributionPost } from './types';

/** Articles announced per tick; a batch of new guides spreads over a few 15-minute ticks. */
const MAX_ARTICLES_PER_TICK = 2;

export function enabledChannels(env: DistributionEnv): DistributionChannel[] {
  const out: DistributionChannel[] = [];
  if (isTelegramChannelConfigured(env)) out.push('telegram');
  if (isDiscordConfigured(env)) out.push('discord');
  return out;
}

/** Sends `post` to every channel that has not got it yet and records the ones that accepted it. */
async function deliver(
  db: DbAdapter,
  env: DistributionEnv,
  key: string,
  post: DistributionPost,
  channels: DistributionChannel[],
  already: Set<string>,
  nowMs: number
): Promise<boolean> {
  const pending = channels.filter((c) => !already.has(c));
  if (pending.length === 0) return false;
  const delivered = new Set(already);
  await Promise.all(
    pending.map(async (c) => {
      const ok = c === 'telegram' ? await postToTelegramChannel(env, post) : await postToDiscord(env, post, nowMs);
      if (ok) delivered.add(c);
    })
  );
  if (delivered.size === already.size) return false;
  await markPosted(db, key, delivered, nowMs);
  return true;
}

export interface DistributionResult {
  channels: DistributionChannel[];
  posted: string[];
}

export async function runDistribution(db: DbAdapter, env: DistributionEnv, nowMs = Date.now()): Promise<DistributionResult> {
  const channels = enabledChannels(env);
  const result: DistributionResult = { channels, posted: [] };
  if (channels.length === 0) return result;
  await db.ensureInitialized();
  const origin = normalizeOrigin(env.SITE_URL) || normalizeOrigin(DEFAULT_SITE_ORIGIN);

  // New articles: bundled list + auto-written ones in D1
  const articles = announceableArticles(mergeArticles(await listAutoArticlesSafe(db)), nowMs);
  const weeklyKey = weeklyPostKey(nowMs);
  const posted = await loadPosted(db, [...articles.map((a) => articlePostKey(a.slug)), ...(weeklyKey ? [weeklyKey] : [])]);

  let sent = 0;
  for (const article of articles) {
    if (sent >= MAX_ARTICLES_PER_TICK) break;
    const key = articlePostKey(article.slug);
    const already = posted.get(key) ?? new Set<string>();
    if (channels.every((c) => already.has(c))) continue;
    if (await deliver(db, env, key, buildArticlePost(article, origin), channels, already, nowMs)) {
      result.posted.push(key);
      sent += 1;
    }
  }

  // Weekly top comps: first tick at or after Monday 09:00 Asia/Saigon (retried through that Monday)
  if (weeklyKey) {
    const already = posted.get(weeklyKey) ?? new Set<string>();
    if (!channels.every((c) => already.has(c))) {
      const { comps } = await getClusteredMetaComps(db, { region: 'GLOBAL', lang: 'vi' });
      const post = buildWeeklyTopCompsPost(comps, origin, /\d+\.\d+/.exec(tftData.patchLabel)?.[0] ?? '');
      if (post && (await deliver(db, env, weeklyKey, post, channels, already, nowMs))) result.posted.push(weeklyKey);
    }
  }
  return result;
}
