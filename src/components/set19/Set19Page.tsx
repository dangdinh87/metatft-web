/**
 * /set-19 (alias /mua-19): the Set 19 launch landing page. Lazy chunk. The hero is static art and
 * paints at once; the tracker and band list wait for the Set 19 dataset chunk (set-datasets.ts),
 * which this page loads itself, so it works on the live set without switching the app's dataset.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadSetBundle, loadedSetBundle } from '../../data/set-datasets';
import { datasetForSet } from '../../data/gameData';
import { applyClientSeoLazy } from '../../lib/seo/apply-client-seo-lazy';
import { buildBands, buildPrismaticTraits, buildUnlockables, countUnits } from '../../lib/set19/set19-data';
import type { TftSetDataset } from '../../types/tft';
import { Set19Hero } from './Set19Hero';
import { BandTraits, PrismaticTraits, Set19Articles, WhatsNew } from './Set19Sections';
import { UnlockTracker } from './UnlockTracker';

const SET19 = 19;

function useSet19Dataset() {
  // gameData's copy of the set (the one ko/ja/… locale tables patch), not the raw bundle
  const [dataset, setDataset] = useState<TftSetDataset | undefined>(() =>
    loadedSetBundle(SET19) ? datasetForSet(SET19) : undefined
  );
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (dataset) return;
    let alive = true;
    loadSetBundle(SET19)
      .then((bundle) => {
        if (!alive) return;
        if (bundle) setDataset(datasetForSet(SET19));
        else setFailed(true);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [dataset, attempt]);

  // The page <head> is built from this same dataset: refresh it once the data has arrived
  useEffect(() => {
    if (dataset) applyClientSeoLazy(window.location.pathname);
  }, [dataset]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);
  return { dataset, failed, retry };
}

export function Set19Page() {
  const { dataset, failed, retry } = useSet19Dataset();
  const unlockables = useMemo(() => (dataset ? buildUnlockables(dataset) : null), [dataset]);
  const bands = useMemo(() => (dataset ? buildBands(dataset) : null), [dataset]);
  const prismatic = useMemo(() => (dataset ? buildPrismaticTraits(dataset) : null), [dataset]);

  return (
    <div className="pb-4">
      <Set19Hero facts={dataset && unlockables && bands ? { units: countUnits(dataset), locked: unlockables.length, bands: bands.length } : null} />
      {/* Short first, long last: what's new (3 lines), the unlock tracker, the bands, then articles */}
      <WhatsNew />
      <UnlockTracker items={unlockables} error={failed} onRetry={retry} />
      <PrismaticTraits traits={prismatic} />
      <BandTraits bands={bands} />
      <Set19Articles />
    </div>
  );
}

export default Set19Page;
