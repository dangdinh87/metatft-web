/**
 * Where things stand on the 1200×630 share card. Shared by the drawing (share-card.ts, on the server) and by the
 * board that assembles itself in the Share dialog while the picture is made (share-card-preview.tsx): the picture
 * then appears exactly over what is already on screen.
 */
import { champById } from '../../data/gameData';
import type { BoardUnit } from '../../types/tft';

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
/** Width of the left side, the carry's art */
export const LEFT = 384;
/** The square carry art, cropped to the left side */
export const HERO = { x: LEFT / 2 - 280, y: 0, size: 560 };
export const BOARD = { x: 408, y: 66, width: 768, height: 400, radius: 14 };
export const BOARD_ROWS = 4;
export const BOARD_COLS = 7;
export const HEX_W = 93;
/** Height of a pointy-top hexagon for its width */
export const HEX_RATIO = 1.1547;
export const HEX_H = HEX_W * HEX_RATIO;
/** The cost-coloured frame around a unit */
export const HEX_FRAME = 4;
const HEX_GAP = 5;

export const CARD_COLORS = { ink: '#0B0D12', panel: '#151922', emptyHex: '#1E232E' };

/** Centre of a board cell; row 0 is the front line, odd rows sit half a hex to the right, as in the game. */
export function cellCentre(row: number, col: number): { cx: number; cy: number } {
  const gridW = 7.5 * HEX_W + 6.5 * HEX_GAP;
  const step = 0.75 * HEX_H + HEX_GAP * 0.866;
  const gridH = HEX_H + 3 * step;
  return {
    cx: BOARD.x + (BOARD.width - gridW) / 2 + HEX_W / 2 + col * (HEX_W + HEX_GAP) + (row % 2) * ((HEX_W + HEX_GAP) / 2),
    cy: BOARD.y + (BOARD.height - gridH) / 2 + HEX_H / 2 + row * step,
  };
}

/** Whose art fills the left side: the named carry, else the unit with the most items (then stars, then cost). */
export function cardCarry(units: readonly BoardUnit[], carryId?: string): BoardUnit | undefined {
  const cost = (u: BoardUnit) => champById.get(u.champId)?.cost ?? 0;
  return (
    units.find((u) => u.champId === carryId) ??
    [...units].sort((a, b) => b.items.length - a.items.length || b.stars - a.stars || cost(b) - cost(a))[0]
  );
}
