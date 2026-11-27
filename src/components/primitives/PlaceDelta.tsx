import React from 'react';

/**
 * Placement delta vs baseline (avg place 4.5 or a unit/comp baseline).
 * Negative = finishes higher = better, shown as an up caret; positive = down caret.
 * Inherits text color from the parent so existing green/red styling keeps working.
 */
export interface PlaceDeltaProps {
  delta: number;
  /** Deltas within ±threshold render as a flat dash. */
  threshold?: number;
  digits?: number;
  className?: string;
}

const Caret: React.FC<{ dir: 'up' | 'down' | 'flat' }> = ({ dir }) => (
  <svg viewBox="0 0 8 8" aria-hidden="true" className="w-[0.62em] h-[0.62em] shrink-0">
    {dir === 'flat' ? (
      <rect x="1" y="3.25" width="6" height="1.5" rx="0.75" fill="currentColor" />
    ) : (
      <path d={dir === 'up' ? 'M4 1.2 7.2 6.4H.8Z' : 'M4 6.8 .8 1.6h6.4Z'} fill="currentColor" />
    )}
  </svg>
);

export const PlaceDelta: React.FC<PlaceDeltaProps> = ({ delta, threshold = 0.005, digits = 2, className = '' }) => {
  if (!Number.isFinite(delta)) return <span className={className}>—</span>;
  const dir = delta <= -threshold ? 'up' : delta >= threshold ? 'down' : 'flat';
  const label =
    dir === 'up'
      ? `Hạng TB tốt hơn ${Math.abs(delta).toFixed(digits)}`
      : dir === 'down'
        ? `Hạng TB kém hơn ${Math.abs(delta).toFixed(digits)}`
        : 'Không chênh lệch';
  return (
    <span
      className={`inline-flex items-center gap-[0.25em] font-mono-num tabular-nums whitespace-nowrap ${className}`}
      title={label}
      aria-label={label}
    >
      <Caret dir={dir} />
      {Math.abs(delta).toFixed(digits)}
    </span>
  );
};

export default PlaceDelta;
