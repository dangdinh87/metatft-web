/**
 * Keyboard focus for a control that goes away when it is used (the first pick folds the grid, a removed emblem takes its
 * slot's button with it): the first of the wanted elements on the page takes it, only when the focus was really lost.
 */
import { useCallback, useEffect, useRef, type RefObject } from 'react';

/** The answer may come a few renders after the tap; later than this the visitor has moved on */
const WAIT_MS = 1500;

const isShown = (el: Element) => el.getClientRects().length > 0;

export function useFocusAfter(root: RefObject<HTMLElement | null>): (...selectors: string[]) => void {
  const wanted = useRef<{ selectors: string[]; until: number } | null>(null);
  // After every render of the page: the control may leave with a later one than the tap's own
  useEffect(() => {
    const want = wanted.current;
    if (!want) return;
    if (performance.now() > want.until) {
      wanted.current = null;
      return;
    }
    const active = document.activeElement;
    if (active && active !== document.body && isShown(active)) return;
    for (const selector of want.selectors) {
      const target = [...(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])].find(isShown);
      if (!target) continue;
      target.focus({ preventScroll: true });
      wanted.current = null;
      return;
    }
  });
  return useCallback((...selectors: string[]) => {
    wanted.current = { selectors, until: performance.now() + WAIT_MS };
  }, []);
}
