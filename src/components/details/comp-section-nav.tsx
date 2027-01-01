/**
 * The comp page's contents: one bar that sticks under the site header, says which section is on screen and jumps to
 * any of them. Every section stays open below it. The tabs it replaces showed one at a time, so how to play a comp was
 * behind a tab most visitors never opened (01/01/2027).
 */
import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { tx } from '../../lib/i18n/tx';
import { scrollBehavior } from '../../lib/ui/scroll-behavior';

export interface CompSectionLink {
  id: string;
  label: string;
}

/** Site header (56px) + this bar (44px) + a little air: where a section's top lands. Same value in PageSection */
const LANDING_PX = 112;
/** The site header the bar sticks under */
const HEADER_PX = 56;

/** One section of the page. Its heading is the page's second level; blocks inside carry their own small titles */
export const PageSection: React.FC<{ id: string; title: string; children: React.ReactNode; className?: string }> = ({
  id,
  title,
  children,
  className = '',
}) => (
  <section id={id} aria-labelledby={`${id}-title`} className={`scroll-mt-[112px] rounded-[10px] bg-[#181B22] p-4 sm:p-5 ${className}`}>
    <h2 id={`${id}-title`} className="mb-4 text-[16px] font-semibold leading-tight text-[#F3F4F6]">
      {title}
    </h2>
    {children}
  </section>
);

export const CompSectionNav: React.FC<{
  sections: readonly CompSectionLink[];
  /** Shown at the end of the bar once the page's own buttons have scrolled away */
  action?: React.ReactNode;
}> = ({ sections, action }) => {
  const bar = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState('');
  const [stuck, setStuck] = useState(false);
  // While the page glides to a pressed section the ones it passes must not light up in turn
  const gliding = useRef(0);
  const ids = sections.map((s) => s.id).join(' ');

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const el = bar.current;
      if (!el) return;
      setStuck(el.getBoundingClientRect().top < HEADER_PX + 1);
      if (performance.now() < gliding.current) return;
      const tops = ids.split(' ').map((id) => ({ id, top: document.getElementById(id)?.getBoundingClientRect().top ?? Infinity }));
      const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const passed = tops.filter((s) => s.top <= LANDING_PX + 8);
      const visibleLast = atEnd ? tops.filter((s) => s.top < window.innerHeight).pop() : undefined;
      setActive((visibleLast ?? passed[passed.length - 1])?.id ?? '');
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(read);
    };
    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [ids]);

  // Phones: the lit name stays in view in the bar (the row scrolls sideways, never the page)
  useEffect(() => {
    const row = list.current;
    const chip = row?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!row) return;
    if (!chip) {
      row.scrollLeft = 0;
      return;
    }
    const left = chip.offsetLeft - 12;
    const right = chip.offsetLeft + chip.offsetWidth + 12;
    if (left < row.scrollLeft) row.scrollTo({ left, behavior: scrollBehavior() });
    else if (right > row.scrollLeft + row.clientWidth) row.scrollTo({ left: right - row.clientWidth, behavior: scrollBehavior() });
  }, [active, stuck]);

  const go = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    gliding.current = performance.now() + 700;
    setActive(id);
    target.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  };

  return (
    <nav
      ref={bar}
      aria-label={tx('On this page', 'Trong trang này')}
      className={`sticky top-14 z-30 flex h-11 items-center gap-2 bg-[#181B22] pl-1 pr-1.5 ${stuck ? 'rounded-b-[10px]' : 'rounded-[10px]'}`}
    >
      {/* Phones: the row fades out at its end, there is more to slide to */}
      <div
        ref={list}
        className="no-scrollbar relative flex min-w-0 flex-1 items-stretch overflow-x-auto max-sm:pr-6 max-sm:[mask-image:linear-gradient(to_right,#000_calc(100%-28px),transparent)]"
      >
        {sections.map((s) => {
          const on = s.id === active;
          return (
            <button
              key={s.id}
              type="button"
              aria-current={on ? 'true' : undefined}
              onClick={() => go(s.id)}
              className={`relative h-11 shrink-0 cursor-pointer whitespace-nowrap px-3 text-[13px] font-semibold outline-none transition-colors focus-visible:bg-white/[0.06] sm:px-4 ${
                on ? 'text-[#F3F4F6]' : 'text-[#C3C8D0] hover:text-white'
              }`}
            >
              {s.label}
              {on && (
                <motion.span
                  layoutId="comp-section-on"
                  transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.8 }}
                  aria-hidden="true"
                  className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[#D4A853] sm:inset-x-4"
                />
              )}
            </button>
          );
        })}
      </div>
      <AnimatePresence initial={false}>
        {stuck && action && (
          <motion.div
            className="shrink-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
          >
            {action}
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
};
