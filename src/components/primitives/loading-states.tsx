import React from 'react';
import { useDelayedLoading } from '../../lib/use-delayed-loading';

/**
 * Loading primitives (one shape per case, see DESIGN.md "Loading"):
 * - first load over the network → `Skeleton` blocks shaped like the real rows
 * - reload with data already on screen → keep the data, `FrameProgressBar` on the frame's top edge
 * - a button that starts work → `ButtonSpinner` in place of its label/icon
 */

/** A placeholder block. Light overlay (never darker than the card) with a slow light sweep. */
export const Skeleton: React.FC<{ className?: string; style?: React.CSSProperties }> = ({
  className = '',
  style,
}) => <div aria-hidden="true" style={style} className={`skeleton-block rounded-[4px] ${className}`} />;

/** Text-line placeholder: 12px tall bar; vary widths between rows so it reads as text, not stripes. */
export const SkeletonLine: React.FC<{ className?: string }> = ({ className = 'w-1/2' }) => (
  <Skeleton className={`h-3 rounded-full ${className}`} />
);

/** Screen-reader announcement that goes with a skeleton (skeletons themselves are aria-hidden). */
export const LoadingStatus: React.FC<{ label: string }> = ({ label }) => (
  <span className="sr-only" role="status">
    {label}
  </span>
);

/**
 * Thin bar running along the top edge of the frame that is reloading. Place it as the first child of a
 * `relative` frame. Shows after 300ms and stays at least 500ms, so quick reloads never blink.
 */
export const FrameProgressBar: React.FC<{ active: boolean; label?: string }> = ({ active, label }) => {
  const visible = useDelayedLoading(active);
  if (!visible) return null;
  return (
    <>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden">
        <div className="frame-progress-slide h-full w-1/3 bg-[#D4A853]" />
      </div>
      {label && <LoadingStatus label={label} />}
    </>
  );
};

/** Spinner that takes the place of a button's label or icon while its action runs. */
export const ButtonSpinner: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={`animate-spin motion-reduce:animate-none shrink-0 ${className}`}
  >
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

/**
 * Hides its children for the first 300ms, then fades them in: wrap a skeleton with it so loads that
 * finish fast show nothing (the frame keeps its height) instead of a blink.
 */
export const DelayedReveal: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => <div className={`appear-delayed ${className}`}>{children}</div>;
