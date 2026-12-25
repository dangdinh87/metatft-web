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
  type UnitItemInsight,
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
/**
 * A 3-item build needs this share of the item floor (20 → 8 boards). Builds spread far thinner than single items
 * (radiant copies, emblems): on VN2 and GLOBAL 21/12/2026 no Smeech or Rakan build reached 20 boards while half their
 * boards held three items, so the page showed item pairs where players expect builds (owner: "sao lại là cặp đồ???").
 * Ranking still shrinks the delta by SHRINK_K, so a small build cannot top the "best" order on luck.
 */
const BUILD_FLOOR_SHARE = 0.4;
/** Builds a champion page wants before it stops lowering the build floor */
const MIN_BUILD_ROWS = 3;
/** Lowest a build floor goes: below 3 boards an average place is one game's luck */
const BUILD_FLOOR_MIN = 3;
const buildFloorSteps = (floor: number) => [...new Set([floor, Math.min(floor, 5), BUILD_FLOOR_MIN])];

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
 * Per champion: finished items it held, item pairs, the 3-item builds it ran, and its boards by star level and by
 * items held — with the placement of the boards where it held them. A champion appearing twice on a board counts
 * once (its most-itemed copy).
 *
 * Deltas are against the champion holding the same number of items (MetaTFT's "place change" works the same way):
 * a champion holding three items is on a board that already places far better (Smeech VN2 21/12/2026: 0 items
 * 3.67, 3 items 2.49), so measured against its overall average every item read "better" and the list said nothing.
 */
export function computeUnitItemInsights(
  boards: InsightBoard[],
  minGames: number
): Array<UnitItemInsight & { games: number }> {
  /** One board of the champion: placement, finished items held (0–3), star level */
  interface Seen {
    place: number;
    n: number;
  }
  interface Acc {
    seen: Seen[];
    stars: Map<number, number[]>;
    items: Map<string, Seen[]>;
    pairs: Map<string, { items: string[]; seen: Seen[] }>;
    builds: Map<string, { items: string[]; seen: Seen[] }>;
  }
  const accs = new Map<string, Acc>();

  for (const b of boards) {
    const best = new Map<string, { items: string[]; stars: number }>();
    for (const u of b.units) {
      if (u.isSummon || !champById.has(u.champId)) continue;
      const items = finishedItems(u).slice(0, 3);
      const prev = best.get(u.champId);
      if (!prev || items.length > prev.items.length) best.set(u.champId, { items, stars: u.stars });
    }
    for (const [champId, { items, stars }] of best) {
      let acc = accs.get(champId);
      if (!acc) {
        acc = { seen: [], stars: new Map(), items: new Map(), pairs: new Map(), builds: new Map() };
        accs.set(champId, acc);
      }
      const seen: Seen = { place: b.placement, n: items.length };
      acc.seen.push(seen);
      const st = acc.stars.get(stars) ?? [];
      st.push(b.placement);
      acc.stars.set(stars, st);
      const distinct = [...new Set(items)].sort();
      for (const id of distinct) {
        const arr = acc.items.get(id) ?? [];
        arr.push(seen);
        acc.items.set(id, arr);
      }
      for (let i = 0; i < distinct.length; i++) {
        for (let j = i + 1; j < distinct.length; j++) {
          const key = `${distinct[i]}+${distinct[j]}`;
          const entry = acc.pairs.get(key) ?? { items: [distinct[i], distinct[j]], seen: [] };
          entry.seen.push(seen);
          acc.pairs.set(key, entry);
        }
      }
      if (items.length === 3) {
        const sorted = [...items].sort();
        const key = sorted.join('+');
        const entry = acc.builds.get(key) ?? { items: sorted, seen: [] };
        entry.seen.push(seen);
        acc.builds.set(key, entry);
      }
    }
  }

  const out: Array<UnitItemInsight & { games: number }> = [];
  for (const [unit, acc] of accs) {
    const total = acc.seen.length;
    if (total < minGames) continue;
    const overall = mean(acc.seen.map((x) => x.place));
    // The champion's average at each number of items held (an empty bucket falls back to the overall average)
    const byCount = new Map<number, number[]>();
    for (const x of acc.seen) {
      const v = byCount.get(x.n);
      if (v) v.push(x.place);
      else byCount.set(x.n, [x.place]);
    }
    // One mean per bucket, computed once: copying the bucket per board and re-averaging it per lookup was quadratic
    // in the champion's boards (21–25/12/2026: cron CPU doubled, 18 ticks cut off at the Worker's 30 s limit)
    const baseByCount = new Map([...byCount].map(([n, v]) => [n, mean(v)]));
    const baseAt = (n: number) => baseByCount.get(n) ?? overall;
    const stat = (seen: Seen[]) => {
      const places = seen.map((x) => x.place);
      const avg = mean(places);
      // Expected place of these same boards had the champion held other items (same count): the baseline
      const expected = mean(seen.map((x) => baseAt(x.n)));
      return {
        avgPlace: round2(avg),
        top4Rate: top4Pct(places),
        placeDelta: round2(avg - expected),
        pickRate: round1((seen.length / total) * 100),
        // Ranking: the delta shrunk toward 0 by SHRINK_K pseudo-games (a lucky handful cannot top a list)
        shrunk: ((avg - expected) * seen.length) / (seen.length + SHRINK_K),
      };
    };
    const ranked = <T extends object>(row: T & ReturnType<typeof stat>): Ranked<T & Omit<ReturnType<typeof stat>, 'shrunk'>> => {
      const { shrunk, ...rest } = row;
      return { row: rest as T & Omit<ReturnType<typeof stat>, 'shrunk'>, shrunk };
    };

    // Items on a champion use the build floor too: a filler (Kayn VN2 21/12/2026: 1,179 boards, ~90% with no item)
    // spread its few itemised boards over many items, none reached 20 and the page said nothing about its items
    const buildFloor = Math.max(5, Math.ceil(minGames * BUILD_FLOOR_SHARE));
    const itemRows = [...acc.items.entries()]
      .filter(([, seen]) => seen.length >= buildFloor)
      .map(([id, seen]) => ranked({ id, ...stat(seen) }));
    const pairRows = [...acc.pairs.values()]
      .filter((p) => p.seen.length >= minGames)
      .map((p) => ranked({ items: p.items, ...stat(p.seen) }));
    // Full 3-item builds, never pairs where players hold three (owner 22/12/2026 on Lee Sin: "cần phải 3 món" —
    // 57% of his VN2 boards held three items, but they spread over so many triples that none reached 8 boards).
    // The floor steps down (8 → 5 → 3 boards) until there are MIN_BUILD_ROWS; the shrunk ranking keeps a
    // three-board build from topping the list on luck.
    const buildRows = buildFloorSteps(buildFloor)
      .map((floor) => [...acc.builds.values()].filter((b) => b.seen.length >= floor))
      .find((rows, i, all) => rows.length >= MIN_BUILD_ROWS || i === all.length - 1)!
      .map((b) => ranked({ items: b.items, ...stat(b.seen) }));
    // No item row is still an answer: the star and item-count spread says the champion is played without items

    const spread = (m: Map<number, number[]>, keys: number[]) =>
      keys
        .filter((k) => (m.get(k)?.length ?? 0) > 0)
        .map((k) => ({ key: k, share: round1(((m.get(k)?.length ?? 0) / total) * 100), avgPlace: round2(mean(m.get(k) ?? [])) }));

    out.push({
      unit,
      games: total,
      avgPlace: round2(overall),
      items: pickLists(itemRows, ITEM_LIST_CAP),
      builds: pickLists(buildRows, BUILD_LIST_CAP),
      pairs: pickLists(pairRows, BUILD_LIST_CAP),
      stars: spread(acc.stars, [1, 2, 3]),
      itemCounts: spread(byCount, [0, 1, 2, 3]),
      adjusted: true,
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
