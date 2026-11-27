import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { getPendingDataRequests, subscribePendingDataRequests } from '../utils/apiClient';

/** Number of data requests in flight (see apiClient.ts). */
export function usePendingDataRequests(): number {
  return useSyncExternalStore(subscribePendingDataRequests, getPendingDataRequests, () => 0);
}

/**
 * Busy flag for a filter control (region, …): `markBusy()` on change, then it stays on until the
 * requests that change started have landed. Kept at least `minMs` so a cached answer does not blink.
 */
export function useBusyUntilDataLands(minMs = 400): [boolean, () => void] {
  const pending = usePendingDataRequests() > 0;
  const [busySince, setBusySince] = useState<number | null>(null);

  useEffect(() => {
    if (busySince === null || pending) return;
    const timer = window.setTimeout(() => setBusySince(null), Math.max(0, busySince + minMs - Date.now()));
    return () => window.clearTimeout(timer);
  }, [busySince, pending, minMs]);

  const markBusy = useCallback(() => setBusySince(Date.now()), []);
  return [busySince !== null, markBusy];
}
