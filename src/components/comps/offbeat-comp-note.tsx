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
    <p className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] leading-snug text-[#D1D5DB] ${className}`}>
      <span>{lang === 'en' ? offbeat.hookEn : offbeat.hook}</span>
      {/* Our TikTok guide: a link inside the clickable row header, so it must not toggle the row */}
      {offbeat.videoUrl && (
        <a
          href={offbeat.videoUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1.5 font-semibold text-[#E5E7EB] hover:text-white underline decoration-white/30 underline-offset-[3px] hover:decoration-white/70 transition-colors"
        >
          <SocialMark id="tiktok" size={14} />
          {tx('Video guide', 'Video hướng dẫn')}
        </a>
      )}
      {stats && sigUnit && sigItem && (
        <span className="inline-flex flex-wrap items-center gap-x-2 text-[#9CA3AF]">
          <span>{tx('{unit} with {item}', '{unit} cầm {item}', { unit: locName(sigUnit), item: locName(sigItem) })}</span>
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
