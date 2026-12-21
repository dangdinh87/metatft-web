import React, { useEffect, useState } from 'react';
import { tx } from '../../lib/i18n/tx';
import { ArrowUpIcon } from './ui-icons';
import { useTuckedOnScrollDown } from '../../lib/ui/use-tucked-on-scroll-down';

/**
 * Back-to-top button. Appears after the page scrolls past ~600px in the bottom-right corner, stacked
 * above the report button and the Choncc assistant button, fades/slides in, scrolls smoothly to the top.
 * No border, no label: one arrow, a quiet surface, a hover lift.
 */
export const ScrollToTopButton: React.FC = () => {
  const [scrolledFar, setScrolledFar] = useState(false);
  // Narrow screens: hide while scrolling down (it covered buttons), back on the way up
  const tucked = useTuckedOnScrollDown();
  const visible = scrolledFar && !tucked;

  useEffect(() => {
    const onScroll = () => setScrolledFar(window.scrollY > 600);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollTop = () => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  };

  return (
    <button
      type="button"
      onClick={scrollTop}
      aria-label={tx('Back to top', 'Lên đầu trang')}
      title={tx('Back to top', 'Lên đầu trang')}
      tabIndex={visible ? 0 : -1}
      // Phones: the mascot and the report button above it are hidden, so it takes the corner
      className={`fixed z-40 right-[22px] sm:right-[18px] bottom-[124px] max-sm:right-4 max-sm:bottom-[calc(1rem+var(--bottom-nav-h,0px))] grid size-11 place-items-center rounded-xl bg-[#1A1E26]/95 text-[#C9CDD4] backdrop-blur-sm cursor-pointer transition-[opacity,transform,background-color,color] duration-200 hover:bg-[#232834] hover:text-white ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'
      }`}
    >
      <ArrowUpIcon className="w-5 h-5" />
    </button>
  );
};

export default ScrollToTopButton;
