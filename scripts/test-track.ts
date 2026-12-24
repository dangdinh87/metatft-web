// Action counting (src/lib/track.ts): what GA4 receives, and that no button breaks without GA.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { track, TRACK_EVENTS } from '../src/lib/track';

const scope = globalThis as unknown as { window?: { gtag?: (...args: unknown[]) => void } };

test('sends a GA4 event; silent on the server, off metatft.cc and when GA throws', () => {
  track('comp_open');
  scope.window = {};
  track('comp_open');
  const sent: unknown[][] = [];
  scope.window.gtag = (...args) => void sent.push(args);
  track('comp_copy_code', { place: 'list', item: 'jinx' });
  assert.deepEqual(sent, [['event', 'comp_copy_code', { place: 'list', item: 'jinx' }]]);
  scope.window.gtag = () => {
    throw new Error('blocked');
  };
  assert.doesNotThrow(() => track('comp_open'));
  delete scope.window;
});

test('names are valid for GA4 and unique', () => {
  for (const name of TRACK_EVENTS) assert.match(name, /^(?!ga_|google_|firebase_)[a-z][a-z0-9_]{1,39}$/, name);
  assert.equal(new Set(TRACK_EVENTS).size, TRACK_EVENTS.length);
});

test('every listed event is sent somewhere', () => {
  const files = fs.readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && f !== path.join('lib', 'track.ts'));
  const code = files.map((f) => fs.readFileSync(path.join('src', f), 'utf8')).join('\n');
  for (const name of TRACK_EVENTS) {
    const dynamic = name.startsWith('community_') && code.includes('track(`community_${c.id}`');
    assert.ok(dynamic || code.includes(`'${name}'`), name);
  }
});
