import { useSyncExternalStore } from 'react';

/** Same edge as Tailwind's `max-sm:` / `sm:` (640px). For "is this a phone at all" use use-is-phone.ts (768px + landscape). */
const BELOW_SM_QUERY = '(max-width: 639.98px)';

function subscribe(onChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mql = window.matchMedia(BELOW_SM_QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

function belowSmNow(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(BELOW_SM_QUERY).matches;
}

/**
 * True below Tailwind's `sm`. For rows that repeat dozens of times: draw the one layout this screen shows instead of
 * drawing both and hiding one with CSS (a phone built and re-rendered every lineup of the tier list twice, 28/12/2026).
 * The app mounts in the browser only (the Worker's HTML is separate), so the first render already knows the width.
 */
export function useBelowSm(): boolean {
  return useSyncExternalStore(subscribe, belowSmNow, () => false);
}
