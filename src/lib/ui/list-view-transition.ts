/**
 * Re-orders a list under a View Transition: rows on screen slide from their old place to their new
 * one, rows that leave fade out, rows that arrive fade in. The DOM nodes are kept (rows are keyed by
 * id), so a sort or filter only moves existing rows instead of re-mounting and re-measuring the list.
 *
 * Only rows in or near the viewport get a transition name: every named element is captured as its
 * own snapshot, and a whole 40-row table would cost more than the motion is worth.
 * No View Transitions (Firefox < 144, older Safari) or reduced motion: the update applies instantly.
 */
import { flushSync } from 'react-dom';

/** Rows opt in with this attribute; its value must be unique within the list (the row's id). */
export const LIST_ROW_ATTR = 'data-vt-row';

type ViewTransitionDoc = Document & {
  startViewTransition?: (cb: () => void) => { finished: Promise<void> };
};

let running = false;

export function runListTransition(list: HTMLElement | null, update: () => void): void {
  const doc = document as ViewTransitionDoc;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!list || running || !doc.startViewTransition || reduced) {
    update();
    return;
  }

  const margin = window.innerHeight * 0.5;
  const named: HTMLElement[] = [];
  list.querySelectorAll<HTMLElement>(`[${LIST_ROW_ATTR}]`).forEach((row, i) => {
    const r = row.getBoundingClientRect();
    if (r.height === 0 || r.bottom < -margin || r.top > window.innerHeight + margin) return;
    row.style.setProperty('view-transition-name', `list-row-${i}`);
    row.style.setProperty('view-transition-class', 'list-row');
    named.push(row);
  });

  running = true;
  const vt = doc.startViewTransition(() => flushSync(update));
  void vt.finished.finally(() => {
    running = false;
    for (const row of named) {
      row.style.removeProperty('view-transition-name');
      row.style.removeProperty('view-transition-class');
    }
  });
}
