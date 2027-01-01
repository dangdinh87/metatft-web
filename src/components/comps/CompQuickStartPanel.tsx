import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { sameCompVariants } from '../../lib/comp-guide-facts';
import { compNamedUnits, placeVariant } from './comp-lineup';
import { champById } from '../../data/gameData';
import type { Language } from '../../lib/i18n/LanguageContext';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { useIsPhone } from '../../lib/ui/use-is-phone';
import { tx } from '../../lib/i18n/tx';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { CopyTeamCodeButton } from '../common/copy-team-code-button';
import { HexBoard } from '../common/HexBoard';
import { CompCarouselPriority } from './comp-carousel-priority';
import { CompContestNote, CompUnlockNeeds } from './comp-play-notes';
import { sameUnits } from '../../lib/clustering/real-board';
import { defaultBoardUnits, defaultLevelOf } from './comp-default-board';
import type { BoardSpot } from './comp-search-board';
import { buildLevelTabs } from './comp-stage-boards';
import { CompQuickHolders } from './comp-quick-holders';
import { CompLevelStrip } from './comp-stage-steps';
import { OffbeatOpeningSteps } from './offbeat-opening-steps';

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

interface BoardRow {
  key: string;
  /** "Cấp 5" on early rows; "+ Ahri" on a level lineup that swaps a unit in */
  label?: string;
  /** A short label ("Cấp 5") stands left of the units from sm up, one line a level (owner 01/01/2027) */
  inline?: boolean;
  units: BoardUnit[];
}
/** Tab value of the early rows (the level tabs are numbers) */
const EARLY_TAB = 'early';

