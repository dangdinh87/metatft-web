/** Channel-agnostic content of one outgoing post; each poster renders it in its own format. */
export interface DistributionPost {
  title: string;
  /** Plain text, may be multiline. Posters escape it themselves. */
  body: string;
  /** Absolute https URL the post links to. */
  url: string;
  /** Label for the link in channels that support one (Telegram). */
  linkLabel: string;
  /** Absolute https image (article cover); only Discord shows it as an embed image. */
  imageUrl?: string;
}

export type DistributionChannel = 'telegram' | 'discord';

/** Secrets that switch a channel on. A channel with a missing secret is skipped silently. */
export interface DistributionEnv {
  /** Same bot as user reports (telegram-notify). The bot must be an admin of the channel. */
  TELEGRAM_BOT_TOKEN?: string;
  /** "@channelusername" or the numeric id ("-100...") of the broadcast channel. */
  TELEGRAM_CHANNEL_ID?: string;
  /** https://discord.com/api/webhooks/{id}/{token} */
  DISCORD_WEBHOOK_URL?: string;
  SITE_URL?: string;
}
