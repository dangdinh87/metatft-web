import React from 'react';
import { tx } from '../../lib/i18n/tx';
import { TrendIcon } from './smooth-icons';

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

export const PlaceDelta: React.FC<PlaceDeltaProps> = ({ delta, threshold = 0.005, digits = 2, className = '' }) => {
  if (!Number.isFinite(delta)) return <span className={className}>—</span>;
  const dir = delta <= -threshold ? 'up' : delta >= threshold ? 'down' : 'flat';
  const n = Math.abs(delta).toFixed(digits);
  const label =
    dir === 'up'
      ? tx('Avg place {n} better', 'Hạng TB tốt hơn {n}', { n })
      : dir === 'down'
        ? tx('Avg place {n} worse', 'Hạng TB kém hơn {n}', { n })
        : tx('No difference', 'Không chênh lệch');
  return (
    <span
      className={`inline-flex items-center gap-[0.25em] font-mono-num tabular-nums whitespace-nowrap ${className}`}
      title={label}
      aria-label={label}
    >
      <TrendIcon dir={dir} />
      {n}
    </span>
  );
};

export default PlaceDelta;
