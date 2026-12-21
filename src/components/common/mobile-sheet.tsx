/**
 * Phone bottom sheet shared by the bottom nav's group menus (Dữ Liệu, Thêm) and the tier list's filter sheet.
 * Same look and motion as the Tộc/Hệ and Đồ đang có sheets (trait-multi-select / item-multi-select): flat #1A1D24,
 * 16px top corners, slides up from the bottom edge over a 55% scrim; a tap on the scrim or Escape closes it.
 *
 * Stacking: z-[150]/[151], under the dropdown menus (TftSelect, z-[200]) and the trait/item sheets (z-[199]/[200])
 * so a filter inside this sheet can open its own menu on top. Escape is read on `window` (after the document
 * listeners of those menus) and ignored when one of them already handled it, so it closes the inner menu first.
 */
import React, { Children, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, useReducedMotion, type PanInfo } from 'framer-motion';
import { CloseIcon } from './ui-icons';
import { tx } from '../../lib/i18n/tx';

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];
/** Open: a critically damped spring (no bounce) so a fast reopen or a drag release picks up from where the sheet is */
const SHEET_SPRING = { type: 'spring', stiffness: 420, damping: 40, mass: 0.9 } as const;
/** Drag release past this far, or flicked down this fast, closes the sheet; anything less springs it back */
const DISMISS_OFFSET_PX = 110;
const DISMISS_VELOCITY = 650;

/**
 * Rows of a sheet rising in one after another (like the header's dropdown rows): each direct child gets its own
 * wrapper, 6px up + fade, 28ms apart. Reduced motion: no stagger, no movement.
 */
export const SheetStagger: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => {
  const reduce = useReducedMotion();
  return (
    <div className={className}>
      {Children.toArray(children).map((child, i) => (
        <motion.div
          key={(child as React.ReactElement).key ?? i}
          initial={reduce ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: EASE_OUT, delay: 0.06 + i * 0.028 }}
        >
          {child}
        </motion.div>
      ))}
    </div>
  );
};

export interface MobileSheetProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  /** Pinned under the scrolling body (e.g. "Đặt lại" + "Xem N đội hình") */
  footer?: React.ReactNode;
}

export function MobileSheet({ open, onClose, title, children, footer }: MobileSheetProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const reduce = useReducedMotion();
  // Drag-to-dismiss starts only from the handle/title strip, so the body keeps its own scrolling
  const dragControls = useDragControls();
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > DISMISS_OFFSET_PX || info.velocity.y > DISMISS_VELOCITY) closeRef.current();
  };

  // Escape (unless an inner menu took it) + no page scroll behind the sheet
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      root.style.overflow = prevOverflow;
    };
  }, [open]);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="mobile-sheet-scrim"
          aria-hidden="true"
          onClick={() => closeRef.current()}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.2 } }}
          exit={{ opacity: 0, transition: { duration: 0.15 } }}
          className="fixed inset-0 z-[150] bg-black/55"
        />
      )}
      {open && (
        <motion.div
          key="mobile-sheet"
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          // Focus lands on the panel itself (dialog semantics); flat-ui.css outlines every focused [tabindex] from an
          // unlayered rule that beats the `outline-none` utility, which drew a gold rim along the sheet's top edge
          style={{ outline: 'none' }}
          initial={reduce ? { opacity: 0 } : { y: '100%' }}
          animate={reduce ? { opacity: 1, transition: { duration: 0.15 } } : { y: 0, transition: SHEET_SPRING }}
          exit={reduce ? { opacity: 0, transition: { duration: 0.12 } } : { y: '100%', transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }}
          drag={reduce ? false : 'y'}
          dragListener={false}
          dragControls={dragControls}
          dragConstraints={{ top: 0, bottom: 0 }}
          // Pulling up barely moves (it is already fully open); pulling down follows the finger
          dragElastic={{ top: 0.04, bottom: 0.7 }}
          onDragEnd={onDragEnd}
          className="fixed inset-x-0 bottom-0 z-[151] max-h-[85dvh] flex flex-col rounded-t-[16px] bg-[#1A1D24] pb-[env(safe-area-inset-bottom)]"
        >
          {/* Handle + title strip: drag it down to close (also scrim tap, ×, Escape, a pick) */}
          <div
            onPointerDown={(e) => {
              if ((e.target as Element).closest('button')) return;
              dragControls.start(e);
            }}
            className="shrink-0 touch-none cursor-grab active:cursor-grabbing"
          >
          <span aria-hidden="true" className="block mx-auto mt-2 h-1 w-9 rounded-full bg-white/[0.16]" />
          <div className="flex items-center justify-between gap-3 pl-4 pr-2 pt-1.5 pb-1">
            <h2 id={titleId} className="font-tft-display text-[17px] font-semibold text-[#F3F4F6]">
              {title}
            </h2>
            <button
              type="button"
              onClick={() => closeRef.current()}
              aria-label={tx('Close', 'Đóng')}
              className="touch-hit grid place-items-center size-9 rounded-[8px] text-[#9CA3AF] hover:bg-white/[0.06] hover:text-white cursor-pointer transition-colors"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </div>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
          {footer && <div className="shrink-0 px-4 py-3 border-t border-white/[0.06]">{footer}</div>}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