export const CompQuickStartPanel: React.FC<CompQuickStartPanelProps> = ({
  comp,
  lang,
  openAt,
}) => {
  const { t, locName } = useLanguage();
  const isPhone = useIsPhone();
  const en = lang === 'en';
  // "Đầu game" = one row per level below the first level tab, then the reroll level and the levels players end on
  // (comp-stage-boards.ts).
  // No level tabs yet (thin comps, bài dị): one tab with the comp's own board
  const { early, levels } = useMemo(() => buildLevelTabs(comp), [comp]);
  const mainUnits = useMemo(() => defaultBoardUnits(comp), [comp]);
  // Opens on the board of the comp's row: the level most games end on, level 7–8 for a reroll (comp-default-board.ts)
  const [tab, setTab] = useState<string>(() => {
    const asked = openAt?.tab === 'early' ? early.length > 0 && EARLY_TAB : levels.some((l) => l.level === openAt?.tab) && String(openAt?.tab);
    return asked || String(defaultLevelOf(comp) ?? levels[levels.length - 1].level);
  });
  // Until a board is picked: the one the search drew on the row, else the tab's first
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const tabs = useMemo(
    () => [
      ...(early.length > 0
        ? [
            {
              value: EARLY_TAB,
              label: tx('Early', 'Đầu game'),
              sub:
                early.length > 1
                  ? tx('Lv {from}–{to}', 'Cấp {from}–{to}', { from: early[0].level, to: early[early.length - 1].level })
                  : tx('Lv {lv}', 'Cấp {lv}', { lv: early[0].level }),
              share: undefined as number | undefined,
              reroll: false,
            },
          ]
        : []),
      ...levels.map((l) => ({
        value: String(l.level),
        label: tx('Lv {lv}', 'Cấp {lv}', { lv: l.level }),
        sub: l.reroll
          ? 'Reroll'
          : l.suggested
            ? tx('Suggestion', 'Gợi ý')
            : l.share === undefined
              ? ''
              : tx('{pct}% games', '{pct}% trận', { pct: l.share < 1 ? '<1' : Math.round(l.share) }),
        share: l.share,
        reroll: !!l.reroll,
      })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time
    [early, levels, lang]
  );

  const rows = useMemo<BoardRow[]>(() => {
    if (tab === EARLY_TAB) {
      return early.map((b) => ({
        key: `early-${b.level}`,
        label: tx('Lv {lv}', 'Cấp {lv}', { lv: b.level }),
        inline: true,
        units: b.units,
      }));
    }
    const level = Number(tab);
    const suggested = levels.find((l) => l.level === level)?.suggested;
    if (suggested) return [{ key: `lv-${level}`, units: suggested }];
    const observed = comp.levelBoards?.find((l) => l.level === level);
    if (observed && observed.variants.length > 0) {
      // A lineup swapping in 4+ units is another comp that landed in this cluster: not shown as a variant
      const shown = sameCompVariants(observed.variants, compNamedUnits(comp));
      const first = new Set(shown[0]?.units ?? []);
      return shown.map((v, i) => {
        const swapNames = (i > 0 ? v.units.filter((id) => !first.has(id)) : [])
          .map((id) => champById.get(id))
          .map((c) => (c ? (en ? c.nameEn ?? c.name : c.name) : ''))
          .filter(Boolean);
        return {
          key: `lv-${level}-${i}`,
          ...(swapNames.length > 0 ? { label: `+ ${swapNames.join(', ')}` } : {}),
          // No avg place (15/12/2026): a level's boards are the players who went out there, so a fast-8 comp's
          // level-8 lineup read "5.58" next to the comp's 4.12 and looked like a bad board
          units: placeVariant(comp, v),
        };
      });
    }
    // No real boards at this level: the comp's own board, never a guessed one
    return [{ key: `lv-${level}`, units: mainUnits }];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time
  }, [tab, comp, en, lang, early, levels, mainUnits]);

  const openLevel = levels.find((l) => String(l.level) === tab);
  const active =
    rows.find((r) => r.key === selectedKey) ??
    (openAt?.lineup && String(openAt.tab) === tab ? rows.find((r) => sameUnits(r.units, openAt.lineup ?? [])) : undefined) ??
    rows[0];

  return (
    // Two columns on a computer, the right one as wide as the board. On a phone the columns dissolve (`contents`) and the
    // blocks follow one order: boards, the picked board right under them (a tap on a level still shows it), items,
    // leveling, then the rest
    <div className="p-4 flex flex-col gap-y-6 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-x-8 lg:gap-y-7">
      {/* LEFT: stage tabs + the boards of that stage, who holds items */}
      <div className="contents lg:block lg:min-w-0 lg:space-y-6">
        <div className="order-1 min-w-0 space-y-3">
          <div
            role="tablist"
            aria-label={tx('Stage', 'Giai đoạn')}
            className="no-scrollbar grid gap-1 overflow-x-auto rounded-[10px] bg-[#111318] p-1"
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
                  onClick={() => {
                    setTab(tb.value);
                    setSelectedKey(null);
                  }}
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
                      layoutId={`qs-stage-${comp.id}`}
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

          {tab === EARLY_TAB && (
            <p className="text-[12px] leading-snug text-[#8B919C]">
              {tx('Sample openers, for reference.', 'Bàn mẫu để tham khảo.')}
            </p>
          )}
          {openLevel?.reroll && (openLevel.suggested || openLevel.share !== undefined) && (
            <p className="text-[12px] leading-snug text-[#8B919C]">
              {openLevel.suggested
                ? tx('Suggested board while you roll.', 'Bàn gợi ý lúc reroll.')
                : tx('{share}% of games end at level {level}', '{share}% số trận dừng ở cấp {level}', {
                    share: Math.round(openLevel.share ?? 0),
                    level: openLevel.level,
                  })}
            </p>
          )}
          {/* Real boards below 7 on a comp that rolls lower: the players who went out there (owner 15/12/2026) */}
          {openLevel && !openLevel.reroll && openLevel.level <= 6 && openLevel.share !== undefined && (
            <p className="text-[12px] leading-snug text-[#8B919C]">
              {tx(
                'Real boards of games that ended at this level, not a board to aim for.',
                'Bàn cờ thật của các trận dừng ở cấp này, không phải đội hình cần hướng tới.'
              )}
            </p>
          )}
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
                  onClick={() => setSelectedKey(r.key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedKey(r.key);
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
