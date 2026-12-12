/**
 * Hint tooltip: a bold label plus one plain sentence (icon-only buttons, the comp row stats). Replaces the
 * native `title` attribute, which shows late, only on mouse, and only one line.
 *
 * - Opens on hover (short delay) and on keyboard focus; closes on leave, blur, Escape, scroll or resize.
 * - One bubble for the whole page (hint-tooltip-layer.tsx, Motion springs): moving from one hint to the next
 *   glides that bubble over instead of closing one and opening another (owner 12/12/2026: "giật giật rất tệ,
 *   giống các web cổ" → "tìm thư viện làm mượt hơn, ý tôi animation"). Like Radix / Floating UI delay
 *   groups, a hint opened while another is showing (or just closed) skips the open delay.
 * - The description is linked to the trigger via aria-describedby.
 * - Touch devices never hover, so they keep the trigger's aria-label only.
 */
import React, { cloneElement, useCallback, useEffect, useId, useRef } from 'react';
import { hintStore } from './hint-tooltip-store';
import './hint-tooltip-layer';

interface HintTooltipProps {
  label: React.ReactNode;
  description?: React.ReactNode;
  /** The trigger: one element (an icon button, or a span around a stat). */
  children: React.ReactElement<React.HTMLAttributes<HTMLElement> & { ref?: React.Ref<HTMLElement> }>;
}

const OPEN_DELAY_MS = 220;
/** Leaving a trigger waits this long before hiding, so stepping onto the next one glides instead */
const LEAVE_GRACE_MS = 80;
/** After the bubble hides, a hint within this window opens at once (the user is scanning a row) */
const SKIP_DELAY_MS = 400;

let lastHiddenAt = 0;

export const HintTooltip: React.FC<HintTooltipProps> = ({ label, description, children }) => {
  const wrapRef = useRef<HTMLSpanElement>(null);
  const openTimer = useRef<number | undefined>(undefined);
  const leaveTimer = useRef<number | undefined>(undefined);
  const id = useId();
  const isMine = () => hintStore.get()?.id === id;

  const open = useCallback(() => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (rect) hintStore.show({ id, label, description, rect });
  }, [id, label, description]);

  const show = useCallback(
    (delay: number) => {
      window.clearTimeout(openTimer.current);
      window.clearTimeout(leaveTimer.current);
      const warm = hintStore.get() != null || performance.now() - lastHiddenAt < SKIP_DELAY_MS;
      if (warm || delay === 0) open();
      else openTimer.current = window.setTimeout(open, delay);
    },
    [open]
  );

  const hide = useCallback(
    (now = false) => {
      window.clearTimeout(openTimer.current);
      window.clearTimeout(leaveTimer.current);
      const done = () => {
        if (!isMine()) return;
        hintStore.hide(id);
        lastHiddenAt = performance.now();
      };
      if (now) done();
      else leaveTimer.current = window.setTimeout(done, LEAVE_GRACE_MS);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- isMine reads the store at call time
    [id]
  );

  // Escape, scroll and resize close at once; unmounting a trigger that owns the bubble closes it too
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && isMine() && hide(true);
    // Only a scroll that moves the trigger (the page, or a box around it) closes; an unrelated
    // scrolling strip elsewhere on the page must not
    const onScroll = (e: Event) => {
      if (!isMine()) return;
      const t = e.target;
      if (t === document || t === window || (t instanceof Node && wrapRef.current && t.contains(wrapRef.current))) hide(true);
    };
    const onResize = () => isMine() && hide(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
      window.clearTimeout(openTimer.current);
      window.clearTimeout(leaveTimer.current);
      if (isMine()) hintStore.hide(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- isMine reads the store at call time
  }, [hide, id]);

  const trigger = cloneElement(children, {
    'aria-describedby': description ? id : undefined,
    onFocus: (e: React.FocusEvent<HTMLElement>) => {
      children.props.onFocus?.(e);
      if (e.currentTarget.matches(':focus-visible')) show(0);
    },
    onBlur: (e: React.FocusEvent<HTMLElement>) => {
      children.props.onBlur?.(e);
      hide(true);
    },
  });

  return (
    <span
      ref={wrapRef}
      className="inline-flex"
      onPointerEnter={(e) => e.pointerType === 'mouse' && show(OPEN_DELAY_MS)}
      onPointerLeave={() => hide()}
      onPointerDown={(e) => e.pointerType !== 'mouse' && hide(true)}
    >
      {trigger}
    </span>
  );
};

export default HintTooltip;
