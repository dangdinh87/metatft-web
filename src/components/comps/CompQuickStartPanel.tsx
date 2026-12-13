import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { sameCompVariants } from '../../lib/comp-guide-facts';
import { compNamedUnits, placeExtraUnit, placeVariant } from './comp-detail-data';
import { keepLoneUnitsApart } from '../../lib/lone-unit-positioning';
import { champById, getPlaceTextColor } from '../../data/gameData';
import type { Language } from '../../lib/i18n/LanguageContext';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { SHOP_ODDS_BY_LEVEL } from '../../lib/tft-shop';
import type { BoardUnit, Champion, MetaComp, PlaystyleTag } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { HexBoard } from '../common/HexBoard';
import { CheckIcon, CopyIcon } from '../common/ui-icons';
import { encodeRiotTeamCode } from '../../utils/boardCodec';
import { copyText } from '../../lib/ui/copy-text';
import { observedLevels } from './level-tab-stats';
import { CompCarouselPriority } from './comp-carousel-priority';
import { DrawerSectionTitle } from './comp-list-ui';

/**
 * "Bắt đầu nhanh" body of an open comp, laid out like MetaTFT's quick start (12/12/2026, Định: "metatft.com
 * xem rất dễ hiểu, web mình rối và nhiều chữ, tỉ lệ khó hiểu"):
 *  - Left: ONE row of stage tabs — "Đầu trận", then every level players really end on, each with only the share
 *    of the comp's games that end there ("32% trận"). No avg place on the tabs: players who reach level 10 are the
 *    healthy ones, so "Cấp 10 · TB 1.71" read as "go level 10 to place 1.7". Under the tab, the boards of that
 *    stage: Đầu trận = Cấp 4…7 boards (derived), Cấp N = the lineups players end on, with their avg place only
 *    when the lineup has STAT_MIN_BOARDS boards (3 boards made "TB 2.00").
 *  - Right: the picked board, the leveling path on one line, and the carousel order.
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
  earlyBoard: BoardUnit[];
  capUnits: { champ: Champion; sharedTrait?: string }[];
  timings: LevelTimingStep[];
  primaryCarryId?: string;
  primaryTankId?: string;
}

interface BoardRow {
  key: string;
  /** "Cấp 5" on early rows; "+ Ahri" on a level lineup that swaps a unit in */
  label?: string;
  units: BoardUnit[];
  /** Avg place of this exact lineup, only with enough boards */
  avgPlace?: number;
}

/** A lineup's own avg place is shown from this many boards (same floor as the guide's level facts) */
const STAT_MIN_BOARDS = 15;
/** Early rows shown under "Đầu trận" */
const EARLY_LEVELS = [4, 5, 6, 7] as const;
const EARLY_TAB = 'early';

/** Rank units by how "core" they are: carry > tank > itemized > cheaper (found earlier). */
function rankCoreUnits(units: BoardUnit[], carryId?: string, tankId?: string): BoardUnit[] {
  const score = (u: BoardUnit) =>
    (u.champId === carryId ? 1000 : 0) +
    (u.champId === tankId ? 500 : 0) +
    u.items.length * 100 -
    (champById.get(u.champId)?.cost ?? 3) * 10;
  return [...units].sort((a, b) => score(b) - score(a));
}

/** A cost is plannable at a level once its shop odds reach this share per slot (Lv 5 4-costs at 2% are luck). */
const PLANNABLE_ODDS_PCT = 3;
/** Cost-7 unlock rewards sit outside the shop pool; treat them as late-game pieces. */
const UNLOCK_REWARD_LEVEL = 8;

/** "Yêu Cầu Cấp 7 - …" / "Req. Lvl 7 - …": the player level an unlock quest needs, else 0 */
function unlockLevel(champId: string): number {
  const m = (champById.get(champId)?.unlockCondition ?? '').match(/^(?:Yêu Cầu Cấp|Req\. Lvl)\s+(\d+)/i);
  return m ? Number(m[1]) : 0;
}

