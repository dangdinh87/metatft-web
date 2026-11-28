/**
 * Pure aggregation of stored ranked boards into the insights (no I/O). Called from the analytics
 * rebuild with the boards it already loaded, so these add no database reads.
 *
 * Reliability follows the meta engine: averages are ranked after shrinking toward a baseline by
 * SHRINK_K pseudo-games (so a lucky handful of games cannot top a list), and an entry needs
 * `minGames` boards before it is stored at all. Numbers shown to users stay raw.
 */
import { augmentById, champById, itemById, resolveCanonicalItemId } from '../../data/gameData';
import type { StoredParticipantUnit } from '../db/schema';
import {
  AUGMENT_STAGES,
  type AugmentStageInsight,
  type PatchEntityTuple,
  type PatchImpact,
  type PatchMover,
  type PatchMovers,
  type StoredPatchSnapshot,
  type UnitBuildStat,
  type UnitItemInsight,
  type UnitItemStat,
  type UnitPatchTrend,
} from './insights-types';

/** The slice of a parsed board the insights read (meta-engine's ParsedBoardRecord satisfies it). */
export interface InsightBoard {
  placement: number;
  clusterId: string;
  patch?: string | null;
  augments: string[];
  units: StoredParticipantUnit[];
}

/** Pseudo-games pulling a rarely seen item or build toward its champion's average (same k as entity stats). */
const SHRINK_K = 10;
const ITEM_LIST_CAP = 8;
const BUILD_LIST_CAP = 5;

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const top4Pct = (xs: number[]) => round1((xs.filter((p) => p <= 4).length / xs.length) * 100);

/** Finished items on a unit (components never count, as in the engine's item stats). */
function finishedItems(u: StoredParticipantUnit): string[] {
  return (u.items ?? [])
    .map((raw) => resolveCanonicalItemId(raw))
    .filter((id) => {
      const it = itemById.get(id);
      return Boolean(it && it.category !== 'component');
    });
}

interface Ranked<T> {
  row: T;
  /** Average place shrunk toward the champion's own average; orders the list. */
  shrunk: number;
}

/** The best entries by shrunk average plus the most played ones, de-duplicated, best-first. */
function pickLists<T extends { pickRate: number }>(rows: Ranked<T>[], cap: number): T[] {
  const byShrunk = [...rows].sort((a, b) => a.shrunk - b.shrunk).slice(0, cap);
  const byPick = [...rows].sort((a, b) => b.row.pickRate - a.row.pickRate || a.shrunk - b.shrunk).slice(0, cap);
  return [...new Set([...byShrunk, ...byPick])].sort((a, b) => a.shrunk - b.shrunk).map((r) => r.row);
}

/**
 * Per champion: finished items it held and the 3-item builds it ran, with the placement of the
 * boards where it held them. A champion appearing twice on a board counts once (its most-itemed copy).
 */
export function computeUnitItemInsights(
  boards: InsightBoard[],
  minGames: number
): Array<UnitItemInsight & { games: number }> {
  interface Acc {
    places: number[];
    items: Map<string, number[]>;
    builds: Map<string, { items: string[]; places: number[] }>;
  }
  const accs = new Map<string, Acc>();

  for (const b of boards) {
    const best = new Map<string, { items: string[] }>();
    for (const u of b.units) {
      if (u.isSummon || !champById.has(u.champId)) continue;
      const items = finishedItems(u);
      const prev = best.get(u.champId);
      if (!prev || items.length > prev.items.length) best.set(u.champId, { items });
    }
    for (const [champId, { items }] of best) {
      let acc = accs.get(champId);
      if (!acc) {
        acc = { places: [], items: new Map(), builds: new Map() };
        accs.set(champId, acc);
      }
      acc.places.push(b.placement);
      for (const id of new Set(items)) {
        const arr = acc.items.get(id) ?? [];
        arr.push(b.placement);
        acc.items.set(id, arr);
      }
      if (items.length === 3) {
        const sorted = [...items].sort();
        const key = sorted.join('+');
        const entry = acc.builds.get(key) ?? { items: sorted, places: [] };
        entry.places.push(b.placement);
        acc.builds.set(key, entry);
      }
    }
  }

  const out: Array<UnitItemInsight & { games: number }> = [];
  for (const [unit, acc] of accs) {
    const total = acc.places.length;
    if (total < minGames) continue;
    const baseline = mean(acc.places);
    const shrunk = (places: number[]) =>
      (mean(places) * places.length + baseline * SHRINK_K) / (places.length + SHRINK_K);
    const stat = (places: number[]) => ({
      avgPlace: round2(mean(places)),
      top4Rate: top4Pct(places),
      placeDelta: round2(mean(places) - baseline),
      pickRate: round1((places.length / total) * 100),
    });

    const itemRows: Ranked<UnitItemStat>[] = [...acc.items.entries()]
      .filter(([, places]) => places.length >= minGames)
      .map(([id, places]) => ({ row: { id, ...stat(places) }, shrunk: shrunk(places) }));
    const buildRows: Ranked<UnitBuildStat>[] = [...acc.builds.values()]
      .filter((b) => b.places.length >= minGames)
      .map((b) => ({ row: { items: b.items, ...stat(b.places) }, shrunk: shrunk(b.places) }));
    if (itemRows.length === 0 && buildRows.length === 0) continue;

    out.push({
      unit,
      games: total,
      avgPlace: round2(baseline),
      items: pickLists(itemRows, ITEM_LIST_CAP),
      builds: pickLists(buildRows, BUILD_LIST_CAP),
    });
  }
  return out;
}

