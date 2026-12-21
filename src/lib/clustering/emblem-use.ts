/**
 * Which emblems a comp's boards carry and who wears them (MetaComp.emblemUse, read by Emblem Lab and the comp
 * drawer). Counted next to itemDeltas at the places that build a comp's detail blocks, on the same sample:
 *   - newest boards (meta-engine computeClusterMetricsForBoards): boards with ≥ 1 copy        → countedBy 'board'
 *   - per-day detail totals (comp-detail-blocks): only each unit's build is stored, so a board where two units
 *     wear the emblem counts twice (2–8% of an emblem's boards on 19.2)                       → countedBy 'copy'
 *   - the GLOBAL pool (global-detail-pool) copies the GLOBAL comp's list as it was built.
 * itemDeltas keeps the 12 most used items (+ 6 boosts), which leaves most emblems out (each sits on 2–5% of
 * boards), so every emblem of the live set is counted here. No D1 read or write: the tallies are already in memory.
 */
import { itemById } from '../../data/gameData';
import type { EmblemUse, EmblemUseHolder } from '../../types/tft';
import type { CompDetailTotals } from '../stats/comp-day-details';

/** An emblem is listed from this many copies on the comp: below it the share is a handful of boards */
export const EMBLEM_USE_MIN_COPIES = 15;
/** Holders kept per emblem, most copies first, with no share floor: the finder and the drawer apply their own */
export const EMBLEM_USE_MAX_HOLDERS = 4;
/**
 * A holder's build is named only when it is on this share of the holder's emblem copies (and on at least
 * HOLDER_BUILD_MIN_BOARDS): the 10% bar observedUnitItems and holder-common-items use before calling a build
 * "the" build. Full builds only (3 items): the site never shows a 1–2 item partial as a build (18/12/2026).
 */
const HOLDER_BUILD_MIN_SHARE = 0.1;
const HOLDER_BUILD_MIN_BOARDS = 2;

/** What the two samples give the counter, whatever their shapes */
interface EmblemSample {
  /** The share's denominator: boards of the comp in the sample */
  analysedBoards: number;
  /** emblem → unit → copies worn */
  worn: Map<string, Map<string, number>>;
  /** Boards with ≥ 1 copy; absent when the sample only knows copies (the 'copy' path) */
  boardsWith?: (itemId: string) => number;
  /** The unit's full builds (3 items) with the boards each was seen on; read once per holder (collect memoizes) */
  fullBuilds: (unitId: string) => Array<readonly [readonly string[], number]>;
  /** Copies of an item the unit wore (orders a build's icons, most held first) */
  heldBy: (unitId: string, itemId: string) => number;
}

const isEmblem = (itemId: string) => itemById.get(itemId)?.category === 'emblem';

function addWorn(worn: EmblemSample['worn'], itemId: string, unitId: string, copies: number) {
  if (copies <= 0 || !isEmblem(itemId)) return;
  const byUnit = worn.get(itemId) ?? new Map<string, number>();
  worn.set(itemId, byUnit);
  byUnit.set(unitId, (byUnit.get(unitId) ?? 0) + copies);
}

/** The holder's most common full build with the emblem, most held item first; undefined when none is common */
function commonBuild(
  s: EmblemSample,
  builds: ReadonlyArray<readonly [readonly string[], number]>,
  unitId: string,
  itemId: string,
  copies: number
): string[] | undefined {
  let best: readonly string[] | undefined;
  let bestBoards = 0;
  for (const [items, boards] of builds) {
    if (boards < bestBoards || !items.includes(itemId)) continue;
    // Equal counts: the first build by id, so a rebuild on the same totals names the same build
    if (best && boards === bestBoards && items.join('+') >= best.join('+')) continue;
    best = items;
    bestBoards = boards;
  }
  if (!best || bestBoards < Math.max(HOLDER_BUILD_MIN_BOARDS, Math.ceil(copies * HOLDER_BUILD_MIN_SHARE))) return undefined;
  return [...best].sort((a, b) => s.heldBy(unitId, b) - s.heldBy(unitId, a) || a.localeCompare(b));
}

