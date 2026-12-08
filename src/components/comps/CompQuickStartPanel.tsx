import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { calculateSynergies, champById, itemById, resolveCanonicalItemId } from '../../data/gameData';
import type { Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { SHOP_ODDS_BY_LEVEL } from '../../lib/tft-shop';
import { playstyleLabel } from './comp-badges';
import type { BoardUnit, Champion, MetaComp } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { HexBoard } from '../common/HexBoard';
import { ItemIcon } from '../common/ItemIcon';
import { CheckIcon, CopyIcon, EyeIcon } from '../common/ui-icons';
import { encodeRiotTeamCode } from '../../utils/boardCodec';
import { copyText } from '../../lib/ui/copy-text';
import type { LevelBoardVariant } from '../../lib/clustering/level-boards';
import { TftSegmented } from '../primitives/TftSegmented';
import { UnitPresenceBlock } from './comp-signals-ui';

/**
 * Blitz-style "Bắt Đầu Nhanh" (Quick Start) body for an expanded comp card.
 * Left 47%: board-variation picker (Early / By Level / Flex) + win-condition grid.
 * Right 53%: live 4×7 hex board for the picked variation, leveling timeline,
 * component priority (x3/x2/x1) and core carries.
 *
 * Every board here is DERIVED from the comp's own final board, opener and level-9 cap
 * suggestions — no per-board placement stats are shown because none are sampled.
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

type VariationMode = 'early' | 'level' | 'flex';

interface BoardVariation {
  key: string;
  label: string;
  /** What this lineup swaps in ("+ Ahri"): never truncated, it is what tells two lineups apart */
  swapIn?: string;
  units: BoardUnit[];
  /** Observed lineup (level boards): its own avg place and share of the comp's boards */
  stats?: { avgPlace: number; share: number };
}

/**
 * An observed lineup on the board: units the comp's own lineup has keep their hex and items, the rest
 * go to a free hex next to it. Stars come from the boards.
 */
function placeVariant(comp: MetaComp, v: LevelBoardVariant): BoardUnit[] {
  const board: BoardUnit[] = [];
  const extra: Array<{ champId: string; stars: 1 | 2 | 3 }> = [];
  v.units.forEach((champId, i) => {
    const own = comp.units.find((u) => u.champId === champId);
    if (own) board.push({ ...own, stars: v.stars[i] ?? own.stars });
    else extra.push({ champId, stars: v.stars[i] ?? 2 });
  });
  for (const e of extra) {
    const champ = champById.get(e.champId);
    const placed = champ ? placeExtraUnit(board, champ) : null;
    if (placed) board.push({ ...placed, stars: e.stars });
  }
  return board;
}

/** "5 K/DA · 2 Dũng Sĩ · 2 Vệ Sĩ" — the traits a lineup turns on, biggest first */
function traitLine(units: BoardUnit[], en: boolean): string {
  return calculateSynergies(units)
    .filter((s) => s.style > 0 && !(s.style === 4 && s.count <= 1))
    .slice(0, 4)
    .map((s) => `${s.count} ${en ? s.trait.nameEn || s.trait.name : s.trait.name}`)
    .join(' · ');
}

const LEVELS = [4, 5, 6, 7, 8, 9, 10] as const;

/** Rank units by how "core" they are: carry > tank > itemized > cheaper (found earlier). */
function rankCoreUnits(units: BoardUnit[], carryId?: string, tankId?: string): BoardUnit[] {
  const score = (u: BoardUnit) =>
    (u.champId === carryId ? 1000 : 0) +
    (u.champId === tankId ? 500 : 0) +
    u.items.length * 100 -
    (champById.get(u.champId)?.cost ?? 3) * 10;
  return [...units].sort((a, b) => score(b) - score(a));
}

/** Find a free hex for a cap unit: backline for ranged, frontline for melee. */
function placeExtraUnit(board: BoardUnit[], champ: Champion): BoardUnit | null {
  const taken = new Set(board.map((u) => `${u.row}:${u.col}`));
  const preferredRows = (champ.stats.range ?? 1) >= 3 ? [3, 2, 1, 0] : [0, 1, 2, 3];
  for (const row of preferredRows) {
    for (const col of [3, 2, 4, 1, 5, 0, 6]) {
      if (!taken.has(`${row}:${col}`)) return { champId: champ.apiName, row, col, stars: 2, items: [] };
    }
  }
  return null;
}

