/**
 * Soft-cornered glyphs shared site-wide (Định 11/12/2026: "cần dùng các icon mịn màng hơn"): the up /
 * down / adjust marks for stat changes and the menu chevron. Triangles are filled AND stroked in the
 * same colour with round joins, which rounds every corner without changing the silhouette; the chevron
 * is a round-capped stroke. All inherit `currentColor`, so callers keep their green / red tones.
 */
import React from 'react';

export type TrendDir = 'up' | 'down' | 'flat' | 'adjust';

const TREND_PATH: Record<Exclude<TrendDir, 'flat'>, string> = {
  up: 'M6 3.2 9.4 8.6H2.6Z',
  down: 'M6 8.8 2.6 3.4h6.8Z',
  adjust: 'M6 2.6 9.4 6 6 9.4 2.6 6Z',
};

/** ▲ / ▼ / ◆ with rounded corners, or a rounded dash for "no change". Sized in em by default. */
export const TrendIcon: React.FC<{ dir: TrendDir; className?: string }> = ({
  dir,
  className = 'w-[0.7em] h-[0.7em]',
}) => (
  <svg viewBox="0 0 12 12" aria-hidden="true" className={`shrink-0 ${className}`}>
    {dir === 'flat' ? (
      <rect x="2" y="5" width="8" height="2" rx="1" fill="currentColor" />
    ) : (
      <path
        d={TREND_PATH[dir]}
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    )}
  </svg>
);

/** Round-capped chevron pointing right (menus, "go" buttons). */
export const ChevronRightIcon: React.FC<{ className?: string }> = ({ className = 'w-[0.75em] h-[0.75em]' }) => (
  <svg viewBox="0 0 12 12" aria-hidden="true" className={`shrink-0 ${className}`} fill="none">
    <path d="M4.5 2.5 8 6l-3.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
