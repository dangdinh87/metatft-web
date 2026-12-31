/**
 * Before anything is picked: every emblem with the comp it fits best (the finder's first data row, the tier list's
 * first "Đồ đang có" answer), its holder there and the share of that comp's boards carrying it. Emblems with such a
 * comp come first; the rest take one short line each instead of three dashes. A tap picks the emblem.
 */
import React from 'react';
import { champById, itemById } from '../../data/gameData';
import type { EmblemFinderStatus, EmblemOverviewRow } from '../../lib/emblem-lab/types';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { FrameProgressBar } from '../primitives/loading-states';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { TacticalStateView } from '../primitives/TacticalStateView';
import { EmblemHolderName } from './emblem-holder';
import type { AddEmblem } from './emblem-picker';
import { LIST_FRAME } from './emblem-results';

// Phones: emblem and share on the first line, the comp under them, the holder on a line of its own (beside the comp,
// a long holder "Smeech (cuối trận), trước cấp 9: Zeri" took the line and squeezed the comp to nothing). From sm: four
// columns.
const COLUMNS =
  "grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,0.8fr)_64px] sm:[grid-template-areas:'emblem_comp_holder_share'] items-center gap-x-3 gap-y-1";
const ROW_GRID = `${COLUMNS} [grid-template-areas:'emblem_share'_'comp_comp'_'holder_holder']`;
// No holder named (phones leave the dash out): two lines
const ROW_GRID_UNNAMED = `${COLUMNS} [grid-template-areas:'emblem_share'_'comp_comp']`;
// No comp for the emblem: one line, its note where the share would be (phones) or across comp to share
// The name keeps its width there and the note wraps ("Emblema de Rock" was cut to make room for it)
const NOTE_GRID = `${COLUMNS} max-sm:grid-cols-[auto_minmax(0,1fr)] [grid-template-areas:'emblem_share']`;
const ROW_BUTTON = 'min-h-11 w-full px-3 py-2 text-left transition-colors hover:bg-white/[0.03] cursor-pointer outline-none focus-visible:bg-white/[0.05]';

