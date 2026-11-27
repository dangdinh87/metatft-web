import { useSyncExternalStore } from 'react';
import { getActiveSetNumber, subscribeActiveSet } from '../../data/set-registry';

/** Active set number; re-renders when the set is switched in place. */
export function useActiveSetNumber(): number {
  return useSyncExternalStore(subscribeActiveSet, getActiveSetNumber, getActiveSetNumber);
}
