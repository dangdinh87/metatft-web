import { memo, type CSSProperties } from 'react';
import { ACADEMY_ARENA_HEIGHT, ACADEMY_ARENA_WIDTH, type ArenaPoint } from '../../lib/roll-academy/arena-movement';
import { ACADEMY_ARENA_FAR_CELLS, ACADEMY_ARENA_PLAYER_CELLS, academyArenaDepth, projectAcademyArenaPoint } from '../../lib/roll-academy/arena-projection';

const percent = (value: number) => `${100 * value}%`;
const svgPoints = (points: readonly ArenaPoint[]) => points.map(({ x, y }) => `${x * ACADEMY_ARENA_WIDTH},${y * ACADEMY_ARENA_HEIGHT}`).join(' ');

function floorShape(left: number, right: number, top: number, bottom: number) {
  return svgPoints([
    { x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom },
  ].map(projectAcademyArenaPoint));
}

export const ACADEMY_BOARD_VIEW = ACADEMY_ARENA_PLAYER_CELLS.map(cell => ({
  center: cell.center,
  hitbox: {
    left: percent(cell.left), top: percent(cell.top), width: percent(cell.width), height: percent(cell.height), clipPath: cell.clipPath,
  } satisfies CSSProperties,
  actor: {
    left: percent(cell.center.x), top: percent(cell.center.y), width: percent(cell.width * 0.68),
    zIndex: academyArenaDepth(cell.center.y),
  } satisfies CSSProperties,
}));

const floor = floorShape(0, ACADEMY_ARENA_WIDTH, 0, ACADEMY_ARENA_HEIGHT);
const near = floorShape(26, ACADEMY_ARENA_WIDTH - 26, 291, ACADEMY_ARENA_HEIGHT - 12);
const trim = floorShape(21, ACADEMY_ARENA_WIDTH - 21, 284, 286);
const far = floorShape(26, ACADEMY_ARENA_WIDTH - 26, 13, 280);

/** The cell outlines and hitboxes use the same already-projected corner sets. */
export const AcademyPerspectiveFloor = memo(function AcademyPerspectiveFloor() {
  return <svg className="ra4-plane" viewBox={`0 0 ${ACADEMY_ARENA_WIDTH} ${ACADEMY_ARENA_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
    <polygon className="ra4-plane-edge" points={floor} />
    <polygon className="ra4-plane-far" points={far} />
    <polygon className="ra4-plane-near" points={near} />
    <polygon className="ra4-plane-seam" points={trim} />
    {ACADEMY_ARENA_FAR_CELLS.map(cell => <polygon key={cell.index} className="ra4-hex ra4-hex-opponent"
      points={svgPoints(cell.corners)} vectorEffect="non-scaling-stroke" />)}
    {ACADEMY_ARENA_PLAYER_CELLS.map(cell => <polygon key={cell.index} className="ra4-hex ra4-hex-player"
      points={svgPoints(cell.corners)} vectorEffect="non-scaling-stroke" />)}
  </svg>;
});
