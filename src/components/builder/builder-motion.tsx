/**
 * Motion kit for the team builder: short (100-220ms), snappy, opacity + transform only.
 * Springs are stiff (500/30) so a pop settles in about 200ms; fades use the site's strong ease-out.
 * MotionConfig (main.tsx) switches transforms off under prefers-reduced-motion; opacity stays.
 */
import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useAnimate } from 'framer-motion';
import type { ActiveTrait } from '../../types/tft';
import { TraitBadge } from '../common/TraitBadge';

export const SPRING = { type: 'spring', stiffness: 500, damping: 30 } as const;
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;

/** Props for a panel, drawer or toast that drops in from just above and leaves the same way. */
export const dropIn = {
  initial: { opacity: 0, y: -6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
  transition: { duration: 0.16, ease: EASE_OUT },
} as const;

/** Same, rising from below (toasts at the bottom of the screen). */
export const riseIn = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 6 },
  transition: { duration: 0.18, ease: EASE_OUT },
} as const;

/** A short fade for content that swaps in place (the selected-unit editor, the champion grid). */
export const fadeSwap = {
  initial: { opacity: 0, y: 4 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.16, ease: EASE_OUT },
} as const;

/**
 * A number that ticks: when `value` changes the new figure drops in from above. The first render
 * stays still, so opening the page does not animate every number.
 */
export const Tick: React.FC<{ value: string | number; className?: string }> = ({ value, className = '' }) => {
  const first = useRef(true);
  useEffect(() => {
    first.current = false;
  }, []);
  return (
    <motion.span
      key={value}
      className={`inline-block ${className}`}
      initial={first.current ? false : { opacity: 0.4, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.14, ease: EASE_OUT }}
    >
      {value}
    </motion.span>
  );
};

/** Icon that changes meaning (copy to check, outline to saved): the old one shrinks out, the new one pops in. */
export const SwapIcon: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) => (
  <AnimatePresence mode="wait" initial={false}>
    <motion.span
      key={id}
      className="inline-flex"
      initial={{ opacity: 0, scale: 0.5 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.5 }}
      transition={{ duration: 0.1, ease: 'easeOut' }}
    >
      {children}
    </motion.span>
  </AnimatePresence>
);

/**
 * One row of the trait list. It slides when others appear, vanish or re-sort (layout), fades in
 * and out itself, and gives a small bump when its count or tier changes. `ref` is a plain prop in
 * React 19; AnimatePresence popLayout needs it to measure the leaving row.
 */
export const TraitRow: React.FC<{ synergy: ActiveTrait; ref?: React.Ref<HTMLDivElement> }> = ({ synergy, ref }) => {
  const [scope, animate] = useAnimate();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    animate(scope.current, { scale: [1, 1.05, 1] }, { duration: 0.22, ease: 'easeOut' });
    // scope and animate are stable per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [synergy.count, synergy.style]);

  return (
    <motion.div
      ref={ref}
      layout="position"
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94 }}
      transition={{ layout: SPRING, duration: 0.16, ease: EASE_OUT }}
    >
      <div ref={scope}>
        <TraitBadge activeTrait={synergy} plain />
      </div>
    </motion.div>
  );
};
