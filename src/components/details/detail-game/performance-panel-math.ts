/**
 * Pure helpers of the "Hiệu quả" panel (no relative imports: tests load this file straight with Node).
 */

/** Every finish 1–8 averages 1/8 of all boards. */
export const PLACE_SHARE_AVG = 12.5;

/**
 * Top of the bar scale: at least 25% so an even spread (Jhin ~13% everywhere) reads as flat around the
 * 12.5% line instead of eight full-height bars; a lopsided spread (3★ at 47%) uses its own top.
 */
export function histScaleMax(hist: number[]): number {
  const top = Math.max(0, ...hist.filter((n) => Number.isFinite(n)));
  return Math.max(25, Math.ceil(top / 5) * 5);
}

/** 0 → "0%", 0.3 → "<1%", 2.44 → "2.4%", 47.4 → "47%". */
export function histLabel(p: number): string {
  if (!(p > 0)) return '0%';
  if (p < 1) return '<1%';
  if (p < 10) return `${Number(p.toFixed(1))}%`;
  return `${Math.round(p)}%`;
}

/** Percentage-point change with a real minus: "+1.7%", "−3.2%", "±0.0%". */
export function signedPoints(diff: number): string {
  const sign = diff > 0.04 ? '+' : diff < -0.04 ? '−' : '±';
  return `${sign}${Math.abs(diff).toFixed(1)}%`;
}

/** Higher top 4 / top 1 is better: green above, red below, grey within half a point. */
export function rateDiffTone(diff: number): string {
  if (diff >= 0.5) return '#10B981';
  if (diff <= -0.5) return '#F43F5E';
  return '#9CA3AF';
}
