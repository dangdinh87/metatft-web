import { ACADEMY_ARENA_HEIGHT, ACADEMY_ARENA_WIDTH, clampAcademyArenaPoint, type ArenaPoint } from './arena-movement';

const CAMERA = { top: 0.045, height: 0.91, nearWidth: 0.98, perspective: 0.38 } as const;
const NEAR_FACTOR = 1 - CAMERA.perspective;
const EPSILON = 1e-8;

export interface ArenaScreenPoint extends ArenaPoint {
  /** Projected object scale, with the near edge of the arena as 1. */
  scale: number;
}

/** Ground position in normalized screen coordinates, independent of viewport size. */
export function projectAcademyArenaPoint(point: ArenaPoint): ArenaScreenPoint {
  const v = point.y / ACADEMY_ARENA_HEIGHT;
  const scale = NEAR_FACTOR / (1 - CAMERA.perspective * v);
  return {
    x: 0.5 + (point.x / ACADEMY_ARENA_WIDTH - 0.5) * CAMERA.nearWidth * scale,
    y: CAMERA.top + CAMERA.height * v * scale,
    scale,
  };
}

/** The exact inverse on the visible floor. Points outside its trapezoid are ignored. */
export function unprojectAcademyArenaPoint(point: ArenaPoint): ArenaPoint | null {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const t = (point.y - CAMERA.top) / CAMERA.height;
  if (t < -EPSILON || t > 1 + EPSILON) return null;
  const v = t / (NEAR_FACTOR + CAMERA.perspective * t);
  const scale = NEAR_FACTOR / (1 - CAMERA.perspective * v);
  const u = 0.5 + (point.x - 0.5) / (CAMERA.nearWidth * scale);
  if (u < -EPSILON || u > 1 + EPSILON) return null;
  return {
    x: Math.max(0, Math.min(1, u)) * ACADEMY_ARENA_WIDTH,
    y: Math.max(0, Math.min(1, v)) * ACADEMY_ARENA_HEIGHT,
  };
}

export function academyArenaPointFromProjectedClient(clientX: number, clientY: number, rect: {
  left: number; top: number; width: number; height: number;
}): ArenaPoint | null {
  if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height) || rect.width <= 0 || rect.height <= 0) return null;
  const point = unprojectAcademyArenaPoint({ x: (clientX - rect.left) / rect.width, y: (clientY - rect.top) / rect.height });
  return point && clampAcademyArenaPoint(point);
}

export function academyArenaDepth(screenY: number): number {
  return 10 + Math.round(1000 * screenY);
}

const HEX_X = 54;
const farRows = [101, 152, 203, 254];
const boardRows = [341, 416, 491, 566];

function arenaRows(rows: readonly number[], staggerStart: number, halfHeight: number) {
  const hexCorners = [
    { x: 0, y: -halfHeight }, { x: HEX_X, y: -halfHeight / 2 }, { x: HEX_X, y: halfHeight / 2 },
    { x: 0, y: halfHeight }, { x: -HEX_X, y: halfHeight / 2 }, { x: -HEX_X, y: -halfHeight / 2 },
  ];
  return rows.flatMap((y, row) => Array.from({ length: 7 }, (_, column) => {
    const x = ACADEMY_ARENA_WIDTH / 2 + (column - 3) * 114 + ((row + staggerStart) % 2 ? 28.5 : -28.5);
    const center = projectAcademyArenaPoint({ x, y });
    const corners = hexCorners.map(offset => projectAcademyArenaPoint({ x: x + offset.x, y: y + offset.y }));
    const left = Math.min(...corners.map(point => point.x));
    const top = Math.min(...corners.map(point => point.y));
    const width = Math.max(...corners.map(point => point.x)) - left;
    const height = Math.max(...corners.map(point => point.y)) - top;
    const clipPath = `polygon(${corners.map(point => `${100 * (point.x - left) / width}% ${100 * (point.y - top) / height}%`).join(', ')})`;
    return { index: row * 7 + column, center, corners, left, top, width, height, clipPath };
  }));
}

export const ACADEMY_ARENA_PLAYER_CELLS = arenaRows(boardRows, 0, 47);
export const ACADEMY_ARENA_FAR_CELLS = arenaRows(farRows, 1, 32);
