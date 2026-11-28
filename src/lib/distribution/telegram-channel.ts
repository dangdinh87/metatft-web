/**
 * Posts to a Telegram broadcast channel with the same bot token the report notifier uses
 * (TELEGRAM_BOT_TOKEN). The channel itself comes from TELEGRAM_CHANNEL_ID, so user reports
 * (TELEGRAM_CHAT_ID) and public posts never share a destination. Never throws.
 */
import { escapeTelegramHtml } from '../assistant/telegram-notify';
import type { DistributionEnv, DistributionPost } from './types';

const MAX_MESSAGE = 4000;

export function isTelegramChannelConfigured(env: DistributionEnv): boolean {
  return Boolean(env.TELEGRAM_BOT_TOKEN?.trim() && env.TELEGRAM_CHANNEL_ID?.trim());
}

export function renderTelegramPost(post: DistributionPost): string {
  const text = `<b>${escapeTelegramHtml(post.title)}</b>\n${escapeTelegramHtml(post.body)}\n\n<a href="${escapeTelegramHtml(post.url)}">${escapeTelegramHtml(post.linkLabel)}</a>`;
  // Cut on a line boundary: a slice inside a tag makes Telegram answer 400
  if (text.length <= MAX_MESSAGE) return text;
  const lines = escapeTelegramHtml(post.body).split('\n');
  const tail = `\n…\n\n<a href="${escapeTelegramHtml(post.url)}">${escapeTelegramHtml(post.linkLabel)}</a>`;
  let head = `<b>${escapeTelegramHtml(post.title)}</b>`;
  for (const line of lines) {
    if (head.length + line.length + tail.length + 1 > MAX_MESSAGE) break;
    head += `\n${line}`;
  }
  return head + tail;
}

export async function postToTelegramChannel(env: DistributionEnv, post: DistributionPost): Promise<boolean> {
  // `.trim()`: env tooling has left a trailing "\n" on secrets before; it lands in the URL and 404s
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = env.TELEGRAM_CHANNEL_ID?.trim();
  if (!token || !chatId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: renderTelegramPost(post),
        parse_mode: 'HTML',
        // Articles show their OG card; the weekly list links to the tier list
        disable_web_page_preview: false,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
