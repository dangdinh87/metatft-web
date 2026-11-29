/**
 * Skeleton of a comp row's "Quick start" body, shown for the first frames after a row opens while the
 * real panel (board, timeline, items) renders. Laid out like CompQuickStartPanel (two columns from lg,
 * stacked below) and floated over a wrapper that reserves the real body's height, so nothing jumps
 * when the content cross-fades in.
 */
import React from 'react';
import { motion } from 'framer-motion';
import './comp-drawer-skeleton.css';

/** Height of the real Quick start body per layout (measured: 469px from lg, ~780px at tablet, ~1010px on phones). */
export const DRAWER_BODY_MIN_H = 'min-h-[1000px] sm:min-h-[780px] lg:min-h-[469px]';

const Bone: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`comp-bone rounded-[8px] ${className}`} />
);

const HexRows: React.FC = () => (
  <div className="flex flex-col items-start" aria-hidden="true">
    {[0, 1, 2, 3].map((row) => (
      <div key={row} className={`flex gap-[3px] ${row % 2 ? 'ml-[24px] sm:ml-[28px]' : ''} ${row ? '-mt-[11px] sm:-mt-[14px]' : ''}`}>
        {Array.from({ length: 7 }, (_, col) => (
          <Bone key={col} className="comp-bone-hex !rounded-none w-[42px] h-[48px] sm:w-[52px] sm:h-[58px]" />
        ))}
      </div>
    ))}
  </div>
);

export const CompDrawerSkeleton: React.FC = () => (
  <motion.div
    aria-hidden="true"
    exit={{ opacity: 0 }}
    transition={{ duration: 0.16, ease: 'easeOut' }}
    className="absolute inset-0 z-10 overflow-hidden bg-[#171A20] p-4 grid grid-cols-1 lg:grid-cols-[47fr_53fr] gap-x-6 gap-y-5 content-start"
  >
    {/* Left: variation picker, level pills, board strip, timeline */}
    <div className="space-y-3 min-w-0">
      <Bone className="h-10" />
      <Bone className="h-9" />
      <Bone className="h-[104px]" />
      <div className="pt-3 space-y-2.5">
        <Bone className="h-4 w-28" />
        <div className="grid grid-cols-5 gap-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <Bone key={i} className="h-11" />
          ))}
        </div>
      </div>
    </div>

    {/* Right: board, item priority, core carries */}
    <div className="min-w-0 space-y-5">
      <HexRows />
      <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
        <div className="space-y-2.5">
          <Bone className="h-4 w-28" />
          <div className="flex gap-2">
            {Array.from({ length: 8 }, (_, i) => (
              <Bone key={i} className="h-8 w-8 !rounded-[6px]" />
            ))}
          </div>
        </div>
        <div className="space-y-2.5">
          <Bone className="h-4 w-24" />
          <div className="flex gap-2">
            {[0, 1, 2].map((i) => (
              <Bone key={i} className="h-8 w-8 !rounded-full" />
            ))}
          </div>
        </div>
      </div>
    </div>
  </motion.div>
);