/** Lowest level whose shop odds make a unit of this cost a realistic piece of the board. */
function minLevelForCost(cost: number): number {
  if (cost > 5) return UNLOCK_REWARD_LEVEL;
  const levels = Object.keys(SHOP_ODDS_BY_LEVEL).map(Number).sort((a, b) => a - b);
  return levels.find((lv) => (SHOP_ODDS_BY_LEVEL[lv]?.[cost - 1] ?? 0) >= PLANNABLE_ODDS_PCT) ?? 10;
}

/**
 * The board at a given level: the most core final-board units the shop can actually offer by then
 * (no 4-costs at Lv 4, whose odds are 55/30/15/0/0), topped up with the comp's own opener units and
 * then its cap suggestions, under the same cost gate. Fewer than `level` units when nothing fits.
 */
function buildLevelBoard(
  comp: MetaComp,
  level: number,
  earlyBoard: BoardUnit[],
  capUnits: CompQuickStartPanelProps['capUnits'],
  carryId?: string,
  tankId?: string
): BoardUnit[] {
  // A unit is never shown before its unlock quest's level (13/12/2026: Alune at level 5, its quest needs 7)
  const unlockable = (champId: string) => level >= unlockLevel(champId);
  const fits = (champId: string) => unlockable(champId) && level >= minLevelForCost(champById.get(champId)?.cost ?? 3);
  const keep = new Set(rankCoreUnits(comp.units.filter((u) => fits(u.champId)), carryId, tankId).slice(0, level));
  const board = comp.units.filter((u) => keep.has(u));
  const has = (champId: string) => board.some((u) => u.champId === champId);
  const add = (champId: string) => {
    if (board.length >= level || has(champId)) return;
    const own = comp.units.find((u) => u.champId === champId);
    if (own && !board.some((u) => u.row === own.row && u.col === own.col)) {
      board.push(own);
      return;
    }
    const champ = champById.get(champId);
    const placed = champ ? placeExtraUnit(board, champ) : undefined;
    if (placed) board.push(placed);
  };
  // 1) the opener: already on the board at level 4, so no shop-odds gate (13/12/2026: the Ngộ Không bài dị
  //    showed ONE unit at level 5, its 4-cost opener units having been dropped by the gate)
  for (const u of earlyBoard) if (unlockable(u.champId)) add(u.champId);
  // 2) the cap suggestions the shop can offer by then
  for (const c of capUnits) if (fits(c.champ.apiName)) add(c.champ.apiName);
  // 3) still short: the rest of the final board, cheapest first, so a level-N row shows N units when it can.
  //    Unlock-only units stay out: their quest may not be done by then (Lee Sin at level 7, 13/12/2026)
  const rest = [...comp.units]
    .filter((u) => !champById.get(u.champId)?.unlockCondition)
    .sort((a, b) => (champById.get(a.champId)?.cost ?? 3) - (champById.get(b.champId)?.cost ?? 3));
  for (const u of rest) add(u.champId);
  return keepLoneUnitsApart(board);
}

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
  earlyBoard,
  capUnits,
  timings,
  primaryCarryId,
  primaryTankId,
}) => {
  const { t } = useLanguage();
  const en = lang === 'en';
  const levels = useMemo(() => observedLevels(comp.levelBoards), [comp.levelBoards]);
  // Opens on the level most games end on (MetaTFT opens on its most played level too)
  const mostPlayed = [...levels].sort((a, b) => b.share - a.share || a.level - b.level)[0]?.level;
  // No observed levels yet (bài dị, thin comps): one tab with the comp's own final board
  const finalLevel = Math.min(10, Math.max(4, comp.units.length));
  const [tab, setTab] = useState<string>(String(mostPlayed ?? finalLevel));
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyBoard = async (key: string, units: BoardUnit[]) => {
    if (!(await copyText(encodeRiotTeamCode(units)))) return;
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1800);
  };

  const tabs = useMemo(
    () => [
      // Bài dị: no "Đầu trận" tab; its level rows would be guesses, not the author's boards
      ...(comp.offbeat ? [] : [{ value: EARLY_TAB, label: tx('Early game', 'Đầu trận'), share: undefined as number | undefined }]),
      ...(levels.length > 0
        ? levels.map((l) => ({ value: String(l.level), label: tx('Lv {lv}', 'Cấp {lv}', { lv: l.level }), share: l.share }))
        : [{ value: String(finalLevel), label: tx('Lv {lv}', 'Cấp {lv}', { lv: finalLevel }), share: undefined }]),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time
    [levels, finalLevel, lang, comp.offbeat]
  );

  const rows = useMemo<BoardRow[]>(() => {
    if (tab === EARLY_TAB) {
      const top = Math.min(finalLevel, mostPlayed ?? finalLevel) - 1;
      return EARLY_LEVELS.filter((lv) => lv <= Math.max(4, top)).map((lv) => ({
        key: `early-${lv}`,
        label: tx('Lv {lv}', 'Cấp {lv}', { lv }),
        // Level 4 is the comp's own opener; later levels grow towards the final board under the shop odds.
        // Derived boards, not observed ones: no stars (the final board's 3★ read as "3★ at level 5")
        units: (lv === 4 && earlyBoard.length > 0
          ? earlyBoard
          : buildLevelBoard(comp, lv, earlyBoard, capUnits, primaryCarryId, primaryTankId)
        ).map((u) => ({ ...u, stars: 1 as const })),
      })).filter((r) => r.units.length > 0);
    }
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
          units: placeVariant(comp, v),
          ...(v.games >= STAT_MIN_BOARDS ? { avgPlace: v.avgPlace } : {}),
        };
      });
    }
    const units =
      level === finalLevel && levels.length === 0
        ? comp.units
        : buildLevelBoard(comp, level, earlyBoard, capUnits, primaryCarryId, primaryTankId);
    return [{ key: `lv-${level}`, units }];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time
  }, [tab, comp, capUnits, earlyBoard, en, lang, primaryCarryId, primaryTankId, finalLevel, mostPlayed, levels.length]);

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
                  on ? 'text-white' : 'text-[#8B919C] hover:text-[#E5E7EB]'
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
                {tb.share !== undefined && (
                  <span className={`relative mt-1 font-mono-num text-[11px] whitespace-nowrap ${on ? 'text-[#C9CDD4]' : 'text-[#6B7280]'}`}>
                    {tx('{pct}% games', '{pct}% trận', { pct: tb.share < 1 ? '<1' : Math.round(tb.share) })}
                  </span>
                )}
              </button>
            );
          })}
        </div>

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
                className={`group flex items-center gap-3 rounded-[8px] px-2.5 py-2 cursor-pointer outline-none transition-colors focus-visible:bg-white/[0.06] ${
                  on ? 'bg-white/[0.05]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  {r.label && (
                    <div className={`mb-1 text-[12px] font-semibold ${tab === EARLY_TAB ? 'text-[#9CA3AF]' : 'text-[#E5E7EB]'}`}>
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
                {r.avgPlace !== undefined && (
                  <div className="shrink-0 text-right">
                    <div className="font-mono-num text-[18px] font-semibold leading-none" style={{ color: getPlaceTextColor(r.avgPlace) }}>
                      {r.avgPlace.toFixed(2)}
                    </div>
                    <div className="mt-1 text-[11px] text-[#8B919C] whitespace-nowrap">{tx('Avg place', 'Hạng TB')}</div>
                  </div>
                )}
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

        <CompCarouselPriority comp={comp} title={t('comps.drawer.carousel')} />
      </div>
    </div>
  );
};

export default CompQuickStartPanel;
