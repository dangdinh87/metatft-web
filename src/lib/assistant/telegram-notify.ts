/**
 * Telegram Bot API sender for user reports (pattern from cv-app `shared/lib/telegram.ts`).
 *
 * - HTML parse mode: report text is user input, Markdown would break on stray `_` / `*`.
 * - Every value is escaped; the message is cut on a line boundary so a slice never lands
 *   inside a <b> tag (Telegram answers 400 for broken HTML).
 */

/** Telegram rejects messages over 4096 chars. */
const MAX_MESSAGE = 4000;
const MAX_FIELD = 900;

export interface TelegramConfig {
  botToken?: string;
  chatId?: string;
}

export function isTelegramConfigured(cfg: TelegramConfig): boolean {
  return Boolean(cfg.botToken?.trim() && cfg.chatId?.trim());
}

export function escapeTelegramHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function clamp(text: string): string {
  if (text.length <= MAX_MESSAGE) return text;
  const cut = text.slice(0, MAX_MESSAGE);
  const lastBreak = cut.lastIndexOf('\n');
  return `${lastBreak > 0 ? cut.slice(0, lastBreak) : cut.replace(/<[^>]*$/, '')}\n…`;
}

/** Builds "🚩 <b>Title</b>\n<b>Key:</b> value…", skipping empty fields. */
export function formatReportMessage(
  title: string,
  fields: Record<string, string | number | null | undefined>
): string {
  const lines = Object.entries(fields)
    .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
    .map(
      ([k, v]) =>
        `<b>${escapeTelegramHtml(k)}:</b> ${escapeTelegramHtml(String(v).trim().slice(0, MAX_FIELD))}`
    );
  return clamp(`🚩 <b>${escapeTelegramHtml(title)}</b>\n${lines.join('\n')}`);
}

/** Sends one HTML message. Resolves true when Telegram accepted it. Never throws. */
export async function sendTelegramMessage(cfg: TelegramConfig, html: string): Promise<boolean> {
  // `.trim()`: env tooling has left a trailing "\n" on tokens before — it lands in the URL and 404s
  const token = cfg.botToken?.trim();
  const chatId = cfg.chatId?.trim();
  if (!token || !chatId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: html,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