function collect(s: EmblemSample): EmblemUse[] {
  const out: EmblemUse[] = [];
  if (!(s.analysedBoards > 0)) return out;
  // A unit often holds several emblems: its builds are listed once, not once per emblem
  const buildsOf = new Map<string, ReturnType<EmblemSample['fullBuilds']>>();
  const fullBuilds = (unitId: string) => {
    let builds = buildsOf.get(unitId);
    if (!builds) buildsOf.set(unitId, (builds = s.fullBuilds(unitId)));
    return builds;
  };
  for (const [itemId, byUnit] of s.worn) {
    let copies = 0;
    for (const n of byUnit.values()) copies += n;
    if (copies < EMBLEM_USE_MIN_COPIES) continue;
    const boards = s.boardsWith ? s.boardsWith(itemId) : copies;
    const holders = [...byUnit]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, EMBLEM_USE_MAX_HOLDERS)
      .map(([unitId, n]): EmblemUseHolder => {
        const items = commonBuild(s, fullBuilds(unitId), unitId, itemId, n);
        return items ? { unitId, copies: n, items } : { unitId, copies: n };
      });
    out.push({
      itemId,
      boards,
      copies,
      countedBy: s.boardsWith ? 'board' : 'copy',
      // Copies can outnumber boards on the 'copy' path (two holders on one board): the share stays a share
      share: Math.round(Math.min(1, boards / s.analysedBoards) * 1000) / 1000,
      holders,
    });
  }
  return out.sort((a, b) => b.boards - a.boards || a.itemId.localeCompare(b.itemId));
}

/** A failed count leaves the field out ("not measured"): it must never cost the comp its other blocks */
function guarded(sample: string, count: () => EmblemUse[]): EmblemUse[] | undefined {
  try {
    return count();
  } catch (err) {
    console.warn(`[meta] emblem use (${sample}) skipped:`, err instanceof Error ? err.message : err);
    return undefined;
  }
}

/** Per unit, as computeClusterMetricsForBoards collects it: item → one placement per board worn; builds of 2+ items */
type BoardUnitTally = {
  singleItemsMap: ReadonlyMap<string, readonly number[]>;
  combosMap: ReadonlyMap<string, { items: readonly string[]; places: readonly number[] }>;
};

/**
 * Emblem use on the newest-boards sample. `itemBoards` is the comp's item → one placement per board carrying it
 * (each board once, however many units wear it), so `boards` matches the emblem's itemDeltas row.
 */
export function emblemUseFromBoards(
  unitApps: ReadonlyMap<string, BoardUnitTally>,
  itemBoards: ReadonlyMap<string, readonly number[]>,
  analysedBoards: number
): EmblemUse[] | undefined {
  return guarded('newest boards', () => {
    const worn: EmblemSample['worn'] = new Map();
    for (const [unitId, rec] of unitApps) for (const [itemId, places] of rec.singleItemsMap) addWorn(worn, itemId, unitId, places.length);
    return collect({
      analysedBoards,
      worn,
      boardsWith: (itemId) => itemBoards.get(itemId)?.length ?? 0,
      fullBuilds: (unitId) =>
        [...(unitApps.get(unitId)?.combosMap.values() ?? [])].filter((c) => c.items.length === 3).map((c) => [c.items, c.places.length] as const),
      heldBy: (unitId, itemId) => unitApps.get(unitId)?.singleItemsMap.get(itemId)?.length ?? 0,
    });
  });
}

/** Emblem use on the per-day detail totals (counted by copy: the totals keep builds, not boards) */
export function emblemUseFromTotals(t: CompDetailTotals): EmblemUse[] | undefined {
  return guarded('detail totals', () => {
    const worn: EmblemSample['worn'] = new Map();
    for (const [unitId, items] of t.held) for (const [itemId, copies] of items) addWorn(worn, itemId, unitId, copies);
    return collect({
      analysedBoards: t.boards,
      worn,
      fullBuilds: (unitId) =>
        [...(t.combos.get(unitId) ?? [])].map(([key, [boards]]) => [key.split('+'), boards] as const).filter(([items]) => items.length === 3),
      heldBy: (unitId, itemId) => t.held.get(unitId)?.get(itemId) ?? 0,
    });
  });
}
