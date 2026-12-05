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
import { ButtonSpinner } from '../primitives/loading-states';
import { DIAMOND_INK, DIAMOND_TIER_BG, DiamondGlyph, TIER_FILL } from '../primitives/MetallicTierBadge';
import { LIST_ROW_ATTR } from '../../lib/ui/list-view-transition';

/** Width of the tier strip; the row header's left padding (pl-11 sm:pl-12) clears it plus 12px. */
const TIER_STRIP_W = 'w-8 sm:w-9';

/** Full-height colour strip on a row's left edge holding the tier letter (S coral, A orange, B yellow, C green, D grey). */
export const TierStrip: React.FC<{ tier: TierRank | string }> = ({ tier }) => {
  const normalized = String(tier || 'B').trim().toUpperCase();
  if (normalized === 'S+') {
    // Owner-picked comp: a diamond strip (faceted ice-blue face, small gem over "S+" in Oswald) and a sheen
    // that sweeps down it once per row hover
    return (
      <span
        title={tx('Tier S+ · MetaTFT pick', 'Bậc S+ · MetaTFT đề xuất')}
        data-tier-sheen=""
        className={`absolute inset-y-0 left-0 ${TIER_STRIP_W} flex flex-col items-center justify-center gap-1 select-none overflow-hidden font-display-num font-bold leading-none`}
        style={{ background: DIAMOND_TIER_BG, color: DIAMOND_INK }}
      >
        <DiamondGlyph className="relative w-4 h-4" />
        <span className="relative text-[17px] sm:text-[19px] tracking-[-0.02em]">S+</span>
      </span>
    );
  }
  const letter = normalized.charAt(0) || 'B';
  return (
    <span
      title={tx('Tier {tier}', 'Bậc {tier}', { tier: letter })}
      className={`absolute inset-y-0 left-0 ${TIER_STRIP_W} flex items-center justify-center select-none text-[18px] sm:text-[20px] font-bold leading-none text-[#15171C]`}
      style={{ backgroundColor: TIER_FILL[letter] ?? TIER_FILL.D }}
    >
      {letter}
    </span>
  );
};

/**
 * Tier moved since yesterday: a plain arrow after the comp name, green up / red down (owner picked this over
 * the game's double chevron, which read as unclear at 12px). Direction only, no "from" tier.
 */
export const TierMoveIcon: React.FC<{ move: 'up' | 'down' }> = ({ move }) => {
  const up = move === 'up';
  const label = up ? tx('Tier up since yesterday', 'Lên bậc so với hôm qua') : tx('Tier down since yesterday', 'Xuống bậc so với hôm qua');
  return (
    <HintTooltip label={label}>
      <span role="img" aria-label={label} className="inline-flex align-[-2px] ml-1">
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-3.5 h-3.5"
          style={{ color: up ? '#4ADE80' : '#F87171' }}
        >
          <path d={up ? 'M12 19V5M5.5 11.5 12 5l6.5 6.5' : 'M12 5v14M5.5 12.5 12 19l6.5-6.5'} />
        </svg>
      </span>
    </HintTooltip>
  );
};

/** Same strip for a "bài dị" row: no tier letter (these comps are never ranked), a violet "DỊ" instead. */
export const OffbeatStrip: React.FC = () => (
  <span
    title={tx('Offbeat comp: not ranked', 'Bài dị: không xếp bậc')}
    className={`absolute inset-y-0 left-0 ${TIER_STRIP_W} flex items-center justify-center select-none text-[13px] sm:text-[14px] font-bold leading-none text-[#15171C]`}
    style={{ backgroundColor: '#A78BFA' }}
  >
    {tx('ODD', 'DỊ')}
  </span>
);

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
export const RevealRow: React.FC<{ index: number; rowId?: string; hidden?: boolean; children: React.ReactNode }> = ({
  index,
  rowId,
  hidden = false,
  children,
}) => (
  <motion.div
    {...(rowId ? { [LIST_ROW_ATTR]: rowId } : {})}
    // Filtered-out rows stay mounted (display: none), so clearing a filter only shows them again
    hidden={hidden}
    initial={index < REVEAL_ROWS ? { opacity: 0, y: 8 } : false}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1], delay: Math.min(index, REVEAL_ROWS) * REVEAL_STAGGER_S }}
  >
    {children}
  </motion.div>
);

/** Reverses the current sort. The arrow shows the numeric direction of the sorted column. */
export const SortDirectionButton: React.FC<{
  /** True when the list shows the best comps first (the default for every sort). */
  bestFirst: boolean;
  /** Current order and the order a click switches to, in the sort's own words ("S → D", "Cao nhất trước"). */
  label: string;
  nextLabel: string;
  busy?: boolean;
  onToggle: () => void;
}> = ({ bestFirst, label, nextLabel, busy = false, onToggle }) => (
  <HintTooltip label={label} description={tx('Click to switch to: {next}', 'Bấm để đổi sang: {next}', { next: nextLabel })}>
    <button
      type="button"
      onClick={onToggle}
      disabled={busy}
      aria-busy={busy}
      aria-label={tx('Order: {now}. Switch to: {next}', 'Thứ tự: {now}. Đổi sang: {next}', { now: label, next: nextLabel })}
      className="touch-hit relative h-8 w-8 shrink-0 rounded-[8px] inline-flex items-center justify-center bg-[#181B22] hover:bg-[#1F222B] text-[#D1D5DB] cursor-pointer disabled:cursor-progress focus-ring-brand"
    >
      {/* While the list re-sorts the arrow gives way to a spinner, then comes back pointing the new way */}
      <AnimatePresence initial={false}>
        {busy ? (
          <motion.span
            key="busy"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.12 }}
            className="absolute inset-0 m-auto w-4 h-4 inline-flex text-[#D4A853]"
          >
            <ButtonSpinner className="w-4 h-4" />
          </motion.span>
        ) : (
          <motion.svg
            key={bestFirst ? 'best' : 'worst'}
            viewBox="0 0 16 16"
            aria-hidden="true"
            className="absolute inset-0 m-auto w-3.5 h-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ opacity: 0, y: bestFirst ? -6 : 6, rotate: bestFirst ? 180 : 0 }}
            animate={{ opacity: 1, y: 0, rotate: bestFirst ? 180 : 0 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ type: 'spring', stiffness: 520, damping: 28 }}
          >
            <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />
          </motion.svg>
        )}
      </AnimatePresence>
    </button>
  </HintTooltip>
);
