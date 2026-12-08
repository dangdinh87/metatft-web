/**
 * Units whose own trait wants them alone on the board, kept off every hex next to an ally.
 *
 * Riot's match data has no board positions, so every board the site shows is placed by a heuristic
 * (meta-engine per match, observed-lineup per comp, placeExtraUnit for level/opener boards). None of those
 * knew about Amumu's Set 19 unique trait "Emo": +25/40/55 Armor and Magic Resist when he starts combat with
 * no adjacent allies. A tank dropped on the middle front hex, then a melee filler on the next hex, cost him
 * the whole trait (10 of 17 live comps with Amumu showed him touching an ally, 09/12/2026).
 *
 * Pure (no imports) so the worker, the clustering code, the client and the node tests share it.
 */

/** Champions whose unique trait needs "no adjacent allies" at combat start */
export const LONE_UNIT_IDS: ReadonlySet<string> = new Set(['DA_Amumu19']);

const ROWS = 4;
const COLS = 7;

export interface PlacedUnit {
  champId: string;
  row: number;
  col: number;
}

/**
 * The hexes touching (row, col) on the site's board: odd rows sit half a hex to the right
 * (HexBoard: `row % 2 === 1` gets the half-pitch margin), so an even row touches cols c-1 and c of the
 * rows above/below, an odd row touches cols c and c+1.
 */
export function hexNeighbors(row: number, col: number): Array<{ row: number; col: number }> {
  const out: Array<{ row: number; col: number }> = [
    { row, col: col - 1 },
    { row, col: col + 1 },
  ];
  const diag = row % 2 === 1 ? [col, col + 1] : [col - 1, col];
  for (const r of [row - 1, row + 1]) for (const c of diag) out.push({ row: r, col: c });
  return out.filter((h) => h.row >= 0 && h.row < ROWS && h.col >= 0 && h.col < COLS);
}

export function areAdjacent(a: { row: number; col: number }, b: { row: number; col: number }): boolean {
  return hexNeighbors(a.row, a.col).some((h) => h.row === b.row && h.col === b.col);
}

/** True when a lone unit on this board touches an ally (what keepLoneUnitsApart fixes) */
export function loneUnitTouchesAlly(units: ReadonlyArray<PlacedUnit>): boolean {
  return units.some(
    (u) => LONE_UNIT_IDS.has(u.champId) && units.some((o) => o !== u && areAdjacent(u, o))
  );
}

/**
 * Keep every lone unit off the hexes next to its allies, changing as little of the board as possible:
 * 1. the lone unit slides along its own row to the nearest hex with no ally around it (a front-row tank
 *    stays in front);
 * 2. else (a full row) the allies touching it step to the nearest free hex not next to it, same row first;
 * 3. else the lone unit takes the nearest isolated hex in another row.
 * A board that is already fine comes back unchanged (same objects, same order). Nothing fits (a nearly
 * full board): left as it was.
 */
export function keepLoneUnitsApart<T extends PlacedUnit>(units: ReadonlyArray<T>): T[] {
  const out = [...units];
  if (!out.some((u) => LONE_UNIT_IDS.has(u.champId))) return out;
  const key = (h: { row: number; col: number }) => `${h.row}:${h.col}`;

  for (let i = 0; i < out.length; i++) {
    const lone = out[i];
    if (!LONE_UNIT_IDS.has(lone.champId)) continue;
    const taken = new Set(out.filter((_, j) => j !== i).map(key));
    const isolated = (row: number, col: number) =>
      !taken.has(`${row}:${col}`) && hexNeighbors(row, col).every((h) => !taken.has(key(h)));
    if (isolated(lone.row, lone.col)) continue;

    const nearest = (ok: (row: number, col: number) => boolean, from: { row: number; col: number }, rows: number[]) => {
      let best: { row: number; col: number; cost: number } | null = null;
      for (const row of rows) {
        for (let col = 0; col < COLS; col++) {
          if (!ok(row, col)) continue;
          // Row distance outweighs any column move; ties go to the centre
          const cost = Math.abs(row - from.row) * 100 + Math.abs(col - from.col) * 10 + Math.abs(col - 3);
          if (!best || cost < best.cost) best = { row, col, cost };
        }
      }
      return best;
    };
    const allRows = Array.from({ length: ROWS }, (_, r) => r);

    // 1. Slide along its own row
    const sameRow = nearest(isolated, lone, [lone.row]);
    if (sameRow) {
      out[i] = { ...lone, row: sameRow.row, col: sameRow.col };
      continue;
    }

    // 2. Move the allies touching it, nearest first; all or nothing
    const touching = out
      .map((u, j) => ({ u, j }))
      .filter(({ u, j }) => j !== i && areAdjacent(u, lone));
    const moved = [...out];
    const used = new Set(out.map(key));
    let allMoved = true;
    for (const { u, j } of touching) {
      used.delete(key(u));
      const spot = nearest(
        (row, col) => !used.has(`${row}:${col}`) && !(row === lone.row && col === lone.col) && !areAdjacent({ row, col }, lone),
        u,
        allRows
      );
      if (!spot) {
        allMoved = false;
        break;
      }
      used.add(`${spot.row}:${spot.col}`);
      moved[j] = { ...u, row: spot.row, col: spot.col };
    }
    if (allMoved) {
      out.splice(0, out.length, ...moved);
      continue;
    }

    // 3. The lone unit goes to the nearest isolated hex in any row
    const anyRow = nearest(isolated, lone, allRows);
    if (anyRow) out[i] = { ...lone, row: anyRow.row, col: anyRow.col };
  }
  return out;
}
