import { useSyncExternalStore } from 'react';

/** Same edge as Tailwind's `lg:` (1024px): for pages that mount a second column there instead of a sheet. */
const LG_QUERY = '(min-width: 1024px)';

function subscribe(onChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mql = window.matchMedia(LG_QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

const lgNow = (): boolean => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(LG_QUERY).matches;

export function useMinLg(): boolean {
  return useSyncExternalStore(subscribe, lgNow, () => false);
}
