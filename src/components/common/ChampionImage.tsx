import { useEffect, useState, useSyncExternalStore, type ImgHTMLAttributes } from 'react';
import { getChampionArtRecordForSet } from '../../data/gameData';
import { ACTIVE_SET_NUMBER } from '../../data/set-registry';
import { CHAMPION_PLACEHOLDER, type ChampionArtKind } from '../../lib/champion-assets/registry';

const provisionalArtListeners = new Set<() => void>();
let provisionalImages = 0;

function subscribeProvisionalArt(listener: () => void) {
  provisionalArtListeners.add(listener);
  return () => { provisionalArtListeners.delete(listener); };
}

/** Show a single site label even when a page renders champions from an inactive set. */
export function useProvisionalChampionArtActive() {
  return useSyncExternalStore(subscribeProvisionalArt, () => provisionalImages > 0, () => false);
}

interface ChampionImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet' | 'onError'> {
  championId: string;
  kind?: ChampionArtKind;
  setNumber?: number;
  variantId?: string;
  hideMissing?: boolean;
}

/** Keep image sizing and semantics at the call site while applying one resolution and error policy. */
export function ChampionImage({
  championId, kind = 'portrait', setNumber = ACTIVE_SET_NUMBER, variantId,
  hideMissing = false, loading = 'lazy', decoding = 'async', alt = '', title, ...props
}: ChampionImageProps) {
  const [failedSource, setFailedSource] = useState<string>();
  const record = getChampionArtRecordForSet(setNumber, championId, kind, variantId);
  const source = record?.url ?? CHAMPION_PLACEHOLDER;
  const failed = failedSource === source;
  const placeholder = source === CHAMPION_PLACEHOLDER || failed;
  const provisional = !placeholder && record?.channel === 'pbe';

  useEffect(() => {
    if (!provisional) return;
    if (provisionalImages++ === 0) provisionalArtListeners.forEach(listener => listener());
    return () => {
      if (--provisionalImages === 0) provisionalArtListeners.forEach(listener => listener());
    };
  }, [provisional]);

  if (placeholder && hideMissing) return null;

  const pbeTitle = [title || alt, 'PBE Preview'].filter(Boolean).join(' · ');
  return (
    <img
      {...props}
      src={placeholder ? CHAMPION_PLACEHOLDER : source}
      alt={alt}
      title={provisional ? pbeTitle : title}
      loading={loading}
      decoding={decoding}
      data-champion-id={championId}
      data-champion-asset-kind={kind}
      data-champion-asset-set={setNumber}
      data-champion-asset-status={failed ? 'invalid' : record?.verificationStatus ?? 'missing'}
      data-champion-asset-channel={!placeholder ? record?.channel : undefined}
      onError={placeholder ? undefined : () => setFailedSource(source)}
    />
  );
}
