import React from 'react';
import { Skeleton, SkeletonLine } from '../primitives/loading-states';

/**
 * Skeletons shaped like the real screens (same paddings, row heights and hairlines), so nothing
 * jumps when data arrives. All blocks are aria-hidden: pair each with a `LoadingStatus` line.
 */

// Varied widths so placeholder text reads as text, not as stripes
const NAME_WIDTHS = ['w-40', 'w-32', 'w-44', 'w-28', 'w-36', 'w-24', 'w-40', 'w-32', 'w-36', 'w-28', 'w-44', 'w-32'];

/**
 * Generic tab skeleton (lazy route fallback): page heading, toolbar, then a list frame. At least one screen tall:
 * a shorter one showed the footer, which then jumped away when the page arrived (CLS 0.64 on articles, 28/12/2026).
 */
export const PageSkeleton: React.FC = () => (
  <div aria-hidden="true" className="min-h-svh space-y-3">
    <div className="space-y-2 pt-1">
      <Skeleton className="h-6 w-64 rounded-[6px]" />
      <SkeletonLine className="w-80 max-w-full" />
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Skeleton className="h-9 w-64 max-w-full rounded-[8px]" />
      <Skeleton className="h-9 w-32 rounded-[8px]" />
      <Skeleton className="h-9 w-28 rounded-[8px]" />
      <Skeleton className="h-9 w-44 rounded-[8px]" />
    </div>
    <div className="bg-[#181B22] rounded-[10px] overflow-hidden">
      <div className="h-9 bg-[#14161C]" />
      <div className="">
        {NAME_WIDTHS.slice(0, 8).map((w, i) => (
          <div key={i} className="flex items-center gap-3 px-4 h-[72px]">
            <Skeleton className="w-10 h-10 rounded-[8px] shrink-0" />
            <div className="min-w-0 flex-1 space-y-2">
              <SkeletonLine className={w} />
              <SkeletonLine className="w-20" />
            </div>
            <div className="hidden md:flex gap-1.5">
              {Array.from({ length: 6 }, (_, j) => (
                <Skeleton key={j} className="w-10 h-10 rounded-[6px]" />
              ))}
            </div>
            <div className="hidden sm:flex gap-6 pl-4">
              <SkeletonLine className="w-9" />
              <SkeletonLine className="w-9" />
              <SkeletonLine className="w-9" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

/** One game of the match list: place, comp name over the unit strip, board value. */
const MatchRowSkeleton: React.FC<{ nameWidth: string }> = ({ nameWidth }) => (
  <div className="flex items-start gap-3 rounded-[10px] bg-[#181B22] px-4 py-3">
    <Skeleton className="h-9 w-8 shrink-0 rounded-[6px]" />
    <div className="min-w-0 flex-1 space-y-2.5">
      <SkeletonLine className={nameWidth} />
      <div className="flex gap-1.5 overflow-hidden">
        {Array.from({ length: 8 }, (_, j) => (
          <Skeleton key={j} className="h-9 w-9 shrink-0 rounded-[6px]" />
        ))}
      </div>
    </div>
  </div>
);

/** Player profile: the head with its numbers, then the rail beside the games (`ProfileView`). */
export const PlayerProfileSkeleton: React.FC = () => (
  <div aria-hidden="true" className="space-y-4">
    <section className="flex flex-wrap items-center gap-4 rounded-[12px] bg-[#181B22] p-4 lg:flex-nowrap lg:gap-x-8">
      <div className="flex min-w-0 flex-1 items-center gap-3.5 md:gap-4">
        <Skeleton className="h-16 w-16 shrink-0 rounded-[12px] md:h-20 md:w-20" />
        <div className="flex flex-col gap-3">
          <Skeleton className="h-6 w-36 rounded-full md:w-48" />
          <Skeleton className="h-4 w-32 rounded-full" />
          <SkeletonLine className="w-28" />
        </div>
      </div>
      <div className="flex h-[74px] shrink-0 items-end gap-5 max-lg:order-3 max-lg:basis-full md:h-[78px] md:gap-9 lg:gap-6 xl:gap-9">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex flex-col gap-2 pb-0.5">
            <Skeleton className="h-6 w-11 rounded-full" />
            <SkeletonLine className="w-10" />
          </div>
        ))}
      </div>
      <div className="flex shrink-0 gap-1.5 max-md:self-start">
        <Skeleton className="h-8 w-8 rounded-[8px]" />
        <Skeleton className="h-8 w-8 rounded-[8px] md:w-20" />
      </div>
    </section>

    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[330px_minmax(0,1fr)]">
      <div className="space-y-3 rounded-[12px] bg-[#181B22] p-4 max-lg:order-2">
        <Skeleton className="h-4 w-32 rounded-full" />
        <div className="flex flex-wrap gap-1">
          {Array.from({ length: 16 }, (_, i) => (
            <Skeleton key={i} className="h-7 w-7 rounded-[6px]" />
          ))}
        </div>
      </div>
      <div className="min-w-0 space-y-2">
        <Skeleton className="mb-3 h-5 w-32 rounded-full" />
        {['w-40', 'w-32', 'w-44', 'w-36', 'w-28'].map((w, i) => (
          <MatchRowSkeleton key={i} nameWidth={w} />
        ))}
      </div>
    </div>
  </div>
);
