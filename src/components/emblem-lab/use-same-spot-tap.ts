/**
 * On one-column layouts the first pick folds the grid under the finger, so the second tap of a double tap landed on
 * whatever moved there: another emblem, a tab, a champion's page (21 of 22 tiles on a 390px phone, 31/12/2026). A tap on
 * the same spot right after a pick is that pick again: a second copy from a tile, nothing from the overview table.
 */
import { useCallback, useRef, type MouseEvent } from 'react';

const SAME_TAP_MS = 450;
const SAME_SPOT_PX = 24;

interface Pick {
  id: string;
  at: number;
  x: number;
  y: number;
  again: boolean;
}

export function useSameSpotTap(pickAgain: (id: string, event: MouseEvent) => void) {
  const last = useRef<Pick | null>(null);
  /** Call on each pick, with its click. `again`: a second tap there adds the emblem again */
  const remember = useCallback((id: string, event: MouseEvent, again: boolean) => {
    // Pressed from the keyboard or by a screen reader: no spot to tap again
    last.current = event.detail === 0 ? null : { id, at: event.timeStamp, x: event.clientX, y: event.clientY, again };
  }, []);
  /** For the capture phase around everything the pick can move */
  const onClickCapture = (event: MouseEvent) => {
    const pick = last.current;
    if (!pick || event.detail === 0 || event.timeStamp - pick.at > SAME_TAP_MS) return;
    if (Math.hypot(event.clientX - pick.x, event.clientY - pick.y) > SAME_SPOT_PX) return;
    // The tile is still there (the grid stays on wide screens): its own click counts
    if (pick.again && (event.target as Element).closest(`[data-emblem-option="${pick.id}"]`)) return;
    event.preventDefault();
    event.stopPropagation();
    if (pick.again) pickAgain(pick.id, event);
  };
  return { remember, onClickCapture };
}
