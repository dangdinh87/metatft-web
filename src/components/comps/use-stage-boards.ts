/**
 * The boards of a comp by stage, for its two readers: the open row ("Bắt đầu nhanh") and the comp page. One row of
 * tabs ("Đầu game", then the levels from buildLevelTabs), the lineups under the tab, and the one picked among them.
 */
import { useMemo, useState } from 'react';
import { champById } from '../../data/gameData';
import { sameUnits } from '../../lib/clustering/real-board';
import { sameCompVariants } from '../../lib/comp-guide-facts';
import type { Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { defaultBoardUnits, defaultLevelOf } from './comp-default-board';
import { compNamedUnits, placeVariant } from './comp-lineup';
import type { BoardSpot } from './comp-search-board';
import { buildLevelTabs, type LevelTab } from './comp-stage-boards';

/** Tab value of the early rows (the level tabs are numbers) */
export const EARLY_TAB = 'early';

export interface StageTab {
  value: string;
  label: string;
  /** "Cấp 4–5", "Reroll", "Gợi ý", "38% trận" */
  sub: string;
  share?: number;
  reroll: boolean;
}

export interface StageRow {
  key: string;
  /** "Cấp 5" on early rows; "+ Ahri" on a level lineup that swaps a unit in */
  label?: string;
  /** A short label ("Cấp 5") stands left of the units from sm up, one line a level (owner 01/01/2027) */
  inline?: boolean;
  units: BoardUnit[];
  /** Share of the comp's games that end on this very lineup; unset on a suggested board */
  share?: number;
}

export interface StageBoards {
  tabs: StageTab[];
  tab: string;
  setTab: (value: string) => void;
  rows: StageRow[];
  /** The picked row, the first until one is picked */
  active: StageRow | undefined;
  setActive: (key: string) => void;
  /** The level tab on screen; undefined on "Đầu game" */
  level: LevelTab | undefined;
}

export function useStageBoards(comp: MetaComp, lang: Language, openAt?: BoardSpot): StageBoards {
  const en = lang === 'en';
  // "Đầu game" = one row per level below the first level tab, then the reroll level and the levels players end on
  // (comp-stage-boards.ts).
  // No level tabs yet (thin comps, bài dị): one tab with the comp's own board
  const { early, levels } = useMemo(() => buildLevelTabs(comp), [comp]);
  const mainUnits = useMemo(() => defaultBoardUnits(comp), [comp]);
  // Opens on the board of the comp's row: the level most games end on, level 7–8 for a reroll (comp-default-board.ts).
  // Kept apart from the pick: the comp page starts on the bundled guide, and its live numbers can move the opening level
  const opening = useMemo(() => {
    const asked = openAt?.tab === 'early' ? early.length > 0 && EARLY_TAB : levels.some((l) => l.level === openAt?.tab) && String(openAt?.tab);
    return asked || String(defaultLevelOf(comp) ?? levels[levels.length - 1].level);
  }, [comp, early, levels, openAt?.tab]);
  const [picked, setPicked] = useState<string | null>(null);
  // Until a board is picked: the one the search drew on the row, else the tab's first
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const tabs = useMemo<StageTab[]>(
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
  const tab = picked !== null && tabs.some((t) => t.value === picked) ? picked : opening;

  const rows = useMemo<StageRow[]>(() => {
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
          share: v.share ?? (v.games / Math.max(1, observed.games)) * observed.share,
        };
      });
    }
    // No real boards at this level: the comp's own board, never a guessed one
    return [{ key: `lv-${level}`, units: mainUnits }];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time
  }, [tab, comp, en, lang, early, levels, mainUnits]);

  const active =
    rows.find((r) => r.key === selectedKey) ??
    (openAt?.lineup && String(openAt.tab) === tab ? rows.find((r) => sameUnits(r.units, openAt.lineup ?? [])) : undefined) ??
    rows[0];

  return {
    tabs,
    tab,
    setTab: (value) => {
      setPicked(value);
      setSelectedKey(null);
    },
    rows,
    active,
    setActive: setSelectedKey,
    level: levels.find((l) => String(l.level) === tab),
  };
}
