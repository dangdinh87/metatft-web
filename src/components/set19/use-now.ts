import { useCallback, useSyncExternalStore } from 'react';

/** Wall-clock time, re-read every `intervalMs` (snapshot is bucketed so it only changes on a tick). */
export function useNow(intervalMs = 1000): number {
  const subscribe = useCallback(
    (onTick: () => void) => {
      const id = window.setInterval(onTick, intervalMs);
      return () => window.clearInterval(id);
    },
    [intervalMs]
  );
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / intervalMs) * intervalMs,
    () => 0
  );
}
