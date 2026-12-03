/**
 * One line of trait crests that never clips: renders every crest, measures which ones fit the
 * row's real width (ResizeObserver), hides the rest and shows "+N" for them. The "+N" width is
 * reserved only when something overflows, so a row that fits shows every crest.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { HintTooltip } from '../common/TftTooltip';
import { tx } from '../../lib/i18n/tx';

const GAP_PX = 10; // gap-x-2.5
const MORE_PX = 26; // room for "+N"

export function FittedTraitRow({
  items,
  className = '',
  renderHidden,
}: {
  items: ReactNode[];
  className?: string;
  /** Content for the "+N" popover, given the index of the first hidden item (default: the hidden items). */
  renderHidden?: (firstHidden: number) => ReactNode;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(items.length);

  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const measure = () => {
      const width = row.clientWidth;
      // Hidden (a filtered-out comp row is display: none): keep the last fit, measure once shown
      if (width === 0) return;
      const kids = Array.from(row.querySelectorAll<HTMLElement>('[data-crest]'));
      // Widths are measured with every crest laid out (hidden ones use visibility, not display)
      const widths = kids.map((k) => k.offsetWidth);
      let used = 0;
      let fit = 0;
      for (let i = 0; i < widths.length; i++) {
        const next = used + (i > 0 ? GAP_PX : 0) + widths[i];
        const reserve = i < widths.length - 1 ? GAP_PX + MORE_PX : 0;
        if (next + reserve > width && !(i === widths.length - 1 && next <= width)) break;
        used = next;
        fit = i + 1;
      }
      setVisible(Math.max(1, fit));
    };
    measure();
    // Applied before the frame paints, so a row that becomes visible never flashes the wrong crest count
    const ro = new ResizeObserver(() => flushSync(measure));
    ro.observe(row);
    return () => ro.disconnect();
  }, [items.length]);

  const hidden = items.length - visible;
  return (
    <div ref={rowRef} className={`relative flex flex-nowrap items-center gap-x-2.5 min-w-0 overflow-hidden ${className}`}>
      {items.map((item, i) => (
        <span
          key={i}
          data-crest
          className={`shrink-0 inline-flex ${i >= visible ? 'invisible absolute' : ''}`}
          aria-hidden={i >= visible ? true : undefined}
        >
          {item}
        </span>
      ))}
      {hidden > 0 && (
        // "+N" opens the crests that did not fit, so nothing is ever unreachable
        <HintTooltip
          title={tx('{n} more traits', '{n} tộc/hệ khác', { n: hidden })}
          text={renderHidden ? renderHidden(visible) : <span className="mt-1 flex flex-wrap items-center gap-2">{items.slice(visible)}</span>}
        >
          <span
            tabIndex={0}
            className="shrink-0 h-5 px-1.5 inline-flex items-center rounded-[5px] bg-white/[0.06] text-[12px] text-[#C9CDD4] font-mono-num cursor-help hover:bg-white/[0.12] hover:text-white"
          >
            +{hidden}
          </span>
        </HintTooltip>
      )}
    </div>
  );
}
