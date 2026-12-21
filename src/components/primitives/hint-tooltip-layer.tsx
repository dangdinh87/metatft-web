/**
 * The one hint bubble of the page (see hint-tooltip-store.ts). Motion (framer-motion), springs:
 * - cold open: appears at its spot with a short fade + scale (no travel from a stale place);
 * - another trigger while open: the same bubble springs over to it, its size springs to the new text and
 *   the text cross-fades, the arrow slides to the new trigger (the Linear / Vercel style "glide");
 * - close: quick fade. Reduced motion: no travel or scale, fades only.
 * Size is measured on a hidden copy before paint, so the bubble never renders at a wrong size first.
 */
import React, { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { AnimatePresence, motion, useReducedMotion, type Transition } from 'framer-motion';
import { hintStore, registerHintLayerMount, type HintState } from './hint-tooltip-store';
import { TOOLTIP_BG, TOOLTIP_SHADOW } from './tooltip-surface';

const GAP = 10;
const MAX_WIDTH = 260;
const PAD_X = 12;
const PAD_Y = 8;
/** Snappy but soft: settles in ~250 ms without overshooting visibly */
const SPRING: Transition = { type: 'spring', stiffness: 520, damping: 42, mass: 0.7 };
const INSTANT: Transition = { duration: 0 };
const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

/** Label (bold) + optional sentence; a hint that is only a sentence (most native titles) reads as plain text */
const Content: React.FC<{ hint: HintState }> = ({ hint }) => (
  <>
    {hint.label != null && hint.label !== '' && (
      <div className="text-[12px] font-semibold leading-snug text-[#F3F4F6] whitespace-pre-line">{hint.label}</div>
    )}
    {hint.description && (
      <div
        className={`text-[12px] leading-[1.45] whitespace-pre-line ${
          hint.label != null && hint.label !== '' ? 'mt-0.5 text-[#A3A9B5]' : 'text-[#E4E7EC]'
        }`}
      >
        {hint.description}
      </div>
    )}
  </>
);

function place(rect: DOMRect, w: number, h: number) {
  const below = rect.top - h - GAP < 8;
  const top = below ? rect.bottom + GAP : rect.top - h - GAP;
  const centerX = rect.left + rect.width / 2;
  const left = Math.max(8, Math.min(centerX - w / 2, window.innerWidth - w - 8));
  return { top, left, below, arrowX: Math.max(12, Math.min(centerX - left, w - 12)) };
}

function HintLayer() {
  const hint = useSyncExternalStore(hintStore.subscribe, hintStore.get, () => null);
  const reduceMotion = useReducedMotion();
  const measureRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; id: string } | null>(null);
  // Bubble drawn in the last commit? A new hint then glides over (keeping the old size for the one
  // render before its own is measured, which never paints); a cold open waits for its measured size
  const visibleRef = useRef(false);
  const ready = !!hint && !!size && (size.id === hint.id || visibleRef.current);
  const glide = visibleRef.current && ready && !reduceMotion;

  useLayoutEffect(() => {
    if (!hint || !measureRef.current) return;
    const el = measureRef.current;
    // getBoundingClientRect, not offsetWidth: offsetWidth rounds 183.4 down to 183 and the copy then wraps
    // its last word onto a second line the bubble cuts off ("Tổng giá đội hình: 113 | vàng")
    const r = el.getBoundingClientRect();
    setSize({ w: Math.ceil(r.width) + 1, h: Math.ceil(r.height), id: hint.id });
  }, [hint]);

  useLayoutEffect(() => {
    visibleRef.current = ready;
  });

  const pos = ready && hint && size ? place(hint.rect, size.w, size.h) : null;
  const move = glide ? SPRING : INSTANT;

  return (
    <>
      {/* Hidden copy, same width rules as the bubble, measured before paint */}
      {hint && (
        <div
          ref={measureRef}
          aria-hidden="true"
          className="fixed -left-[9999px] top-0 invisible pointer-events-none"
          style={{ width: 'max-content', maxWidth: MAX_WIDTH, padding: `${PAD_Y}px ${PAD_X}px` }}
        >
          <Content hint={hint} />
        </div>
      )}
      <AnimatePresence>
        {ready && hint && size && pos && (
          <motion.div
            key="hint-bubble"
            role="tooltip"
            id={hint.id}
            initial={
              reduceMotion
                ? { opacity: 0, x: pos.left, y: pos.top, width: size.w, height: size.h }
                : { opacity: 0, scale: 0.96, x: pos.left, y: pos.top + (pos.below ? -4 : 4), width: size.w, height: size.h }
            }
            animate={{ opacity: 1, scale: 1, x: pos.left, y: pos.top, width: size.w, height: size.h }}
            exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.98, transition: { duration: 0.09, ease: [0.4, 0, 1, 1] } }}
            transition={{
              x: move,
              y: glide ? SPRING : { duration: 0.16, ease: EASE_OUT },
              width: move,
              height: move,
              opacity: { duration: 0.14, ease: EASE_OUT },
              scale: { duration: 0.16, ease: EASE_OUT },
            }}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              transformOrigin: `${pos.arrowX}px ${pos.below ? 'top' : 'bottom'}`,
              backgroundColor: TOOLTIP_BG,
              boxShadow: TOOLTIP_SHADOW,
            }}
            className="z-[300] pointer-events-none rounded-[8px]"
          >
            {/* The text cross-fades when the bubble moves to another trigger */}
            <div className="relative h-full w-full overflow-hidden rounded-[8px]">
              <AnimatePresence initial={false} mode="popLayout">
                <motion.div
                  key={hint.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: 0.14, delay: 0.03 } }}
                  exit={{ opacity: 0, transition: { duration: 0.08 } }}
                  className="absolute left-0 top-0"
                  style={{ width: size.w, padding: `${PAD_Y}px ${PAD_X}px` }}
                >
                  <Content hint={hint} />
                </motion.div>
              </AnimatePresence>
            </div>
            {/* Arrow: a rotated square in the bubble's colour, sliding to the trigger */}
            <motion.span
              aria-hidden="true"
              className="absolute w-2.5 h-2.5 rotate-45"
              initial={false}
              animate={{ left: pos.arrowX - 5 }}
              transition={move}
              style={{
                backgroundColor: TOOLTIP_BG,
                // The ring continues on the two outer edges of the arrow
                boxShadow: pos.below ? '-1px -1px 0 0 rgba(255,255,255,0.09)' : '1px 1px 0 0 rgba(255,255,255,0.09)',
                ...(pos.below ? { top: -5 } : { bottom: -5 }),
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

registerHintLayerMount(() => {
  if (typeof document === 'undefined') return;
  const el = document.createElement('div');
  el.setAttribute('data-hint-layer', '');
  document.body.appendChild(el);
  createRoot(el).render(<HintLayer />);
});
