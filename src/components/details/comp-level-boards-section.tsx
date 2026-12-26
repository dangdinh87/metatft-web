/**
 * "Đội hình theo cấp" on the comp page: the boards players really end on at each level (7–10), with the
 * share of games and the avg place of each, and a copy-code / open-in-builder action per board. MetaTFT
 * opens its comp view with this (level tabs with %, then the lineups); before, our comp page only had it
 * inside the tier list's expanded row.
 */
import React, { useMemo, useState } from 'react';
import { observedLevels } from '../comps/level-tab-stats';
import { champById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { copyText } from '../../lib/ui/copy-text';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { encodeRiotTeamCode } from '../../utils/boardCodec';
import { ChampPortrait } from '../common/ChampPortrait';
import { CheckIcon, CopyIcon } from '../common/ui-icons';
import { TftSegmented } from '../primitives/TftSegmented';
import { compNamedUnits, placeVariant, sortUnitsCarryFirst, traitLine } from '../comps/comp-detail-data';
import { SectionHead } from './detail-ui';
import { sameCompVariants } from '../../lib/comp-guide-facts';
import { defaultLevelOf } from '../comps/comp-default-board';
import { buildRerollBoard, hasThinRerollBoards, rerollLevelOf } from '../comps/comp-stage-boards';
import { track } from '../../lib/track';
import { rememberPlayingComp } from '../../lib/playing-comp';

const CARD = 'rounded-[10px] bg-[#181B22] p-4';
const WELL = 'rounded-[8px] bg-[#111318]';

export const CompLevelBoardsSection: React.FC<{
  comp: MetaComp;
  carryId?: string;
  onOpenInBuilder: (units: BoardUnit[], name: string) => void;
}> = ({ comp, carryId, onOpenInBuilder }) => {
  const { lang, locName } = useLanguage();
  const en = lang === 'en';
  // Same levels as the drawer's tabs (level-tab-stats): a level with no lineup of its own gets no tab, else it was the
  // default (most played) tab with nothing under it
  const rerollLevel = rerollLevelOf(comp);
  const levels = useMemo(() => {
    const real = observedLevels(comp.levelBoards);
    return hasThinRerollBoards(comp) ? real.filter((l) => l.level !== rerollLevel) : real;
  }, [comp, rerollLevel]);
  // Opens on the same level as the drawer: most games end there, level 7–8 for a reroll (comp-default-board.ts)
  const mostPlayed = useMemo(() => defaultLevelOf(comp), [comp]);
  const [picked, setPicked] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  // A reroll comp whose reroll level has no real boards, or a handful (Beach Pop Ashe "Cấp 6 → 8", owner 17/12/2026: "reroll lv6
  // mà ko có mốc lv6 để xem là sao ?"): a "Gợi ý" tab for that level, the same board as the drawer's
  const rerollBoard = useMemo(
    () => (rerollLevel !== null && !comp.offbeat ? buildRerollBoard(comp, rerollLevel) : []),
    [comp, rerollLevel]
  );
  const showReroll = rerollLevel !== null && rerollBoard.length >= 3 && !levels.some((l) => l.level === rerollLevel);
  const level =
    picked !== null && (levels.some((l) => l.level === picked) || (showReroll && picked === rerollLevel)) ? picked : mostPlayed;
  const isSuggested = showReroll && level === rerollLevel;
  const stat = levels.find((l) => l.level === level);

  const boards = useMemo(() => {
    if (isSuggested) {
      const units = sortUnitsCarryFirst(rerollBoard, carryId);
      return [{ key: 'reroll', units, traits: traitLine(units, en), swapIn: '', share: null as number | null }];
    }
    if (!stat) return [];
    // A lineup swapping in 4+ units is another comp that landed in this cluster: not a variant of this one.
    // Most played first, with the units the comp is named after (P2-5); "+ added" is against the first shown
    const shown = sameCompVariants(stat.variants, compNamedUnits(comp));
    const first = new Set(shown[0]?.units ?? []);
    return shown.map((v, i) => {
      const units = sortUnitsCarryFirst(placeVariant(comp, v), carryId);
      const added = i > 0 ? v.units.filter((id) => !first.has(id)) : [];
      // Two names, then "+N": five swaps is another board, the list would only push the buttons away
      const names = added.map((id) => locName(champById.get(id)));
      const swapIn = names.length > 0 ? `+ ${names.slice(0, 2).join(', ')}${names.length > 2 ? ` +${names.length - 2}` : ''}` : '';
      return {
        key: `${stat.level}-${i}`,
        units,
        traits: traitLine(units, en),
        swapIn,
        share: (v.share ?? (v.games / Math.max(1, stat.games)) * stat.share) as number | null,
      };
    });
  }, [comp, stat, carryId, en, locName, isSuggested, rerollBoard]);

  if ((levels.length === 0 || !stat) && !isSuggested) return null;
  const shownLevel = level ?? 0;
  const tabs = [
    ...(showReroll && rerollLevel !== null ? [{ level: rerollLevel, share: null as number | null }] : []),
    ...levels.map((l) => ({ level: l.level, share: l.share as number | null })),
  ].sort((a, b) => a.level - b.level);

  const copy = async (key: string, units: BoardUnit[]) => {
    if (!(await copyText(encodeRiotTeamCode(units)))) return;
    track('comp_copy_code', { place: 'comp_page_level', item: comp.id });
    rememberPlayingComp(comp.id);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1800);
  };

  return (
    <section className={CARD}>
      <SectionHead
        lang={lang}
        title={tx('Boards by level', 'Đội hình theo cấp')}
        sub={tx(
          'The boards players really end on at each level, from ranked games',
          'Bàn cờ người chơi thật sự dừng ở mỗi cấp, theo trận rank'
        )}
      />
      <div className="mt-3 max-w-[520px]">
        <TftSegmented<string>
          fullWidth
          size="sm"
          ariaLabel={tx('Level', 'Cấp')}
          value={String(level)}
          onChange={(v) => setPicked(Number(v))}
          options={tabs.map((l) => ({
            value: String(l.level),
            label: (
              <span className="inline-flex items-baseline gap-1.5">
                <span>{tx('Lv {lv}', 'Cấp {lv}', { lv: l.level })}</span>
                <span className="font-mono-num text-[12px] font-normal text-[#9CA3AF]">
                  {l.level === rerollLevel ? 'Reroll' : `${Math.round(l.share ?? 0)}%`}
                </span>
              </span>
            ),
          }))}
        />
      </div>
      <p className="mt-2 text-[12px] text-[#8B919C]">
        {/* No avg place by level (15/12/2026): the players who went out at a level, not advice to stop there */}
        {isSuggested || !stat
          ? tx(
              "Suggested board while you roll: the comp's 3-star units, then its item holders and cheapest units, on the comp's own hexes.",
              'Bàn gợi ý lúc reroll: các tướng lên 3 sao của đội, thêm tướng cầm đồ và tướng rẻ trong đội cho đủ ô, giữ vị trí như bàn cuối.'
            )
          : tx('{share}% of games end at level {level}', '{share}% trận dừng ở Cấp {level}', {
              share: Math.round(stat.share),
              level: stat.level,
            })}
      </p>

      {boards.length === 0 ? (
        <p className="mt-3 text-[12px] text-[#8B919C]">
          {tx(
            'No single board repeats often enough at this level to show it.',
            'Chưa có bàn cờ nào lặp lại đủ nhiều ở cấp này để hiện.'
          )}
        </p>
      ) : (
        <ul className="mt-2 grid gap-1.5 xl:grid-cols-2">
          {boards.map((b) => {
            const copied = copiedKey === b.key;
            return (
              <li key={b.key} className={`${WELL} p-2.5`}>
                {/* Line 1: the board's avg place and share, actions on the right. Line 2: what it swaps in and
                    the traits it lights. Then the units over the full width (the stats column beside them
                    left 3 units per line on a phone). */}
                <div className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap font-mono-num text-[13px] font-semibold text-[#E5E7EB]">
                    {b.share === null
                      ? tx('Suggested board', 'Bàn gợi ý')
                      : tx('{share}% games', '{share}% trận', { share: b.share < 1 ? '<1' : Math.round(b.share) })}
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void copy(b.key, b.units)}
                      title={tx('Copy this board as a Team Planner code', 'Chép mã bàn cờ này để dán vào Team Planner')}
                      aria-label={tx('Copy team code', 'Chép mã đội hình')}
                      className={`touch-hit inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] transition-colors ${
                        copied ? 'text-[#10B981]' : 'text-[#8B919C] hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      {copied ? <CheckIcon className="h-4 w-4" /> : <CopyIcon className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenInBuilder(b.units, `${comp.name} · ${tx('Lv {lv}', 'Cấp {lv}', { lv: shownLevel })}`)}
                      className="h-7 cursor-pointer rounded-[6px] bg-[#1F222B] px-2.5 text-[12px] font-semibold text-[#E5E7EB] hover:bg-[#262A34]"
                    >
                      {tx('Builder', 'Xếp bài')}
                    </button>
                  </span>
                </div>
                <div className="mt-1 flex min-w-0 items-baseline gap-1.5 text-[12px]">
                  {b.swapIn && <span className="shrink-0 font-semibold text-[#F3F4F6]">{b.swapIn}</span>}
                  <span className="truncate text-[#9CA3AF]">{b.traits}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-1 gap-y-2">
                  {b.units.map((u) => (
                    <ChampPortrait
                      key={`${u.champId}-${u.row}-${u.col}`}
                      champId={u.champId}
                      stars={u.stars}
                      items={u.items}
                      luxElement={u.luxElement}
                      size="sm9"
                      shape="circle"
                      showName
                      className="shrink-0"
                    />
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
