import React, { useId } from 'react';
import { motion } from 'framer-motion';

/**
 * Blitz-style segmented pill track.
 * Track #13151B w/ 3px padding; the active pill (#2B303C) slides between segments
 * via a Framer Motion shared `layoutId` scoped per instance.
 */
export interface TftSegmentedOption<T extends string = string> {
  value: T;
  label: React.ReactNode;
  disabled?: boolean;
}

export interface TftSegmentedProps<T extends string = string> {
  value: T;
  options: ReadonlyArray<TftSegmentedOption<T>>;
  onChange: (value: T) => void;
  size?: 'xs' | 'sm' | 'md';
  /** Stretch segments to fill the track width (Blitz "Đầu Game | Cấp Độ | Linh Hoạt"). */
  fullWidth?: boolean;
  className?: string;
  ariaLabel?: string;
}

const SIZE_CLASS: Record<NonNullable<TftSegmentedProps['size']>, string> = {
  xs: 'h-6 px-2 text-[11px]',
  sm: 'h-7 px-2.5 text-[12px]',
  md: 'h-8 px-3 text-[13px]',
};

export function TftSegmented<T extends string = string>({
  value,
  options,
  onChange,
  size = 'sm',
  fullWidth = false,
  className = '',
  ariaLabel,
}: TftSegmentedProps<T>) {
  const layoutId = useId();

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      // fullWidth: equal tabs across the row, but never narrower than their label — with more labels than the row holds
      // it scrolls (the comp page's 'Cấp 10 · 11%' tab stuck 3px out of a 390px screen, 21/12/2026)
      className={`${fullWidth ? 'flex w-full scroll-row' : 'inline-flex max-w-full scroll-row'} items-center gap-0.5 p-[3px] rounded-[8px] bg-[#13151B] ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={opt.disabled}
            onClick={() => onChange(opt.value)}
            className={`relative ${fullWidth ? 'flex-1 min-w-fit max-sm:px-1.5' : 'shrink-0'} ${SIZE_CLASS[size]} inline-flex items-center justify-center rounded-[6px] whitespace-nowrap font-semibold cursor-pointer outline-none transition-colors duration-150 focus-visible:ring-1 focus-visible:ring-white/50 disabled:opacity-40 disabled:cursor-not-allowed ${
              active ? 'text-[#F9FAFB]' : 'text-[#C3C8D0] hover:text-white'
            }`}
          >
            {active && (
              <motion.span
                layoutId={`seg-${layoutId}`}
                className="absolute inset-0 rounded-[6px] bg-[#2B303C]"
                transition={{ type: 'spring', stiffness: 520, damping: 40, mass: 0.6 }}
              />
            )}
            <span className="relative z-[1] inline-flex items-center gap-1.5">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export default TftSegmented;