/** A cost is plannable at a level once its shop odds reach this share per slot (Lv 5 4-costs at 2% are luck). */
const PLANNABLE_ODDS_PCT = 3;
/** Cost-7 unlock rewards sit outside the shop pool; treat them as late-game pieces. */
const UNLOCK_REWARD_LEVEL = 8;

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
  const fits = (champId: string) => level >= minLevelForCost(champById.get(champId)?.cost ?? 3);
  const keep = new Set(rankCoreUnits(comp.units.filter((u) => fits(u.champId)), carryId, tankId).slice(0, level));
  const board = comp.units.filter((u) => keep.has(u));
  const fillers = [...earlyBoard.map((u) => champById.get(u.champId)), ...capUnits.map((c) => c.champ)];
  for (const champ of fillers) {
    if (board.length >= level) break;
    if (!champ || !fits(champ.apiName) || board.some((u) => u.champId === champ.apiName)) continue;
    const placed = placeExtraUnit(board, champ);
    if (placed) board.push(placed);
  }
  return board;
}

/** Break every completed item on the board into base components and count them. */
function buildComponentPriority(units: BoardUnit[]): { id: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const u of units) {
    for (const raw of u.items) {
      const item = itemById.get(resolveCanonicalItemId(raw));
      const parts = item?.composition?.length ? item.composition : [];
      for (const part of parts) {
        const id = resolveCanonicalItemId(part);
        if (itemById.get(id)?.category !== 'component') continue;
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
  }
  return [...counts.entries()]
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count);
}

type WinGrade = 'S' | 'A' | 'B';
interface WinCondition {
  key: string;
  grade: WinGrade;
  kind: 'unit' | 'item';
  id: string;
  stars?: 1 | 2 | 3;
}

const GRADE_STYLE: Record<WinGrade, string> = {
  S: 'bg-[#F5A623] text-[#111318]',
  A: 'bg-[#2DD4BF] text-[#111318]',
  B: 'bg-[#9CA3AF] text-[#111318]',
};

/** Carry + its items are S, tank + its items are A, other itemized units are B. */
function buildWinConditions(comp: MetaComp, carryId?: string, tankId?: string): WinCondition[] {
  const out: WinCondition[] = [];
  const seenItems = new Set<string>();
  const ordered = rankCoreUnits(comp.units, carryId, tankId).filter((u) => u.items.length > 0 || u.stars === 3);
  for (const u of ordered) {
    const grade: WinGrade = u.champId === carryId ? 'S' : u.champId === tankId ? 'A' : 'B';
    out.push({ key: `u-${u.champId}`, grade, kind: 'unit', id: u.champId, stars: u.stars });
    for (const raw of u.items) {
      const id = resolveCanonicalItemId(raw);
      if (seenItems.has(id)) continue;
      seenItems.add(id);
      out.push({ key: `i-${id}`, grade, kind: 'item', id });
    }
  }
  return out.slice(0, 16);
}

const SubCard: React.FC<{ title: string; subtitle?: string; children: React.ReactNode; className?: string }> = ({
  title,
  subtitle,
  children,
  className = '',
}) => (
  <section className={`${className}`}>
    <h4 className="text-[13px] font-semibold text-[#F3F4F6] leading-tight">{title}</h4>
    {subtitle && <p className="text-[11px] text-[#8B919C] mt-0.5 leading-snug">{subtitle}</p>}
    <div className="mt-2">{children}</div>
  </section>
);

