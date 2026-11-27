/**
 * Smooths a streamed reply. Providers deliver text in uneven bursts (nothing for 300ms, then 80
 * characters), which made the answer jump. This reveals the received text at a steady pace on
 * animation frames: the speed scales with the backlog so it never falls far behind, and each step
 * ends on a word boundary so half-typed markdown ("**Bùa X") is rarely visible.
 *
 * `live` is true while the reply is still streaming; text that was already complete when the
 * component mounted (history from localStorage) is shown at once. Reduced motion → no animation.
 */
import { useEffect, useRef, useState } from 'react';

/** At 60fps: ~1/10 of the backlog per frame, at least 1 and at most 48 characters. */
const BACKLOG_DIVISOR = 10;
const MAX_STEP = 48;
/** Extend a step to the next whitespace if it is this close. */
const WORD_SNAP = 12;

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function useSmoothedText(full: string, live: boolean): { text: string; settled: boolean } {
  const [shown, setShown] = useState(() => (live && !prefersReducedMotion() ? '' : full));
  const shownRef = useRef(shown);
  const fullRef = useRef(full);
  fullRef.current = full;

  useEffect(() => {
    // Final text can be shorter than what is shown (trailing whitespace trimmed) → snap
    if (shownRef.current.length >= full.length || prefersReducedMotion()) {
      if (shownRef.current !== full) {
        shownRef.current = full;
        setShown(full);
      }
      return;
    }
    let raf = 0;
    const tick = () => {
      const target = fullRef.current;
      const cur = shownRef.current;
      if (cur.length >= target.length) return;
      const backlog = target.length - cur.length;
      let end = cur.length + Math.min(MAX_STEP, Math.max(1, Math.ceil(backlog / BACKLOG_DIVISOR)));
      const ws = target.slice(end).search(/\s/);
      if (ws >= 0 && ws < WORD_SNAP) end += ws;
      const next = target.slice(0, end);
      shownRef.current = next;
      setShown(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [full]);

  return { text: shown, settled: shown.length >= full.length };
}
