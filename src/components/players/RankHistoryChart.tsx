import React, { useEffect, useId, useMemo, useState } from 'react';
import { useLanguage, type TranslationKey } from '../../lib/i18n/LanguageContext';
import { LOCALES } from '../../lib/seo/site-config';
import { tx } from '../../lib/i18n/tx';
import { TftSegmented } from '../primitives/TftSegmented';
import { fetchRankHistory } from '../../lib/players/rank-history-client';
import {
  APEX_BASE,
  TIER_LABEL_EN,
  describeScore,
  rankScore,
  type RankHistoryPoint,
} from '../../lib/players/rank-score';

interface Props {
  region: string;
  riotId: string;
  /** Only plot points from this moment on (the live set's ranked start): a season reset is not a fall */
  sinceMs?: number;
  /** Every fetched point, before the sinceMs cut (the profile reads last season's peak from it) */
  onPoints?: (points: RankHistoryPoint[]) => void;
}

/** Chart height; the width follows the card so text stays at its real pixel size. */
const H = 150;
const DEFAULT_W = 640;
const PAD = { r: 14, t: 14, b: 24 };
/** Left gutter: "Kim Cương II 50" needs far more than "1200 ĐNG" */
const GUTTER = { division: 96, apex: 62 };
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const STEPS = [25, 50, 100, 200, 400, 800, 1600];

interface Plotted {
  t: number;
  score: number;
  label: string;
}

function niceStep(span: number): number {
  return STEPS.find((s) => span / s <= 4) ?? STEPS[STEPS.length - 1];
}

/**
 * Rank / LP history of one player as a hand-drawn SVG line (no chart library). The data comes
 * from rank_snapshots; with fewer than two plottable points nothing is rendered.
 */
