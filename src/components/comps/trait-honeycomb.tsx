/**
 * Trait crests of a comp row laid out like the game's honeycomb (Định 08/12, from his screenshot):
 * a first line of PER_ROW big crests, a second line of up to PER_ROW − 1 shifted half a crest to the right.
 * Whatever still doesn't fit becomes a "+N" chip whose tooltip lists the rest (nothing is unreachable).
 */
import type { ReactNode } from 'react';
import { HintTooltip } from '../common/TftTooltip';
import { tx } from '../../lib/i18n/tx';

/** Crests on the first line; the second holds one less, offset by half a crest */
export const HONEYCOMB_PER_ROW = 5;
/** Crest width (TraitBadge `crest`) + gap, px: the second line is pushed right by half of this */
const CELL_PX = 34 + 4;

export function TraitHoneycomb({
  items,
  className = '',
  renderHidden,
}: {
  items: ReactNode[];
  className?: string;
  /** Content of the "+N" tooltip, given the index of the first hidden crest */
  renderHidden?: (firstHidden: number) => ReactNode;
}) {
  const first = items.slice(0, HONEYCOMB_PER_ROW);
  const rest = items.slice(HONEYCOMB_PER_ROW);
  const secondCap = HONEYCOMB_PER_ROW - 1;
  // Second line: up to secondCap crests, or secondCap − 1 plus the "+N" chip
  const overflow = rest.length > secondCap;
  const second = overflow ? rest.slice(0, secondCap - 1) : rest;
  const firstHidden = HONEYCOMB_PER_ROW + second.length;
  const hidden = items.length - firstHidden;

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <div className="flex items-center gap-1">
        {first.map((item, i) => (
          <span key={i} className="shrink-0 inline-flex">
            {item}
          </span>
        ))}
      </div>
      {(second.length > 0 || hidden > 0) && (
        <div className="flex items-center gap-1" style={{ paddingLeft: CELL_PX / 2 }}>
          {second.map((item, i) => (
            <span key={i} className="shrink-0 inline-flex">
              {item}
            </span>
          ))}
          {hidden > 0 && (
            <HintTooltip
              title={tx('{n} more traits', '{n} tộc/hệ khác', { n: hidden })}
              text={
                renderHidden ? (
                  renderHidden(firstHidden)
                ) : (
                  <span className="mt-1 flex flex-wrap items-center gap-2">{items.slice(firstHidden)}</span>
                )
              }
            >
              <span
                tabIndex={0}
                className="shrink-0 h-6 px-1.5 inline-flex items-center rounded-[5px] bg-white/[0.06] text-[12px] text-[#C9CDD4] font-mono-num cursor-help hover:bg-white/[0.12] hover:text-white"
              >
                +{hidden}
              </span>
            </HintTooltip>
          )}
        </div>
      )}
    </div>
  );
}
