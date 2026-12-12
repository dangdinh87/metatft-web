/**
 * Hint tooltip: a bold label plus one plain sentence (icon-only buttons, the comp row stats). Replaces the
 * native `title` attribute, which shows late, only on mouse, and only one line.
 *
 * - Opens on hover (short delay) and on keyboard focus; closes on leave, blur, Escape or click-away.
 * - Portal-rendered above the trigger (flips below when there is no room), so overflow:hidden
 *   toolbars don't clip it. The description is linked to the trigger via aria-describedby.
 * - Touch devices never hover, so they keep the trigger's aria-label only.
 *
 * Motion (owner 12/12/2026: "giật giật rất tệ, giống các web cổ"): placed before paint, then a short
 * fade + scale + 4 px slide from the trigger's side (ease-out in, faster out); a small arrow points at the
 * trigger. Like Radix / Floating UI delay groups, moving from one hint to the next while one is open (or
 * just closed, SKIP_DELAY_MS) opens instantly without replaying the entrance, so a row of hints doesn't
 * flicker. Reduced motion: fade only.
 */
import React, { cloneElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

interface HintTooltipProps {
  label: React.ReactNode;
  description?: React.ReactNode;
  /** The trigger: one element (an icon button, or a span around a stat). */
  children: React.ReactElement<React.HTMLAttributes<HTMLElement> & { ref?: React.Ref<HTMLElement> }>;
}

const OPEN_DELAY_MS = 220;
/** After a hint closes, the next one within this window opens at once (the user is scanning a row) */
const SKIP_DELAY_MS = 400;
const GAP = 10;
const MAX_WIDTH = 260;
const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

// Shared by every hint on the page: one open at a time, and the "warm" window of the delay group
let openCount = 0;
let lastClosedAt = 0;
const isWarm = () => openCount > 0 || performance.now() - lastClosedAt < SKIP_DELAY_MS;

type Placement = { top: number; left: number; below: boolean; arrowX: number };

export const HintTooltip: React.FC<HintTooltipProps> = ({ label, description, children }) => {
  const [open, setOpen] = useState(false);
  // Opened while another hint was showing: appear in place, no entrance animation
  const [instant, setInstant] = useState(false);
  const [pos, setPos] = useState<Placement | null>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const counted = useRef(false);
  const id = useId();
  const reduceMotion = useReducedMotion();

  const setOpenTracked = useCallback((next: boolean) => {
    if (next && !counted.current) {
      counted.current = true;
      openCount += 1;
    } else if (!next && counted.current) {
      counted.current = false;
      openCount -= 1;
      lastClosedAt = performance.now();
    }
    setOpen(next);
  }, []);

  const show = useCallback(
    (delay: number) => {
      window.clearTimeout(timer.current);
      const warm = isWarm();
      setInstant(warm);
      if (warm || delay === 0) setOpenTracked(true);
      else timer.current = window.setTimeout(() => setOpenTracked(true), delay);
    },
    [setOpenTracked]
  );
  const hide = useCallback(() => {
    window.clearTimeout(timer.current);
    setOpenTracked(false);
  }, [setOpenTracked]);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      if (counted.current) {
        counted.current = false;
        openCount -= 1;
      }
    },
    []
  );

  // Measure and place before the browser paints, so it never shows at a wrong spot first
  useLayoutEffect(() => {
    // Closed: keep the last spot so the exit animation plays where the tooltip was
    if (!open) return;
    const place = () => {
      const anchor = wrapRef.current?.getBoundingClientRect();
      const tip = tipRef.current?.getBoundingClientRect();
      if (!anchor || !tip) return;
      const below = anchor.top - tip.height - GAP < 8;
      const top = below ? anchor.bottom + GAP : anchor.top - tip.height - GAP;
      const centerX = anchor.left + anchor.width / 2;
      const left = Math.max(8, Math.min(centerX - tip.width / 2, window.innerWidth - tip.width - 8));
      setPos({ top, left, below, arrowX: Math.max(12, Math.min(centerX - left, tip.width - 12)) });
    };
    place();
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, hide, label, description]);

  const trigger = cloneElement(children, {
    'aria-describedby': open && description ? id : undefined,
    onFocus: (e: React.FocusEvent<HTMLElement>) => {
      children.props.onFocus?.(e);
      if (e.currentTarget.matches(':focus-visible')) show(0);
    },
    onBlur: (e: React.FocusEvent<HTMLElement>) => {
      children.props.onBlur?.(e);
      hide();
    },
  });

  const slide = pos?.below ? -4 : 4;
  const from = instant ? { opacity: 1, scale: 1, y: 0 } : reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: slide };

  return (
    <span
      ref={wrapRef}
      className="inline-flex"
      onPointerEnter={(e) => e.pointerType === 'mouse' && show(OPEN_DELAY_MS)}
      onPointerLeave={hide}
      onPointerDown={(e) => e.pointerType !== 'mouse' && hide()}
    >
      {trigger}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                key="hint"
                ref={tipRef}
                id={id}
                role="tooltip"
                initial={from}
                animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.16, ease: EASE_OUT } }}
                exit={
                  reduceMotion
                    ? { opacity: 0, transition: { duration: 0.08 } }
                    : { opacity: 0, scale: 0.98, transition: { duration: 0.09, ease: [0.4, 0, 1, 1] } }
                }
                style={{
                  position: 'fixed',
                  top: pos?.top ?? -9999,
                  left: pos?.left ?? -9999,
                  maxWidth: MAX_WIDTH,
                  visibility: pos ? 'visible' : 'hidden',
                  transformOrigin: pos ? `${pos.arrowX}px ${pos.below ? 'top' : 'bottom'}` : 'center',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.06)',
                }}
                className="z-[300] pointer-events-none rounded-[8px] bg-[#23262F] px-3 py-2"
              >
                <div className="text-[12px] font-semibold leading-snug text-[#F3F4F6]">{label}</div>
                {description && <div className="mt-0.5 text-[12px] leading-snug text-[#9CA3AF]">{description}</div>}
                {pos && (
                  // Arrow: a rotated square in the tooltip's colour, pointing at the trigger
                  <span
                    aria-hidden="true"
                    className="absolute w-2.5 h-2.5 bg-[#23262F] rotate-45"
                    style={{
                      left: pos.arrowX - 5,
                      ...(pos.below ? { top: -5 } : { bottom: -5 }),
                    }}
                  />
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </span>
  );
};

export default HintTooltip;
