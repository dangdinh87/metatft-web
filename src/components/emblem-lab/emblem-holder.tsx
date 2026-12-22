/**
 * Who takes an emblem, said the same way in the result rows, the overview table and the comp drawer's "Ấn hay ghép"
 * block: the unit (the tier list chip's wearer), "(không có trong đội hình này)" when the comp's representative
 * board leaves it out, "(cuối trận)" when it only fields on level 9+ boards, and the rules' holder for the boards
 * before that. Inline text, so it wraps like a sentence.
 */
import React from 'react';
import { champById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';

export const EmblemHolderName: React.FC<{
  holderId: string;
  /** Players use this holder, but the representative board shown beside it does not field it */
  offBoard?: boolean;
  lateGame?: boolean;
  earlyHolderId?: string;
  /** Classes of the unit's name; the notes after it keep their own colours */
  nameClassName?: string;
}> = ({ holderId, offBoard, lateGame, earlyHolderId, nameClassName = '' }) => {
  const { locName } = useLanguage();
  const unitName = (id: string) => locName(champById.get(id)) || id;
  return (
    <>
      <span className={nameClassName}>{unitName(holderId)}</span>
      {offBoard && <span className="text-[#9CA3AF]"> ({tx('not in this lineup', 'không có trong đội hình này')})</span>}
      {lateGame && <span className="text-[#F5A623]"> ({tx('late game', 'cuối trận')})</span>}
      {earlyHolderId && (
        <span className="text-[#9CA3AF]">
          {/* Level 9 = the line isLateGameOnly draws in emblem-rules.ts */}
          {', '}
          {tx('before level 9: {unit}', 'trước cấp 9: {unit}', { unit: unitName(earlyHolderId) })}
        </span>
      )}
    </>
  );
};
