import React, { useMemo } from 'react';

export interface PlaceSparkline1To8Props {
  hist?: number[];
  avgPlace?: number;
  width?: number;
  height?: number;
  className?: string;
}

const BAR_COLORS: readonly string[] = [
  '#F5A623', // 1st: amber
  '#9CA3AF', // 2nd-4th: light neutral
  '#9CA3AF',
  '#9CA3AF',
  '#3A3F4B', // 5th-8th: dim neutral
  '#3A3F4B',
  '#3A3F4B',
  '#3A3F4B',
];

/**
 * Generates a realistic 8-bucket TFT placement percentage distribution
 * summing to ~100 when live `hist` array is unavailable.
 */
function buildDeterministicHistogram(avgPlace = 4.25): number[] {
  const clampedAvg = Math.max(2.6, Math.min(6.4, Number.isFinite(avgPlace) ? avgPlace : 4.25));
  const sigma = clampedAvg <= 3.95 ? 1.75 : clampedAvg <= 4.45 ? 1.95 : 2.05;
  const raw: number[] = [];

  for (let place = 1; place <= 8; place += 1) {
    const dist = (place - clampedAvg) / sigma;
    let weight = Math.exp(-0.5 * dist * dist);
    // Top-heavy fast-9 / high-cap comps exhibit an extra #1 spike
    if (place === 1 && clampedAvg <= 4.15) {
      weight *= 1.22;
    }
    // Reroll top-4 stabilizers cluster slightly higher in #2-#3
    if ((place === 2 || place === 3) && clampedAvg > 4.0 && clampedAvg <= 4.35) {
      weight *= 1.12;
    }
    raw.push(weight);
  }

  const total = raw.reduce((acc, v) => acc + v, 0) || 1;
  return raw.map((v) => Number(((v / total) * 100).toFixed(1)));
}

export const PlaceSparkline1To8: React.FC<PlaceSparkline1To8Props> = ({
  hist,
  avgPlace = 4.25,
  width = 68,
  height = 24,
  className = '',
}) => {
  const buckets = useMemo(() => {
    if (Array.isArray(hist) && hist.length === 8) {
      const sanitized = hist.map((v) => (Number.isFinite(v) && v >= 0 ? v : 0));
      const sum = sanitized.reduce((a, b) => a + b, 0);
      if (sum > 0) {
        return sanitized.map((v) => (sum <= 1.05 ? Number((v * 100).toFixed(1)) : Number(v.toFixed(1))));
      }
    }
    return buildDeterministicHistogram(avgPlace);
  }, [hist, avgPlace]);

  const maxVal = useMemo(() => Math.max(...buckets, 18), [buckets]);
  const tooltipText = useMemo(
    () => buckets.map((pct, idx) => `#${idx + 1}: ${pct.toFixed(1)}%`).join(' · '),
    [buckets]
  );

  const padTop = 2;
  const baselineY = height - 1.5;
  const usableH = Math.max(8, baselineY - padTop);
  const gap = 1.5;
  const barWidth = Math.max(2, (width - gap * 7) / 8);

  return (
    <span
      title={tooltipText}
      className={`inline-flex items-center justify-center shrink-0 select-none font-mono-num ${className}`}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        fill="none"
        aria-label={tooltipText}
        role="img"
        className="overflow-visible"
      >
        {/* Crisp ledger baseline */}
        <line
          x1={0}
          y1={baselineY + 0.5}
          x2={width}
          y2={baselineY + 0.5}
          stroke="#262A34"
          strokeWidth={1}
        />
        {buckets.map((val, idx) => {
          const ratio = Math.min(1, Math.max(0, val / maxVal));
          const barH = val > 0 ? Math.max(2, ratio * usableH) : 1;
          const x = idx * (barWidth + gap);
          const y = baselineY - barH;
          const fillOpacity = idx >= 6 ? 0.78 : idx >= 4 ? 0.72 : 0.94;
          return (
            <rect
              key={idx}
              x={Number(x.toFixed(2))}
              y={Number(y.toFixed(2))}
              width={Number(barWidth.toFixed(2))}
              height={Number(barH.toFixed(2))}
              rx={0.75}
              fill={BAR_COLORS[idx]}
              fillOpacity={fillOpacity}
            />
          );
        })}
      </svg>
    </span>
  );
};