export const EmblemOverview: React.FC<{
  rows: readonly EmblemOverviewRow[];
  status: EmblemFinderStatus;
  reloading: boolean;
  onPick: AddEmblem;
}> = ({ rows, status, reloading, onPick }) => {
  const { locName } = useLanguage();
  const emblemCell = (emblemId: string, name: string) => {
    const icon = itemById.get(emblemId)?.icon;
    return (
      <span className="[grid-area:emblem] flex min-w-0 items-center gap-2">
        {icon && <img src={icon} alt="" width={24} height={24} loading="lazy" className="h-6 w-6 shrink-0 rounded-[4px]" />}
        <span className="line-clamp-2 text-[13px] leading-snug font-medium text-[#F3F4F6]">{name}</span>
      </span>
    );
  };
  const ordered = [...rows.filter((row) => row.top), ...rows.filter((row) => !row.top)];

  return (
    <section className="space-y-2.5">
      <h2 className="text-[15px] font-semibold text-[#E4E7EC]">{tx('Which comp each emblem fits', 'Mỗi ấn hợp đội nào')}</h2>
      <div className={LIST_FRAME}>
        <FrameProgressBar active={reloading} label={tx('Loading comps', 'Đang tải đội hình')} />
        {status === 'no-data-yet' ? (
          <TacticalStateView
            variant="empty-cache"
            title={tx('Emblem numbers are being updated.', 'Số liệu ấn đang cập nhật.')}
            subtitle={tx('Pick an emblem to see which comps suit it.', 'Chọn ấn để xem đội nào hợp.')}
          />
        ) : status === 'empty' ? (
          <TacticalStateView
            variant="empty-search"
            title={tx('No popular comp uses an emblem on this server yet.', 'Chưa có đội phổ biến nào dùng ấn ở máy chủ này.')}
          />
        ) : (
          <>
            <div aria-hidden="true" className={`${ROW_GRID} max-sm:hidden border-b border-white/[0.06] px-3 py-2 text-[11px] text-[#8B919C]`}>
              <span className="[grid-area:emblem]">{tx('Emblem', 'Ấn')}</span>
              <span className="[grid-area:comp]">{tx('Best fit', 'Đội hợp nhất')}</span>
              <span className="[grid-area:holder]">{tx('Holder', 'Người cầm')}</span>
              {/* One line, spilling left over the holder column's free end when a locale's label is wider than the
                  64px track ("% of boards" wrapped to two lines; the track stays fixed so every row's column lines up) */}
              <span className="[grid-area:share] justify-self-end whitespace-nowrap text-right">{tx('% of games', '% trận')}</span>
            </div>
            <ul className="divide-y divide-white/[0.06]">
              {ordered.map(({ emblem, top }) => {
                const name = locName(itemById.get(emblem.id)) || emblem.name;
                const pick = (event: React.MouseEvent) => onPick(emblem.id, event);
                if (!top) {
                  return (
                    <li key={emblem.id}>
                      <button
                        type="button"
                        onClick={pick}
                        aria-label={`${tx('Pick {name}', 'Chọn {name}', { name })}: ${tx('No comp uses it much yet', 'Chưa có đội dùng nhiều')}`}
                        className={`${NOTE_GRID} ${ROW_BUTTON}`}
                      >
                        {emblemCell(emblem.id, name)}
                        <span className="[grid-area:share] text-right text-[12px] leading-snug text-[#848B98] sm:[grid-column:comp-start/share-end] sm:text-left">
                          {tx('No comp uses it much yet', 'Chưa có đội dùng nhiều')}
                        </span>
                      </button>
                    </li>
                  );
                }
                const fit = top.fits[0];
                // No share when the comp's listed build stands in for counted boards
                const pct = fit.share === undefined ? null : Math.round(fit.share * 100);
                // The row's own words: a bare "Chọn Ấn X" hid the comp, the holder and the share from screen readers
                const label = [
                  `${tx('Pick {name}', 'Chọn {name}', { name })}: ${locName(top.comp)}`,
                  tx('tier {tier}', 'bậc {tier}', { tier: top.comp.tier }),
                  ...(fit.holderId ? [tx('{unit} holds the emblem', '{unit} cầm ấn', { unit: locName(champById.get(fit.holderId)) || fit.holderId })] : []),
                  ...(pct !== null ? [tx("in {pct}% of the comp's games", 'có ở {pct}% số trận của đội', { pct })] : []),
                ].join(', ');
                return (
                  <li key={emblem.id}>
                    <button
                      type="button"
                      onClick={pick}
                      aria-label={label}
                      className={`${fit.holderId ? ROW_GRID : ROW_GRID_UNNAMED} ${ROW_BUTTON}`}
                    >
                      {emblemCell(emblem.id, name)}
                      <span className="[grid-area:comp] flex min-w-0 items-center gap-2">
                        <MetallicTierBadge tier={top.comp.tier} size="sm" />
                        <span className="truncate text-[13px] text-[#F5C451]">{locName(top.comp)}</span>
                      </span>
                      {/* The tier list chip's wearer, like the rows: none named, an empty cell (phones leave the line out) */}
                      <span
                        className={`[grid-area:holder] text-[13px] leading-snug text-[#D1D5DB] ${fit.holderId ? '' : 'max-sm:hidden'}`}
                      >
                        {fit.holderId && (
                          <>
                            {/* Phones have no header row: the cell names itself */}
                            <span className="text-[#8B919C] sm:hidden">{tx('Holder', 'Người cầm')}: </span>
                            <EmblemHolderName
                              holderId={fit.holderId}
                              offBoard={fit.offBoard}
                              lateGame={fit.lateGame}
                              earlyHolderId={fit.earlyHolderId}
                            />
                          </>
                        )}
                      </span>
                      {/* Pooled numbers say so on hover, in the rows' own words (no em dash for a missing share: DESIGN.md) */}
                      <span
                        className="[grid-area:share] text-right font-mono-num text-[13px] text-[#E5E7EB]"
                        title={
                          pct !== null && top.globalData
                            ? tx("in {pct}% of the comp's games (all servers)", 'có ở {pct}% số trận của đội (số liệu toàn cầu)', { pct })
                            : undefined
                        }
                      >
                        {pct !== null && (
                          <>
                            <span className="sm:hidden">{tx('{pct}% of games', '{pct}% trận', { pct })}</span>
                            <span className="max-sm:hidden">{pct}%</span>
                          </>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </section>
  );
};
