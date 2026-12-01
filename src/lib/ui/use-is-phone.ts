import { useSyncExternalStore } from 'react';

/**
 * Phone-sized screen: narrower than Tailwind's `md` (768px), or a touch screen held in landscape
 * (short viewport). Desktop-only features such as Roll Academy hide behind this.
 */
const PHONE_QUERY = '(max-width: 767px), (pointer: coarse) and (max-height: 520px)';

function subscribe(onChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mql = window.matchMedia(PHONE_QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

function isPhoneNow(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(PHONE_QUERY).matches;
}

export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, isPhoneNow, () => false);
}
