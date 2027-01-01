/**
 * The boards of a comp on its page: one row of stage tabs, the lineups of that stage, the picked one on the board with
 * its traits and gold. Same tabs and boards as the open row of the tier list (use-stage-boards.ts), bigger: portraits
 * carry their items and names here. It took the place of two switches that said the same thing, "Đầu / Giữa / Cuối game"
 * over the board and "Đội hình theo cấp" under it, where the final lineup showed twice (01/01/2027).
 */
import React from 'react';
import { motion } from 'framer-motion';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { useIsPhone } from '../../lib/ui/use-is-phone';
import type { ActiveTrait, BoardUnit, MetaComp } from '../../types/tft';
import { calculateBoardGoldCost } from '../../utils/tftGold';
import { ChampPortrait } from '../common/ChampPortrait';
import { CopyTeamCodeButton } from '../common/copy-team-code-button';
import { HexBoard } from '../common/HexBoard';
import { TftGoldCoinIcon } from '../common/TftIcons';
import { TraitBadge } from '../common/TraitBadge';
import { sortUnitsCarryFirst } from '../comps/comp-detail-data';
import { CompUnlockNeeds } from '../comps/comp-play-notes';
import { StageCaption, StageTabBar } from '../comps/stage-tab-bar';
import type { StageBoards, StageRow } from '../comps/use-stage-boards';
import type { DetailPageCommonProps } from './detailTypes';

const LineupRow: React.FC<{
  comp: MetaComp;
  row: StageRow;
  carryId?: string;
  on: boolean;
  /** The comp's own board: the one "Chép mã game" copies, so its portraits fly into that button */
  own: boolean;
  /** Small portraits without items: on a phone every lineup but the picked one */
  small: boolean;
  /** The only lineup of its tab: nothing to pick */
  alone: boolean;
  onPick: () => void;
}> = ({ comp, row, carryId, on, own, small, alone, onPick }) => {
  const share =
    row.share === undefined
      ? ''
      : tx('{share}% of games end on this lineup', '{share}% số trận ra đúng đội hình này', { share: row.share < 1 ? '<1' : Math.round(row.share) });
  return (
    // A div, not a button: it holds its own copy button (no button inside a button)
    <div
      data-copy-scope={own ? 'team' : 'row'}
      {...(alone
        ? {}
        : {
            role: 'button',
            tabIndex: 0,
            'aria-pressed': on,
            onClick: onPick,
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              onPick();
            },
          })}
      className={`rounded-[8px] px-2.5 py-2 outline-none transition-colors focus-visible:bg-white/[0.06] ${alone ? '' : 'cursor-pointer'} ${
        on ? 'bg-white/[0.05]' : 'hover:bg-white/[0.03]'
      }`}
    >
      <div className="flex min-h-7 items-center justify-between gap-3">
        <p className="min-w-0 truncate text-[12px] text-[#9CA3AF]">
          {row.label && <span className="font-semibold text-[#E5E7EB]">{row.label}</span>}
          {row.label && share && ' · '}
          {share}
        </p>
        <CopyTeamCodeButton
          variant="icon"
          units={row.units}
          place="comp_page_level"
          compId={comp.id}
          title={tx('Copy this board as a Team Planner code', 'Chép mã bàn cờ này để dán vào game')}
          className="touch-hit h-7 w-7 rounded-[6px] text-[#8B919C] hover:bg-white/[0.06] hover:text-white"
        />
      </div>
      {/* Phones: five fixed columns, so a second line of portraits stands under the first */}
      <div className={`mt-0.5 gap-x-1 gap-y-2 ${small ? 'flex flex-wrap' : 'grid grid-cols-5 justify-items-center sm:flex sm:flex-wrap'}`}>
        {sortUnitsCarryFirst(row.units, carryId).map((u) => (
          <ChampPortrait
            key={`${u.champId}-${u.row}-${u.col}`}
            champId={u.champId}
            stars={u.stars}
            luxElement={u.luxElement}
            {...(small ? { size: 'xs' as const } : { size: 'sm9' as const, items: u.items, showName: true })}
            // The row takes the press: a portrait of a lineup not picked yet must not leave the page
            link={alone || on}
            className="shrink-0"
          />
        ))}
      </div>
    </div>
  );
};

