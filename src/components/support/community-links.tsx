/**
 * "Join the community" buttons: one per live MetaTFT.cc channel (lib/social-channels.ts), brand mark
 * + call to action ("Theo dõi TikTok"). Flat fills, no borders; the mark keeps its brand colour and
 * hover only lifts the fill. Zalo is listed on the Vietnamese site only.
 */
import React from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { socialChannelsFor, type SocialChannelId } from '../../lib/social-channels';

/** Brand marks this component draws: the community channels plus Telegram (a contact channel). */
export type BrandMarkId = SocialChannelId | 'telegram';

/** Single-path brand marks (Simple Icons geometry), 24×24. Zalo: speech bubble with a Z. */
const MARKS: Record<BrandMarkId, { color: string; path: string }> = {
  telegram: {
    color: '#3AA9E8',
    path: 'M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z',
  },
  tiktok: {
    color: '#F3F4F6',
    path: 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z',
  },
  youtube: {
    color: '#FF3D3D',
    path: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z',
  },
  discord: {
    color: '#7B87F7',
    path: 'M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.211.375-.445.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.618-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.058a.082.082 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.042-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.009c.12.099.246.198.373.292a.077.077 0 0 1-.006.128 12.3 12.3 0 0 1-1.873.891.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.029 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.055c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.029zM8.02 15.331c-1.183 0-2.157-1.086-2.157-2.42 0-1.333.956-2.418 2.157-2.418 1.21 0 2.176 1.095 2.157 2.418 0 1.334-.956 2.42-2.157 2.42zm7.975 0c-1.183 0-2.157-1.086-2.157-2.42 0-1.333.955-2.418 2.157-2.418 1.21 0 2.176 1.095 2.157 2.418 0 1.334-.946 2.42-2.157 2.42z',
  },
  zalo: {
    color: '#3D8BFF',
    path: 'M12 2C6.2 2 1.5 5.9 1.5 10.8c0 2.8 1.6 5.3 4 6.9L4.8 21.5a.5.5 0 0 0 .7.5l4-2.1c.8.2 1.6.2 2.5.2 5.8 0 10.5-3.9 10.5-8.8S17.8 2 12 2Zm-3.6 5.6h7.2v1.6l-4.6 5.2h4.6V16H8.2v-1.6l4.6-5.2H8.4V7.6Z',
  },
};

export const SocialMark: React.FC<{ id: BrandMarkId; size?: number }> = ({ id, size = 16 }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill={MARKS[id].color} className="shrink-0">
    <path d={MARKS[id].path} />
  </svg>
);

/** Buttons for every live channel; renders nothing when none is live for this language. */
export const CommunityLinks: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { locale } = useLanguage();
  const channels = socialChannelsFor(locale);
  if (channels.length === 0) return null;
  const vi = locale === 'vi';
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {channels.map((c) => (
        <li key={c.id}>
          <a
            href={c.url!}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-[#14161C] px-3 text-[13px] text-[#E4E7EC] hover:bg-[#1C1F27] transition-colors duration-200"
          >
            <SocialMark id={c.id} />
            <span className="font-semibold">{`${vi ? c.action[1] : c.action[0]} ${c.name}`}</span>
            {c.handle && <span className="text-[#848B98]">{c.handle}</span>}
          </a>
        </li>
      ))}
    </ul>
  );
};
