/**
 * "Bài dị" (hand-picked off-meta comps, src/data/offbeat-comps-set19.json): they render as ordinary comp
 * rows under the tier list. This module holds what differs: the one-patch lifetime and the description
 * line under the row (the hook, plus the live stats of the comp's tell when the insights API has them).
 */
import React, { useEffect, useState } from 'react';
import { champById, itemById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { fetchUnitItems } from '../../lib/stats/insights-client';
import type { MetaComp, StatsRegion } from '../../types/tft';
import { SocialMark } from '../support/community-links';
import { isOffbeatNew } from '../../lib/offbeat/offbeat-new-badge';

/** "19.1" → [19, 1]; anything else → null. */
function parsePatch(label: string | null | undefined): [number, number] | null {
  const m = /(\d+)\.(\d+)/.exec(label ?? '');
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/**
 * A bài dị lives for one patch: listed while the live patch is the one it was added on (or an older
 * label, e.g. a stale bundle), hidden once a newer patch is live. Unknown patch → listed.
 */
export function isOffbeatCurrent(comp: MetaComp, livePatch: string | null): boolean {
  const added = parsePatch(comp.offbeat?.addedPatch);
  const live = parsePatch(livePatch);
  if (!added || !live) return true;
  return live[0] < added[0] || (live[0] === added[0] && live[1] <= added[1]);
}

/** Live stats of the comp's tell (carry + key item); null while loading or when the API has none. */
function useSignatureStats(comp: MetaComp, region: StatsRegion, rankFilter: string) {
  const sig = comp.offbeat?.signature;
  const [stats, setStats] = useState<{ avgPlace: number; top4Rate: number } | null>(null);
  useEffect(() => {
    if (!sig) return;
    let cancelled = false;
    fetchUnitItems(sig.unit, region, rankFilter).then((data) => {
      if (cancelled) return;
      const hit = data?.items.find((i) => i.id === sig.item);
      setStats(hit ? { avgPlace: hit.avgPlace, top4Rate: hit.top4Rate } : null);
    });
    return () => {
      cancelled = true;
    };
  }, [sig, region, rankFilter]);
  return stats;
}

/** The line under a bài dị row: its hook, our TikTok guide link, then "Renekton cầm Ấn Phi Thường · TB 4.20 · Top 4 55%" when known. */
export const OffbeatNote: React.FC<{ comp: MetaComp; region: StatsRegion; rankFilter: string; className?: string }> = ({
  comp,
  region,
  rankFilter,
  className = '',
}) => {
  const { lang, locName } = useLanguage();
  const stats = useSignatureStats(comp, region, rankFilter);
  const offbeat = comp.offbeat;
  if (!offbeat) return null;
  const sigUnit = offbeat.signature ? champById.get(offbeat.signature.unit) : undefined;
  const sigItem = offbeat.signature ? itemById.get(offbeat.signature.item) : undefined;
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
      {/* The unit-item stats come from every comp that unit appears in, not from this bài dị's boards:
          say so, or the number reads as this comp's own (audit 10/12/2026 P2-1) */}
      {stats && sigUnit && sigItem && (
        <span className="inline-flex flex-wrap items-center gap-x-2 text-[#9CA3AF]">
          <span>
            {tx('{unit} with {item} across all comps', '{unit} cầm {item} trên mọi đội hình', {
              unit: locName(sigUnit),
              item: locName(sigItem),
            })}
          </span>
          <span className="font-mono-num">
            {tx('Avg', 'TB')} <b className="font-semibold text-[#E5E7EB]">{stats.avgPlace.toFixed(2)}</b>
          </span>
          <span className="font-mono-num">
            Top 4 <b className="font-semibold text-[#E5E7EB]">{stats.top4Rate.toFixed(1)}%</b>
          </span>
        </span>
      )}
    </p>
  );
};