export const CompStageSection: React.FC<{
  comp: MetaComp;
  carryId?: string;
  stages: StageBoards;
  /** The picked lineup as drawn: mirrored or not */
  board: BoardUnit[];
  traits: ActiveTrait[];
  /** The board on screen is the comp's own one */
  ownBoard: (units: readonly BoardUnit[]) => boolean;
  mirrored: boolean;
  onMirror: () => void;
  onNavigateDetail: DetailPageCommonProps['onNavigateDetail'];
}> = ({ comp, carryId, stages, board, traits, ownBoard, mirrored, onMirror, onNavigateDetail }) => {
  const { t } = useLanguage();
  const isPhone = useIsPhone();
  const { rows, active, tab, setActive } = stages;
  return (
    <div className="grid grid-cols-1 gap-x-7 gap-y-5 lg:grid-cols-[minmax(0,1fr)_430px] xl:grid-cols-[minmax(0,1fr)_508px]">
      <div className="min-w-0">
        <StageTabBar id={`page-${comp.id}`} stages={stages} />
        <div className="mt-3 empty:hidden">
          <StageCaption stages={stages} />
        </div>
        <motion.div
          key={tab}
          className="mt-3 space-y-1"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.12, ease: 'easeOut' }}
        >
          {rows.map((row) => (
            <LineupRow
              key={row.key}
              comp={comp}
              row={row}
              carryId={carryId}
              on={row.key === active?.key}
              own={ownBoard(row.units)}
              small={isPhone && row.key !== active?.key}
              alone={rows.length === 1}
              onPick={() => setActive(row.key)}
            />
          ))}
        </motion.div>
        <CompUnlockNeeds comp={comp} className="mt-5 max-lg:hidden" />
      </div>

      <div className="min-w-0 space-y-3">
        <div data-copy-scope={ownBoard(active?.units ?? []) ? 'team' : undefined} className="flex justify-center rounded-[8px] bg-[#111318] p-1.5 sm:p-3">
          <HexBoard
            units={board}
            animateUnits
            onHexClick={(row, col) => {
              const hit = board.find((u) => u.row === row && u.col === col);
              if (hit) onNavigateDetail({ kind: 'unit', id: hit.champId });
            }}
            className="cursor-pointer"
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1 text-[12px] text-[#F5A623]">
            <TftGoldCoinIcon className="h-3 w-3 shrink-0" />
            <span className="font-mono-num">{calculateBoardGoldCost(board)}</span>
            <span>{tx('gold', 'vàng')}</span>
          </span>
          <button
            type="button"
            aria-pressed={mirrored}
            onClick={onMirror}
            className={`inline-flex h-7 shrink-0 cursor-pointer items-center rounded-[8px] px-2.5 text-xs font-semibold ${
              mirrored ? 'bg-[#2B303C] text-[#F3F4F6]' : 'bg-[#1F222B] text-[#E5E7EB] hover:bg-[#262A34]'
            }`}
          >
            {tx('Mirror', 'Đổi góc')}
          </button>
        </div>
        {traits.length > 0 && (
          <div role="group" aria-label={t('builder.synergies')} className="grid grid-cols-2 gap-x-3 gap-y-0.5 sm:grid-cols-3">
            {traits.map((syn) => (
              <TraitBadge
                key={syn.trait.apiName}
                activeTrait={syn}
                plain
                onClick={() => onNavigateDetail({ kind: 'trait', id: syn.trait.apiName })}
              />
            ))}
          </div>
        )}
      </div>

      <CompUnlockNeeds comp={comp} className="lg:hidden" />
    </div>
  );
};
