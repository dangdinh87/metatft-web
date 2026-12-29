import { max } from 'd3-array';
import { scaleLinear } from 'd3-scale';
import { area, curveMonotoneX, line } from 'd3-shape';
import { motion, useReducedMotion } from 'framer-motion';
import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { num, short } from '../lib/format';

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    setWidth(el.clientWidth);
    const watch = new ResizeObserver(() => setWidth(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Which column the pointer or the arrow keys are on */
function usePick(count: number, toIndex: (x: number) => number) {
  const [picked, setPicked] = useState<number | null>(null);
  const clamp = (i: number) => Math.max(0, Math.min(count - 1, i));
  return {
    picked: picked !== null && picked < count ? picked : null,
    handlers: {
      tabIndex: 0,
      onPointerMove: (e: PointerEvent<Element>) => setPicked(clamp(toIndex(e.clientX - e.currentTarget.getBoundingClientRect().left))),
      onPointerDown: (e: PointerEvent<Element>) => setPicked(clamp(toIndex(e.clientX - e.currentTarget.getBoundingClientRect().left))),
      onPointerLeave: () => setPicked(null),
      onBlur: () => setPicked(null),
      onKeyDown: (e: KeyboardEvent) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!step) return;
        e.preventDefault();
        setPicked((p) => clamp((p ?? (step > 0 ? -1 : count)) + step));
      },
    },
  };
}

function Tip({ x, width, children }: { x: number; width: number; children: ReactNode }) {
  const left = x > width / 2;
  return (
    <div className="pointer-events-none absolute top-0 z-10 min-w-36 rounded-lg bg-[#232833] px-3 py-2 text-[13px] leading-5 whitespace-nowrap" style={left ? { right: width - x + 12 } : { left: x + 12 }}>
      {children}
    </div>
  );
}

const PAD = { top: 12, right: 8, bottom: 26, left: 40 };

export interface Series {
  name: string;
  color: string;
  values: Array<number | null>;
  /** Drawn filled and thicker: the one being read */
  main?: boolean;
}

export function LineChart({ series, labels, tipLabel, height = 240, unit }: { series: Series[]; labels: string[]; tipLabel?: (i: number) => string; height?: number; unit: string }) {
  const [ref, width] = useWidth();
  const calm = useReducedMotion();
  const id = useId();
  const top = max(series.flatMap((s) => s.values), (v) => v ?? 0) || 1;
  const x = useMemo(() => scaleLinear([0, Math.max(1, labels.length - 1)], [PAD.left, Math.max(PAD.left + 1, width - PAD.right)]), [labels.length, width]);
  const y = useMemo(() => scaleLinear([0, top], [height - PAD.bottom, PAD.top]).nice(4), [top, height]);
  const { picked, handlers } = usePick(labels.length, (px) => Math.round(x.invert(px)));
  const every = Math.max(1, Math.ceil(labels.length / Math.max(3, Math.floor(width / 64))));
  const draw = line<number | null>().defined((v) => v !== null).x((_, i) => x(i)).y((v) => y(v!)).curve(curveMonotoneX);
  const fill = area<number | null>().defined((v) => v !== null).x((_, i) => x(i)).y0(y(0)).y1((v) => y(v!)).curve(curveMonotoneX);
  return (
    <div>
      {series.length > 1 && <Legend items={series} />}
      <div ref={ref} className="relative touch-pan-y" style={{ height }} role="group" aria-label={`Biểu đồ: ${series.map((s) => s.name).join(', ')}. Dùng phím mũi tên để đọc từng mốc.`} {...handlers}>
        {width > 0 && (
          <svg width={width} height={height} aria-hidden className="block overflow-visible">
            <defs>
              <clipPath id={id}>
                <motion.rect x={0} y={-10} height={height + 20} initial={calm ? false : { width: 0 }} animate={{ width: width + 20 }} transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }} />
              </clipPath>
            </defs>
            {y.ticks(4).map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="#1d212a" />
                <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="fill-dim text-[11px]">{short(t)}</text>
              </g>
            ))}
            {labels.map((l, i) => (i % every === 0 ? <text key={l + i} x={x(i)} y={height - 6} textAnchor={i === 0 ? 'start' : 'middle'} className="fill-dim text-[11px]">{l}</text> : null))}
            {picked !== null && <line x1={x(picked)} x2={x(picked)} y1={PAD.top} y2={height - PAD.bottom} stroke="#5b6270" />}
            <g clipPath={`url(#${id})`}>
              {series.map((s) => (
                <g key={s.name}>
                  {s.main && <path d={fill(s.values) ?? ''} fill={s.color} opacity={0.12} />}
                  <path d={draw(s.values) ?? ''} fill="none" stroke={s.color} strokeWidth={s.main ? 2.5 : 2} strokeLinecap="round" strokeLinejoin="round" />
                </g>
              ))}
            </g>
            {picked !== null && series.map((s) => s.values[picked] !== null && s.values[picked] !== undefined && <circle key={s.name} cx={x(picked)} cy={y(s.values[picked]!)} r={5} fill={s.color} stroke="#0b0c10" strokeWidth={2} />)}
          </svg>
        )}
        {picked !== null && (
          <Tip x={x(picked)} width={width}>
            <div className="font-semibold">{tipLabel ? tipLabel(picked) : labels[picked]}</div>
            {series.map((s) => (
              <div key={s.name} className="flex items-center justify-between gap-4 text-soft">
                <span className="flex items-center gap-1.5"><i className="size-2 rounded-full" style={{ background: s.color }} />{s.name}</span>
                <b className="text-ink">{s.values[picked] == null ? 'chưa có' : `${num(s.values[picked]!)} ${unit}`}</b>
              </div>
            ))}
          </Tip>
        )}
      </div>
    </div>
  );
}

