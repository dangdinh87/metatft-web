/**
 * "Mốc kích hoạt": each breakpoint once, its effect text and how comps reaching exactly that breakpoint
 * finish (avg place, top 4). The best-finishing breakpoint gets a gold ring. Owner rule: breakpoints are
 * never shown twice on a page.
 */
import React from 'react';
import { tx } from '../../../lib/i18n/tx';
import type { Trait } from '../../../types/tft';
import { placeColor } from '../detail-ui';
import { GameSection, percent, TraitBreakpointHex } from '../detail-game/game-primitives';
import type { BreakpointPerf } from './trait-comp-stats';
import { formatBreakpointRange } from './trait-detail-helpers';

export const TraitBreakpointsPanel: React.FC<{
  trait: Trait;
  /** One text per breakpoint when the dataset text pairs cleanly, else empty. */
  effectTexts: string[];
  byBreakpoint: Map<number, BreakpointPerf>;
}> = ({ trait, effectTexts, byBreakpoint }) => {
  if (trait.effects.length === 0) return null;
  const best = [...byBreakpoint.entries()].sort((a, b) => a[1].avgPlace - b[1].avgPlace)[0]?.[0];
  const withNumbers = byBreakpoint.size > 0;
  return (
    <GameSection title={tx('Breakpoints', 'Mốc kích hoạt')}>
      {withNumbers && (
        <p className="-mt-1 mb-2 text-[12px] text-[#8B919C]">{tx('Avg place of comps reaching that breakpoint', 'Hạng TB của đội hình đạt đúng mốc đó')}</p>
      )}
      <div className="flex flex-col gap-1">
        {trait.effects.map((e, i) => {
          const perf = byBreakpoint.get(e.minUnits);
          // Dataset lines start with "(3) ": the hex already shows the count
          const text = effectTexts[i]?.replace(/^\(\d+\)\s*/, '') || tx('{n} units', '{n} tướng', { n: formatBreakpointRange(e.minUnits, e.maxUnits) });
          return (
            <div
              key={e.minUnits}
              className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 rounded-[8px] bg-[#1B1F27] px-2 py-1.5 ${
                e.minUnits === best ? 'shadow-[inset_0_0_0_1px_rgba(233,200,111,0.5)]' : ''
              }`}
            >
              <TraitBreakpointHex count={e.minUnits} style={e.style} />
              <p className="text-[12px] leading-relaxed text-[#C9CDD4]">{text}</p>
              {withNumbers && (
                <div className="whitespace-nowrap text-right">
                  {perf ? (
                    <>
                      <b className="block font-display-num text-[15px] font-semibold leading-tight" style={{ color: placeColor(perf.avgPlace) }}>
                        {perf.avgPlace.toFixed(2)}
                      </b>
                      <small className="text-[12px] text-[#8B919C]">Top 4 {percent(perf.top4Rate)}</small>
                    </>
                  ) : (
                    <b className="block font-display-num text-[15px] text-[#848B98]">—</b>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </GameSection>
  );
};
