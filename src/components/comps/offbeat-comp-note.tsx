/**
 * "Bài dị" (hand-picked off-meta comps, src/data/offbeat-comps-set19.json): they render as ordinary comp
 * rows on /bai-di. This module holds what differs: the description line under the row.
 */
import React from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp } from '../../types/tft';
import { SocialMark } from '../support/community-links';
import { isOffbeatNew } from '../../lib/offbeat/offbeat-new-badge';

/** The line under a bài dị row: patch and date, its hook, our guide videos. No stats: they came from every comp the
 *  unit is in and from few games (owner 27/12/2026: "ko show số liệu vì khá ít, ko phù hợp"). */
export const OffbeatNote: React.FC<{ comp: MetaComp; className?: string }> = ({ comp, className = '' }) => {
  const { lang } = useLanguage();
  const offbeat = comp.offbeat;
  if (!offbeat) return null;
  return (
    <p className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] leading-snug text-[#D1D5DB] ${className}`}>
      {/* Which patch it is for and when it went up (Định 09/12/2026: "nên show phiên bản"): a small chamfered
          plate in the hextech gold frame, like a patch tag in the game client, then the post date */}
      <span className="inline-flex items-center gap-2 whitespace-nowrap">
        <span
          className="inline-flex p-[1px]"
          style={{
            clipPath: 'polygon(4px 0, calc(100% - 4px) 0, 100% 4px, 100% calc(100% - 4px), calc(100% - 4px) 100%, 4px 100%, 0 calc(100% - 4px), 0 4px)',
            background: 'linear-gradient(145deg,#F0E6D2 0%,#C8AA6E 30%,#785A28 70%,#C8AA6E 100%)',
          }}
        >
          <span
            className="inline-flex items-center gap-1 h-[22px] px-2 bg-[#14171D] font-tft-display text-[12px] uppercase tracking-[0.06em] leading-none"
            style={{ clipPath: 'polygon(3.5px 0, calc(100% - 3.5px) 0, 100% 3.5px, 100% calc(100% - 3.5px), calc(100% - 3.5px) 100%, 3.5px 100%, 0 calc(100% - 3.5px), 0 3.5px)' }}
          >
            <span className="text-[#A09B8C]">{tx('Patch', 'Bản')}</span>
            <span className="text-[#F0E6D2]">{offbeat.addedPatch}</span>
          </span>
        </span>
        {offbeat.addedAt && (
          <span className="font-mono-num text-[12px] text-[#8B919C]">
            {Number(offbeat.addedAt.slice(8, 10))}/{Number(offbeat.addedAt.slice(5, 7))}
          </span>
        )}
        {/* Same solid tag as the nav's "Mới" */}
        {isOffbeatNew(comp) && (
          <span className="inline-flex items-center h-[17px] px-1.5 rounded-[4px] bg-[#E9C86F] text-[#191409] text-[10px] font-bold leading-none">
            {tx('New', 'Mới')}
          </span>
        )}
      </span>
      {/* The hook reads as a headline (Oswald), its big number in the DỊ strip's violet */}
      <span className="font-tft-display text-[17px] leading-tight text-[#F3F4F6]">
        {(lang === 'en' ? offbeat.hookEn : offbeat.hook).split(/(\d[\d.,]{2,}\d)/).map((part, i) =>
          i % 2 === 1 ? (
            <span key={i} className="text-[#C4B5FD]">{part}</span>
          ) : (
            part
          )
        )}
      </span>
      {/* Our guide video: TikTok + the Facebook Page reel (Định 10/12/2026 "từ nay thêm link fb"). Links sit
          inside the clickable row header, so they must not toggle the row. The first carries the label, the
          second just its brand name. */}
      {[
        offbeat.videoUrl && { id: 'tiktok' as const, href: offbeat.videoUrl, brand: 'TikTok' },
        offbeat.fbUrl && { id: 'facebook' as const, href: offbeat.fbUrl, brand: 'Facebook' },
      ]
        .filter((l): l is { id: 'tiktok' | 'facebook'; href: string; brand: string } => Boolean(l))
        .map((l, i) => (
          <a
            key={l.id}
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            aria-label={i === 0 ? undefined : `${tx('Watch the guide', 'Xem video hướng dẫn')} · ${l.brand}`}
            // A quiet filled pill (no outline): the same weight as the row's other secondary actions
            className="h-7 px-2.5 rounded-[6px] inline-flex items-center gap-1.5 bg-white/[0.08] hover:bg-white/[0.13] text-[12px] font-semibold text-[#F3F4F6] transition-colors"
          >
            <SocialMark id={l.id} size={13} />
            {i === 0 ? tx('Watch the guide', 'Xem video hướng dẫn') : l.brand}
          </a>
        ))}
    </p>
  );
};
