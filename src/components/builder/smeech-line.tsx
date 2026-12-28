/**
 * Team builder, Set 19: how far the board is from opening Smeech, and the cheapest units that finish it. Shown from
 * five units on, gone once he is placed. Reads the board only, like the panel of closest comps.
 */
import React, { useDeferredValue, useMemo } from 'react';
import { champById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { SMEECH_ID, smeechOpener, smeechRule, smeechTraits } from '../../lib/smeech/smeech-unlock';
import type { BoardUnit } from '../../types/tft';
import { EntityLink } from '../common/EntityLink';

const MIN_UNITS = 5;

export const SmeechLine: React.FC<{ units: BoardUnit[]; titleClass: string }> = ({ units, titleClass }) => {
  const { locName } = useLanguage();
  const board = useDeferredValue(units);
  const rule = smeechRule();
  const relevant = Boolean(rule) && board.length >= MIN_UNITS && !board.some((u) => u.champId === SMEECH_ID);
  const state = useMemo(
    () => (relevant ? { have: smeechTraits(board).length, opener: smeechOpener(board, { maxSwaps: 0, keepEmblems: true }) } : null),
    [relevant, board]
  );
  if (!rule || !state) return null;
  const add = (state.opener?.added ?? []).map((id) => champById.get(id)).filter((c) => c !== undefined);
  return (
    <div className="p-3">
      <div className="flex items-baseline justify-between gap-x-2">
        <h3 className={titleClass}>
          <EntityLink kind="unit" id={SMEECH_ID} className="hover:underline focus-ring-brand">
            {tx('Unlock Smeech', 'Mở khóa Smeech')}
          </EntityLink>
        </h3>
        <span className="font-mono-num text-[12px] text-[#E5E7EB]">
          {state.have}/{rule.traits}
        </span>
      </div>
      <p className="mt-1 text-[12px] leading-snug text-[#9CA3AF]" aria-live="polite">
        {!state.opener
          ? tx('Not within reach of level {lv} without selling units.', 'Phải bán bớt tướng mới đủ tộc/hệ ở cấp {lv}.', { lv: rule.level })
          : add.length === 0
            ? tx('Enough traits: he opens at level {lv}.', 'Đủ tộc/hệ, lên cấp {lv} là mở được.', { lv: rule.level })
            : tx('Add {names} at level {lv}.', 'Lên cấp {lv}, thêm {names} là đủ.', { lv: rule.level, names: add.map((c) => locName(c)).join(', ') })}
      </p>
    </div>
  );
};
