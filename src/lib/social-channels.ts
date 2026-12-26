/**
 * MetaTFT.cc's own community channels (TikTok, Facebook, YouTube, Discord, Zalo). One list feeds the footer's
 * "Join the community" block, the /lien-he page and Organization.sameAs in the JSON-LD.
 *
 * A channel without a URL is not shown anywhere: set `url` when the channel goes live. Zalo is a
 * Vietnamese app, so it is offered on the Vietnamese site only.
 */
import type { SiteLang } from './seo/site-config';

export type SocialChannelId = 'tiktok' | 'facebook' | 'youtube' | 'discord' | 'zalo';

export interface SocialChannel {
  id: SocialChannelId;
  name: string;
  /** Public page or invite link; null = not launched yet (hidden). */
  url: string | null;
  /** Handle shown next to the name, e.g. "@metatft.cc". */
  handle?: string;
  /** Call to action on the button: [English, Vietnamese]. */
  action: readonly [string, string];
  /** Only listed on the Vietnamese site. */
  viOnly?: boolean;
  /** A group invite (chat community), not a MetaTFT.cc profile page: Choncc invites new visitors to
   *  these, and they stay out of Organization.sameAs. */
  invite?: boolean;
}

export const SOCIAL_CHANNELS: readonly SocialChannel[] = [
  { id: 'tiktok', name: 'TikTok', url: 'https://www.tiktok.com/@metatft.cc', handle: '@metatft.cc', action: ['Follow', 'Theo dõi'] },
  { id: 'facebook', name: 'Facebook', url: 'https://www.facebook.com/people/Metatftcc/61597127195307/', action: ['Follow', 'Theo dõi'] },
  // Not linked on the site (owner, 27/12/2026): ask before filling the URL in.
  { id: 'youtube', name: 'YouTube', url: null, action: ['Subscribe', 'Đăng ký'] },
  { id: 'zalo', name: 'Zalo', url: 'https://zalo.me/g/e19m23cafyjgik3qnvru', action: ['Join group', 'Vào nhóm'], viOnly: true, invite: true },
  { id: 'discord', name: 'Discord', url: 'https://discord.gg/VgcUgFGXd', action: ['Join', 'Tham gia'], invite: true },
];

/** Live channels for one site language (Zalo only in Vietnamese). */
export function socialChannelsFor(lang: SiteLang): SocialChannel[] {
  return SOCIAL_CHANNELS.filter((c) => c.url && (!c.viOnly || lang === 'vi'));
}

/**
 * Every live channel URL (all languages), for Organization.sameAs. Group invites (Zalo, Discord) are
 * left out: they are chat communities, not MetaTFT.cc profile pages, so not "the same entity".
 */
export const SOCIAL_CHANNEL_URLS: readonly string[] = SOCIAL_CHANNELS.flatMap((c) =>
  c.url && !c.invite ? [c.url] : []
);
