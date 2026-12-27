/** Pinned comps that outlive the daily rebuild + recently viewed comps. Run: npm run test:pinned-comps */
import test from 'node:test';
import assert from 'node:assert/strict';
import { VISIT_GAP_MS, pinChange, resolvePins, seePin, type PinRecord } from '../src/lib/comps/pinned-comps';
import type { MetaComp } from '../src/types/tft';

const HOUR = 3_600_000;
const comp = (id: string, units: string[], over: Partial<MetaComp> = {}) =>
  ({ id, name: `Đội ${id}`, nameEn: id, tier: 'A', avgPlace: 4.3, pickRate: 1, units: units.map((champId) => ({ champId, row: 0, col: 0, stars: 2, items: [] })), ...over }) as unknown as MetaComp;
const KAYLE = ['kayle', 'mel', 'yorick', 'locke', 'bard', 'galio', 'swain'];
const LIST = [comp('kayle-new', [...KAYLE, 'olaf']), comp('draven', ['draven', 'braum', 'kaisa', 'swain', 'vayne', 'illaoi', 'olaf'])];
const none = () => undefined;
const record = (units: string[], over: Partial<PinRecord> = {}): PinRecord => ({ units, name: 'Kayle', nameEn: 'Kayle', scope: 'VN2:AUTO', last: { tier: 'A', avg: 4.41, at: 0 }, ...over });

test('a pin follows its comp: same id, merged id, then the closest lineup', () => {
  assert.equal(resolvePins(['draven'], {}, LIST, none).get('draven')?.id, 'draven');
  assert.equal(resolvePins(['old'], {}, [comp('kept', KAYLE, { mergedIds: ['old'] })], none).get('old')?.id, 'kept');
  assert.equal(resolvePins(['gone'], { gone: record(KAYLE) }, LIST, none).get('gone')?.id, 'kayle-new');
  // Pinned before lineups were stored: the bundled comp of that id still knows them
  assert.equal(resolvePins(['gone'], {}, LIST, () => KAYLE).get('gone')?.id, 'kayle-new');
});

test('no stand-in when the lineups have too little in common', () => {
  assert.equal(resolvePins(['gone'], { gone: record(['swain', 'olaf', 'a', 'b', 'c', 'd', 'e']) }, LIST, none).size, 0);
  assert.equal(resolvePins(['gone'], {}, LIST, none).size, 0);
});

test('readings of one visit are one; the next visit compares with the one before', () => {
  const first = seePin(undefined, comp('x', KAYLE, { avgPlace: 4.4123 }), 'VN2:AUTO', 0);
  assert.deepEqual(first.last, { tier: 'A', avg: 4.41, at: 0 });
  assert.equal(seePin(first, comp('x', KAYLE, { avgPlace: 4.1 }), 'VN2:AUTO', VISIT_GAP_MS - 1), first);
  const later = seePin(first, comp('x', KAYLE, { avgPlace: 4.24, tier: 'S' }), 'VN2:AUTO', 72 * HOUR);
  assert.deepEqual(later.prev, first.last);
  assert.deepEqual(pinChange(later, { tier: 'S', avgPlace: 4.24 }, 'VN2:AUTO'), { since: 0, tier: { from: 'A', to: 'S' }, avg: { from: 4.41, to: 4.24 } });
});

test('daily noise says nothing, and numbers of another server or rank are never compared', () => {
  const seen = record(KAYLE, { prev: { tier: 'A', avg: 4.41, at: 0 }, last: { tier: 'A', avg: 4.36, at: 72 * HOUR } });
  assert.equal(pinChange(seen, { tier: 'A', avgPlace: 4.36 }, 'VN2:AUTO'), null);
  assert.equal(pinChange(seen, { tier: 'S', avgPlace: 3.9 }, 'KR:AUTO'), null);
  assert.equal(seePin(seen, comp('x', KAYLE), 'KR:AUTO', 200 * HOUR), seen);
  assert.equal(pinChange(undefined, { tier: 'S', avgPlace: 3.9 }, 'VN2:AUTO'), null);
});

test('recently viewed: newest first, once each, six at most, survives a broken store', async () => {
  const store = new Map<string, string>([['metatft:recent-comps', '{broken']]);
  (globalThis as { window?: unknown }).window = { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } };
  const { rememberComp } = await import('../src/lib/comps/recent-comps');
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'b', 'b']) rememberComp(id);
  rememberComp(undefined);
  assert.deepEqual(JSON.parse(store.get('metatft:recent-comps')!), ['b', 'g', 'f', 'e', 'd', 'c']);
});
