/**
 * Hint tooltip for icon-only buttons: a bold label plus one plain sentence saying what the button
 * does. Replaces the native `title` attribute, which shows late, only on mouse, and only one line.
 *
 * - Opens on hover (short delay) and on keyboard focus; closes on leave, blur, Escape or click-away.
 * - Portal-rendered above the trigger (flips below when there is no room), so overflow:hidden
 *   toolbars don't clip it. The description is linked to the button via aria-describedby.
 * - Touch devices never hover, so they keep the button's aria-label only.
 */
import React, { cloneElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface HintTooltipProps {
  label: React.ReactNode;
  description?: React.ReactNode;
  /** The trigger: one focusable element (normally an icon button). */
  children: React.ReactElement<React.HTMLAttributes<HTMLElement> & { ref?: React.Ref<HTMLElement> }>;
}

const OPEN_DELAY_MS = 180;
const GAP = 8;
const MAX_WIDTH = 260;

export const HintTooltip: React.FC<HintTooltipProps> = ({ label, description, children }) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; below: boolean } | null>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const id = useId();

  const show = useCallback((delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(true), delay);
  }, []);
  const hide = useCallback(() => {
    window.clearTimeout(timer.current);
    setOpen(false);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Position after the tooltip renders (its size is needed); keep it in the viewport
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = wrapRef.current?.getBoundingClientRect();
      const tip = tipRef.current?.getBoundingClientRect();
      if (!anchor || !tip) return;
      const below = anchor.top - tip.height - GAP < 8;
      const top = below ? anchor.bottom + GAP : anchor.top - tip.height - GAP;
      const centered = anchor.left + anchor.width / 2 - tip.width / 2;
      setPos({ top, left: Math.max(8, Math.min(centered, window.innerWidth - tip.width - 8)), below });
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

  return (
    <span
      ref={wrapRef}
      className="inline-flex"
      onPointerEnter={(e) => e.pointerType === 'mouse' && show(OPEN_DELAY_MS)}
      onPointerLeave={hide}
      onPointerDown={(e) => e.pointerType !== 'mouse' && hide()}
    >
      {trigger}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tipRef}
            id={id}
            role="tooltip"
            style={{
              position: 'fixed',
              top: pos?.top ?? -9999,
              left: pos?.left ?? -9999,
              maxWidth: MAX_WIDTH,
              visibility: pos ? 'visible' : 'hidden',
            }}
            className="z-[300] pointer-events-none rounded-[8px] border border-white/[0.12] bg-[#16181F] px-3 py-2 shadow-[0_12px_32px_rgba(0,0,0,0.65)]"
          >
            <div className="text-[12px] font-semibold leading-snug text-[#F3F4F6]">{label}</div>
            {description && <div className="mt-0.5 text-[12px] leading-snug text-[#9CA3AF]">{description}</div>}
          </div>,
          document.body
        )}
    </span>
  );
};

export default HintTooltip;
