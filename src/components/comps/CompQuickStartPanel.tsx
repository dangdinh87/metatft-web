import React from 'react';
import { motion } from 'framer-motion';
import { champById } from '../../data/gameData';
import type { Language } from '../../lib/i18n/LanguageContext';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { useIsPhone } from '../../lib/ui/use-is-phone';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { CopyTeamCodeButton } from '../common/copy-team-code-button';
import { HexBoard } from '../common/HexBoard';
import { CompCarouselPriority } from './comp-carousel-priority';
import { CompContestNote, CompUnlockNeeds } from './comp-play-notes';
import type { BoardSpot } from './comp-search-board';
import { CompQuickHolders } from './comp-quick-holders';
import { CompLevelStrip } from './comp-stage-steps';
import { OffbeatOpeningSteps } from './offbeat-opening-steps';
import { StageCaption, StageTabBar } from './stage-tab-bar';
import { useStageBoards } from './use-stage-boards';

/**
 * "Bắt đầu nhanh" body of an open comp, laid out like MetaTFT's quick start (12/12/2026, Định: "metatft.com
 * xem rất dễ hiểu, web mình rối và nhiều chữ, tỉ lệ khó hiểu"):
 *  - Left: ONE row of stage tabs — "Đầu game" (a suggested board per level, like MetaTFT's Early tab, 23/12/2026),
 *    then the level a reroll comp rolls at and every level players really end on, no level in two places (26/12/2026),
 *    each with only the share
 *    of the comp's games that end there ("32% trận"). No avg place on the tabs: players who reach level 10 are the
 *    healthy ones, so "Cấp 10 · TB 1.71" read as "go level 10 to place 1.7". Under the tab, the boards of that
 *    stage: Cấp N = the lineups players end on, without an avg place (15/12/2026: the boards of a level are the players
 *    who went out there; a fast-8 comp's level-8 lineup read "5.58").
 *  - Right: the picked board (small, no cards on hover: owner 01/01/2027 "chỗ này cần nhỏ hơn và ko cho hover tướng") and
 *    the carousel order. The column is as wide as that board.
 *  - Under the boards: who holds which items (comp-quick-holders.tsx).
 *  - Across both columns: the leveling strip with its advice and units (comp-stage-steps.tsx), then the kinds of augment
 *    to take (comp-augment-groups.tsx), how to unlock the locked units and what being contested costs (comp-play-notes.tsx).
 * Everything a player asks for is here (owner 31/12/2026: "cần đầy đủ thông tin cho user"), as pictures and short words,
 * never paragraphs (owner 01/01/2027: "metatft.com làm rất gọn, sao mình làm gớm z ?").
 * Gone from this tab: the Đầu game / Cấp độ / Linh hoạt switch, "Ưu tiên trang bị" (8 components ×5…×1),
 * "Tướng chủ lực" (its stats are in the "Trang bị" tab), "Điều kiện thắng" (S/A/B grades with no data
 * behind them) and the core/flex block (now in the "Tướng" tab).
 */

export interface CompQuickStartPanelProps {
  comp: MetaComp;
  lang: Language;
  /** The board a search drew on the row: the panel opens on it */
  openAt?: BoardSpot;
}

