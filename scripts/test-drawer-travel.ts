// How far a comp row's drawer animates (src/lib/ui/drawer-travel.ts): the part on screen, never the whole drawer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawerTravel } from '../src/lib/ui/drawer-travel';

test('a phone drawer taller than the screen animates to the fold only', () => {
  assert.deepEqual(drawerTravel({ opening: true, now: 0, full: 1830, top: 340, viewport: 900 }), { from: 0, to: 560 });
});

test('a drawer that fits animates to its own height', () => {
  assert.deepEqual(drawerTravel({ opening: true, now: 0, full: 400, top: 340, viewport: 900 }), { from: 0, to: 400 });
});

test('closing starts at the fold, so the edge moves from the first frame', () => {
  assert.deepEqual(drawerTravel({ opening: false, now: 1830, full: 1830, top: 340, viewport: 900 }), { from: 560, to: 0 });
});

test('a second click half way turns round from the height on screen', () => {
  assert.deepEqual(drawerTravel({ opening: false, now: 210, full: 1830, top: 340, viewport: 900 }), { from: 210, to: 0 });
  assert.deepEqual(drawerTravel({ opening: true, now: 210, full: 1830, top: 340, viewport: 900 }), { from: 210, to: 560 });
});

test('scrolled past its top, the part above the screen counts too', () => {
  assert.deepEqual(drawerTravel({ opening: false, now: 1830, full: 1830, top: -1200, viewport: 900 }), { from: 1830, to: 0 });
});

test('nothing on screen, nothing to play', () => {
  assert.equal(drawerTravel({ opening: true, now: 0, full: 1830, top: 950, viewport: 900 }), null);
});
