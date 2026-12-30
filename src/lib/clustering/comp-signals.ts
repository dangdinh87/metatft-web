/**
 * Signals read off a comp's observed boards: which units it fields, how it moved against the previous
 * patch, and the tags that follow from them. Pure (no I/O); meta-engine calls these while it computes
 * each comp's metrics. Every function returns nothing rather than a guess when the sample is too thin.
 */
import { champById } from '../../data/gameData';
import type { CompPatchTrend, UnitPresence } from '../../types/tft';
import type { StoredParticipantUnit } from '../db/schema';
import type { DerivedTagKey } from '../comp-derived-tags';
import { comparePatch, parsePatch } from '../stats/insights-compute';

/** The slice of a parsed board these signals read (meta-engine's ParsedBoardRecord satisfies it). */
export interface SignalBoard {
  placement: number;
  level: number;
  patch: string | null;
  units: StoredParticipantUnit[];
}

/** A unit on at least this share of a comp's boards is core; from FLEX_MIN_SHARE up to it, flex */
export const CORE_SHARE = 0.8;
export const FLEX_MIN_SHARE = 0.3;
const FLEX_LIST_CAP = 10;
/** A 1-3 cost unit that is 3-star on at least this share of boards means the comp rerolls */
const REROLL_THREE_STAR_SHARE = 0.5;
/**
 * Fast 9 = at least this share of ALL the comp's boards end at level 9+; Fast 8 = at least FAST8_MIN_SHARE end at
 * 8+. It used to be the median level of the top-4 boards only, and the boards that win are the ones that live to
 * level 9, so most 4-cost comps read "Fast 9" (VN2 14/12/2026: Malzahar Braum, Heartsteel Ahri, Jhin, Kayle all
 * Fast 9; MetaTFT: Fast 8 / lvl 7; owner: "dữ liệu làm rất là sai … sao lại fast9"). On the 14/12 VN2 list
 * MetaTFT's Fast 9 comps sat at 77% (Xayah Leona) and 98% (Zeri) of boards at 9+, its Fast 8 ones at 53–70%.
 * 30/12/2026: 0.75 → 0.72. On MetaTFT's 20 Fast 8 / Fast 9 comps the two labels part between 67% and 72% of boards at
 * 9+, and Cổ Phong Xayah Janna (74%, Fast 9 on MetaTFT and TFT Academy) read Fast 8 here.
 */
export const FAST9_MIN_SHARE = 0.72;
const FAST8_MIN_SHARE = 0.5;

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Distinct, non-summon units of one board */
function boardChampIds(board: SignalBoard): string[] {
  const ids = new Set<string>();
  for (const u of board.units) {
    if (!u.isSummon && champById.has(u.champId)) ids.add(u.champId);
  }
  return [...ids];
}

/** Units on this share of the boards (and under FLEX_MIN_SHARE) are listed as options */
export const OPTION_MIN_SHARE = 0.1;
const OPTION_LIST_CAP = 8;
/** A unit's avg place is given once this many of the comp's boards field it */
export const UNIT_MIN_BOARDS = 15;

/**
 * Boards that finished building the comp: its main carry holds three items. A cluster also holds boards
 * knocked out half-built and boards that only resembled the comp, and those hide real core units
 * (12/12/2026, Beach Pop Ashe: Lulu on 62% of the cluster read "flex", on 89% of the boards with a built
 * Ashe). Without a carry, or with fewer than `minGames` finished boards, every board.
 */
export function finishedBoards<B extends SignalBoard>(boards: B[], mainCarry: string | undefined, minGames: number): B[] {
  if (!mainCarry) return boards;
  const done = boards.filter((b) => b.units.some((u) => u.champId === mainCarry && u.items.length >= 3));
  return done.length >= minGames ? done : boards;
}

/**
 * Share of the comp's boards each unit appears on, split into core (>= 80%), flex (30-80%) and options
 * (10-30%), each with the comp's avg place on the boards that field the unit and its difference from the
 * comp's avg place (the "unit options with delta" of the big sites).
 */
