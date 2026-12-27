/**
 * "Gần với đội nào" in the team builder: from three units on, the tier list comps those units point to, each with
 * its average place and the units still missing. The name opens the comp; "Xếp đội này" puts its lineup on the board
 * (with an undo). Same live list as the tier list, fetched only once three units are placed.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { champById } from '../../data/gameData';
import { MIN_UNITS, nearestComps } from '../../lib/comps/nearest-comps';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { track } from '../../lib/track';
import type { BoardUnit, MetaComp, RegionCode } from '../../types/tft';
import { fetchMetaComps, peekMetaComps } from '../../utils/apiClient';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { mergeStaticAndLiveComps } from '../comps/merge-live-comps';

const listed = (comps: MetaComp[]) => mergeStaticAndLiveComps(comps).filter((c) => (c.gamesSampled ?? 0) > 0 && !c.lowSample);

export interface NearestCompsPanelProps {
  units: BoardUnit[];
  region: RegionCode;
  titleClass: string;
  className?: string;
  onLoad: (comp: MetaComp, name: string) => void;
}

export const NearestCompsPanel: React.FC<NearestCompsPanelProps> = ({ units, region, titleClass, className = '', onLoad }) => {
  const { lang, locName } = useLanguage();
  const placed = useMemo(() => [...new Set(units.map((u) => u.champId).filter((id) => !champById.get(id)?.isSummon))], [units]);
  const ready = placed.length >= MIN_UNITS;
  const [loaded, setLoaded] = useState<{ region: RegionCode; comps: MetaComp[] } | null>(() => {
    const hit = peekMetaComps({ region, lang });
    return hit ? { region, comps: listed(hit.comps) } : null;
  });
  // Another server's comps and averages are never shown while this one's load
  const comps = loaded?.region === region ? loaded.comps : null;

  useEffect(() => {
    if (!ready) return;
    let live = true;
    void fetchMetaComps({ region, lang }).then((payload) => {
      // No live list: the bundled comps' numbers are not today's, so nothing is suggested
      if (live) setLoaded({ region, comps: payload.failure ? [] : listed(payload.comps) });
    });
    return () => {
      live = false;
    };
  }, [ready, region, lang]);

  const nearest = useMemo(() => (comps ? nearestComps(placed, comps) : []), [placed, comps]);
  if (ready && comps && comps.length === 0) return null;

  return (
    <div className={`p-3 ${className}`}>
      <h3 className={titleClass}>{tx('Closest comps', 'Gần với đội nào')}</h3>
      {!ready ? (
        <p className="mt-1.5 text-[12px] leading-snug text-[#9CA3AF]">
          {tx('Place {n} units to see which comps they point to.', 'Xếp từ {n} tướng để xem đang hợp với đội nào.', { n: MIN_UNITS })}
        </p>
      ) : !comps ? (
        <p role="status" className="mt-1.5 text-[12px] leading-snug text-[#9CA3AF]">
          {tx('Looking for comps…', 'Đang tìm đội…')}
        </p>
      ) : nearest.length === 0 ? (
        <p className="mt-1.5 text-[12px] leading-snug text-[#9CA3AF]">
          {tx('No comp on the tier list fields these units together.', 'Chưa đội nào trong bảng xếp hạng dùng chung các tướng này.')}
        </p>
      ) : (
        <ul className="mt-2 space-y-3 lg:space-y-2">
          {nearest.map(({ comp, have, missing }) => (
            <li key={comp.id} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
              <div className="min-w-0 flex-1 basis-[200px]">
                <span onClickCapture={() => track('builder_near_open', { item: comp.id })}>
                  <EntityLink kind="comp" id={comp.id} className="block text-[13px] font-semibold leading-snug text-[#F3F4F6] hover:underline focus-ring-brand">
                    {locName(comp)}
                  </EntityLink>
                </span>
                <p className="text-[12px] leading-snug text-[#9CA3AF]">
                  {missing.length === 0
                    ? tx('Avg {avg} · all {all} units', 'Hạng TB {avg} · đủ {all} tướng', { avg: comp.avgPlace.toFixed(2), all: have })
                    : tx('Avg {avg} · {n} of {all} units missing', 'Hạng TB {avg} · còn thiếu {n}/{all} tướng', {
                        avg: comp.avgPlace.toFixed(2),
                        n: missing.length,
                        all: have + missing.length,
                      })}
                </p>
              </div>
              {missing.length > 0 && (
                <>
                  <div aria-label={tx('Missing units', 'Tướng còn thiếu')} role="group" className="flex flex-wrap gap-1 max-lg:order-last max-lg:basis-full">
                    {missing.map((u) => (
                      <ChampPortrait key={u.champId} champId={u.champId} size="xxs" />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      track('builder_near_load', { item: comp.id });
                      onLoad(comp, locName(comp));
                    }}
                    className="touch-hit relative shrink-0 text-[12px] font-medium text-[#C9CDD4] underline underline-offset-2 decoration-[#4B5563] hover:text-white cursor-pointer focus-ring-brand"
                  >
                    {tx('Build this comp', 'Xếp đội này')}
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
