import React, { useEffect, useState } from 'react';
import { tx } from '../../lib/i18n/tx';

/**
 * Back-to-top button. Appears after the page scrolls past ~600px, sits right above the assistant
 * button (same 44px size, same right edge), fades/slides in, scrolls smoothly to the top.
 * No border, no label: one arrow, a quiet surface, a hover lift.
 */
export const ScrollToTopButton: React.FC = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 600);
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
      className={`fixed z-40 right-3 sm:right-4 bottom-[64px] sm:bottom-[68px] grid size-11 place-items-center rounded-xl bg-[#1A1E26]/95 text-[#C9CDD4] shadow-[0_4px_12px_rgba(0,0,0,0.4)] backdrop-blur-sm cursor-pointer transition-[opacity,transform,background-color,color] duration-200 hover:bg-[#232834] hover:text-white ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'
      }`}
    >
      <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
      </svg>
    </button>
  );
};

export default ScrollToTopButton;