export function computeUnitPresence(
  boards: SignalBoard[],
  minGames: number
): { core: UnitPresence[]; flex: UnitPresence[]; options: UnitPresence[] } | null {
  if (boards.length < minGames) return null;
  const stats = new Map<string, { count: number; placeSum: number }>();
  let placeSum = 0;
  for (const b of boards) {
    placeSum += b.placement;
    for (const id of boardChampIds(b)) {
      const st = stats.get(id) ?? { count: 0, placeSum: 0 };
      st.count += 1;
      st.placeSum += b.placement;
      stats.set(id, st);
    }
  }
  const compAvg = placeSum / boards.length;
  const core: UnitPresence[] = [];
  const flex: UnitPresence[] = [];
  const options: UnitPresence[] = [];
  for (const [champId, st] of stats) {
    const share = st.count / boards.length;
    const entry: UnitPresence = { champId, share: round1(share * 100) };
    if (st.count >= UNIT_MIN_BOARDS) {
      entry.avgPlace = round2(st.placeSum / st.count);
      entry.placeDelta = round2(st.placeSum / st.count - compAvg);
    }
    if (share >= CORE_SHARE) core.push(entry);
    else if (share >= FLEX_MIN_SHARE) flex.push(entry);
    else if (share >= OPTION_MIN_SHARE && entry.avgPlace !== undefined) options.push(entry);
  }
  const byShare = (a: UnitPresence, b: UnitPresence) => b.share - a.share || a.champId.localeCompare(b.champId);
  return {
    core: core.sort(byShare),
    flex: flex.sort(byShare).slice(0, FLEX_LIST_CAP),
    options: options.sort(byShare).slice(0, OPTION_LIST_CAP),
  };
}

/**
 * The two newest patches among a region's boards, newest first. Null with a single patch (or none that
 * parses): there is nothing to compare against.
 */
export function resolvePatchPair(boards: ReadonlyArray<{ patch: string | null }>): { current: string; previous: string } | null {
  const patches = [...new Set(boards.map((b) => b.patch).filter((p): p is string => Boolean(p && parsePatch(p))))];
  if (patches.length < 2) return null;
  patches.sort((a, b) => comparePatch(b, a));
  return { current: patches[0], previous: patches[1] };
}

/** Avg place on the current patch against the previous one; both sides need `minGames` boards */
export function computePatchTrend(
  boards: SignalBoard[],
  pair: { current: string; previous: string } | null,
  minGames: number
): CompPatchTrend | null {
  if (!pair) return null;
  const avgOn = (patch: string): { avg: number; n: number } => {
    const places = boards.filter((b) => b.patch === patch).map((b) => b.placement);
    return { avg: places.reduce((a, b) => a + b, 0) / Math.max(1, places.length), n: places.length };
  };
  const cur = avgOn(pair.current);
  const prev = avgOn(pair.previous);
  if (cur.n < minGames || prev.n < minGames) return null;
  return {
    patch: pair.current,
    prevPatch: pair.previous,
    avgPlace: round2(cur.avg),
    prevAvgPlace: round2(prev.avg),
    delta: round2(cur.avg - prev.avg),
    games: cur.n,
    prevGames: prev.n,
  };
}

/** Standard deviation of one board's place (1–8, each place equally common across a lobby): √(63/12) */
const PLACE_SD = Math.sqrt(63 / 12);

/**
 * Whether a patch trend is more than placement noise: the gap must reach about two standard errors of the
 * difference of the two averages (≈95%). On 16/12/2026 (19.2 day one) Pentakill Rock Kayle showed "▲ 0.06" from
 * a sample where 20 games a side was enough to list a trend; 20 games a side wobble by ±0.7 on their own.
 * A trend without its game counts (payload from before the counts were stored) is not shown.
 */
export function isRealPatchTrend(t: CompPatchTrend | null | undefined): t is CompPatchTrend {
  if (!t || !t.games || !t.prevGames) return false;
  const se = PLACE_SD * Math.sqrt(1 / t.games + 1 / t.prevGames);
  return Math.abs(t.delta) >= 2 * se;
}

/** Reroll when a 1-3 cost unit is 3-star on most boards; otherwise Fast 8 / Fast 9 from the share of boards ending at 8+ / 9+ */
export function computeDerivedTags(boards: SignalBoard[], minGames: number): DerivedTagKey[] {
  if (boards.length < minGames) return [];

  const threeStar = new Map<string, number>();
  for (const b of boards) {
    const seen = new Set<string>();
    for (const u of b.units) {
      if (u.isSummon || u.stars !== 3 || seen.has(u.champId)) continue;
      const cost = champById.get(u.champId)?.cost;
      if (cost === undefined || cost > 3) continue;
      seen.add(u.champId);
      threeStar.set(u.champId, (threeStar.get(u.champId) ?? 0) + 1);
    }
  }
  if ([...threeStar.values()].some((n) => n / boards.length >= REROLL_THREE_STAR_SHARE)) return ['reroll'];

  const levels = boards.filter((b) => b.level > 0).map((b) => b.level);
  if (levels.length < minGames / 2) return [];
  const shareAtLeast = (lv: number) => levels.filter((l) => l >= lv).length / levels.length;
  if (shareAtLeast(9) >= FAST9_MIN_SHARE) return ['level9'];
  if (shareAtLeast(8) >= FAST8_MIN_SHARE) return ['level8'];
  return [];
}
