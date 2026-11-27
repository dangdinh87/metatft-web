import React, { createContext, useCallback, useContext, useState } from 'react';
import { tx } from '../../lib/i18n/tx';
import { FrameProgressBar } from '../primitives/loading-states';

/**
 * Detail pages render bundled stats at once, then swap in live numbers. While those live requests
 * run, one thin bar sits on the page's top edge (the whole page is what updates). Pages report their
 * requests with `useTrackLiveLoad()`; the bar follows the count of unfinished ones.
 */
type TrackLiveLoad = <T>(promise: Promise<T>) => Promise<T>;

const TrackLiveLoadContext = createContext<TrackLiveLoad>((p) => p);

export const DetailLiveLoadingFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pending, setPending] = useState(0);
  const track = useCallback<TrackLiveLoad>((promise) => {
    setPending((n) => n + 1);
    const done = () => setPending((n) => Math.max(0, n - 1));
    promise.then(done, done);
    return promise;
  }, []);

  return (
    <TrackLiveLoadContext.Provider value={track}>
      <div className="relative">
        <FrameProgressBar active={pending > 0} label={tx('Updating live stats', 'Đang cập nhật số liệu trực tiếp')} />
        {children}
      </div>
    </TrackLiveLoadContext.Provider>
  );
};

/** Wrap a live-data request so the detail page's progress bar runs until it settles. */
export function useTrackLiveLoad(): TrackLiveLoad {
  return useContext(TrackLiveLoadContext);
}
