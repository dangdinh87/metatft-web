import React, { useLayoutEffect } from 'react';
import { ACTIVE_SET, LIVE_SET_NUMBER, onPrepareActiveSet } from '../../data/set-registry';

/**
 * Season key art behind every page: the official Riot Set 19 "Prismatic Tour" art for every set (user
 * choice, 2026-11-29), cut from the 1920×1080 original so it stays sharp under the 620 px band:
 * the full frame at 1100 px under 1280 px viewports, a 1920×830 crop above (110–225 KB).
 * This layer is usually the page's LCP element, so it loads at high priority and index.html
 * preloads the same files.
 */
const SET19_ART = { narrow: '/art/ambient/set19-wide-1100.webp', wide: '/art/ambient/set19-wide-1920.webp' };
const SET_BACKDROPS: Record<number, { narrow: string; wide: string }> = {
  18: SET19_ART,
  19: SET19_ART,
};
const WIDE_QUERY = '(min-width: 1280px)';
const backdropFor = (setNumber: number) => SET_BACKDROPS[setNumber] ?? SET_BACKDROPS[LIVE_SET_NUMBER];
/** The live set's key art (hero bands, splash states): same files as the page backdrop, already cached */
export const liveSetArt = (): { narrow: string; wide: string } => backdropFor(LIVE_SET_NUMBER);

/** Preload a set's art (hover on the set picker, before a switch) so it never pops in late. */
export function preloadSetBackdrop(setNumber: number): Promise<void> {
  if (typeof Image === 'undefined') return Promise.resolve();
  const img = new Image();
  const art = backdropFor(setNumber);
  img.src = window.matchMedia?.(WIDE_QUERY).matches ? art.wide : art.narrow;
  return img.decode().catch(() => undefined);
}

// In-place set switch: wait (briefly) for the new art so the cross-fade lands on a finished frame
onPrepareActiveSet((setNumber) =>
  Promise.race([preloadSetBackdrop(setNumber), new Promise<void>((r) => setTimeout(r, 350))])
);

/**
 * Season art behind the top of every page. The markup is static in index.html (#set-backdrop), so
 * the image paints with the HTML instead of waiting for the app bundle; its styles live there too.
 * This component only keeps it in sync: the active set's art and a fainter level on table-heavy
 * pages (stats, players) so dense numbers stay easy to read. Layout effect: an in-place set switch
 * commits inside a View Transition, and the swap must land in that same frame.
 */
export const SetBackdrop: React.FC<{ dim?: boolean }> = ({ dim = false }) => {
  const setNumber = ACTIVE_SET.setNumber;
  useLayoutEffect(() => {
    const root = document.getElementById('set-backdrop');
    if (!root) return;
    const art = backdropFor(setNumber);
    const img = root.querySelector('img');
    const source = root.querySelector('source');
    if (img && img.getAttribute('src') !== art.narrow) img.setAttribute('src', art.narrow);
    if (source && source.getAttribute('srcset') !== art.wide) source.setAttribute('srcset', art.wide);
    root.classList.toggle('is-dim', dim);
  }, [setNumber, dim]);
  return null;
};

export default SetBackdrop;
