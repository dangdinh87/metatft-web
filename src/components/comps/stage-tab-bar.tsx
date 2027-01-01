/**
 * The row of stage tabs over a comp's boards and the line that says what those boards are, in the open row and on the
 * comp page (data: use-stage-boards.ts).
 */
import React from 'react';
import { motion } from 'framer-motion';
import { tx } from '../../lib/i18n/tx';
import { EARLY_TAB, type StageBoards } from './use-stage-boards';

/** `id` keeps the sliding pill of two comps on one page apart */
export const StageTabBar: React.FC<{ id: string; stages: StageBoards; className?: string }> = ({ id, stages, className = '' }) => {
  const { tabs, tab, setTab } = stages;
  return (
    <div
      role="tablist"
      aria-label={tx('Stage', 'Giai đoạn')}
      className={`no-scrollbar grid gap-1 overflow-x-auto rounded-[10px] bg-[#111318] p-1 ${className}`}
      // Equal tabs, each at least as wide as its text (six tabs on a phone: "Đầu game" ran into its neighbour)
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(max-content, 1fr))` }}
    >
      {tabs.map((tb) => {
        const on = tb.value === tab;
        return (
          <button
            key={tb.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => setTab(tb.value)}
            title={
              tb.share !== undefined
                ? tx('{pct}% of this comp’s games end at this level', '{pct}% số trận của đội hình kết thúc ở cấp này', {
                    pct: Math.round(tb.share),
                  })
                : undefined
            }
            className={`relative min-w-0 h-11 rounded-[8px] flex flex-col items-center justify-center leading-none cursor-pointer transition-colors ${
              // Brighter idle tabs (owner 17/12/2026: "các menu mờ nhạt qá"); the active one keeps its fill
              on ? 'text-white' : 'text-[#C3C8D0] hover:text-white'
            }`}
          >
            {on && (
              <motion.span
                layoutId={`qs-stage-${id}`}
                transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.8 }}
                className="absolute inset-0 rounded-[8px] bg-[#262A34]"
              />
            )}
            <span className="relative text-[12px] sm:text-[13px] font-semibold whitespace-nowrap">{tb.label}</span>
            {tb.sub && (
              <span
                className={`relative mt-1 font-mono-num text-[11px] whitespace-nowrap ${
                  tb.reroll ? 'text-[#F5C451]' : on ? 'text-[#D1D5DB]' : 'text-[#9CA3AF]'
                }`}
              >
                {/* Six tabs on a phone: "35%" without "trận" */}
                {tb.share !== undefined && !tb.reroll && tabs.length > 5 ? (
                  <>
                    <span className="sm:hidden">{tb.sub.match(/<?\d+%/)?.[0] ?? tb.sub}</span>
                    <span className="max-sm:hidden">{tb.sub}</span>
                  </>
                ) : (
                  tb.sub
                )}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

/** What the boards under the open tab are; nothing when the tab already says it */
export const StageCaption: React.FC<{ stages: StageBoards }> = ({ stages: { tab, level } }) => {
  const text =
    tab === EARLY_TAB
      ? tx('Sample openers, for reference.', 'Bàn mẫu để tham khảo.')
      : level?.reroll && level.suggested
        ? tx('Suggested board while you roll.', 'Bàn gợi ý lúc reroll.')
        : level?.reroll && level.share !== undefined
          ? tx('{share}% of games end at level {level}', '{share}% số trận dừng ở cấp {level}', {
              share: Math.round(level.share),
              level: level.level,
            })
          : // Real boards below 7 on a comp that rolls lower: the players who went out there (owner 15/12/2026)
            level && level.level <= 6 && level.share !== undefined
            ? tx(
                'Real boards of games that ended at this level, not a board to aim for.',
                'Bàn cờ thật của các trận dừng ở cấp này, không phải đội hình cần hướng tới.'
              )
            : null;
  return text && <p className="text-[12px] leading-snug text-[#8B919C]">{text}</p>;
};
