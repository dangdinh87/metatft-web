import React, { useEffect, useState } from 'react';
import { tx } from '../../lib/i18n/tx';
import { scrollBehavior } from '../../lib/ui/scroll-behavior';
import { ArrowDownIcon, ArrowUpIcon } from '../common/ui-icons';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';

/** Under this line (header + nav + sticky filter bar) a row's last pixels no longer count as on screen. */
const TOP_CHROME_PX = 140;
/** A row starting this close to the bottom edge is not on screen yet either. */
const BOTTOM_EDGE_PX = 24;

type Where = 'above' | 'below' | null;

/** Where the open comp row sits relative to the viewport; null while any useful part of it is visible. */
function rowPosition(compId: string): Where {
  const el = document.getElementById(`comp-row-${compId}`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  // Hidden by the filters (display: none) → nothing to go back to
  if (r.height === 0) return null;
  if (r.bottom < TOP_CHROME_PX) return 'above';
  if (r.top > window.innerHeight - BOTTOM_EDGE_PX) return 'below';
  return null;
}

/**
 * Floating "Quay lại <comp>" pill (owner 16/12/2026: once you scroll away from the comp you opened, you need a
 * way back). Shows only while the open comp's row is off screen; one click scrolls it back under the header
 * (the row's scroll-margin clears the sticky bars). Centered on tablets/desktop; on phones it takes the
 * bottom-left so it never sits under the back-to-top button in the right corner.
 */
export const CompReturnPill: React.FC<{ compId: string | null; name: string; tier?: string }> = ({ compId, name, tier }) => {
  const [where, setWhere] = useState<Where>(null);

  useEffect(() => {
    if (!compId) {
      setWhere(null);
      return;
    }
    let raf = 0;
    const measure = () => {
      raf = 0;
      setWhere(rowPosition(compId));
    };
    // One layout read per frame at most, however fast the scroll events come
    const onScrollOrResize = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    // The row was just tapped, so it is on screen: look once the opening frame is out. Measuring right here made the
    // browser lay the whole page out inside the tap (28/12/2026: ~18 ms of it at 4x CPU).
    raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(measure);
    });
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [compId]);

  const visible = compId !== null && where !== null;
  const goBack = () => {
    if (!compId) return;
    document.getElementById(`comp-row-${compId}`)?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  };
  const Arrow = where === 'below' ? ArrowDownIcon : ArrowUpIcon;

  return (
    <button
      type="button"
      onClick={goBack}
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      aria-label={tx('Back to the comp you opened: {name}', 'Quay lại đội hình đang xem: {name}', { name })}
      className={`fixed z-40 bottom-[calc(1rem+var(--bottom-nav-h,0px))] left-4 max-w-[calc(100vw-96px)] sm:left-1/2 sm:max-w-[min(440px,calc(100vw-160px))] sm:-translate-x-1/2 inline-flex items-center gap-2 h-10 pl-2.5 pr-3 rounded-full bg-[#1A1E26]/95 backdrop-blur-sm ring-1 ring-white/10 shadow-[0_8px_24px_rgba(0,0,0,0.45)] text-[13px] cursor-pointer transition-[opacity,translate,background-color] duration-200 hover:bg-[#232834] motion-reduce:transition-none ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'
      }`}
    >
      {tier ? <MetallicTierBadge tier={tier} size="sm" className="shrink-0" /> : null}
      <span className="shrink-0 text-[#9CA3AF]">{tx('Back to', 'Quay lại')}</span>
      <span className="min-w-0 truncate font-semibold text-[#F3F4F6]">{name}</span>
      <Arrow className="w-4 h-4 shrink-0 text-[#C9CDD4]" />
    </button>
  );
};

export default CompReturnPill;
