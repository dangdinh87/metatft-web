import { memo, useId, type CSSProperties } from 'react';
import { ACADEMY_ARENA_HEIGHT, ACADEMY_ARENA_WIDTH, type ArenaPoint } from '../../lib/roll-academy/arena-movement';
import { ACADEMY_ARENA_FAR_CELLS, ACADEMY_ARENA_PLAYER_CELLS, academyArenaDepth, projectAcademyArenaPoint } from '../../lib/roll-academy/arena-projection';

const percent = (value: number) => `${100 * value}%`;
const svgPoints = (points: readonly ArenaPoint[]) => points.map(({ x, y }) => `${x * ACADEMY_ARENA_WIDTH},${y * ACADEMY_ARENA_HEIGHT}`).join(' ');

function floorShape(points: readonly (readonly [number, number])[]) {
  return svgPoints(points.map(([x, y]) => projectAcademyArenaPoint({ x, y })));
}

export const ACADEMY_BOARD_VIEW = ACADEMY_ARENA_PLAYER_CELLS.map(cell => ({
  center: cell.center,
  hitbox: {
    left: percent(cell.left), top: percent(cell.top), width: percent(cell.width), height: percent(cell.height), clipPath: cell.clipPath,
  } satisfies CSSProperties,
  actor: {
    left: percent(cell.center.x), top: percent(cell.center.y), width: `min(${percent(cell.width * 0.58)}, 8.2vh, 74px)`,
    zIndex: academyArenaDepth(cell.center.y),
  } satisfies CSSProperties,
}));

const near = floorShape([[108, 292], [888, 292], [943, 342], [955, 548], [890, 620], [119, 620], [46, 548], [57, 355]]);
const far = floorShape([[163, 23], [835, 23], [923, 92], [928, 223], [886, 283], [111, 283], [66, 224], [85, 96]]);
const farBench = Array.from({ length: 9 }, (_, index) => {
  const x = 500 + (index - 4) * 77;
  return {
    x,
    base: floorShape([[x - 27, 44], [x - 17, 36], [x + 17, 36], [x + 27, 44], [x + 27, 51], [x + 17, 59], [x - 17, 59], [x - 27, 51]]),
    face: floorShape([[x - 25, 39], [x - 15, 32], [x + 15, 32], [x + 25, 39], [x + 25, 46], [x + 15, 53], [x - 15, 53], [x - 25, 46]]),
  };
});

/** The cell outlines and hitboxes use the same already-projected corner sets. */
export const AcademyPerspectiveFloor = memo(function AcademyPerspectiveFloor() {
  const paint = useId();
  const farPaint = `${paint}-far`;
  const nearPaint = `${paint}-near`;
  return <svg className="ra4-plane" viewBox={`0 0 ${ACADEMY_ARENA_WIDTH} ${ACADEMY_ARENA_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id={farPaint} x1="0" y1="0" x2="0" y2="1">
        <stop className="ra4-far-shade" offset="0" />
        <stop className="ra4-floor-clear" offset="1" />
      </linearGradient>
      <linearGradient id={nearPaint} x1="0" y1="0" x2="0" y2="1">
        <stop className="ra4-floor-clear" offset="0" />
        <stop className="ra4-near-shade" offset="1" />
      </linearGradient>
    </defs>
    <polygon className="ra4-plane-far" points={far} fill={`url(#${farPaint})`} />
    <polygon className="ra4-plane-near" points={near} fill={`url(#${nearPaint})`} />
    {farBench.map((plinth, index) => <g key={plinth.x} className="ra4-far-plinth" data-opponent-bench={index}>
      <polygon className="ra4-far-plinth-base" points={plinth.base} />
      <polygon className="ra4-far-plinth-face" points={plinth.face} vectorEffect="non-scaling-stroke" />
    </g>)}
    {ACADEMY_ARENA_FAR_CELLS.map(cell => <polygon key={cell.index} className="ra4-hex ra4-hex-opponent"
      points={svgPoints(cell.corners)} vectorEffect="non-scaling-stroke" />)}
    {ACADEMY_ARENA_PLAYER_CELLS.map(cell => <polygon key={cell.index} className="ra4-hex ra4-hex-player"
      points={svgPoints(cell.corners)} vectorEffect="non-scaling-stroke" />)}
  </svg>;
});