export const CompQuickStartPanel: React.FC<CompQuickStartPanelProps> = ({
  comp,
  lang,
  earlyBoard,
  capUnits,
  timings,
  primaryCarryId,
  primaryTankId,
}) => {
  const en = lang === 'en';
  const [mode, setMode] = useState<VariationMode>('level');
  // Observed final levels (share of boards + avg place); the most played one opens first
  const levelStats = useMemo(() => new Map((comp.levelBoards ?? []).map((l) => [l.level, l])), [comp.levelBoards]);
  const mostPlayedLevel = [...levelStats.values()].sort((a, b) => b.share - a.share)[0]?.level;
  const finalLevel = mostPlayedLevel ?? Math.min(10, Math.max(4, comp.units.length));
  const [level, setLevel] = useState<number>(finalLevel);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyBoard = async (key: string, units: BoardUnit[]) => {
    if (!(await copyText(encodeRiotTeamCode(units)))) return;
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1800);
  };

  const variations = useMemo<BoardVariation[]>(() => {
    if (mode === 'early') {
      const midBoard = buildLevelBoard(comp, 6, earlyBoard, capUnits, primaryCarryId, primaryTankId);
      return [
        { key: 'opener', label: tx('Stage 2 opener', 'Mở màn Stage 2'), units: earlyBoard },
        { key: 'mid', label: tx('Stage 3 core (Lv 6)', 'Khung giữa trận (Cấp 6)'), units: midBoard },
      ].filter((v) => v.units.length > 0);
    }
    if (mode === 'flex') {
      const base: BoardVariation = { key: 'final', label: tx('Final board', 'Bàn cờ cuối'), units: comp.units };
      const caps = capUnits.map(({ champ, sharedTrait }) => {
        const placed = placeExtraUnit(comp.units, champ);
        const name = en ? champ.nameEn ?? champ.name : champ.name;
        return {
          key: `cap-${champ.apiName}`,
          label: `+ ${name}${sharedTrait ? ` · ${sharedTrait}` : ''}`,
          units: placed ? [...comp.units, placed] : comp.units,
        };
      });
      return [base, ...caps];
    }
    // Observed: the lineups players really end on at this level, each with its avg place
    const observed = levelStats.get(level);
    if (observed && observed.variants.length > 0) {
      const first = new Set(observed.variants[0].units);
      return observed.variants.map((v, i) => {
        const units = placeVariant(comp, v);
        // Two lineups often light the same traits: the later one names what it swaps in ("+ Ahri")
        const swapIn = i > 0 ? v.units.filter((id) => !first.has(id)) : [];
        const swapNames = swapIn
          .map((id) => champById.get(id))
          .map((c) => (c ? (en ? c.nameEn ?? c.name : c.name) : ''))
          .filter(Boolean);
        const traits = traitLine(units, en) || tx('Level {level} board', 'Bàn cờ Cấp {level}', { level });
        return {
          key: `lv-${level}-${i}`,
          label: traits,
          ...(swapNames.length > 0 ? { swapIn: `+ ${swapNames.join(', ')}` } : {}),
          units,
          // Share within the analysed sample the lineup was counted in (older payloads: of the level's boards)
          stats: { avgPlace: v.avgPlace, share: v.share ?? (v.games / Math.max(1, observed.games)) * observed.share },
        };
      });
    }
    const units = buildLevelBoard(comp, level, earlyBoard, capUnits, primaryCarryId, primaryTankId);
    return [{ key: `lv-${level}`, label: tx('Level {level} board', 'Bàn cờ Cấp {level}', { level }), units }];
  // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time, so `lang` must re-run this memo
  }, [mode, level, comp, capUnits, earlyBoard, en, lang, primaryCarryId, primaryTankId, levelStats]);

  const activeVariation = variations.find((v) => v.key === selectedKey) ?? variations[0];
  const winConditions = useMemo(
    () => buildWinConditions(comp, primaryCarryId, primaryTankId),
    [comp, primaryCarryId, primaryTankId]
  );
  const componentPriority = useMemo(() => buildComponentPriority(comp.units), [comp.units]);
  const coreCarries = useMemo(
    () =>
      rankCoreUnits(comp.units, primaryCarryId, primaryTankId)
        .filter((u) => u.items.length >= 2)
        .slice(0, 3),
    [comp.units, primaryCarryId, primaryTankId]
  );
  const rollStep = timings.find((s) => /roll|xả|xoay/i.test(s.gold + s.note));

  return (
    <div className="p-4 space-y-5">
    <div className="grid grid-cols-1 lg:grid-cols-[47fr_53fr] gap-6">
      {/* LEFT: variation picker + win conditions */}
      <div className="space-y-4 min-w-0">
        <TftSegmented<VariationMode>
          fullWidth
          size="sm"
          ariaLabel={tx('Board variations', 'Biến thể bàn cờ')}
          value={mode}
          onChange={(m) => {
            setMode(m);
            setSelectedKey(null);
          }}
          options={[
            { value: 'early', label: tx('Early game', 'Đầu game') },
            { value: 'level', label: tx('By level', 'Cấp độ') },
            { value: 'flex', label: tx('Flex', 'Linh Hoạt') },
          ]}
        />

        {mode === 'level' && (
          <TftSegmented<string>
            fullWidth
            size="xs"
            ariaLabel={tx('Level', 'Cấp độ')}
            value={String(level)}
            onChange={(v) => {
              setLevel(Number(v));
              setSelectedKey(null);
            }}
            // Like MetaTFT: each level says how many of the comp's games end there
            options={LEVELS.map((lv) => {
              const st = levelStats.get(lv);
              return {
                value: String(lv),
                label: (
                  <span className="inline-flex flex-col items-center leading-tight">
                    {/* Seven tabs fit a 360px phone only as bare numbers; the line under the tabs names the level */}
                    <span className="max-sm:hidden">{tx('Lv {lv}', 'Cấp {lv}', { lv })}</span>
                    <span className="sm:hidden font-mono-num">{lv}</span>
                    {st && <span className="font-mono-num text-[11px] text-[#8B919C]">{Math.round(st.share)}%</span>}
                  </span>
                ),
              };
            })}
          />
        )}

        {/* Switching Early / Level / Flex fades the list in (120 ms, DESIGN.md motion) */}
        <motion.div
          key={mode}
          className="space-y-1.5"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.12, ease: 'easeOut' }}
        >
          {mode === 'level' && levelStats.get(level) && (
            <p className="px-1 text-[12px] text-[#8B919C]">
              {tx('{share}% of games end at level {level} · avg place {avg}', '{share}% trận dừng ở Cấp {level} · Hạng TB {avg}', {
                share: Math.round(levelStats.get(level)!.share),
                level,
                avg: levelStats.get(level)!.avgPlace.toFixed(2),
              })}
            </p>
          )}
          {variations.map((v) => {
            const isActive = v.key === activeVariation?.key;
            const copied = copiedKey === v.key;
            return (
              // A div, not a button: it holds its own copy button (no button inside a button)
              <div
                key={mode === 'level' ? `level-board-${v.key}` : v.key}
                role="button"
                tabIndex={0}
                aria-pressed={isActive}
                onClick={() => setSelectedKey(v.key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedKey(v.key);
                  }
                }}
                className={`w-full text-left rounded-[8px] px-2.5 py-2 transition-colors duration-150 cursor-pointer outline-none focus-visible:bg-white/[0.06] ${
                  isActive ? 'bg-white/[0.05]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="flex min-w-0 items-baseline gap-1.5">
                    {v.swapIn && <span className="shrink-0 font-semibold text-[#F3F4F6]">{v.swapIn}</span>}
                    <span className="text-[#D1D5DB] font-semibold truncate min-w-0">
                      {v.swapIn ? <span className="font-normal text-[#9CA3AF]">{v.label}</span> : v.label}
                      <span className="text-[#848B98] font-normal">
                        {' '}
                        · {v.units.length} {tx('units', 'tướng')}
                      </span>
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#8B919C] whitespace-nowrap shrink-0">
                    {!v.stats &&
                      (isActive ? (
                        tx('Current board', 'Bàn cờ hiện tại')
                      ) : (
                        <>
                          <EyeIcon className="w-3.5 h-3.5 shrink-0" />
                          {tx('Click to view board', 'Nhấp để xem bàn cờ')}
                        </>
                      ))}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void copyBoard(v.key, v.units);
                      }}
                      title={tx('Copy this board as a Team Planner code', 'Chép mã bàn cờ này để dán vào Team Planner')}
                      aria-label={tx('Copy team code', 'Chép mã đội hình')}
                      className={`touch-hit w-7 h-7 rounded-[6px] inline-flex items-center justify-center cursor-pointer transition-colors ${
                        copied ? 'text-[#10B981]' : 'text-[#8B919C] hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      {copied ? <CheckIcon className="w-4 h-4" /> : <CopyIcon className="w-4 h-4" />}
                    </button>
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-1 min-w-0">
                    {v.units.map((u, i) => (
                      // Keyed by unit (not by level): a unit kept from the previous level stays put,
                      // a new one slides in from the right
                      <motion.span
                        key={`${u.champId}-${v.units.slice(0, i).filter((x) => x.champId === u.champId).length}`}
                        className="inline-flex"
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.2, ease: 'easeOut', delay: Math.min(i, 9) * 0.025 }}
                      >
                        <ChampPortrait champId={u.champId} stars={u.stars} size="xs" link={false} />
                      </motion.span>
                    ))}
                  </div>
                  {v.stats && (
                    // Avg place of this exact lineup, then how often it is played (MetaTFT's "1.60 Hạng TB")
                    <div className="shrink-0 text-right">
                      <div
                        className="font-mono-num text-[18px] font-semibold leading-none"
                        style={{ color: v.stats.avgPlace <= 4.15 ? '#2DD4BF' : '#E5E7EB' }}
                      >
                        {v.stats.avgPlace.toFixed(2)}
                      </div>
                      <div className="mt-1 text-[11px] text-[#8B919C] whitespace-nowrap">
                        {tx('Avg · {share}% games', 'Hạng TB · {share}% trận', {
                          share: v.stats.share < 1 ? '<1' : Math.round(v.stats.share),
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </motion.div>

        {timings.length > 0 && (
          <SubCard
            title={tx('Leveling: {style}', 'Lên cấp: {style}', { style: playstyleLabel(comp.playstyle) })}
            subtitle={rollStep ? `${rollStep.stage} · ${rollStep.note}` : undefined}
          >
            {/* One timeline strip: level → stage → gold per step, hairlines between steps, no boxes */}
            <ol className="grid grid-cols-3 sm:grid-cols-5 gap-y-2 mt-1">
              {timings.slice(0, 5).map((step, i) => (
                <li
                  key={`${step.stage}-${step.lv}-${i}`}
                  title={step.note}
                  className={`min-w-0 px-2.5 leading-tight ${
                    i === 0 ? 'pl-0' : i === 3 ? 'max-sm:pl-0' : ''
                  }`}
                >
                  <div className="text-[11px] text-[#8B919C] truncate">{en ? step.lv : step.lv.replace('Lv', 'Cấp')}</div>
                  <div className="mt-0.5 font-mono-num text-[14px] font-semibold text-[#F3F4F6]">{step.stage}</div>
                  <div className="font-mono-num text-[11px] text-[#F5C451] truncate">{step.gold}</div>
                </li>
              ))}
            </ol>
          </SubCard>
        )}
      </div>

      {/* RIGHT: live board + component priority + carries */}
      <div className="space-y-4 min-w-0">
        {/* Board without an extra frame, wider so it fills the column */}
        <div className="w-full max-w-[560px] mx-auto">
          <HexBoard units={activeVariation?.units ?? comp.units} compact animateUnits />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-4">
          <SubCard
            title={tx('Item priority', 'Ưu tiên trang bị')}
            subtitle={tx('Components to hold for your carries', 'Mảnh đồ ưu tiên cho chủ lực')}
          >
            {componentPriority.length === 0 ? (
              <span className="text-[11px] text-[#848B98]">—</span>
            ) : (
              <div className="flex flex-wrap gap-x-2 gap-y-2 pt-1">
                {componentPriority.map(({ id, count }) => (
                  <div key={id} className="flex flex-col items-center gap-0.5">
                    <ItemIcon itemId={id} size="sm" className="rounded-[6px]" />
                    <span className="text-[11px] font-mono-num font-semibold text-[#C9CDD4]">×{count}</span>
                  </div>
                ))}
              </div>
            )}
          </SubCard>

          <SubCard
            title={tx('Core carries', 'Tướng chủ lực')}
            subtitle={tx('Keep these until late game', 'Tướng giữ đồ đến cuối game')}
          >
            {coreCarries.length === 0 ? (
              <span className="text-[11px] text-[#848B98]">—</span>
            ) : (
              <div className="flex flex-wrap gap-2">
                {coreCarries.map((u) => (
                  <ChampPortrait
                    key={`carry-${u.champId}`}
                    champId={u.champId}
                    stars={u.stars}
                    items={u.items}
                    size="xs"
                  />
                ))}
              </div>
            )}
          </SubCard>
        </div>
      </div>
    </div>

        {((comp.coreUnits?.length ?? 0) > 0 || (comp.flexUnits?.length ?? 0) > 0) && (
          <SubCard
            title={tx('Core and flex units', 'Tướng cốt lõi và linh hoạt')}
            subtitle={tx(
              'Share of ranked boards of this comp that field each unit',
              'Tỉ lệ đội hình xếp hạng của đội hình này có mặt từng tướng'
            )}
          >
            <UnitPresenceBlock comp={comp} />
          </SubCard>
        )}

        {winConditions.length > 0 && (
          <SubCard
            title={tx('Win conditions', 'Điều kiện thắng')}
            subtitle={tx(
              'Key upgrades and items that carry this comp',
              'Tướng, trang bị và nâng cấp sẽ đưa bạn đến chiến thắng'
            )}
          >
            <div className="flex flex-wrap items-end gap-x-1.5 gap-y-2">
              {winConditions.map((wc) => (
                <div key={wc.key} className="relative">
                  {wc.kind === 'unit' ? (
                    <ChampPortrait champId={wc.id} stars={wc.stars} size="xs" />
                  ) : (
                    <ItemIcon itemId={wc.id} size="sm" className="rounded-[6px]" />
                  )}
                  <span
                    className={`absolute -bottom-1 -left-1 w-3.5 h-3.5 rounded-[3px] text-[8px] leading-[14px] font-bold leading-4 text-center shadow-[0_1px_2px_rgba(0,0,0,0.5)] ${GRADE_STYLE[wc.grade]}`}
                    aria-label={tx('Priority {grade}', 'Ưu tiên {grade}', { grade: wc.grade })}
                  >
                    {wc.grade}
                  </span>
                </div>
              ))}
            </div>
          </SubCard>
        )}
    </div>
  );
};

export default CompQuickStartPanel;
