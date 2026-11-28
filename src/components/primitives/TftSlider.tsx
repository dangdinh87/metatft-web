/**
 * TftSlider: replaces every <input type="range">. A hairline track with the chosen part filled,
 * step ticks when there are few steps (levels 1–11), and a small square thumb (DESIGN.md: no glow,
 * 1px borders). Pointer drag (mouse + touch) and the ARIA slider keyboard model: arrows step,
 * PageUp/PageDown jump 10%, Home/End go to the ends.
 */
import { useCallback, useRef, type KeyboardEvent, type PointerEvent } from 'react';

export interface TftSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  /** Spoken value, e.g. "40 vàng" (defaults to the number). */
  valueText?: string;
  /** Show a tick per step when the range has at most this many steps (default 12). */
  maxTicks?: number;
  className?: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function TftSlider({
  value,
  min,
  max,
  step = 1,
  onChange,
  ariaLabel,
  valueText,
  maxTicks = 12,
  className = '',
}: TftSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const span = Math.max(step, max - min);
  const snap = useCallback(
    (raw: number) => clamp(Math.round((raw - min) / step) * step + min, min, max),
    [min, max, step]
  );
  const pct = ((clamp(value, min, max) - min) / span) * 100;
  const steps = Math.round(span / step);
  const showTicks = max > min && steps <= maxTicks;

  const valueAt = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return value;
    return snap(min + ((clientX - rect.left) / rect.width) * span);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (max <= min) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
    const next = valueAt(e.clientX);
    if (next !== value) onChange(next);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const next = valueAt(e.clientX);
    if (next !== value) onChange(next);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const big = Math.max(step, Math.round(span / 10 / step) * step);
    const map: Record<string, number> = {
      ArrowRight: value + step,
      ArrowUp: value + step,
      ArrowLeft: value - step,
      ArrowDown: value - step,
      PageUp: value + big,
      PageDown: value - big,
      Home: min,
      End: max,
    };
    if (!(e.key in map)) return;
    e.preventDefault();
    const next = snap(map[e.key]);
    if (next !== value) onChange(next);
  };

  const disabled = max <= min;

  return (
    <div
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      aria-disabled={disabled || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
      className={`group relative h-7 touch-none select-none outline-none ${disabled ? 'opacity-50' : 'cursor-pointer'} ${className}`}
    >
      <div ref={trackRef} className="absolute inset-x-[7px] top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-white/[0.10]">
        <div className="absolute inset-y-0 left-0 rounded-full bg-[#9CA3AF]" style={{ width: `${pct}%` }} />
        {showTicks &&
          Array.from({ length: steps + 1 }, (_, i) => (
            <span
              key={i}
              aria-hidden="true"
              className={`absolute top-1/2 h-[7px] w-px -translate-x-1/2 -translate-y-1/2 ${
                (i / steps) * 100 <= pct ? 'bg-[#9CA3AF]' : 'bg-white/[0.18]'
              }`}
              style={{ left: `${(i / steps) * 100}%` }}
            />
          ))}
        <span
          aria-hidden="true"
          className="absolute top-1/2 size-[14px] -translate-x-1/2 -translate-y-1/2 rounded-[4px] border border-white/[0.22] bg-[#262A34] transition-colors group-hover:border-white/[0.4] group-focus-visible:border-white/55"
          style={{ left: `${pct}%` }}
        />
      </div>
    </div>
  );
}
