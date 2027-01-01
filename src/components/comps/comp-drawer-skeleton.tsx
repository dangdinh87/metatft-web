/**
 * Skeleton of a comp's "Quick start" body, shown for the first frames of the full-screen view while the
 * real panel (board, timeline, items) renders (a row in the list builds its body first, then opens: row-drawer.tsx). Laid out like CompQuickStartPanel (two columns from lg,
 * stacked below) and floated over a wrapper that reserves the real body's height, so nothing jumps
 * when the content cross-fades in.
 */
import React from 'react';
import { motion } from 'framer-motion';
import './comp-drawer-skeleton.css';

/** The shortest real Quick start body per layout (10 live comps, 01/01/2027: 623–770px from lg, 1120–1315px at tablet, 1373–1594px on phones). */
export const DRAWER_BODY_MIN_H = 'min-h-[1660px] sm:min-h-[1330px] lg:min-h-[740px]';

const Bone: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`comp-bone rounded-[8px] ${className}`} />
);

const HexRows: React.FC = () => (
  <div className="flex flex-col items-start" aria-hidden="true">
    {[0, 1, 2, 3].map((row) => (
      <div key={row} className={`flex gap-[3px] sm:gap-1 ${row % 2 ? 'ml-[23px] sm:ml-[30px] xl:ml-[37px]' : ''} ${row ? '-mt-[10px] sm:-mt-[13px] xl:-mt-[17px]' : ''}`}>
        {Array.from({ length: 7 }, (_, col) => (
          <Bone key={col} className="comp-bone-hex !rounded-none w-[42px] h-[48px] sm:w-[56px] sm:h-[65px] xl:w-[70px] xl:h-[81px]" />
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
    className="absolute inset-0 z-10 overflow-hidden bg-[#171A20] p-4 flex flex-col gap-y-6 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-x-8 content-start"
  >
    {/* Left: stage tabs, board strip, who holds items, stages. Same order as the panel: on phones the board comes second */}
    <div className="contents lg:block lg:min-w-0 lg:space-y-6">
      <div className="order-1 space-y-3">
        <Bone className="h-[52px]" />
        <Bone className="h-16" />
      </div>
      <div className="order-3 space-y-2.5">
        <Bone className="h-4 w-20" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Bone className="h-9 w-9 shrink-0" />
            <Bone className="h-7 w-[92px] shrink-0" />
            <Bone className="h-7 w-40" />
          </div>
        ))}
      </div>
      <div className="order-4 space-y-2.5">
        <Bone className="h-4 w-40" />
        {[0, 1, 2, 3].map((i) => (
          <Bone key={i} className="h-10" />
        ))}
      </div>
    </div>

    {/* Right: board, leveling path, carousel */}
    <div className="contents lg:block lg:min-w-0 lg:space-y-5">
      <div className="order-2 flex justify-center">
        <HexRows />
      </div>
      <div className="order-5 space-y-2.5">
        <Bone className="h-4 w-28" />
        <div className="grid grid-cols-5 gap-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <Bone key={i} className="h-11" />
          ))}
        </div>
      </div>
      <div className="order-6 space-y-2.5">
        <Bone className="h-4 w-28" />
        <div className="flex gap-2">
          {[0, 1, 2, 3].map((i) => (
            <Bone key={i} className="h-8 w-8 !rounded-[6px]" />
          ))}
        </div>
      </div>
    </div>
  </motion.div>
);