export const RankHistoryChart: React.FC<Props> = ({ region, riotId, sinceMs = 0, onPoints }) => {
  const { locale, t } = useLanguage();
  const [points, setPoints] = useState<RankHistoryPoint[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const titleId = useId();
  // The chart box only mounts once there is something to draw, so its element is state, not a ref
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [W, setW] = useState(DEFAULT_W);

  useEffect(() => {
    if (!box || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => setW(Math.max(280, Math.round(entry.contentRect.width))));
    ro.observe(box);
    return () => ro.disconnect();
  }, [box]);

  useEffect(() => {
    const ctrl = new AbortController();
    setPoints([]);
    setActive(null);
    void fetchRankHistory(region, riotId, ctrl.signal).then((p) => {
      if (ctrl.signal.aborted) return;
      onPoints?.(p);
      setPoints(p.filter((x) => x.t >= sinceMs));
    });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onPoints is a callback, not data
  }, [region, riotId, sinceMs]);

  const tierLabel = (tier: string) => (tier in TIER_LABEL_EN ? t(`rank.${tier}` as TranslationKey) : tier);
  const lpUnit = tx('LP', 'ĐNG');

  const all = useMemo<Plotted[]>(() => {
    const out: Plotted[] = [];
    for (const p of points) {
      const score = rankScore(p);
      if (score === null) continue;
      const base = p.rank && score < APEX_BASE ? `${tierLabel(p.tier)} ${p.rank}` : tierLabel(p.tier);
      out.push({ t: p.t, score, label: `${base} · ${p.lp} ${lpUnit}` });
    }
    return out;
    // tierLabel / lpUnit only depend on the (fixed per document) language
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, locale]);

  // "Last 7 days" only when it would show something else than the whole set, and enough of it for a line
  const [range, setRange] = useState<'week' | 'set'>('set');
  const week = useMemo(() => {
    const last = all[all.length - 1];
    return last ? all.filter((p) => p.t >= last.t - WEEK_MS) : [];
  }, [all]);
  const hasWeek = week.length >= 3 && week.length < all.length;
  const plotted = hasWeek && range === 'week' ? week : all;
  const padL = Math.min(...plotted.map((p) => p.score)) >= APEX_BASE ? GUTTER.apex : GUTTER.division;

  const geometry = useMemo(() => {
    if (plotted.length < 2) return null;
    const scores = plotted.map((p) => p.score);
    let lo = Math.min(...scores);
    let hi = Math.max(...scores);
    if (hi - lo < 100) {
      const mid = (hi + lo) / 2;
      lo = mid - 50;
      hi = mid + 50;
    }
    const pad = (hi - lo) * 0.12;
    lo = Math.max(0, lo - pad);
    hi += pad;
    const step = niceStep(hi - lo);
    const ticks: number[] = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
    const t0 = plotted[0].t;
    const t1 = plotted[plotted.length - 1].t;
    const x = (t: number) => padL + ((t - t0) / Math.max(1, t1 - t0)) * (W - padL - PAD.r);
    const y = (s: number) => PAD.t + (1 - (s - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
    const path = plotted.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.t).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ');
    const area = `${path} L${x(t1).toFixed(1)},${H - PAD.b} L${x(t0).toFixed(1)},${H - PAD.b} Z`;
    return { ticks, x, y, path, area, t0, t1 };
  }, [plotted, W, padL]);

  if (!geometry) return null;

  const first = plotted[0];
  const last = plotted[plotted.length - 1];
  const delta = Math.round(last.score - first.score);
  const fmtDate = (t: number) =>
    new Date(t).toLocaleDateString(LOCALES[locale].htmlLang, { day: 'numeric', month: 'short' });
  const showDots = plotted.length <= 40;
  const cur = active !== null ? plotted[active] : null;

  const nearest = (clientX: number, svg: SVGSVGElement) => {
    const rect = svg.getBoundingClientRect();
    const vx = ((clientX - rect.left) / rect.width) * W;
    let best = 0;
    let bestD = Infinity;
    plotted.forEach((p, i) => {
      const d = Math.abs(geometry.x(p.t) - vx);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    setActive(best);
  };

  // Tooltip box flips to the left of the cursor on the right half so it never leaves the viewBox
  const tipW = 168;
  const tipX = cur ? Math.min(W - PAD.r - tipW, Math.max(padL, geometry.x(cur.t) - tipW / 2)) : 0;

  return (
    <section className="bg-[#181B22] rounded-[12px]">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pt-3.5">
        <div className="min-w-0">
          <h2 id={titleId} className="text-[15px] font-bold text-[#F3F4F6]">
            {tx('Rank history', 'Lịch sử hạng')}
            {delta !== 0 && (
              <span className={`font-mono-num ml-2 text-[13px] font-semibold ${delta > 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'}`}>
                {delta > 0 ? '+' : ''}
                {delta} {lpUnit}
              </span>
            )}
          </h2>
          <p className="mt-0.5 text-[12px] text-[#9CA3AF] font-mono-num">
            {first.label} → {last.label}
          </p>
        </div>
        {hasWeek && (
          <TftSegmented<'week' | 'set'>
            value={range}
            onChange={(r) => {
              setActive(null);
              setRange(r);
            }}
            ariaLabel={tx('Rank history', 'Lịch sử hạng')}
            options={[
              { value: 'week', label: tx('7 days', '7 ngày') },
              { value: 'set', label: tx('This set', 'Cả mùa') },
            ]}
          />
        )}
      </div>
      <div ref={setBox} className="px-2 pb-3 pt-1">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          height={H}
          className="block w-full touch-none outline-none focus-visible:ring-1 focus-visible:ring-white/55 rounded-[6px]"
          role="img"
          aria-labelledby={titleId}
          tabIndex={0}
          onPointerMove={(e) => nearest(e.clientX, e.currentTarget)}
          onPointerDown={(e) => nearest(e.clientX, e.currentTarget)}
          onPointerLeave={() => setActive(null)}
          onBlur={() => setActive(null)}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            e.preventDefault();
            const step = e.key === 'ArrowRight' ? 1 : -1;
            setActive((i) => Math.min(plotted.length - 1, Math.max(0, (i ?? (step > 0 ? -1 : plotted.length)) + step)));
          }}
        >
          <title>{`${tx('Rank history', 'Lịch sử hạng')}: ${first.label} → ${last.label}`}</title>
          {geometry.ticks.map((v) => (
            <g key={v}>
              <line x1={padL} x2={W - PAD.r} y1={geometry.y(v)} y2={geometry.y(v)} stroke="#262A34" strokeWidth="1" />
              <text x={padL - 8} y={geometry.y(v)} textAnchor="end" dominantBaseline="middle" fill="#848B98" fontSize="10">
                {describeScore(v, tierLabel, lpUnit)}
              </text>
            </g>
          ))}
          <text x={padL} y={H - 6} textAnchor="start" fill="#848B98" fontSize="10">
            {fmtDate(geometry.t0)}
          </text>
          <text x={W - PAD.r} y={H - 6} textAnchor="end" fill="#848B98" fontSize="10">
            {fmtDate(geometry.t1)}
          </text>
          <defs>
            <linearGradient id={`${titleId}-area`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#D4A853" stopOpacity="0.28" />
              <stop offset="1" stopColor="#D4A853" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={geometry.area} fill={`url(#${titleId}-area)`} />
          <path d={geometry.path} fill="none" stroke="#E0B85F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          {showDots &&
            plotted.map((p) => (
              <circle key={p.t} cx={geometry.x(p.t)} cy={geometry.y(p.score)} r="2.5" fill="#E0B85F" />
            ))}
          <circle cx={geometry.x(last.t)} cy={geometry.y(last.score)} r="4" fill="#F3F4F6" />
          {cur && (
            <g pointerEvents="none">
              <line x1={geometry.x(cur.t)} x2={geometry.x(cur.t)} y1={PAD.t} y2={H - PAD.b} stroke="#FFFFFF" strokeOpacity="0.22" />
              <circle cx={geometry.x(cur.t)} cy={geometry.y(cur.score)} r="4.5" fill="#F3F4F6" />
              <rect x={tipX} y={PAD.t} width={tipW} height="34" rx="6" fill="#151821" stroke="#FFFFFF" strokeOpacity="0.12" />
              <text x={tipX + 10} y={PAD.t + 14} fill="#F3F4F6" fontSize="11" fontWeight="600">
                {cur.label}
              </text>
              <text x={tipX + 10} y={PAD.t + 27} fill="#9CA3AF" fontSize="10">
                {fmtDate(cur.t)}
              </text>
            </g>
          )}
        </svg>
      </div>
    </section>
  );
};
