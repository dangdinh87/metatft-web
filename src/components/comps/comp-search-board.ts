/**
 * The board a found row draws. The search reads every level's boards while a row draws one, so on 27/12/2026 four in ten
 * "this comp has it" answers pointed at a unit the row did not show (owner, looking for Kayle: "là sao kayle đâu?").
 *
 * One rule for every comp and unit: what was asked for is on the row. The row draws the most played real board that has
 * it; a unit no such board has (openers, suggested reroll boards, options) gets a portrait of its own beside the lineup.
 */
import type { LevelBoardVariant } from '../../lib/clustering/level-boards';
import { sameCompVariants } from '../../lib/comp-guide-facts';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { defaultBoardUnits } from './comp-default-board';
import { compNamedUnits, placeVariant } from './comp-detail-data';
import type { CompMatch, UnitPlace } from './comp-query';
import { buildLevelTabs, type LevelTab } from './comp-stage-boards';

/** Games behind a board before it says anything about the comp (four boards of Dũng Sĩ Olaf held Kayle) */
export const MIN_BOARD_GAMES = 10;

export interface RealBoard {
  level: number;
  lineup: LevelBoardVariant;
}

const boardsCache = new WeakMap<MetaComp, RealBoard[]>();

/** Every real lineup the drawer lists under its level tabs; kept, since every keystroke asks again for each found row */
export function realBoards(comp: MetaComp, tabs?: readonly LevelTab[]): RealBoard[] {
  let boards = boardsCache.get(comp);
  if (!boards) {
    const named = compNamedUnits(comp);
    boards = (tabs ?? buildLevelTabs(comp).levels).flatMap((tab) => {
      const stat = tab.suggested ? undefined : comp.levelBoards?.find((l) => l.level === tab.level);
      return sameCompVariants(stat?.variants ?? [], named).map((lineup) => ({ level: tab.level, lineup }));
    });
    boardsCache.set(comp, boards);
  }
  return boards;
}

/** Where the drawer opens: the tab, and the lineup under it */
export interface BoardSpot {
  tab: 'early' | number;
  lineup?: readonly string[];
}

export interface SearchRow {
  /** Drawn instead of the comp's usual board */
  board?: { level: number; games: number; units: BoardUnit[] };
  /** Asked units the drawn board lacks */
  extras: Array<{ champId: string; where: UnitPlace }>;
  /** Asked units, ringed on the row */
  asked: ReadonlySet<string>;
  openAt?: BoardSpot;
}

export function searchRow(comp: MetaComp, match: CompMatch): SearchRow | undefined {
  const asked = new Map<string, UnitPlace | undefined>();
  match.keys.forEach((key, i) => {
    if (key.startsWith('unit:')) asked.set(key.slice(5), match.hits[i].where);
  });
  if (asked.size === 0) return undefined;

  const count = (ids: readonly string[]) => ids.filter((id) => asked.has(id)).length;
  const usual = defaultBoardUnits(comp).map((u) => u.champId);
  let best: RealBoard | undefined;
  if (count(usual) < asked.size) {
    for (const b of realBoards(comp)) {
      if (b.lineup.games < MIN_BOARD_GAMES) continue;
      const gain = count(b.lineup.units) - count(best?.lineup.units ?? usual);
      if (gain > 0 || (gain === 0 && best && b.lineup.games > best.lineup.games)) best = b;
    }
  }

  const drawn = new Set(best?.lineup.units ?? usual);
  const extras = [...asked].flatMap(([champId, where]) => (where === undefined || drawn.has(champId) ? [] : [{ champId, where }]));
  const aside = extras.find((e) => e.where !== 'option')?.where;
  return {
    ...(best ? { board: { level: best.level, games: best.lineup.games, units: placeVariant(comp, best.lineup) } } : {}),
    extras,
    asked: new Set(asked.keys()),
    openAt: best ? { tab: best.level, lineup: best.lineup.units } : aside !== undefined && aside !== 'option' ? { tab: aside } : undefined,
  };
}
