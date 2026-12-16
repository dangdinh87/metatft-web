/**
 * Trait crests of a comp row laid out like the game's honeycomb (Định 08/12, from his screenshot):
 * a first line of PER_ROW big crests, a second line of up to PER_ROW − 1 shifted half a crest to the right.
 * Whatever still doesn't fit becomes a "+N" chip whose tooltip lists the rest (nothing is unreachable).
 */
import type { ReactNode } from 'react';
import { HintTooltip } from '../common/TftTooltip';
import { tx } from '../../lib/i18n/tx';

/** Crests on the first line; the second holds one less, offset by half a crest. 6 since 16/12/2026 (owner: "nên để
 *  dài ra thêm 1 ô" — a 6-trait comp showed 5 + one crest alone on the second line) */
export const HONEYCOMB_PER_ROW = 6;
/** Crest width (TraitBadge `crest`) + gap, px: the second line is pushed right by half of this */
const CELL_PX = 34 + 4;

export function TraitHoneycomb({
  items,
  className = '',
  renderHidden,
  singleLine,
}: {
  items: ReactNode[];
  className?: string;
  /** Content of the "+N" tooltip, given the index of the first hidden crest */
  renderHidden?: (firstHidden: number) => ReactNode;
  /** One line of at most this many crests, the rest in "+N" (phone comp rows, owner 14/12/2026) */
  singleLine?: number;
}) {
  const perRow = singleLine ?? HONEYCOMB_PER_ROW;
  const first = items.slice(0, singleLine && items.length > perRow ? perRow - 1 : perRow);
  const rest = items.slice(first.length);
  const secondCap = singleLine ? 0 : HONEYCOMB_PER_ROW - 1;
  // Second line: up to secondCap crests, or secondCap − 1 plus the "+N" chip
  const overflow = rest.length > secondCap;
  const second = singleLine ? [] : overflow ? rest.slice(0, secondCap - 1) : rest;
  const firstHidden = first.length + second.length;
  const hidden = items.length - firstHidden;
  // Second line centred under the first: half a cell per crest it is short of (5 + 4 → half a cell, the game's
  // honeycomb; 5 + 1 → two cells, it used to sit half a cell in, off to the left; owner 14/12/2026 "chưa center")
  const secondCount = second.length + (hidden > 0 ? 1 : 0);
  const secondIndent = ((first.length - secondCount) * CELL_PX) / 2;

  const moreChip = hidden > 0 && (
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
  );

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <div className="flex items-center gap-1">
        {first.map((item, i) => (
          <span key={i} className="shrink-0 inline-flex">
            {item}
          </span>
        ))}
        {singleLine ? moreChip : null}
      </div>
      {!singleLine && (second.length > 0 || hidden > 0) && (
        <div className="flex items-center gap-1" style={{ paddingLeft: Math.max(0, secondIndent) }}>
          {second.map((item, i) => (
            <span key={i} className="shrink-0 inline-flex">
              {item}
            </span>
          ))}
          {moreChip}
        </div>
      )}
    </div>
  );
}
