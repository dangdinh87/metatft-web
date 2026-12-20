/**
 * "Điều kiện chốt bài" (commit conditions) and coaching notes, read off the comp's own board.
 *
 * Until 20/12/2026 these lines came from the hand-written template the comp id started from
 * (meta-comps-set19.json / the EN coaching file). Once the live engine re-fitted a comp to ranked boards
 * the lineup moved on but the lines did not: 'Vệ Sĩ Jax' asked for 'Renata Glasc 3★' (not in the comp),
 * 'Beach Pop Ashe' for 'Renekton 3★', 'Heartsteel Ahri' (Fast 8) for 'Sett 3★ / Ezreal 3★', 'Ngoại Đạo
 * Qiyana' for 'Graves 2★' instead of Qiyana / Evelynn 3★. 8 of 37 VN2 comps named a unit not on the board.
 *
 * Now the conditions are the units the shown board is built around:
 *   1. units shown at 3★ that hold items (reroll carries), item count then cost first, at most 3;
 *   2. else units shown at 3★ (a reroll comp whose carries are itemless on this board), at most 2;
 *   3. else the item carries (≥2 items) at 2★, the comp's name units first, at most 2 — a 1★ carry is the
 *      5-cost added late (Lee Sin 1★, Smeech 1★ on Fast 8 boards), never what a player commits on.
 * Coaching notes that name a unit absent from the comp (main board and its level boards) are dropped.
 *
 * Pure: no game data import, callers pass cost / name lookups (so Node tests run it directly).
 */

export interface CommitUnit {
  champId: string;
  stars: number;
  items: readonly string[];
}

export interface CommitLookups {
  costOf: (champId: string) => number;
  nameOf: (champId: string) => string;
  /** Unit ids named in the comp title: they lead the carry fallback */
  headlineIds?: readonly string[];
}

const MAX_REROLL_CONDITIONS = 3;
const MAX_CARRY_CONDITIONS = 2;

function byWeight(costOf: (id: string) => number, headline: ReadonlySet<string>) {
  return (a: CommitUnit, b: CommitUnit) =>
    Number(headline.has(b.champId)) - Number(headline.has(a.champId)) ||
    b.items.length - a.items.length ||
    costOf(b.champId) - costOf(a.champId);
}

/** The units (with stars) a player should have before committing to the comp. */
export function commitConditionUnits(units: readonly CommitUnit[], lookups: CommitLookups): CommitUnit[] {
  const headline = new Set(lookups.headlineIds ?? []);
  const order = byWeight(lookups.costOf, headline);
  const threeStar = units.filter((u) => u.stars >= 3);
  const threeStarHolders = threeStar.filter((u) => u.items.length > 0);
  if (threeStarHolders.length > 0) return [...threeStarHolders].sort(order).slice(0, MAX_REROLL_CONDITIONS);
  if (threeStar.length > 0) return [...threeStar].sort(order).slice(0, MAX_CARRY_CONDITIONS);
  const carries = units.filter((u) => u.items.length >= 2 && u.stars >= 2);
  return [...carries].sort(order).slice(0, MAX_CARRY_CONDITIONS);
}

/** "Qiyana 3★", "Xayah 2★"…: the lines of the 'Điều kiện chốt bài' block. */
export function commitConditionLines(units: readonly CommitUnit[], lookups: CommitLookups): string[] {
  return commitConditionUnits(units, lookups).map((u) => `${lookups.nameOf(u.champId)} ${Math.max(1, Math.min(3, u.stars))}★`);
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Keeps the notes that only name units of the comp. `allUnits` is every unit of the set as
 * [id, names…] (all spellings the note could use); `compIds` the comp's units across its boards.
 */
export function notesNamingOnlyCompUnits(
  notes: readonly string[],
  allUnits: ReadonlyArray<{ id: string; names: readonly string[] }>,
  compIds: ReadonlySet<string>
): string[] {
  const foreign = allUnits
    .filter((u) => !compIds.has(u.id))
    .flatMap((u) => u.names.filter((n) => n && n.length >= 2))
    // A name that is also part of a comp unit's name ('Akali' vs 'Akali True Damage') is not foreign
    .filter((n) => !allUnits.some((u) => compIds.has(u.id) && u.names.some((cn) => cn.includes(n))));
  if (foreign.length === 0) return [...notes];
  const re = new RegExp(`(^|[^\\p{L}])(${foreign.map(escapeRe).join('|')})($|[^\\p{L}])`, 'u');
  return notes.filter((line) => !re.test(line));
}

/** Every unit id the comp fields: main board plus the lineups of its level boards. */
export function compUnitIds(comp: {
  units: readonly { champId: string }[];
  levelBoards?: readonly { variants?: readonly { units?: readonly string[] }[] }[];
  earlyUnits?: readonly string[];
}): Set<string> {
  const ids = new Set(comp.units.map((u) => u.champId));
  for (const id of comp.earlyUnits ?? []) ids.add(id);
  for (const lb of comp.levelBoards ?? []) {
    for (const v of lb.variants ?? []) for (const id of v.units ?? []) ids.add(id);
  }
  return ids;
}