export const CompQuickStartPanel: React.FC<CompQuickStartPanelProps> = ({
  comp,
  lang,
  openAt,
}) => {
  const { t, locName } = useLanguage();
  const isPhone = useIsPhone();
  const stages = useStageBoards(comp, lang, openAt);
  const { rows, active, tab } = stages;

  return (
    // Two columns on a computer, the right one as wide as the board. On a phone the columns dissolve (`contents`) and the
    // blocks follow one order: boards, the picked board right under them (a tap on a level still shows it), items,
    // leveling, then the rest
    <div className="p-4 flex flex-col gap-y-6 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-x-8 lg:gap-y-7">
      {/* LEFT: stage tabs + the boards of that stage, who holds items */}
      <div className="contents lg:block lg:min-w-0 lg:space-y-6">
        <div className="order-1 min-w-0 space-y-3">
          <StageTabBar id={comp.id} stages={stages} />
          <StageCaption stages={stages} />
          <motion.div
            key={tab}
            className="space-y-1"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.12, ease: 'easeOut' }}
          >
            {rows.map((r) => {
              const on = r.key === active?.key;
              return (
                // A div, not a button: it holds its own copy button (no button inside a button)
                <div
                  key={r.key}
                  data-copy-scope
                  role="button"
                  tabIndex={0}
                  aria-pressed={on}
                  onClick={() => stages.setActive(r.key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      stages.setActive(r.key);
                    }
                  }}
                  className={`group relative flex items-center gap-3 rounded-[8px] px-2.5 py-2 cursor-pointer outline-none transition-colors focus-visible:bg-white/[0.06] ${
                    on ? 'bg-white/[0.05]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className={`min-w-0 flex-1 ${r.inline ? 'md:flex md:gap-3' : ''}`}>
                    {r.label && (
                      // As tall as the portraits and under their stars (12px), so the label lines up with the faces
                      <div
                        className={`text-[12px] font-semibold text-[#E5E7EB] max-md:mb-1 ${
                          r.inline ? 'md:mt-3 md:flex md:h-[46px] md:min-w-11 md:shrink-0 md:items-center md:whitespace-nowrap' : 'mb-1'
                        }`}
                      >
                        {r.label}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1 md:gap-y-2">
                      {r.units.map((u, i) => (
                        // Keyed by unit: a unit kept from the previous row stays put, a new one slides in
                        <motion.span
                          key={`${u.champId}-${r.units.slice(0, i).filter((x) => x.champId === u.champId).length}`}
                          className="inline-flex flex-col items-center md:w-[58px]"
                          initial={{ opacity: 0, x: 10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.2, ease: 'easeOut', delay: Math.min(i, 9) * 0.025 }}
                        >
                          <ChampPortrait champId={u.champId} stars={u.stars} size={isPhone ? 'xs' : 'sm8'} link={false} />
                          {/* The board beside shows no cards, so the faces get their names here; seven fit a phone's line without */}
                          <span aria-hidden="true" className="mt-1 w-[62px] text-center text-[12px] leading-[1.15] tracking-[-0.2px] text-[#C9CDD4] max-md:hidden">
                            {locName(champById.get(u.champId))}
                          </span>
                        </motion.span>
                      ))}
                    </div>
                  </div>
                  {/* Phone: the copy button sits on the label line, so 7 units fit on one line under it */}
                  <span
                    className={`shrink-0 inline-flex ${r.label ? 'max-md:absolute max-md:right-2 max-md:top-1' : ''} ${
                      r.inline ? 'md:mt-3 md:h-[46px] md:items-center md:self-start' : ''
                    }`}
                  >
                    <CopyTeamCodeButton
                      variant="icon"
                      units={r.units}
                      place="level_board"
                      compId={comp.id}
                      title={tx('Copy this board as a Team Planner code', 'Chép mã bàn cờ này để dán vào game')}
                      className="touch-hit h-7 w-7 rounded-[6px] text-[#848B98] hover:bg-white/[0.06] hover:text-white"
                    />
                  </span>
                </div>
              );
            })}
          </motion.div>
        </div>
        <CompQuickHolders comp={comp} className="order-3" />
      </div>

      {/* RIGHT: the picked board, the carousel */}
      <div className="contents lg:block lg:min-w-0 lg:space-y-6">
        {/* As wide as the host lets it: HexBoard sizes its hexes from here. The names are a hover away on the row */}
        <div data-tooltip-cards="off" className="order-2 mx-auto flex w-full max-w-[400px] justify-center">
          <HexBoard units={active?.units ?? comp.units} animateUnits />
        </div>
        <CompCarouselPriority comp={comp} title={t('comps.drawer.carousel')} className="order-5" />
      </div>

      <div className="order-4 space-y-5 lg:col-span-2">
        <CompLevelStrip comp={comp} />
        <OffbeatOpeningSteps comp={comp} lang={lang} />
      </div>

      {/* Halves here: an unlock condition then fits on one line */}
      <div className="order-6 grid gap-x-8 gap-y-6 empty:hidden lg:col-span-2 lg:grid-cols-2">
        <CompUnlockNeeds comp={comp} />
        <CompContestNote comp={comp} />
      </div>
    </div>
  );
};

export default CompQuickStartPanel;
