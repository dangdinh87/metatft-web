import { ACADEMY_LOOT_PICKUP_RADIUS, stepAcademyMovement, type ArenaMovement, type ArenaPoint } from './arena-movement';
import { hashSeed, nextRandomState } from './seed';

const FLIGHT_MS = 380;
const BOUNCE_MS = 180;
const columns = [115, 265, 420, 580, 735, 885];
const rows = [115, 225, 335, 445];

export type ArenaLootKind = 'orb' | 'box' | 'armory';

export interface ArenaLootInput {
  id: string;
  kind: ArenaLootKind;
  spawnAtMs?: number;
}

export interface ArenaLootDrop {
  id: string;
  kind: ArenaLootKind;
  origin: ArenaPoint;
  position: ArenaPoint;
  spawnAtMs: number;
  restAtMs: number;
}

export interface ArenaLootPose {
  position: ArenaPoint;
  height: number;
  phase: 'waiting' | 'dropping' | 'bouncing' | 'resting';
}

export interface ArenaLootContact {
  drop: ArenaLootDrop;
  progress: number;
}

/** The exercise applies the same readiness time with or without visual effects. */
export function academyLootRestAt(spawnAtMs: number): number {
  return spawnAtMs + FLIGHT_MS + BOUNCE_MS;
}

function compareLoot(left: Pick<ArenaLootInput, 'id' | 'kind'>, right: Pick<ArenaLootInput, 'id' | 'kind'>): number {
  const a = `${left.kind}:${left.id}`;
  const b = `${right.kind}:${right.id}`;
  return a === b ? 0 : a < b ? -1 : 1;
}

/** Each seeded slot includes a small independent offset, with separation guaranteed by the grid spacing. */
export function layoutAcademyLoot(seed: string, inputs: readonly ArenaLootInput[]): ArenaLootDrop[] {
  if (inputs.length === 0) return [];
  let random = hashSeed(`${seed}:arena-loot:v1`);
  const sample = () => {
    random = nextRandomState(random);
    return random / 0x100000000;
  };
  // Small batches leave wide gaps. Unusual large custom batches get a denser, bounded layout.
  const columnCount = Math.max(columns.length, Math.ceil(Math.sqrt(inputs.length * 1.5)));
  const rowCount = Math.max(rows.length, Math.ceil(inputs.length / columnCount));
  const xs = columnCount === columns.length ? columns : Array.from({ length: columnCount }, (_, i) => 115 + 770 * i / (columnCount - 1));
  const ys = rowCount === rows.length ? rows : Array.from({ length: rowCount }, (_, i) => 115 + 330 * i / (rowCount - 1));
  const jitterX = Math.min(16, (xs[1] - xs[0]) / 8);
  const jitterY = Math.min(11, (ys[1] - ys[0]) / 8);
  const points = ys.flatMap(y => xs.map(x => ({ x, y })));
  for (let index = points.length - 1; index > 0; index--) {
    const other = Math.floor(sample() * (index + 1));
    [points[index], points[other]] = [points[other], points[index]];
  }

  const sorted = [...inputs].sort(compareLoot);
  const seen = new Set<string>();
  return sorted.map(({ id, kind, spawnAtMs = 0 }, index) => {
    const key = `${kind}:${id}`;
    if (!id || (kind !== 'orb' && kind !== 'box' && kind !== 'armory') || seen.has(id)
      || !Number.isSafeInteger(spawnAtMs) || spawnAtMs < 0 || !Number.isSafeInteger(academyLootRestAt(spawnAtMs))) {
      throw new RangeError(`Invalid or duplicate arena loot drop: ${key}`);
    }
    seen.add(id);
    const base = points[index];
    const position = { x: base.x + (sample() * 2 - 1) * jitterX, y: base.y + (sample() * 2 - 1) * jitterY };
    const origin = { x: 500 + (sample() * 2 - 1) * 80, y: 58 + sample() * 24 };
    return { id, kind, origin, position, spawnAtMs, restAtMs: academyLootRestAt(spawnAtMs) };
  });
}

function pointBetween(from: ArenaPoint, to: ArenaPoint, progress: number): ArenaPoint {
  return { x: from.x + (to.x - from.x) * progress, y: from.y + (to.y - from.y) * progress };
}

export function getAcademyLootPose(drop: ArenaLootDrop, elapsedMs: number): ArenaLootPose {
  if (!Number.isFinite(elapsedMs) || elapsedMs < drop.spawnAtMs) return { position: drop.origin, height: 0, phase: 'waiting' };
  const age = elapsedMs - drop.spawnAtMs;
  if (age < FLIGHT_MS) {
    const progress = age / FLIGHT_MS;
    return { position: pointBetween(drop.origin, drop.position, progress), height: 55 * 4 * progress * (1 - progress), phase: 'dropping' };
  }
  if (elapsedMs < drop.restAtMs) {
    const progress = (age - FLIGHT_MS) / BOUNCE_MS;
    return { position: drop.position, height: 14 * 4 * progress * (1 - progress), phase: 'bouncing' };
  }
  return { position: drop.position, height: 0, phase: 'resting' };
}

function contactProgress(from: ArenaPoint, to: ArenaPoint, center: ArenaPoint): number | undefined {
  const x = from.x - center.x;
  const y = from.y - center.y;
  const offset = x * x + y * y - ACADEMY_LOOT_PICKUP_RADIUS ** 2;
  if (offset <= 0) return 0;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return undefined;
  const halfB = dx * x + dy * y;
  if (halfB >= 0) return undefined;
  const discriminant = halfB * halfB - lengthSq * offset;
  if (discriminant < 0) return undefined;
  const enter = (-halfB - Math.sqrt(discriminant)) / lengthSq;
  return enter >= 0 && enter <= 1 ? enter : undefined;
}

/** Return all first contacts in travel order. Sweeps are clipped to each drop's resting time. */
export function findAcademyLootContacts(
  drops: readonly ArenaLootDrop[], from: ArenaPoint, to: ArenaPoint, elapsedMs: number, sinceMs = elapsedMs,
  trajectory?: { movement: ArenaMovement; deltaMs: number },
): ArenaLootContact[] {
  if (![from.x, from.y, to.x, to.y, elapsedMs, sinceMs].every(Number.isFinite) || sinceMs > elapsedMs) return [];
  const contacts: ArenaLootContact[] = [];
  const travel = Math.hypot(to.x - from.x, to.y - from.y);
  for (const drop of drops) {
    if (elapsedMs < drop.restAtMs) continue;
    const settledDuringFrame = drop.restAtMs > sinceMs;
    const timeFraction = settledDuringFrame ? (drop.restAtMs - sinceMs) / (elapsedMs - sinceMs) : 0;
    const start = trajectory && settledDuringFrame
      ? stepAcademyMovement(trajectory.movement, trajectory.deltaMs * timeFraction).position
      : pointBetween(from, to, timeFraction);
    const relative = contactProgress(start, to, drop.position);
    if (relative === undefined) continue;
    const progress = travel > 0 ? Math.min(1, Math.hypot(start.x - from.x, start.y - from.y) / travel) : 0;
    contacts.push({ drop, progress: progress + relative * (1 - progress) });
  }
  return contacts.sort((left, right) => left.progress - right.progress || compareLoot(left.drop, right.drop));
}
