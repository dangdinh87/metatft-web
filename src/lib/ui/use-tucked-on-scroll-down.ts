import { useEffect, useState } from 'react';

/** Below this width the corner buttons sit on top of content (phones, narrow tablets). */
const NARROW_MAX_PX = 1023;
/** Ignore jitter: a direction only counts after this many px. */
const STEP_PX = 12;

/**
 * True while the visitor scrolls DOWN on a narrow screen, so floating corner buttons (Choncc,
 * back-to-top) can tuck away instead of covering the cards being read. Scrolling up, reaching the
 * top, or a wide screen brings them back.
 */
export function useTuckedOnScrollDown(): boolean {
  const [tucked, setTucked] = useState(false);

  useEffect(() => {
    const narrow = window.matchMedia(`(max-width: ${NARROW_MAX_PX}px)`);
    let lastY = window.scrollY;
    let frame = 0;

    const update = () => {
      frame = 0;
      const y = window.scrollY;
      if (!narrow.matches || y < 80) {
        lastY = y;
        setTucked(false);
        return;
      }
      if (Math.abs(y - lastY) < STEP_PX) return;
      setTucked(y > lastY);
      lastY = y;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onWidth = () => update();

    window.addEventListener('scroll', onScroll, { passive: true });
    narrow.addEventListener('change', onWidth);
    return () => {
      window.removeEventListener('scroll', onScroll);
      narrow.removeEventListener('change', onWidth);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return tucked;
}