/**
 * Per augment: how boards placed when they took it at 2-1, 3-2 or 4-2. Uses only augments a match
 * really reports (never the engine's estimated fallback), and only boards with a full set of three
 * picks, so the pick position maps to the stage. The UE5 client's match payload carries no augments
 * yet, in which case this returns nothing.
 */
export function computeAugmentStageInsights(
  boards: InsightBoard[],
  minGames: number
): Array<AugmentStageInsight & { games: number }> {
  const perStage = new Map<string, number[][]>();
  let eligible = 0;
  for (const b of boards) {
    if (b.augments.length !== AUGMENT_STAGES.length) continue;
    eligible += 1;
    b.augments.forEach((id, idx) => {
      if (!augmentById.has(id)) return;
      let stages = perStage.get(id);
      if (!stages) {
        stages = AUGMENT_STAGES.map(() => []);
        perStage.set(id, stages);
      }
      stages[idx].push(b.placement);
    });
  }
  if (eligible === 0) return [];

  const out: Array<AugmentStageInsight & { games: number }> = [];
  for (const [augment, stages] of perStage) {
    const rows = AUGMENT_STAGES.flatMap((stage, idx) => {
      const places = stages[idx];
      if (places.length < minGames) return [];
      return [
        {
          stage,
          avgPlace: round2(mean(places)),
          top4Rate: top4Pct(places),
          pickRate: round1((places.length / eligible) * 100),
        },
      ];
    });
    if (rows.length > 0) out.push({ augment, games: stages.reduce((n, p) => n + p.length, 0), stages: rows });
  }
  return out;
}

const tuple = (places: number[]): PatchEntityTuple => [places.length, round2(mean(places)), top4Pct(places)];

/**
 * Average placement of every champion (and every hand-authored comp) per patch, from boards tagged
 * with their match's patch. Entities under `minGames` boards in a patch are left out.
 */
export function computePatchSnapshots(
  boards: InsightBoard[],
  staticCompIds: ReadonlySet<string>,
  minGames: number
): Array<StoredPatchSnapshot & { games: number }> {
  interface Acc {
    games: number;
    units: Map<string, number[]>;
    comps: Map<string, number[]>;
  }
  const byPatch = new Map<string, Acc>();
  for (const b of boards) {
    if (!b.patch) continue;
    let acc = byPatch.get(b.patch);
    if (!acc) {
      acc = { games: 0, units: new Map(), comps: new Map() };
      byPatch.set(b.patch, acc);
    }
    acc.games += 1;
    for (const champId of new Set(b.units.filter((u) => !u.isSummon && champById.has(u.champId)).map((u) => u.champId))) {
      const arr = acc.units.get(champId) ?? [];
      arr.push(b.placement);
      acc.units.set(champId, arr);
    }
    if (staticCompIds.has(b.clusterId)) {
      const arr = acc.comps.get(b.clusterId) ?? [];
      arr.push(b.placement);
      acc.comps.set(b.clusterId, arr);
    }
  }

  const toRecord = (m: Map<string, number[]>): Record<string, PatchEntityTuple> => {
    const rec: Record<string, PatchEntityTuple> = {};
    for (const [id, places] of m) if (places.length >= minGames) rec[id] = tuple(places);
    return rec;
  };
  return [...byPatch.entries()].map(([patch, acc]) => ({
    patch,
    games: acc.games,
    units: toRecord(acc.units),
    comps: toRecord(acc.comps),
  }));
}

