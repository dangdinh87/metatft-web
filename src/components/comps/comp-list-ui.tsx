/**
 * Small presentational pieces of the tier list (Blitz-style rows): the tier strip on a row's left
 * edge, the staggered entrance wrapper and the sort-direction toggle.
 */
import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { tx } from '../../lib/i18n/tx';
import type { TierRank } from '../../types/tft';
import { ChevronIcon } from '../common/ui-icons';
import { HintTooltip } from '../primitives/HintTooltip';
import { TIER_FILL } from '../primitives/MetallicTierBadge';

/** Width of the tier strip; the row header's left padding (pl-11 sm:pl-12) clears it plus 12px. */
const TIER_STRIP_W = 'w-8 sm:w-9';

/** Full-height colour strip on a row's left edge holding the tier letter (S coral, A orange, B yellow, C green, D grey). */
export const TierStrip: React.FC<{ tier: TierRank | string }> = ({ tier }) => {
  const letter = String(tier || 'B').trim().toUpperCase().charAt(0) || 'B';
  return (
    <span
      title={`Tier ${letter}`}
      className={`absolute inset-y-0 left-0 ${TIER_STRIP_W} flex items-center justify-center select-none text-[18px] sm:text-[20px] font-bold leading-none text-[#15171C]`}
      style={{ backgroundColor: TIER_FILL[letter] ?? TIER_FILL.D }}
    >
      {letter}
    </span>
  );
};

/** Title of a section inside an open comp's drawer: one neutral style for every tab (13px semibold). */
export const DrawerSectionTitle: React.FC<{ children: React.ReactNode; note?: React.ReactNode }> = ({ children, note }) => (
  <h3 className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-[13px] font-semibold leading-tight text-[#E5E7EB]">
    <span>{children}</span>
    {note && <span className="text-[11px] font-normal text-[#8B919C]">{note}</span>}
  </h3>
);

/**
 * One quiet line under the board ("Lưu ý xếp vị trí · Tầm 4 ô · rìa cánh hàng 1–2"); the longer advice opens
 * on click (works on touch too, unlike a hover tooltip). No card, no accent.
 */
export const PositioningNote: React.FC<{ title: string; summary: string; text: string }> = ({ title, summary, text }) => {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex max-w-full items-center gap-1.5 rounded-[6px] py-1 text-left text-[12px] text-[#9CA3AF] cursor-pointer"
      >
        <span className="font-semibold text-[#E5E7EB] shrink-0">{title}</span>
        <span className="truncate">{summary}</span>
        <ChevronIcon
          direction="down"
          className={`w-3 h-3 shrink-0 text-[#8B919C] transition-transform duration-200 ease-out ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.p
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden text-[12px] leading-relaxed text-[#9CA3AF]"
          >
            <span className="block pt-1 pb-0.5">{text}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
};

/** Rows that fit in a viewport animate in; the rest just appear (a long list never finishes late). */
const REVEAL_ROWS = 12;
const REVEAL_STAGGER_S = 0.02;

/** One list row: a short fade + slide-up, 20ms apart. Transform and opacity only. */
export const RevealRow: React.FC<{ index: number; children: React.ReactNode }> = ({ index, children }) => (
  <motion.div
    initial={index < REVEAL_ROWS ? { opacity: 0, y: 8 } : false}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1], delay: Math.min(index, REVEAL_ROWS) * REVEAL_STAGGER_S }}
  >
    {children}
  </motion.div>
);

/** Reverses the current sort. The arrow shows the numeric direction of the sorted column. */
export const SortDirectionButton: React.FC<{ ascending: boolean; onToggle: () => void }> = ({ ascending, onToggle }) => (
  <HintTooltip
    label={ascending ? tx('Ascending', 'Tăng dần') : tx('Descending', 'Giảm dần')}
    description={tx('Click to reverse the order.', 'Bấm để đảo chiều sắp xếp.')}
  >
    <button
      type="button"
      onClick={onToggle}
      aria-label={tx('Reverse sort order (now {dir})', 'Đảo chiều sắp xếp (đang {dir})', {
        dir: ascending ? tx('ascending', 'tăng dần') : tx('descending', 'giảm dần'),
      })}
      className="touch-hit h-8 w-8 shrink-0 rounded-[8px] inline-flex items-center justify-center bg-[#181B22] hover:bg-[#1F222B] text-[#D1D5DB] cursor-pointer focus-ring-brand"
    >
      <svg
        viewBox="0 0 16 16"
        aria-hidden="true"
        className={`w-3.5 h-3.5 transition-transform duration-200 ease-out ${ascending ? '' : 'rotate-180'}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />
      </svg>
    </button>
  </HintTooltip>
);
