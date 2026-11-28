import type { SyntheticEvent } from 'react';
import { artKey, hasLocalSplash } from '../data/gameData';

/**
 * Self-hosted 640 px WebP of a champion's splash (scripts/build-art-thumbs.mjs), ~10 KB instead
 * of CommunityDragon's ~300 KB PNG. Pair it with `splashFallback` so a missing thumb (new champion
 * before the script ran) still shows the original art.
 */
export function splashThumb(champ: { apiName: string; splashIcon?: string } | undefined | null): string | undefined {
  if (!champ?.splashIcon) return undefined;
  return hasLocalSplash(champ.apiName) ? `/art/splash/${artKey(champ.apiName)}.webp` : champ.splashIcon;
}

/**
 * onError handler: first failure swaps to the original splash URL, a second failure calls
 * `onGiveUp` (e.g. hide the art).
 */
export function splashFallback(original: string | undefined, onGiveUp?: () => void) {
  return (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (original && img.dataset.splashFallback !== '1') {
      img.dataset.splashFallback = '1';
      img.src = original;
      return;
    }
    onGiveUp?.();
  };
}
