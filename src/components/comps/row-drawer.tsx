import React, { useDeferredValue, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { animate } from 'framer-motion';
import { drawerTravel } from '../../lib/ui/drawer-travel';

const OPEN = { duration: 0.3, ease: [0.2, 0.7, 0.2, 1] as const };
const CLOSE = { duration: 0.2, ease: [0.4, 0, 0.2, 1] as const };

const placeOnPage = (el: Element) => el.getBoundingClientRect().top + window.scrollY;

/** The row tapped last and where it stood on the page at that moment */
let tapped: { row: HTMLElement; at: number } | null = null;

/**
 * Keeps the tapped row under the finger while a drawer above it closes: call after each change of height. Left to the
 * browser's scroll anchoring it held or not from one tap to the next (up to 2,490px off on the live page, 01/01/2027).
 * It follows the row's place on the page, not on the screen, so the reader's own scrolling is never fought.
 */
function keepTappedInPlace(closing: HTMLElement): (() => void) | null {
  if (!tapped || !(closing.compareDocumentPosition(tapped.row) & Node.DOCUMENT_POSITION_FOLLOWING)) return null;
  const { row } = tapped;
  let at = tapped.at;
  // Scroll positions are rounded to device pixels: what was lost is added to the next step
  let owed = 0;
  return () => {
    const now = placeOnPage(row);
    const to = window.scrollY + (now - at) + owed;
    at = now;
    window.scrollTo({ top: to, behavior: 'instant' });
    owed = Math.max(-1, Math.min(1, to - window.scrollY));
  };
}

interface RowDrawerProps {
  id: string;
  /** The row it belongs to */
  row: React.RefObject<HTMLElement | null>;
  /** Flips on the click */
  open: boolean;
  /** Trails `open` by one low-priority render: the content mounts with it, in time slices */
  ready: boolean;
  children: React.ReactNode;
}

/**
 * The part of a comp row that opens under it. The content is built first and the height moves after, with nothing else
 * left to do: it used to mount half way through (100–170ms frozen on a slow phone) over a skeleton of another height,
 * which ended in a second jump of up to 287px. The click itself is answered by the row (ring, surface, arrow).
 */
export const RowDrawer: React.FC<RowDrawerProps> = ({ id, row, open, ready, children }) => {
  // Kept until the closing motion is over
  const [held, setHeld] = useState(ready);
  if (ready && !held) setHeld(true);
  const ref = useRef<HTMLDivElement>(null);
  // Open from the first render (a ?comp= link): nothing to play
  const drawn = useRef(held);
  const motion = useRef<{ stop: () => void } | null>(null);
  useEffect(() => () => motion.current?.stop(), []);

  useLayoutEffect(() => {
    if (open && row.current) tapped = { row: row.current, at: placeOnPage(row.current) };
  }, [open, row]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || drawn.current === ready) return;
    drawn.current = ready;
    // A second click half way turns round from where it is
    const turning = motion.current !== null;
    motion.current?.stop();
    const keep = ready ? null : keepTappedInPlace(el);
    const page = document.documentElement.style;
    const box = el.getBoundingClientRect();
    const opacity = turning ? Number(getComputedStyle(el).opacity) : ready ? 0 : 1;
    el.getAnimations().forEach((a) => a.cancel());
    el.style.height = '';
    const done = () => {
      motion.current = null;
      el.style.height = ready ? '' : '0px';
      keep?.();
      if (keep) page.overflowAnchor = '';
      if (!ready) setHeld(false);
    };
    const travel = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? null
      : drawerTravel({
          opening: ready,
          now: turning || !ready ? box.height : 0,
          full: turning ? el.offsetHeight : box.height,
          top: box.top,
          viewport: window.innerHeight,
        });
    // One of the two moves the page, never both
    if (keep) page.overflowAnchor = 'none';
    if (!travel) {
      done();
      return;
    }
    const timing = ready ? OPEN : CLOSE;
    el.animate(
      { opacity: [opacity, ready ? 1 : 0] },
      { duration: timing.duration * 700, easing: `cubic-bezier(${timing.ease.join()})`, fill: ready ? 'none' : 'forwards' }
    );
    const step = (height: number) => {
      el.style.height = `${height}px`;
      keep?.();
    };
    step(travel.from);
    motion.current = animate(travel.from, travel.to, { ...timing, onUpdate: step, onComplete: done });
  }, [ready, held]);

  if (!held) return null;
  return (
    <div ref={ref} id={id} inert={!open} className="relative overflow-hidden">
      {children}
    </div>
  );
};

interface RowListProps extends React.ComponentPropsWithRef<'div'> {
  /** One of its rows is open: the others fade back */
  hasOpen: boolean;
}

/**
 * The box around the rows. The others fade back in the render that brings the drawer in, not on the click: fading six
 * rows while the drawer was being built took the frames it needed (100ms longer to open on a slow phone).
 */
export const RowList: React.FC<RowListProps> = ({ hasOpen, children, ...rest }) => {
  const drawerIsIn = useDeferredValue(hasOpen);
  return (
    <div data-has-open={hasOpen && drawerIsIn} {...rest}>
      {children}
    </div>
  );
};
