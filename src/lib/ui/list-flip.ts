/**
 * FLIP animation for a filtered / re-sorted list whose rows stay mounted (hidden rows use the
 * `hidden` attribute). Call `captureListLayout` right before the state change, then
 * `playListFlip` after React commits it (a layout effect):
 * - rows that stay glide from their old place to the new one;
 * - rows that leave fade out where they were (a detached copy, so the real row can hide at once);
 * - rows that arrive fade and rise in, a few at a time.
 * Unlike a View Transition nothing covers the page, so clicks keep working during the motion
 * (a trait menu stays usable while the list moves behind it). Only rows near the viewport move.
 * Reduced motion: nothing animates.
 */
import { LIST_ROW_ATTR } from './list-view-transition';

export interface ListLayoutSnapshot {
  /** Row id → box relative to the list's top-left corner. */
  boxes: Map<string, { top: number; left: number; width: number; height: number }>;
}

const MOVE_MS = 300;
const ENTER_MS = 240;
const EXIT_MS = 180;
const ENTER_STAGGER_MS = 30;
const MAX_STAGGER_STEPS = 6;
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';

function rowsOf(list: HTMLElement): HTMLElement[] {
  return Array.from(list.querySelectorAll<HTMLElement>(`[${LIST_ROW_ATTR}]`));
}

function nearViewport(top: number, bottom: number): boolean {
  const margin = window.innerHeight * 0.5;
  return bottom > -margin && top < window.innerHeight + margin;
}

function reducedMotion(): boolean {
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/** Boxes of the rows on screen now (mid-animation positions included, so a quick second change continues smoothly). */
export function captureListLayout(list: HTMLElement | null): ListLayoutSnapshot | null {
  if (!list || reducedMotion()) return null;
  const origin = list.getBoundingClientRect();
  const boxes: ListLayoutSnapshot['boxes'] = new Map();
  for (const row of rowsOf(list)) {
    if (row.hidden) continue;
    const r = row.getBoundingClientRect();
    if (r.height === 0 || !nearViewport(r.top, r.bottom)) continue;
    boxes.set(row.getAttribute(LIST_ROW_ATTR) ?? '', {
      top: r.top - origin.top,
      left: r.left - origin.left,
      width: r.width,
      height: r.height,
    });
  }
  return { boxes };
}

export function playListFlip(list: HTMLElement | null, before: ListLayoutSnapshot | null): void {
  if (!list || !before || reducedMotion()) return;
  const rows = rowsOf(list);
  // Settle any running motion first so the new boxes are the real resting places
  for (const row of rows) row.getAnimations().forEach((a) => a.cancel());
  list.querySelectorAll('[data-flip-ghost]').forEach((g) => g.remove());

  const origin = list.getBoundingClientRect();
  let entering = 0;
  for (const row of rows) {
    const id = row.getAttribute(LIST_ROW_ATTR) ?? '';
    const old = before.boxes.get(id);

    if (row.hidden) {
      if (!old) continue;
      // Left the list: a copy fades out where the row was while the others close the gap
      const ghost = row.cloneNode(true) as HTMLElement;
      ghost.hidden = false;
      ghost.removeAttribute(LIST_ROW_ATTR);
      ghost.setAttribute('data-flip-ghost', '');
      ghost.setAttribute('aria-hidden', 'true');
      Object.assign(ghost.style, {
        position: 'absolute',
        top: `${old.top}px`,
        left: `${old.left}px`,
        width: `${old.width}px`,
        height: `${old.height}px`,
        margin: '0',
        pointerEvents: 'none',
        zIndex: '0',
      });
      // First in the list: rows sliding into the gap paint over the fading copy, not under it
      list.insertBefore(ghost, list.firstChild);
      ghost
        .animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.98)' }], {
          duration: EXIT_MS,
          easing: 'ease-in',
          fill: 'forwards',
        })
        .finished.finally(() => ghost.remove());
      continue;
    }

    const r = row.getBoundingClientRect();
    if (!nearViewport(r.top, r.bottom)) continue;
    if (old) {
      // Stayed: slide from the old place
      const dx = old.left - (r.left - origin.left);
      const dy = old.top - (r.top - origin.top);
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      row.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
        duration: MOVE_MS,
        easing: EASE_OUT,
      });
    } else {
      // Arrived: fade and rise in, staggered top to bottom
      const delay = Math.min(entering, MAX_STAGGER_STEPS) * ENTER_STAGGER_MS;
      entering += 1;
      row.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], {
        duration: ENTER_MS,
        delay,
        easing: EASE_OUT,
        fill: 'backwards',
      });
    }
  }
}
