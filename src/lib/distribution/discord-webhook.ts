/** Posts one embed to a Discord channel webhook (DISCORD_WEBHOOK_URL). Never throws. */
import type { DistributionEnv, DistributionPost } from './types';

const WEBHOOK_PATTERN = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;
/** Brand brass, as on the site logo. */
const EMBED_COLOR = 0xd4a853;

export function isDiscordConfigured(env: DistributionEnv): boolean {
  return WEBHOOK_PATTERN.test(env.DISCORD_WEBHOOK_URL?.trim() ?? '');
}

export function renderDiscordPost(post: DistributionPost, nowMs: number): Record<string, unknown> {
  return {
    // Embeds only: no @everyone / role pings can slip in through article text
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: post.title.slice(0, 256),
        url: post.url,
        description: post.body.slice(0, 4000),
        color: EMBED_COLOR,
        ...(post.imageUrl ? { image: { url: post.imageUrl } } : {}),
        footer: { text: 'metatft.cc' },
        timestamp: new Date(nowMs).toISOString(),
      },
    ],
  };
}

export async function postToDiscord(env: DistributionEnv, post: DistributionPost, nowMs: number): Promise<boolean> {
  const url = env.DISCORD_WEBHOOK_URL?.trim() ?? '';
  if (!WEBHOOK_PATTERN.test(url)) return false;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(renderDiscordPost(post, nowMs)),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
