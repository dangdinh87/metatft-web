import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { sameCompVariants } from '../../lib/comp-guide-facts';
import { compNamedUnits, placeVariant } from './comp-detail-data';
import { champById } from '../../data/gameData';
import type { Language } from '../../lib/i18n/LanguageContext';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { BoardUnit, MetaComp, PlaystyleTag } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { HexBoard } from '../common/HexBoard';
import { CheckIcon, CopyIcon } from '../common/ui-icons';
import { encodeRiotTeamCode } from '../../utils/boardCodec';
import { copyText } from '../../lib/ui/copy-text';
import { observedLevels } from './level-tab-stats';
import { CompCarouselPriority } from './comp-carousel-priority';
import { DrawerSectionTitle } from './comp-list-ui';
import { CompContestNote, CompUnlockNeeds } from './comp-play-notes';
import { defaultBoardUnits, defaultLevelOf } from './comp-default-board';
import { buildStageBoards, rerollLevelOf } from './comp-stage-boards';
import { track } from '../../lib/track';

/**
 * "Bắt đầu nhanh" body of an open comp, laid out like MetaTFT's quick start (12/12/2026, Định: "metatft.com
 * xem rất dễ hiểu, web mình rối và nhiều chữ, tỉ lệ khó hiểu"):
 *  - Left: ONE row of stage tabs — every level players really end on, each with only the share
 *    of the comp's games that end there ("32% trận"). No avg place on the tabs: players who reach level 10 are the
 *    healthy ones, so "Cấp 10 · TB 1.71" read as "go level 10 to place 1.7". Under the tab, the boards of that
 *    stage: Cấp N = the lineups players end on (13/12/2026: the derived "Đầu trận" Cấp 4…7 rows are gone,
 *    they put 4-costs on level 5 boards), without an avg place (15/12/2026: the boards of a level are the players
 *    who went out there; a fast-8 comp's level-8 lineup read "5.58").
 *  - Right: the picked board, the leveling path on one line, how to unlock its locked units, the carousel order and
 *    what being contested costs (comp-play-notes.tsx).
 * Gone from this tab: the Đầu game / Cấp độ / Linh hoạt switch, "Ưu tiên trang bị" (8 components ×5…×1),
 * "Tướng chủ lực" (the board already shows who holds items), "Điều kiện thắng" (S/A/B grades with no data
 * behind them) and the core/flex block (now in the "Tướng" tab).
 */

export interface LevelTimingStep {
  stage: string;
  lv: string;
  gold: string;
  note: string;
}

export interface CompQuickStartPanelProps {
  comp: MetaComp;
  lang: Language;
  timings: LevelTimingStep[];
}

interface BoardRow {
  key: string;
  /** "Cấp 5" on early rows; "+ Ahri" on a level lineup that swaps a unit in */
  label?: string;
  units: BoardUnit[];
}
/** Tab values of the suggested boards (the level tabs are numbers) */
const EARLY_TAB = 'early';
const REROLL_TAB = 'reroll';

/** "Fast 8", "Reroll Cấp 7", "Tiêu chuẩn": the leveling title's plan name */
function levelingPlanLabel(playstyle: PlaystyleTag): string {
  if (playstyle === 'Standard') return tx('Standard', 'Tiêu chuẩn');
  if (playstyle.startsWith('Slow Roll ')) {
    return tx('Reroll at level {n}', 'Reroll ở Cấp {n}', { n: playstyle.slice('Slow Roll '.length) });
  }
  return playstyle;
}