function Legend({ items }: { items: Array<{ name: string; color: string }> }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-soft">
      {items.map((s) => <li key={s.name} className="flex items-center gap-2"><i className="h-0.5 w-4 rounded-full" style={{ background: s.color }} />{s.name}</li>)}
    </ul>
  );
}

export interface Column {
  label: string;
  tip: string;
  /** null = the day could not be read */
  value: number | null;
  /** Not exact: drawn hollow */
  estimate?: boolean;
  /** A line before this column with these words on it */
  mark?: string;
}
export function ColumnChart({ columns, height = 240, unit, color = 'var(--color-gold)' }: { columns: Column[]; height?: number; unit: string; color?: string }) {
  const [ref, width] = useWidth();
  const calm = useReducedMotion();
  const top = max(columns, (c) => c.value ?? 0) || 1;
  const y = scaleLinear([0, top], [height - PAD.bottom, PAD.top + 14]).nice(4);
  const step = Math.max(0, (width - PAD.left - PAD.right) / Math.max(1, columns.length));
  const bar = Math.max(2, Math.min(44, step - (step > 14 ? 6 : 2)));
  const { picked, handlers } = usePick(columns.length, (px) => Math.floor((px - PAD.left) / Math.max(1, step)));
  const every = Math.max(1, Math.ceil(columns.length / Math.max(3, Math.floor(width / 52))));
  const numbered = step > 44;
  return (
    <div ref={ref} className="relative touch-pan-y" style={{ height }} role="group" aria-label="Biểu đồ cột theo ngày. Dùng phím mũi tên để đọc từng ngày." {...handlers}>
      {width > 0 && (
        <svg width={width} height={height} aria-hidden className="block overflow-visible">
          {y.ticks(4).map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="#1d212a" />
              <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="fill-dim text-[11px]">{short(t)}</text>
            </g>
          ))}
          {columns.map((c, i) => {
            const left = PAD.left + i * step + (step - bar) / 2;
            const h = c.value === null ? 0 : Math.max(2, y(0) - y(c.value));
            return (
              <g key={c.tip} opacity={picked === null || picked === i ? 1 : 0.45} className="transition-opacity duration-100">
                {c.mark && <><line x1={PAD.left + i * step} x2={PAD.left + i * step} y1={PAD.top} y2={y(0)} stroke="#5b6270" strokeDasharray="3 4" /><text x={PAD.left + i * step + 5} y={PAD.top + 4} className="fill-soft text-[11px] font-medium">{c.mark}</text></>}
                {c.value === null ? (
                  <text x={left + bar / 2} y={y(0) - 6} textAnchor="middle" className="fill-dim text-[11px]">?</text>
                ) : (
                  <motion.path d={rounded(left, y(0) - h, bar, h)} fill={color} fillOpacity={c.estimate ? 0.35 : 1} style={{ originY: 1 }} initial={calm ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.45, delay: Math.min(0.3, i * 0.015), ease: [0.2, 0.8, 0.2, 1] }} />
                )}
                {numbered && c.value !== null && <text x={left + bar / 2} y={y(0) - h - 7} textAnchor="middle" className="fill-ink text-[12px] font-semibold">{short(c.value)}</text>}
                {i % every === 0 && <text x={left + bar / 2} y={height - 6} textAnchor="middle" className="fill-dim text-[11px]">{c.label}</text>}
              </g>
            );
          })}
        </svg>
      )}
      {picked !== null && (
        <Tip x={PAD.left + picked * step + step / 2} width={width}>
          <div className="font-semibold">{columns[picked].tip}</div>
          <div className="text-soft">{columns[picked].value === null ? 'Chưa đọc được' : <><b className="text-ink">{columns[picked].estimate ? 'khoảng ' : ''}{num(columns[picked].value!)}</b> {unit}</>}</div>
        </Tip>
      )}
    </div>
  );
}
function rounded(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export function Spark({ values, color = '#848b98', width = 88, height = 26 }: { values: Array<number | null>; color?: string; width?: number; height?: number }) {
  const top = max(values, (v) => v ?? 0) || 1;
  const x = (i: number) => 3 + (i * (width - 6)) / Math.max(1, values.length - 1);
  const y = (v: number) => height - 3 - (v / top) * (height - 6);
  const last = values.reduce<number>((at, v, i) => (v === null ? at : i), -1);
  const d = line<number | null>().defined((v) => v !== null).x((_, i) => x(i)).y((v) => y(v!)).curve(curveMonotoneX)(values);
  return (
    <svg width={width} height={height} aria-hidden className="shrink-0">
      <path d={d ?? ''} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" />
      {last >= 0 && <circle cx={x(last)} cy={y(values[last]!)} r={3} fill={color} />}
    </svg>
  );
}

/** Comps placed by how many open them and how many of those copy: the odd ones out are the reason to look */
export function Field<T>({ points, line: at, lineLabel, xLabel, yLabel, render, tip, height = 380 }: {
  points: Array<{ key: string; x: number; y: number; item: T }>;
  line: number;
  lineLabel: string;
  xLabel: string;
  yLabel: string;
  render: (item: T, on: boolean) => ReactNode;
  tip: (item: T) => ReactNode;
  height?: number;
}) {
  const [ref, width] = useWidth();
  const [on, setOn] = useState<string | null>(null);
  const calm = useReducedMotion();
  const most = max(points, (p) => p.x) ?? 1;
  const least = Math.min(...points.map((p) => p.x));
  const lg = Math.log;
  const x = scaleLinear([lg(least * 0.85), lg(most * 1.12)], [54, Math.max(55, width - 18)]);
  const y = scaleLinear([Math.max(0, Math.min(...points.map((p) => p.y)) - 0.06), Math.min(1, (max(points, (p) => p.y) ?? 1) + 0.06)], [height - 44, 30]);
  const ticks = [10, 20, 30, 50, 100, 200, 300, 500, 1000, 2000].filter((t) => t >= least * 0.85 && t <= most * 1.12);
  const size = width < 560 ? 28 : 36;
  const picked = points.find((p) => p.key === on);
  return (
    <div ref={ref} className="relative" style={{ height }} onPointerLeave={() => setOn(null)}>
      {width > 0 && (
        <>
          <svg width={width} height={height} aria-hidden className="absolute inset-0">
            {y.ticks(5).map((t) => <g key={t}><line x1={54} x2={width - 8} y1={y(t)} y2={y(t)} stroke="#1d212a" /><text x={46} y={y(t) + 4} textAnchor="end" className="fill-dim text-[11px]">{Math.round(t * 100)}%</text></g>)}
            {ticks.map((t) => <text key={t} x={x(lg(t))} y={height - 24} textAnchor="middle" className="fill-dim text-[11px]">{num(t)}</text>)}
            <line x1={54} x2={width - 8} y1={y(at)} y2={y(at)} stroke="#848b98" strokeDasharray="4 5" />
            <text x={width - 8} y={11} textAnchor="end" className="fill-soft text-[12px]">{lineLabel}</text>
            <line x1={width - 34 - lineLabel.length * 6.4} x2={width - 14 - lineLabel.length * 6.4} y1={7} y2={7} stroke="#848b98" strokeDasharray="4 5" />
            <text x={width - 8} y={height - 4} textAnchor="end" className="fill-dim text-[12px]">{xLabel}</text>
            <text x={0} y={11} className="fill-dim text-[12px]">{yLabel}</text>
          </svg>
          {points.map((p, i) => (
            <motion.button key={p.key} type="button" aria-label={p.key} onPointerEnter={() => setOn(p.key)} onFocus={() => setOn(p.key)} onBlur={() => setOn(null)} onClick={() => setOn(p.key)}
              className="absolute" style={{ left: x(lg(p.x)) - size / 2, top: y(p.y) - size / 2, width: size, height: size, zIndex: on === p.key ? 5 : 1 }}
              initial={calm ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: on && on !== p.key ? 0.45 : 1, scale: on === p.key ? 1.25 : 1 }} transition={{ duration: 0.2, delay: on ? 0 : Math.min(0.4, i * 0.012) }}>
              {render(p.item, on === p.key)}
            </motion.button>
          ))}
          {picked && <div className="pointer-events-none absolute z-10" style={{ top: Math.max(0, y(picked.y) - 40), ...(x(lg(picked.x)) > width / 2 ? { right: width - x(lg(picked.x)) + 30 } : { left: x(lg(picked.x)) + 30 }) }}><div className="rounded-lg bg-[#232833] px-3 py-2 text-[13px] leading-5">{tip(picked.item)}</div></div>}
        </>
      )}
    </div>
  );
}
