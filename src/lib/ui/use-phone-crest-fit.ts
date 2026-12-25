import { useSyncExternalStore } from 'react';

/** Trait crest of a comp row (34px) + its gap */
const CELL_PX = 38;
/** What a phone comp row takes off the screen width: page padding 12 + 12, tier strip 44, right padding 12 */
const ROW_CHROME_PX = 80;

function subscribe(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

function fitNow(): number {
  if (typeof window === 'undefined') return 6;
  return Math.max(4, Math.floor((window.innerWidth - ROW_CHROME_PX + 4) / CELL_PX));
}

/**
 * Trait crests that fit on one line of a phone comp row (8 at 393px, 7 at 360px). Worked out from the screen width
 * instead of measuring each of the ~44 rows; the value only changes when the count does.
 */
export function usePhoneCrestFit(): number {
  return useSyncExternalStore(subscribe, fitNow, () => 6);
}
