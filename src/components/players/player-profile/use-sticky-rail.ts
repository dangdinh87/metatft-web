import { useEffect, useState } from 'react';

/** Under the site header, and the gap kept at the bottom of the window */
const TOP = 72;
const BOTTOM = 16;

/**
 * `top` of a sticky column that may be taller than the window: a short one stops under the header, a tall one scrolls
 * with the page until its last panel is in view and stays there. No scroll box of its own, so nothing is hidden.
 */
export function useStickyRail(): [(el: HTMLElement | null) => void, number] {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [top, setTop] = useState(TOP);
  useEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const place = () => setTop(Math.min(TOP, window.innerHeight - el.offsetHeight - BOTTOM));
    const ro = new ResizeObserver(place);
    ro.observe(el);
    window.addEventListener('resize', place);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [el]);
  return [setEl, top];
}
