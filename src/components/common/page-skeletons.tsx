import React from 'react';
import { Skeleton, SkeletonLine } from '../primitives/loading-states';

/**
 * Skeletons shaped like the real screens (same paddings, row heights and hairlines), so nothing
 * jumps when data arrives. All blocks are aria-hidden: pair each with a `LoadingStatus` line.
 */

// Varied widths so placeholder text reads as text, not as stripes
const NAME_WIDTHS = ['w-40', 'w-32', 'w-44', 'w-28', 'w-36', 'w-24', 'w-40', 'w-32', 'w-36', 'w-28', 'w-44', 'w-32'];

/** Generic tab skeleton (lazy route fallback): page heading, toolbar, then a list frame. */
export const PageSkeleton: React.FC = () => (
  <div aria-hidden="true" className="space-y-3">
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
    <div className="bg-[#181B22] border border-white/[0.08] rounded-[10px] overflow-hidden">
      <div className="h-9 border-b border-white/[0.06] bg-[#14161C]" />
      <div className="divide-y divide-white/[0.05]">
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

/** Ladder rows: same h-10 rows and column paddings as the real table body. */
export const LeaderboardSkeletonRows: React.FC<{ rows?: number; mixedTiers?: boolean }> = ({
  rows = 12,
  mixedTiers = false,
}) => (
  <>
    {Array.from({ length: rows }, (_, i) => (
      <tr key={i} aria-hidden="true" className="h-10">
        <td className="pl-2 pr-2">
          <SkeletonLine className="w-5" />
        </td>
        <td className="px-2">
          <SkeletonLine className={NAME_WIDTHS[i % NAME_WIDTHS.length]} />
        </td>
        {mixedTiers && (
          <td className="px-2">
            <SkeletonLine className="w-24" />
          </td>
        )}
        <td className="px-2">
          <SkeletonLine className="w-10 ml-auto" />
        </td>
        <td className="px-2">
          <SkeletonLine className="w-14 ml-auto" />
        </td>
        <td className="pl-2 pr-2">
          <SkeletonLine className="w-9 ml-auto" />
        </td>
      </tr>
    ))}
  </>
);

/** "Areas to improve" body: headline, then three leak columns. */
export const LeakSkeleton: React.FC = () => (
  <div aria-hidden="true">
    <div className="px-4 pt-3 pb-3">
      <SkeletonLine className="w-3/5" />
    </div>
    <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.06] border-t border-white/[0.06]">
      {['w-3/5', 'w-1/2', 'w-2/3'].map((w, i) => (
        <div key={i} className="p-4 space-y-2.5">
          <SkeletonLine className={w} />
          <SkeletonLine className="w-full" />
          <SkeletonLine className="w-4/5" />
        </div>
      ))}
    </div>
  </div>
);

/** Match history rows: placement + LP column, comp name, then the unit strip. */
const MatchRowSkeleton: React.FC<{ nameWidth: string }> = ({ nameWidth }) => (
  <div className="px-4 py-3 flex flex-col md:flex-row md:items-center gap-3">
    <div className="flex md:flex-col gap-2 md:w-24 shrink-0">
      <Skeleton className="h-[18px] w-5 rounded-[4px]" />
      <SkeletonLine className="w-12" />
    </div>
    <div className="min-w-0 flex-1 space-y-2">
      <SkeletonLine className={nameWidth} />
      <div className="flex gap-1.5">
        {Array.from({ length: 8 }, (_, j) => (
          <Skeleton key={j} className="w-9 h-9 rounded-[6px]" />
        ))}
      </div>
    </div>
  </div>
);

/** Full player profile: summary rail on the left, analysis + match history on the right. */
export const PlayerProfileSkeleton: React.FC = () => (
  <div aria-hidden="true" className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-3 items-start">
    <aside className="bg-[#181B22] border border-white/[0.08] rounded-[10px] divide-y divide-white/[0.06] [&>*]:p-4">
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Skeleton className="w-12 h-12 rounded-[8px] shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-36 rounded-full" />
            <SkeletonLine className="w-28" />
            <SkeletonLine className="w-40" />
          </div>
        </div>
        <div className="flex gap-7">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-1.5">
              <SkeletonLine className="w-12" />
              <Skeleton className="h-4 w-10 rounded-full" />
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <SkeletonLine className="w-24" />
        <Skeleton className="h-11 w-full rounded-[6px]" />
      </div>
      <div className="space-y-2">
        <SkeletonLine className="w-32" />
        <div className="flex gap-1">
          {Array.from({ length: 10 }, (_, i) => (
            <Skeleton key={i} className="h-6 flex-1 rounded-[3px]" />
          ))}
        </div>
      </div>
    </aside>

    <div className="space-y-3 min-w-0">
      <section className="bg-[#181B22] border border-white/[0.08] rounded-[10px]">
        <div className="px-4 pt-3">
          <Skeleton className="h-3.5 w-36 rounded-full" />
        </div>
        <LeakSkeleton />
      </section>
      <section className="bg-[#181B22] border border-white/[0.08] rounded-[10px] overflow-hidden">
        <div className="px-4 pt-3 pb-3 space-y-2">
          <Skeleton className="h-3.5 w-32 rounded-full" />
          <SkeletonLine className="w-56" />
        </div>
        <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
          {['w-40', 'w-32', 'w-44', 'w-36', 'w-28'].map((w, i) => (
            <MatchRowSkeleton key={i} nameWidth={w} />
          ))}
        </div>
      </section>
    </div>
  </div>
);
