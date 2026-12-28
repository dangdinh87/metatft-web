import { useEffect, useState } from 'react';
import type { LadderCompsAnswer } from '../../lib/players/ladder-comps';
import type { RegionCode } from '../../types/tft';

/** What the ladder's players play. undefined = on its way, null = did not load: the ladder then goes without it. */
export function useLadderComps(region: RegionCode, enabled: boolean): LadderCompsAnswer | null | undefined {
  const [state, setState] = useState<{ region: RegionCode; data: LadderCompsAnswer | null } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    void fetch(`/api/tft/ladder-comps?region=${encodeURIComponent(region)}`, { signal: ctrl.signal })
      .then((res) => (res.ok ? (res.json() as Promise<LadderCompsAnswer>) : null))
      .then((data) => setState({ region, data: data && data.byPlayer && data.top?.[0]?.name ? data : null }))
      .catch(() => {
        if (!ctrl.signal.aborted) setState({ region, data: null });
      });
    return () => ctrl.abort();
  }, [region, enabled]);
  return state?.region === region ? state.data : undefined;
}
