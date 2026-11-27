import React from 'react';
import { ACTIVE_SET, onPrepareActiveSet } from '../../data/set-registry';

/** Season key art per set. Set 19: official Riot "Prismatic Tour" overview art (concert stage). */
const SET_BACKDROPS: Record<number, string> = {
  18: '/art/tft-set18-banner.jpg',
  19: '/art/tft-set19-banner.jpg',
};
const backdropFor = (setNumber: number) => SET_BACKDROPS[setNumber] ?? SET_BACKDROPS[18];

/** Preload a set's art (hover on the set picker, before a switch) so it never pops in late. */
export function preloadSetBackdrop(setNumber: number): Promise<void> {
  if (typeof Image === 'undefined') return Promise.resolve();
  const img = new Image();
  img.src = backdropFor(setNumber);
  return img.decode().catch(() => undefined);
}

// In-place set switch: wait (briefly) for the new art so the cross-fade lands on a finished frame
onPrepareActiveSet((setNumber) =>
  Promise.race([preloadSetBackdrop(setNumber), new Promise<void>((r) => setTimeout(r, 350))])
);

/**
 * Season art behind the top of every page. The image sits at low opacity and fades
 * into the canvas color, so cards and numbers keep full contrast. It scrolls with the
 * page (no `position: fixed`) to avoid repainting on every scroll frame.
 */
export const SetBackdrop: React.FC<{ src?: string; dim?: boolean }> = ({
  src = backdropFor(ACTIVE_SET.setNumber),
  /** Table-heavy pages (stats, players) use a fainter image so dense numbers stay easy to read. */
  dim = false,
}) => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute inset-x-0 top-0 h-[620px] -z-10 overflow-hidden [view-transition-name:set-backdrop]"
  >
    <img
      src={src}
      alt=""
      decoding="async"
      fetchPriority="low"
      className={`w-full h-full object-cover object-[center_40%] saturate-[0.9] ${dim ? 'opacity-[0.16]' : 'opacity-[0.26]'}`}
      style={{
        maskImage: 'linear-gradient(to bottom, #000 0%, rgba(0,0,0,0.75) 45%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to bottom, #000 0%, rgba(0,0,0,0.75) 45%, transparent 100%)',
      }}
    />
    {/* Side vignette keeps the content column readable on wide screens */}
    <div
      className="absolute inset-0"
      style={{
        background:
          'linear-gradient(to right, #111318 0%, rgba(17,19,24,0) 22%, rgba(17,19,24,0) 78%, #111318 100%)',
      }}
    />
  </div>
);

export default SetBackdrop;
