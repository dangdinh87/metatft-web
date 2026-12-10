/**
 * Tier from an average placement against a baseline: the cut-offs the stats engine grades units, items,
 * traits and augments with. Pure and tiny, so pages (the item detail's pooled component row, audit P2-4)
 * use the same scale without importing the engine.
 */
import type { TierRank } from '../../types/tft';

export function tierFromAvgPlace(avgPlace: number, baseline = 4.5): TierRank {
  const diff = avgPlace - baseline;
  if (diff <= -0.45) return 'S';
  if (diff <= -0.15) return 'A';
  if (diff <= 0.12) return 'B';
  if (diff <= 0.38) return 'C';
  return 'D';
}
