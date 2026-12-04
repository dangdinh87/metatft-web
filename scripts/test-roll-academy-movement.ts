import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  academyArenaPointFromClient, ACADEMY_ARENA_BOUNDS, ACADEMY_LOOT_PICKUP_RADIUS, clampAcademyArenaPoint,
  createAcademyMovement, setAcademyMovementTarget, stepAcademyMovement, stopAcademyMovement,
} from '../src/lib/roll-academy/arena-movement';
import { academyLootRestAt, findAcademyLootContacts, getAcademyLootPose, layoutAcademyLoot } from '../src/lib/roll-academy/arena-loot';
import type { ArenaLootDrop, ArenaLootInput } from '../src/lib/roll-academy/arena-loot';
import type { ArenaPoint } from '../src/lib/roll-academy/arena-movement';

function close(left: number, right: number, tolerance = 1e-6): void {
  assert.ok(Math.abs(left - right) < tolerance, `Expected ${left} within ${tolerance} of ${right}`);
}

function within(point: ArenaPoint) {
  assert.deepEqual(point, clampAcademyArenaPoint(point));
}

test('logical input maps independent of fullscreen size and rejects coordinates off the gameplay surface', () => {
  const first = { left: 25, top: 200, width: 500, height: 250 };
  const resized = { left: 5, top: 24, width: 1000, height: 720 };
  const a = academyArenaPointFromClient(150, 300, first);
  const b = academyArenaPointFromClient(255, 312, resized);
  assert.deepEqual(a, { x: 250, y: 256 });
  assert.deepEqual(b, a);
  assert.equal(academyArenaPointFromClient(150, 199, first), null);
  assert.equal(academyArenaPointFromClient(999, 312, first), null);
  assert.equal(academyArenaPointFromClient(25, 200, { ...first, width: 0 }), null);
  assert.equal(academyArenaPointFromClient(NaN, 200, first), null);
  assert.deepEqual(academyArenaPointFromClient(25, 200, first), { x: ACADEMY_ARENA_BOUNDS.left, y: ACADEMY_ARENA_BOUNDS.top });
});

test('movement is continuous, frame independent across acceleration and braking, and stops at exact unclipped target', () => {
  const initial = createAcademyMovement({ x: 90, y: 140 });
  const destination = { x: 818.75, y: 473.11 };
  const moving = setAcademyMovementTarget(initial, destination);
  assert.equal(moving.position, initial.position);
  assert.equal(moving.phase, 'running');
  for (const absolute of [28, 190, 940, 1523, 1711, 2000, 3000]) {
    const once = stepAcademyMovement(moving, absolute);
    const portions = [absolute * .09, absolute * .22, absolute * .15, absolute * .54];
    const partitioned = portions.reduce(stepAcademyMovement, moving);
    close(once.position.x, partitioned.position.x);
    close(once.position.y, partitioned.position.y);
    close(once.speed, partitioned.speed);
    assert.equal(once.phase, partitioned.phase);
    within(once.position);
  }
  const early = stepAcademyMovement(moving, 100);
  const cruising = stepAcademyMovement(moving, 900);
  const braking = stepAcademyMovement(moving, 1540);
  assert.ok(early.position.x > initial.position.x && early.position.x < destination.x);
  assert.ok(early.position.y > initial.position.y && early.position.y < destination.y);
  assert.ok(early.speed > 0 && early.speed < cruising.speed);
  assert.ok(braking.speed > 0 && braking.speed < cruising.speed);
  assert.equal(braking.phase, 'stopping');
  const arrived = stepAcademyMovement(moving, 5000);
  assert.deepEqual(arrived.position, destination);
  assert.equal(arrived.speed, 0);
  assert.equal(arrived.phase, 'idle');
});

test('mid-path commands turn immediately, can stop safely at a nearby destination, and stay in bounds', () => {
  const moving = setAcademyMovementTarget(createAcademyMovement({ x: 500, y: 300 }), { x: 910, y: 400 });
  const forward = stepAcademyMovement(moving, 300);
  const reversed = setAcademyMovementTarget(forward, { x: -100, y: 280 });
  assert.equal(reversed.position, forward.position);
  assert.equal(reversed.phase, 'turning');
  assert.ok(reversed.facing < 0);
  assert.equal(reversed.target.x, ACADEMY_ARENA_BOUNDS.left);
  const smallStep = stepAcademyMovement(reversed, 16);
  assert.ok(smallStep.position.x < forward.position.x);
  assert.ok(smallStep.position.x > reversed.target.x);
  assert.equal(smallStep.phase, 'turning');
  const bounded = stepAcademyMovement(reversed, 5000);
  assert.deepEqual(bounded.position, reversed.target);
  const nearby = { x: forward.position.x - 1, y: forward.position.y };
  const near = setAcademyMovementTarget(forward, nearby);
  assert.deepEqual(stepAcademyMovement(near, 16).position, nearby);
  assert.equal(stepAcademyMovement(near, 16).speed, 0);
  const stopped = stopAcademyMovement(smallStep);
  assert.equal(stopped.position, smallStep.position);
  assert.equal(stepAcademyMovement(stopped, 16), stopped);
  assert.equal(setAcademyMovementTarget(forward, { x: NaN, y: 10 }), forward);
  assert.equal(stepAcademyMovement(forward, -1), forward);
  assert.equal(stepAcademyMovement(forward, Infinity), forward);
});

