import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACADEMY_ARENA_BOUNDS, ACADEMY_ARENA_HEIGHT, ACADEMY_ARENA_WIDTH, type ArenaPoint } from '../src/lib/roll-academy/arena-movement';
import {
  ACADEMY_ARENA_FAR_CELLS, ACADEMY_ARENA_PLAYER_CELLS, academyArenaDepth, academyArenaPointFromProjectedClient,
  projectAcademyArenaPoint, unprojectAcademyArenaPoint,
} from '../src/lib/roll-academy/arena-projection';

function closePoint(actual: ArenaPoint | null, expected: ArenaPoint) {
  assert.ok(actual);
  assert.ok(Math.abs(actual.x - expected.x) < 1e-6, `${actual.x} differs from ${expected.x}`);
  assert.ok(Math.abs(actual.y - expected.y) < 1e-6, `${actual.y} differs from ${expected.y}`);
}

test('the perspective map is invertible across the whole logical floor, including all four corners', () => {
  for (let row = 0; row <= 12; row++) {
    for (let column = 0; column <= 12; column++) {
      const point = { x: column * ACADEMY_ARENA_WIDTH / 12, y: row * ACADEMY_ARENA_HEIGHT / 12 };
      closePoint(unprojectAcademyArenaPoint(projectAcademyArenaPoint(point)), point);
    }
  }
  const farLeft = projectAcademyArenaPoint({ x: 0, y: 0 });
  const nearLeft = projectAcademyArenaPoint({ x: 0, y: ACADEMY_ARENA_HEIGHT });
  assert.ok(farLeft.x > nearLeft.x && farLeft.y < nearLeft.y);
  assert.ok(farLeft.scale < nearLeft.scale);
  assert.equal(nearLeft.scale, 1);
  assert.ok(academyArenaDepth(nearLeft.y) > academyArenaDepth(farLeft.y));
});

test('client coordinate inversion survives fractional resize and ignores areas outside the playable trapezoid', () => {
  const sample = { x: 237.14, y: 528.333 };
  const frame = projectAcademyArenaPoint(sample);
  for (const rect of [
    { left: 211.75, top: 130.24, width: 944.25, height: 392.75 },
    { left: 339.1, top: 76.44, width: 1261.42, height: 853.77 },
    { left: 14.5, top: 11.8, width: 1721.37, height: 901.1 },
  ]) {
    const at = (point: ArenaPoint) => academyArenaPointFromProjectedClient(rect.left + rect.width * point.x, rect.top + rect.height * point.y, rect);
    closePoint(at(frame), sample);
    closePoint(at(projectAcademyArenaPoint({ x: 0, y: 0 })), { x: ACADEMY_ARENA_BOUNDS.left, y: ACADEMY_ARENA_BOUNDS.top });
    assert.equal(at({ x: 0.03, y: .2 }), null);
    assert.equal(at({ x: 0.97, y: .2 }), null);
    assert.equal(at({ x: .5, y: .01 }), null);
    assert.equal(at({ x: .5, y: .98 }), null);
    assert.equal(at({ x: NaN, y: .4 }), null);
  }
  assert.equal(academyArenaPointFromProjectedClient(10, 10, { left: 0, top: 0, width: 0, height: 10 }), null);
});

function overlapsConvex(left: readonly ArenaPoint[], right: readonly ArenaPoint[]): boolean {
  for (const shape of [left, right]) {
    for (const [index, corner] of shape.entries()) {
      const next = shape[(index + 1) % shape.length];
      const axis = { x: next.y - corner.y, y: corner.x - next.x };
      const project = (point: ArenaPoint) => point.x * axis.x + point.y * axis.y;
      const a = left.map(project);
      const b = right.map(project);
      if (Math.max(...a) <= Math.min(...b) || Math.max(...b) <= Math.min(...a)) return false;
    }
  }
  return true;
}

test('projected outlines and hitbox clips agree for all 28 player cells and leave adjacent hitboxes separate', () => {
  assert.deepEqual(ACADEMY_ARENA_PLAYER_CELLS.map(cell => cell.index), Array.from({ length: 28 }, (_, index) => index));
  assert.equal(ACADEMY_ARENA_FAR_CELLS.length, 28);
  for (const [index, cell] of ACADEMY_ARENA_PLAYER_CELLS.entries()) {
    assert.ok(cell.width > 0 && cell.height > 0);
    const stylePoints = cell.clipPath.slice('polygon('.length, -1).split(', ').map(pair => pair.split(' ').map(Number.parseFloat));
    for (const [corner, [x, y]] of stylePoints.entries()) {
      closePoint({ x: cell.left + x * cell.width / 100, y: cell.top + y * cell.height / 100 }, cell.corners[corner]);
    }
    for (const neighbor of ACADEMY_ARENA_PLAYER_CELLS.slice(index + 1)) {
      assert.equal(overlapsConvex(cell.corners, neighbor.corners), false, `${cell.index} overlaps ${neighbor.index}`);
    }
  }
  const playerStart = ACADEMY_ARENA_PLAYER_CELLS[0];
  const farEnd = ACADEMY_ARENA_FAR_CELLS.at(-1)!;
  assert.ok(playerStart.center.y > farEnd.center.y && playerStart.width > farEnd.width);
  assert.ok(playerStart.top > farEnd.top + farEnd.height, 'the opposing grid ends before the player grid starts');
});