export const CompQuickStartPanel: React.FC<CompQuickStartPanelProps> = ({
  comp,
  lang,
  timings,
}) => {
  const { t } = useLanguage();
  const en = lang === 'en';
  const levels = useMemo(() => observedLevels(comp.levelBoards), [comp.levelBoards]);
  // Opens on the board of the comp's row: the level most games end on, level 7–8 for a reroll (comp-default-board.ts)
  const defaultLevel = defaultLevelOf(comp);
  // No observed levels yet (bài dị, thin comps): one tab with the comp's own board
  const mainUnits = useMemo(() => defaultBoardUnits(comp), [comp]);
  const finalLevel = Math.min(10, Math.max(4, mainUnits.length));
  const [tab, setTab] = useState<string>(String(defaultLevel ?? finalLevel));
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  // "Đầu game": one suggested board per level, 4 to 7, like MetaTFT's Early tab (owner 23/12/2026: "early rất tốt";
  // it was a single level-5 board). Never on bài dị (their author's final board only). Level 7 is the real board of
  // the "Cấp 7" tab when there is one, so the two never disagree.
  const stageBoards = useMemo(
    () =>
      buildStageBoards(comp).map((b) => {
        const real = b.level === 7 ? levels.find((l) => l.level === 7) : undefined;
        const lineup = real ? sameCompVariants(real.variants, compNamedUnits(comp))[0] : undefined;
        return lineup ? { ...b, units: placeVariant(comp, lineup) } : b;
      }),
    [comp, levels]
  );
  const showOpener = !comp.offbeat && stageBoards.some((b) => b.units.length >= 3);
  // A reroll comp with no real boards at its reroll level ("Cấp 6 → 9", owner 16/12/2026: "reroll cấp 6 mà ko biết
  // cấp 6 chơi gì ???"): a suggested board for that level, from the comp's own units (comp-stage-boards.ts)
  const rerollLevel = rerollLevelOf(comp);
  const rerollBoard = useMemo(
    () => stageBoards.find((b) => b.level === rerollLevel)?.units ?? [],
    [stageBoards, rerollLevel]
  );
  const showReroll =
    !comp.offbeat && rerollLevel !== null && rerollBoard.length >= 3 && !levels.some((l) => l.level === rerollLevel);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyBoard = async (key: string, units: BoardUnit[]) => {
    if (!(await copyText(encodeRiotTeamCode(units)))) return;
    track('comp_copy_code', { place: 'level_board', item: comp.id });
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1800);
  };

  // Only levels with boards from real games, levels 5–6 included when enough games end there (level-boards.ts).
  // No guessed "Đầu trận" rows: those were built from the final board (13/12/2026, Định: "Cấp 5 có các tướng 4
  // vàng ????, nếu không có thông tin thì bỏ phần này đi"); 15/12 the early tabs came back from real boards only.
  // 16/12 the one exception: a "Đầu game · Bàn gợi ý" tab (≤3-gold unlocked units, labelled as a suggestion).
  const tabs = useMemo(
    () => [
      ...(showOpener
        ? [{ value: EARLY_TAB, label: tx('Early', 'Đầu game'), share: undefined as number | undefined, suggested: true }]
        : []),
      ...[
        ...(showReroll && rerollLevel !== null
          ? [{ level: rerollLevel, value: REROLL_TAB, label: tx('Lv {lv}', 'Cấp {lv}', { lv: rerollLevel }), share: undefined as number | undefined, suggested: true }]
          : []),
        ...(levels.length > 0
          ? levels.map((l) => ({ level: l.level, value: String(l.level), label: tx('Lv {lv}', 'Cấp {lv}', { lv: l.level }), share: l.share as number | undefined, suggested: false }))
          : [{ level: finalLevel, value: String(finalLevel), label: tx('Lv {lv}', 'Cấp {lv}', { lv: finalLevel }), share: undefined as number | undefined, suggested: false }]),
      ].sort((a, b) => a.level - b.level),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time
    [levels, finalLevel, lang, showOpener, showReroll, rerollLevel]
  );

  const rows = useMemo<BoardRow[]>(() => {
    if (tab === EARLY_TAB) {
      return stageBoards.map((b) => ({ key: `early-${b.level}`, label: tx('Lv {lv}', 'Cấp {lv}', { lv: b.level }), units: b.units }));
    }
    if (tab === REROLL_TAB) return [{ key: REROLL_TAB, units: rerollBoard }];
    const level = Number(tab);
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
  }, [tab, comp, en, lang, stageBoards, rerollBoard, mainUnits]);

  const active = rows.find((r) => r.key === selectedKey) ?? rows[0];

  return (
    <div className="p-4 grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-x-8 gap-y-6">
      {/* LEFT: stage tabs + the boards of that stage */}
      <div className="min-w-0 space-y-3">
        <div
          role="tablist"
          aria-label={tx('Stage', 'Giai đoạn')}
          className="grid gap-1 rounded-[10px] bg-[#111318] p-1"
          style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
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
                {tb.suggested && (
                  <span className={`relative mt-1 text-[11px] whitespace-nowrap ${on ? 'text-[#D1D5DB]' : 'text-[#9CA3AF]'}`}>
                    {tx('Suggested board', 'Bàn gợi ý')}
                  </span>
                )}
                {tb.share !== undefined && (
                  <span className={`relative mt-1 font-mono-num text-[11px] whitespace-nowrap ${on ? 'text-[#D1D5DB]' : 'text-[#9CA3AF]'}`}>
                    {tx('{pct}% games', '{pct}% trận', { pct: tb.share < 1 ? '<1' : Math.round(tb.share) })}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {tab === REROLL_TAB && (
          <p className="text-[12px] leading-snug text-[#8B919C]">
            {tx(
              "Suggested board while you roll: the comp's 3-star units, then its item holders and cheapest units, on the comp's own hexes.",
              'Bàn gợi ý lúc reroll: các tướng lên 3 sao của đội, thêm tướng cầm đồ và tướng rẻ trong đội cho đủ ô, giữ vị trí như bàn cuối.'
            )}
          </p>
        )}
        {tab === EARLY_TAB && (
          <p className="text-[12px] leading-snug text-[#8B919C]">
            {tx(
              "A sample opener for reference: cheap units that often go with this comp, with the carry's first item.",
              'Bàn mẫu để tham khảo: các tướng rẻ hay đi cùng đội, chủ lực cầm món đầu tiên.'
            )}
          </p>
        )}
        {/* Early levels (5–6) are real boards of games that ended there (owner 15/12/2026: "bàn cờ thật cấp 5–7"):
            what players had on the board at that level, not a recommended board */}
        {Number(tab) <= 6 && comp.levelBoards?.some((l) => l.level === Number(tab)) && (
          <p className="text-[12px] leading-snug text-[#8B919C]">
            {tx(
              'Real boards of games that ended at this level: what players had on board here, not a board to aim for.',
              'Bàn cờ thật của các ván kết thúc ở cấp này: người chơi thường có gì ở cấp đó, không phải đội hình nên hướng tới.'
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
            const copied = copiedKey === r.key;
            return (
              // A div, not a button: it holds its own copy button (no button inside a button)
              <div
                key={r.key}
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
                <div className="min-w-0 flex-1">
                  {r.label && (
                    <div className={`mb-1 text-[12px] font-semibold text-[#E5E7EB]`}>
                      {r.label}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1">
                    {r.units.map((u, i) => (
                      // Keyed by unit: a unit kept from the previous row stays put, a new one slides in
                      <motion.span
                        key={`${u.champId}-${r.units.slice(0, i).filter((x) => x.champId === u.champId).length}`}
                        className="inline-flex"
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.2, ease: 'easeOut', delay: Math.min(i, 9) * 0.025 }}
                      >
                        <ChampPortrait champId={u.champId} stars={u.stars} size="xs" link={false} />
                      </motion.span>
                    ))}
                  </div>
                </div>
                {/* Phone: the copy button sits on the label line, so 7 units fit on one line under it */}
                <span className={`shrink-0 inline-flex ${r.label ? 'max-sm:absolute max-sm:right-2 max-sm:top-1' : ''}`}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void copyBoard(r.key, r.units);
                    }}
                    title={tx('Copy this board as a Team Planner code', 'Chép mã bàn cờ này để dán vào Team Planner')}
                    aria-label={tx('Copy team code', 'Chép mã đội hình')}
                    className={`touch-hit shrink-0 w-7 h-7 rounded-[6px] inline-flex items-center justify-center cursor-pointer transition-colors ${
                      copied ? 'text-[#10B981]' : 'text-[#6B7280] hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {copied ? <CheckIcon className="w-4 h-4" /> : <CopyIcon className="w-4 h-4" />}
                  </button>
                </span>
              </div>
            );
          })}
        </motion.div>
      </div>

      {/* RIGHT: board, leveling path, carousel */}
      <div className="min-w-0 space-y-5">
        <div className="w-full max-w-[560px] mx-auto">
          <HexBoard units={active?.units ?? comp.units} compact animateUnits />
        </div>

        {timings.length > 0 && (
          <section className="space-y-2.5">
            <DrawerSectionTitle>
              {tx('Leveling: {plan}', 'Lên cấp: {plan}', { plan: levelingPlanLabel(comp.playstyle) })}
            </DrawerSectionTitle>
            {/* One line like MetaTFT: level, stage, gold; the advice sits in the tooltip */}
            <ol className="grid grid-cols-[repeat(auto-fit,minmax(64px,1fr))] gap-x-2 gap-y-2">
              {timings.slice(0, 6).map((step, i) => (
                <li key={`${step.stage}-${step.lv}-${i}`} title={step.note} className="min-w-0 leading-tight">
                  <div className="text-[11px] text-[#8B919C] truncate">{step.lv}</div>
                  <div className="mt-0.5 font-mono-num text-[15px] font-semibold text-[#F3F4F6]">{step.stage}</div>
                  <div className="font-mono-num text-[11px] text-[#F5C451] leading-snug">{step.gold}</div>
                </li>
              ))}
            </ol>
          </section>
        )}

        <CompUnlockNeeds comp={comp} />
        <CompCarouselPriority comp={comp} title={t('comps.drawer.carousel')} />
        <CompContestNote comp={comp} />
      </div>
    </div>
  );
};

export default CompQuickStartPanel;
