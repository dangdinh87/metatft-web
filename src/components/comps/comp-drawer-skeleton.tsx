/**
 * Skeleton of a comp's "Quick start" body, shown for the first frames of the full-screen view while the
 * real panel (board, timeline, items) renders (a row in the list builds its body first, then opens: row-drawer.tsx). Laid out like CompQuickStartPanel (two columns from lg,
 * stacked below) and floated over a wrapper that reserves the real body's height, so nothing jumps
 * when the content cross-fades in.
 */
import React from 'react';
import { motion } from 'framer-motion';
import './comp-drawer-skeleton.css';

/** The shortest real Quick start body per layout (34 live comps, 01/01/2027: 697–893px from lg, 1186–1509px at tablet, 1226–1656px on phones). */
export const DRAWER_BODY_MIN_H = 'min-h-[1220px] sm:min-h-[1180px] lg:min-h-[690px]';

const Bone: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`comp-bone rounded-[8px] ${className}`} />
);

/** Hexes as wide as HexBoard draws them in a 400px column (about 45px) */
const HexRows: React.FC = () => (
  <div className="flex flex-col items-start" aria-hidden="true">
    {[0, 1, 2, 3].map((row) => (
      <div key={row} className={`flex gap-[3px] sm:gap-1 ${row % 2 ? 'ml-[23px] sm:ml-[25px]' : ''} ${row ? '-mt-[10px]' : ''}`}>
        {Array.from({ length: 7 }, (_, col) => (
          <Bone key={col} className="comp-bone-hex !rounded-none h-[48px] w-[42px] sm:h-[52px] sm:w-[45px]" />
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
    className="absolute inset-0 z-10 overflow-hidden bg-[#171A20] p-4 flex flex-col gap-y-6 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-x-8 lg:gap-y-7 content-start"
  >
    {/* Left: stage tabs, board strip, who holds items. Same order as the panel: on phones the board comes second */}
    <div className="contents lg:block lg:min-w-0 lg:space-y-6">
      <div className="order-1 space-y-3">
        <Bone className="h-[52px]" />
        <Bone className="h-16 md:h-[92px]" />
      </div>
      <div className="order-3 space-y-2.5">
        <Bone className="h-4 w-20" />
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-2.5">
              <Bone className="h-9 w-9 shrink-0" />
              <Bone className="h-7 w-[92px] shrink-0" />
              <Bone className="h-7 w-20" />
            </div>
          ))}
        </div>
      </div>
    </div>

    {/* Right: the picked board, the carousel */}
    <div className="contents lg:block lg:min-w-0 lg:space-y-6">
      <div className="order-2 flex justify-center px-3.5 pb-4 pt-5">
        <HexRows />
      </div>
      <div className="order-5 space-y-2.5">
        <Bone className="h-4 w-28" />
        <div className="flex gap-5">
          {[0, 1, 2, 3].map((i) => (
            <Bone key={i} className="h-8 w-8 !rounded-[6px]" />
          ))}
        </div>
      </div>
    </div>

    {/* Across: the leveling strip, then the units to unlock beside the contest note */}
    <div className="order-4 space-y-2.5 lg:col-span-2">
      <Bone className="h-4 w-28" />
      <Bone className="h-[480px] lg:h-[188px]" />
    </div>
    <div className="order-6 grid gap-x-8 gap-y-6 lg:col-span-2 lg:grid-cols-2">
      {[0, 1].map((col) => (
        <div key={col} className="space-y-2.5">
          <Bone className="h-4 w-28" />
          <Bone className="h-9" />
        </div>
      ))}
    </div>
  </motion.div>
);