test('fixed-stage layout is seeded, spaced, inside bounds and independent of schedule order', () => {
  const inputs: ArenaLootInput[] = Array.from({ length: 24 }, (_, index) => ({
    kind: index % 3 === 0 ? 'orb' : index % 3 === 1 ? 'box' : 'armory', id: `drop-${index}`, spawnAtMs: index * 60,
  }));
  const layout = layoutAcademyLoot('layout', inputs);
  assert.deepEqual(layout, layoutAcademyLoot('layout', [...inputs].reverse()));
  assert.notDeepEqual(layout, layoutAcademyLoot('another-seed', inputs));
  const restaged = layoutAcademyLoot('layout', inputs.map(input => ({ ...input, spawnAtMs: 9000 })));
  assert.deepEqual(layout.map(drop => drop.position), restaged.map(drop => drop.position));
  assert.ok(layout.every(drop => drop.restAtMs === academyLootRestAt(drop.spawnAtMs)));
  const start = createAcademyMovement().position;
  for (const [index, drop] of layout.entries()) {
    within(drop.position);
    within(drop.origin);
    assert.ok(Math.hypot(drop.position.x - start.x, drop.position.y - start.y) > ACADEMY_LOOT_PICKUP_RADIUS);
    for (const other of layout.slice(index + 1)) {
      assert.ok(Math.hypot(drop.position.x - other.position.x, drop.position.y - other.position.y) >= ACADEMY_LOOT_PICKUP_RADIUS * 2);
    }
  }
  assert.equal(layoutAcademyLoot('heavy', Array.from({ length: 45 }, (_, n) => ({ id: `${n}`, kind: 'box' }))).length, 45);
  assert.throws(() => layoutAcademyLoot('duplicate', [inputs[0], inputs[0]]), /duplicate arena loot/);
  assert.throws(() => layoutAcademyLoot('duplicate-kind', [inputs[0], { ...inputs[0], kind: 'armory' }]), /duplicate arena loot/);
  assert.throws(() => layoutAcademyLoot('late', [{ ...inputs[0], spawnAtMs: Infinity }]), /invalid or duplicate arena loot/i);
});

test('loot flies and bounces before its resting timestamp without accepting premature contact', () => {
  const [drop] = layoutAcademyLoot('flight', [{ id: 'a', kind: 'orb', spawnAtMs: 1000 }]);
  const pose = (time: number) => getAcademyLootPose(drop, time);
  assert.deepEqual(pose(999), { phase: 'waiting', position: drop.origin, height: 0 });
  assert.deepEqual(pose(1000), { phase: 'dropping', position: drop.origin, height: 0 });
  const flight = pose(1190);
  assert.equal(flight.phase, 'dropping');
  close(flight.height, 55);
  within(flight.position);
  assert.equal(pose(1380).phase, 'bouncing');
  close(pose(1470).height, 14);
  assert.deepEqual(findAcademyLootContacts([drop], drop.position, drop.position, drop.restAtMs - 1), []);
  assert.deepEqual(pose(drop.restAtMs), { phase: 'resting', position: drop.position, height: 0 });
  assert.deepEqual(findAcademyLootContacts([drop], drop.position, drop.position, drop.restAtMs), [{ drop, progress: 0 }]);
});

function fixtureDrop(id: string, x: number, y: number, restAtMs = 700): ArenaLootDrop {
  return { id, kind: 'orb', origin: { x: 500, y: 58 }, position: { x, y }, spawnAtMs: restAtMs - 560, restAtMs };
}

test('a frame sweep detects every crossing in actual travel order and respects inclusive radius', () => {
  const from = { x: 100, y: 200 };
  const to = { x: 900, y: 200 };
  const near = fixtureDrop('z', 220, 200);
  const tangent = fixtureDrop('b', 400, 200 + ACADEMY_LOOT_PICKUP_RADIUS);
  const miss = fixtureDrop('not-collected', 420, 200 + ACADEMY_LOOT_PICKUP_RADIUS + 1);
  const far = fixtureDrop('a', 700, 200);
  const drops = [far, miss, tangent, near];
  const contacts = findAcademyLootContacts(drops, from, to, 1500, 800);
  assert.deepEqual(contacts.map(hit => hit.drop), [near, tangent, far]);
  close(contacts[0].progress, (220 - ACADEMY_LOOT_PICKUP_RADIUS - 100) / 800);
  assert.deepEqual(findAcademyLootContacts(drops, to, from, 1500, 800).map(hit => hit.drop), [far, tangent, near]);
  const at = { x: near.position.x, y: near.position.y + ACADEMY_LOOT_PICKUP_RADIUS };
  assert.equal(findAcademyLootContacts(drops, at, at, 1500)[0].drop, near);
  assert.deepEqual(findAcademyLootContacts(drops, at, at, 800, 900), []);
});

test('readiness clips a swept segment and analytic motion can distinguish passing before landing', () => {
  const from = { x: 100, y: 200 };
  const to = { x: 900, y: 200 };
  const late = fixtureDrop('late', 250, 200, 1250);
  const here = fixtureDrop('here', 483, 200, 1250);
  const early = fixtureDrop('early', 315, 200, 900);
  const readyOnExit = fixtureDrop('edge', 900 - ACADEMY_LOOT_PICKUP_RADIUS, 200, 1500);
  assert.deepEqual(findAcademyLootContacts([late, here, early, readyOnExit], from, to, 1500, 1000).map(hit => hit.drop), [early, here, readyOnExit]);
  const path = setAcademyMovementTarget(createAcademyMovement(from), to);
  const next = stepAcademyMovement(path, 2000);
  const settling = fixtureDrop('pre-landing', 620, 200, 1400);
  assert.deepEqual(findAcademyLootContacts([settling], from, next.position, 2000, 0).map(hit => hit.drop), [settling]);
  assert.deepEqual(findAcademyLootContacts([settling], from, next.position, 2000, 0, { movement: path, deltaMs: 2000 }), []);
});
