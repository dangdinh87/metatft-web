/**
 * Board positions from TFT Academy's guides (Định 13/12/2026: "sửa vị trí tướng cho đúng", source chosen:
 * TFT Academy). Riot's match data has no hex positions, so ours were guessed from attack range: assassins
 * (Evelynn, Pyke, Akali) stood in the middle rows instead of the back corners they jump from. A comp whose
 * lineup matches an Academy guide (same rule as the S+ vote mapping: ≥ 5 shared champions and ≥ 60% of
 * the smaller lineup) takes the hex of every champion that guide places; its other units keep their hex
 * when it is free, else move to the nearest free one. Lone-unit rules (Emo) and ranged heroes (Olaf's Hero Augment
 * marksman, ranged-hero-positioning.ts) run after, as everywhere.
 * Only positions are taken from the guide: never its text, tiers, items or augments.
 */
import type { BoardUnit, MetaComp } from '../../types/tft';
import { keepLoneUnitsApart } from '../lone-unit-positioning';
import { isDamageItem } from '../hero-augment';
import { keepRangedHeroesBack } from '../ranged-hero-positioning';
import type { ArchetypeFrame } from './archetype-merge';
import { compTokens, lineupOverlap } from './consensus-splus-scoring';
import { championToken } from './external-tier-sources';

const ROWS = 4;
const COLS = 7;

/** The Academy guide with a board whose lineup matches the comp best, or undefined */
export function referenceFrame(comp: Pick<MetaComp, 'units'>, frames: readonly ArchetypeFrame[] | undefined): ArchetypeFrame | undefined {
  const tokens = compTokens(comp);
  let best: ArchetypeFrame | undefined;
  let bestOverlap = 0;
  for (const f of frames ?? []) {
    if (!f.board) continue;
    const o = lineupOverlap(tokens, f.units);
    if (o > bestOverlap) {
      best = f;
      bestOverlap = o;
    }
  }
  return best;
}

/** Nearest free hex to (row, col): same row first, then the rows closest to it */
function nearestFree(row: number, col: number, taken: Set<string>): { row: number; col: number } {
  const rows = [...Array(ROWS).keys()].sort((a, b) => Math.abs(a - row) - Math.abs(b - row) || b - a);
  for (const r of rows) {
    const cols = [...Array(COLS).keys()].sort((a, b) => Math.abs(a - col) - Math.abs(b - col) || a - b);
    for (const c of cols) if (!taken.has(`${r}:${c}`)) return { row: r, col: c };
  }
  return { row, col };
}

/** Units laid out on `board` (token → hex index); units it does not place keep or move next to their hex */
export function applyReferenceBoard<T extends BoardUnit>(units: readonly T[], board: Readonly<Record<string, number>>): T[] {
  const taken = new Set<string>();
  const placed = units.map((u) => {
    const idx = board[championToken(u.champId)];
    if (idx === undefined) return null;
    const pos = { row: Math.floor(idx / COLS), col: idx % COLS };
    const key = `${pos.row}:${pos.col}`;
    if (taken.has(key)) return null;
    taken.add(key);
    return { ...u, ...pos };
  });
  // Units the guide does not place: their own hex if still free, else the nearest free one
  const out = units.map((u, i) => {
    if (placed[i]) return placed[i]!;
    const pos = taken.has(`${u.row}:${u.col}`) ? nearestFree(u.row, u.col, taken) : { row: u.row, col: u.col };
    taken.add(`${pos.row}:${pos.col}`);
    return { ...u, ...pos };
  });
  // A guide built around the base kit puts Olaf in front as a tank; on his Hero Augment he is a ranged marksman
  return keepLoneUnitsApart(keepRangedHeroesBack(out, isDamageItem));
}

/** Comps laid out on their matching Academy board; curated comps keep their hand-set board */
export function applyReferenceBoards<T extends MetaComp>(comps: readonly T[], frames: readonly ArchetypeFrame[] | undefined): T[] {
  if (!frames?.some((f) => f.board)) return [...comps];
  return comps.map((c) => {
    if (c.curated) return c;
    const f = referenceFrame(c, frames);
    return f?.board ? { ...c, units: applyReferenceBoard(c.units, f.board) } : c;
  });
}
