/**
 * The three numbers a player reads off the board, right above it as in game: level (a hex badge, one tap to change),
 * units on the board against that level, and what the board costs. They used to sit in the toolbar as one line of
 * same-size text (owner 29/12/2026: "tệ").
 */
import React from 'react';
import { motion } from 'framer-motion';
import { tx } from '../../lib/i18n/tx';
import { TftGoldCoinIcon } from '../common/TftIcons';
import { SPRING, Tick } from './builder-motion';

export const BoardHud: React.FC<{
  level: number;
  levels: readonly number[];
  onLevel: (level: number) => void;
  slots: number;
  gold: number;
}> = ({ level, levels, onLevel, slots, gold }) => {
  const over = slots - level;
  const goldHint = tx(
    'Board value: {totalGoldCost} gold (1★ = 1×, 2★ = 3×, 3★ = 9×)',
    'Tổng giá trị bàn cờ: {totalGoldCost} vàng (1★ = 1×, 2★ = 3×, 3★ = 9×)',
    { totalGoldCost: gold }
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
      <div className="flex items-center gap-1.5 sm:gap-2.5">
        <span className="text-[12px] font-semibold text-[#F3F4F6]">{tx('Level', 'Cấp')}</span>
        <div role="radiogroup" aria-label={tx('Target level', 'Cấp độ mục tiêu')} className="flex items-center sm:gap-0.5">
          {levels.map((lv) => {
            const on = lv === level;
            return (
              <button
                key={lv}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={tx('Level {n}', 'Cấp {n}', { n: lv })}
                tabIndex={on ? 0 : -1}
                onClick={() => onLevel(lv)}
                onKeyDown={(e) => {
                  const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
                  const next = levels[levels.indexOf(lv) + step];
                  if (!step || next === undefined) return;
                  e.preventDefault();
                  onLevel(next);
                  (e.currentTarget.parentElement?.children[levels.indexOf(next)] as HTMLElement | undefined)?.focus();
                }}
                className={`relative flex h-9 w-[27px] max-[359px]:w-[21px] cursor-pointer items-center justify-center font-display-num leading-none outline-none transition-colors focus-visible:text-white focus-visible:underline sm:w-8 ${
                  on ? 'text-[17px] text-[#15181F]' : 'text-[15px] text-[#848B98] hover:text-[#F3F4F6]'
                }`}
              >
                {on && (
                  <motion.span
                    layoutId="builder-level"
                    transition={SPRING}
                    aria-hidden="true"
                    className="hex-clip absolute left-1/2 top-1/2 -ml-[15px] -mt-[17.3px] h-[34.6px] w-[30px] max-[359px]:-ml-[12px] max-[359px]:-mt-[13.9px] max-[359px]:h-[27.7px] max-[359px]:w-[24px] bg-[#F5A623]"
                  />
                )}
                <span className="relative">{lv}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="ml-auto flex items-center gap-3 max-[359px]:gap-2 whitespace-nowrap font-display-num leading-none sm:gap-5">
        <span
          title={over > 0 ? tx('{n} over the level cap', 'Thừa {n} ô so với cấp', { n: over }) : tx('Slots used / level', 'Số ô đã dùng / cấp')}
          className="inline-flex items-baseline"
        >
          <span className={`text-[22px] ${over > 0 ? 'text-[#FB7185]' : 'text-[#F3F4F6]'}`}>
            <Tick value={slots} />
          </span>
          <span className="text-[15px] text-[#848B98]">/{level}</span>
        </span>
        <span title={goldHint} className="inline-flex items-center gap-1 text-[22px] text-[#F5C451]">
          <TftGoldCoinIcon className="h-[18px] w-[18px] shrink-0" />
          <Tick value={gold} />
        </span>
      </div>
    </div>
  );
};
