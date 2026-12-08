/** Palette search on short queries. Run: npm run test:search-aliases */
import test from 'node:test';
import assert from 'node:assert/strict';
import { entityMatchesSearch, normalizeSearch } from '../src/lib/tft-aliases';
import set19 from '../src/data/tft-set19.json';

const champs = set19.champions as { name: string; nameEn?: string }[];
const items = set19.items as { name: string; nameEn?: string }[];
const find = (list: { name: string; nameEn?: string }[], q: string) =>
  list.filter((e) => entityMatchesSearch(e, normalizeSearch(q))).map((e) => e.nameEn || e.name);

test('2–3 letters match the start of a name ("amu" → Amumu)', () => {
  assert.ok(find(champs, 'amu').includes('Amumu'));
  assert.ok(find(champs, 'AMU').includes('Amumu'));
});

test('short queries never match mid-word', () => {
  assert.ok(!find(champs, 'mum').includes('Amumu'));
});

test('a single letter only matches a whole word', () => {
  assert.ok(!find(champs, 'a').includes('Amumu'));
});

test('abbreviations still work and stay precise', () => {
  assert.deepEqual(find(items, 'ie'), ['Infinity Edge']);
  assert.ok(find(items, 'bt').includes('Bloodthirster'));
});

test('longer queries still match anywhere', () => {
  assert.ok(find(champs, 'amumu').includes('Amumu'));
});
