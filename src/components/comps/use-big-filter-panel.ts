/**
 * Shared behaviour of the tier list's large filter dropdowns (Tộc/Hệ, Đồ đang có): a panel under its
 * trigger that stays inside the filter row, a bottom sheet on phones, follows scroll/resize, closes on
 * Escape or a press outside, and focuses its search box for mouse users.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

export interface PanelPosition {
  sheet: boolean;
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

const VIEWPORT_PAD = 8;
const GAP = 6;
/** Below this width the panel is a bottom sheet: a wrapping filter row would move the trigger anyway. */
const SHEET_MAX_VW = 640;
/** Filter rows up to this wide get a panel spanning the whole row when it can't start under the trigger. */
const FULL_ROW_MAX_PX = 860;

export const PANEL_EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

export function useBigFilterPanel(maxWidth: number, extraOutside: Array<RefObject<HTMLElement | null>> = []) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<PanelPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  /** Trigger wrapper: its parent is the filter row the panel lines up with */
  const wrapRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const computePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    if (vw < SHEET_MAX_VW) {
      setPosition({ sheet: true, top: 0, left: 0, width: vw, maxHeight: Math.round(window.innerHeight * 0.82) });
      return;
    }
    // The filter row the panel lines up with: the nearest ancestor with a box. A `display: contents` wrapper (the hint
    // tooltip around a trigger) measures 0×0 at x=0, which pulled both panels to the screen's left edge (owner
    // 22/12/2026: "sao popup lệch z")
    let rowEl = wrapRef.current?.parentElement ?? null;
    while (rowEl && rowEl.getBoundingClientRect().width === 0) rowEl = rowEl.parentElement;
    const row = rowEl?.getBoundingClientRect();
    const rowLeft = Math.max(VIEWPORT_PAD, row?.left ?? VIEWPORT_PAD);
    const rowRight = Math.min(vw - VIEWPORT_PAD, Math.max(row?.right ?? vw, rect.right));
    const rowWidth = rowRight - rowLeft;
    let width = Math.min(maxWidth, rowWidth);
    let left = rect.left;
    if (rect.left + width > rowRight) {
      if (rowWidth <= FULL_ROW_MAX_PX) {
        width = rowWidth;
        left = rowLeft;
      } else {
        left = rowRight - width;
      }
    }
    left = Math.max(rowLeft, left);
    const top = rect.bottom + GAP;
    setPosition({ sheet: false, top, left, width, maxHeight: Math.max(260, window.innerHeight - top - VIEWPORT_PAD) });
  }, [maxWidth]);

  const show = useCallback(() => {
    computePosition();
    setOpen(true);
  }, [computePosition]);

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }, []);

  // Keep the panel under its trigger while the page scrolls or resizes
  useLayoutEffect(() => {
    if (!open) return;
    const onMove = () => computePosition();
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [open, computePosition]);

  // Click outside closes; Escape closes and gives focus back to the trigger
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      // A press during a page View Transition lands on <html> (the snapshot overlay): not "outside"
      if (target === document.documentElement) return;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      if (extraOutside.some((r) => r.current?.contains(target))) return;
      close(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      close();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
    // extraOutside holds stable refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, close]);

  // Mouse users can type right away; on touch screens the keyboard would cover the grid
  useEffect(() => {
    if (!open || !window.matchMedia('(pointer: fine)').matches) return;
    panelRef.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  }, [open]);

  return { open, position, triggerRef, wrapRef, panelRef, show, close, computePosition };
}