/* ==================== PATCH IMPACT (reads stored snapshots) ==================== */

/** A champion or comp needs this many boards in a patch before its patch average is stored or shown. */
export const PATCH_MIN_GAMES = 100;
/** Placement spread of one board (uniform 1-8), for the standard error of an average. */
const PLACEMENT_SD = 2.29;
/** A change counts as a mover only beyond this many standard errors, and by at least this much place. */
const MOVER_Z = 2.5;
const MOVER_MIN_DELTA = 0.1;
const MOVER_CAP = 5;
/** Fewer movers than this on a patch is noise, not an impact worth a block. */
const MIN_MOVERS_TO_SHOW = 2;
const TREND_PATCHES = 4;

export function parsePatch(p: string): [number, number] | null {
  const m = /^(\d{1,2})\.(\d{1,2})$/.exec(p);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/** Negative when `a` is the older patch. Unparseable labels sort first. */
export function comparePatch(a: string, b: string): number {
  const pa = parsePatch(a);
  const pb = parsePatch(b);
  if (!pa || !pb) return pa ? 1 : pb ? -1 : 0;
  return pa[0] - pb[0] || pa[1] - pb[1];
}

function moversBetween(
  prev: Record<string, PatchEntityTuple>,
  cur: Record<string, PatchEntityTuple>
): PatchMovers {
  const all: PatchMover[] = [];
  for (const [id, [n2, avg2]] of Object.entries(cur)) {
    const old = prev[id];
    if (!old) continue;
    const [n1, avg1] = old;
    const delta = round2(avg2 - avg1);
    const se = PLACEMENT_SD * Math.sqrt(1 / n1 + 1 / n2);
    if (Math.abs(delta) < MOVER_MIN_DELTA || Math.abs(delta) / se < MOVER_Z) continue;
    all.push({ id, avgPlace: avg2, prevAvgPlace: avg1, delta });
  }
  return {
    risers: all.filter((m) => m.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, MOVER_CAP),
    fallers: all.filter((m) => m.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, MOVER_CAP),
  };
}

/**
 * Biggest placement movers of `patch` against the patch before it (same set). Null unless both
 * patches have stored snapshots and enough entities moved beyond noise.
 */
export function computePatchImpact(snaps: StoredPatchSnapshot[], patch?: string): PatchImpact | null {
  const sorted = [...snaps].sort((a, b) => comparePatch(a.patch, b.patch));
  const cur = patch ? sorted.find((s) => s.patch === patch) : sorted[sorted.length - 1];
  if (!cur) return null;
  const curMajor = parsePatch(cur.patch)?.[0];
  const before = sorted.filter((s) => s !== cur && comparePatch(s.patch, cur.patch) < 0 && parsePatch(s.patch)?.[0] === curMajor);
  const prev = before[before.length - 1];
  if (!prev) return null;

  const units = moversBetween(prev.units, cur.units);
  const comps = moversBetween(prev.comps, cur.comps);
  const total = units.risers.length + units.fallers.length + comps.risers.length + comps.fallers.length;
  if (total < MIN_MOVERS_TO_SHOW) return null;
  return { patch: cur.patch, prevPatch: prev.patch, units, comps };
}

/** A champion's average place over its last few patches (oldest first); null with under two points. */
export function computeUnitPatchTrend(snaps: StoredPatchSnapshot[], unit: string): UnitPatchTrend | null {
  const sorted = [...snaps].sort((a, b) => comparePatch(a.patch, b.patch));
  const newest = sorted[sorted.length - 1];
  if (!newest) return null;
  const major = parsePatch(newest.patch)?.[0];
  const points = sorted
    .filter((s) => parsePatch(s.patch)?.[0] === major && s.units[unit])
    .slice(-TREND_PATCHES)
    .map((s) => ({ patch: s.patch, avgPlace: s.units[unit][1] }));
  return points.length >= 2 ? { unit, points } : null;
}
