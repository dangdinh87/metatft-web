export const ACADEMY_ARENA_WIDTH = 1000;
export const ACADEMY_ARENA_HEIGHT = 640;
export const ACADEMY_LOOT_PICKUP_RADIUS = 44;

export const ACADEMY_ARENA_BOUNDS = { left: 40, right: 960, top: 35, bottom: 600 } as const;
const START = { x: 500, y: 575 } as const;
const MAX_SPEED = 570;
const ACCELERATION = 3000;
const BRAKING = 3300;
const TURN_DURATION_MS = 110;
const EPSILON = 1e-6;

export interface ArenaPoint {
  x: number;
  y: number;
}

export interface ArenaMovement {
  position: ArenaPoint;
  target: ArenaPoint;
  facing: number;
  speed: number;
  phase: 'idle' | 'running' | 'turning' | 'stopping';
  turnRemainingMs: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function clampAcademyArenaPoint(point: ArenaPoint): ArenaPoint {
  return {
    x: clamp(Number.isFinite(point.x) ? point.x : START.x, ACADEMY_ARENA_BOUNDS.left, ACADEMY_ARENA_BOUNDS.right),
    y: clamp(Number.isFinite(point.y) ? point.y : START.y, ACADEMY_ARENA_BOUNDS.top, ACADEMY_ARENA_BOUNDS.bottom),
  };
}

export function academyArenaPointFromClient(clientX: number, clientY: number, rect: {
  left: number; top: number; width: number; height: number;
}): ArenaPoint | null {
  if (![clientX, clientY, rect.left, rect.top, rect.width, rect.height].every(Number.isFinite) || rect.width <= 0 || rect.height <= 0) return null;
  const x = (clientX - rect.left) / rect.width;
  const y = (clientY - rect.top) / rect.height;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return clampAcademyArenaPoint({ x: x * ACADEMY_ARENA_WIDTH, y: y * ACADEMY_ARENA_HEIGHT });
}

export function createAcademyMovement(start: ArenaPoint = START): ArenaMovement {
  const position = clampAcademyArenaPoint(start);
  return { position, target: position, facing: -Math.PI / 2, speed: 0, phase: 'idle', turnRemainingMs: 0 };
}

export function stopAcademyMovement(state: ArenaMovement): ArenaMovement {
  if (state.phase === 'idle') return state;
  return { ...state, target: state.position, speed: 0, phase: 'idle', turnRemainingMs: 0 };
}

export function setAcademyMovementTarget(state: ArenaMovement, destination: ArenaPoint): ArenaMovement {
  if (!Number.isFinite(destination.x) || !Number.isFinite(destination.y)) return state;
  const target = clampAcademyArenaPoint(destination);
  if (Math.hypot(target.x - state.target.x, target.y - state.target.y) < EPSILON) return state;
  const dx = target.x - state.position.x;
  const dy = target.y - state.position.y;
  if (Math.hypot(dx, dy) < EPSILON) return stopAcademyMovement(state);
  const facing = Math.atan2(dy, dx);
  const turn = Math.acos(clamp(Math.cos(facing - state.facing), -1, 1));
  const turnRemainingMs = state.speed > 0 && turn >= Math.PI / 4 ? TURN_DURATION_MS : state.turnRemainingMs;
  return { ...state, target, facing, phase: turnRemainingMs > 0 ? 'turning' : 'running', turnRemainingMs };
}

/** Integrate the acceleration, cruise and braking portions analytically along the current heading. */
export function stepAcademyMovement(state: ArenaMovement, deltaMs: number): ArenaMovement {
  if (state.phase === 'idle' || !Number.isFinite(deltaMs) || deltaMs <= 0) return state;
  const dx = state.target.x - state.position.x;
  const dy = state.target.y - state.position.y;
  const distance = Math.hypot(dx, dy);
  if (distance < EPSILON) return stopAcademyMovement(state);

  const elapsed = deltaMs / 1000;
  const initialSpeed = state.speed;
  // A newly chosen nearby point may be inside the previous braking distance.
  const braking = Math.max(BRAKING, (initialSpeed ** 2) / (2 * distance));
  const peak = Math.max(initialSpeed, Math.min(MAX_SPEED, Math.sqrt(
    (2 * ACCELERATION * braking * distance + braking * initialSpeed ** 2) / (ACCELERATION + braking),
  )));
  const accelerationTime = (peak - initialSpeed) / ACCELERATION;
  const accelerationDistance = (peak ** 2 - initialSpeed ** 2) / (2 * ACCELERATION);
  const cruiseDistance = Math.max(0, distance - accelerationDistance - peak ** 2 / (2 * braking));
  const cruiseTime = cruiseDistance / peak;
  const brakeStarts = accelerationTime + cruiseTime;
  const duration = brakeStarts + peak / braking;
  if (elapsed >= duration - EPSILON) {
    return { ...state, position: state.target, speed: 0, phase: 'idle', turnRemainingMs: 0 };
  }

  const accelerating = Math.min(elapsed, accelerationTime);
  const cruising = clamp(elapsed - accelerationTime, 0, cruiseTime);
  const slowing = Math.max(0, elapsed - brakeStarts);
  const covered = accelerating * (initialSpeed + accelerating * ACCELERATION / 2)
    + cruising * peak + slowing * (peak - slowing * braking / 2);
  const speed = slowing > 0 ? peak - slowing * braking : initialSpeed + accelerating * ACCELERATION;
  const turnRemainingMs = Math.max(0, state.turnRemainingMs - deltaMs);
  return {
    ...state,
    position: clampAcademyArenaPoint({
      x: state.position.x + dx * covered / distance,
      y: state.position.y + dy * covered / distance,
    }),
    speed,
    phase: turnRemainingMs > 0 ? 'turning' : elapsed >= brakeStarts ? 'stopping' : 'running',
    turnRemainingMs,
  };
}
