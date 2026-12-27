/** Patch notes page → what changed on each unit, trait, item (open comp's "Bản 19.2 đổi gì"). Run: npm run test:patch-entity-changes */
import test from 'node:test';
import assert from 'node:assert/strict';
import setData from '../src/data/tft-set19.json';
import { entityNames } from '../src/lib/articles/patch-entity-names';
import { buildPatchRows, keepWording, patchChangesFor, sentenceCase, storePatchChanges, type PatchChangesSnapshot } from '../src/lib/articles/patch-entity-changes';
import { alignOutlines, numbersOf, parseChange, patchOutline } from '../src/lib/articles/patch-outline';
import { compPatchChanges, withoutSharedUnit } from '../src/lib/articles/comp-patch-changes';
import type { DbAdapter } from '../src/lib/db/adapter';
import type { BoardUnit } from '../src/types/tft';

type Blade = { title: string; changes: Array<{ title: string; body: string }> };
/** Shaped like the __NEXT_DATA__ of Riot's patch notes */
const page = (blades: Blade[]) => ({
  props: { pageProps: { page: { blades: blades.map((b) => ({ title: b.title, characters: [{ changes: b.changes.map((c) => ({ title: c.title, description: { body: c.body } })) }] })) } } },
});

const EN = patchOutline(
  page([
    { title: 'Mid-Patch Updates', changes: [{ title: 'DECEMBER 18', body: '<p>UNITS</p><ul><li>Annie Shield: 325/375 AP → 300/350 AP</li></ul><p>BUG FIXES</p><ul><li>Jax Damage: 1 → 2</li></ul>' }] },
    { title: 'Large changes', changes: [
      { title: 'Traits', body: '<ul><li>Juggernaut<ul><li>6-Piece Durability: 30% → 35%</li></ul></li></ul>' },
      { title: 'Units', body: '<p>Numbers only this time, nothing about the way they are played, so read on for the details.</p><ul><li>Jax<ul><li>Attack Damage: 200/300 AD → 190/285 AD</li><li>No longer targets clones</li><li>Mana: 40 → 40</li></ul></li><li>Three-star 4-costs<ul><li>Kayle Health: 1,160 → 1,250</li></ul></li></ul>' },
      { title: 'Double Up', body: '<ul><li>Jax<ul><li>Health: 1 → 2</li></ul></li></ul>' },
    ] },
  ])
);
const VI = patchOutline(
  page([
    { title: 'Cập nhật giữa phiên bản', changes: [] },
    { title: 'Thay đổi lớn', changes: [
      { title: 'Tộc/Hệ', body: '<ul><li>Dũng Sĩ<ul><li>Mốc 6 Chống Chịu: 30% → 35%</li></ul></li></ul>' },
      { title: 'Tướng', body: '<ul><li>Jax<ul><li>Sát Thương Đòn Đánh: 200/300 SMPT → 190/285 SMPT</li><li>Không còn nhắm vào phân thân</li><li>Năng Lượng: 40 → 40</li></ul></li><li>Tướng 4 vàng 3 sao<ul><li>Máu của Kayle: 1.160 → 1.250</li></ul></li></ul>' },
      { title: 'Song Đấu', body: '<ul><li>Jax<ul><li>Máu: 1 → 2</li></ul></li></ul>' },
    ] },
  ])
);
const names = entityNames(setData as never);
const idOf = (name: string) => (setData as { champions: Array<{ apiName: string; nameEn?: string; name: string }> }).champions.find((c) => (c.nameEn ?? c.name) === name)!.apiName;
const built = buildPatchRows({ en: EN, vi: VI }, names, { vi: { keep: ['Jax', 'Kayle'] } }, { vi: { shield: 'Lá chắn' } });
const rowOf = (id: string) => built.rows.filter((r) => r.id === id);

test('reads units, traits and mid-patch lines; leaves out bug fixes, Double Up and values that did not move', () => {
  assert.equal(built.rows.length, 5);
  assert.deepEqual(rowOf(idOf('Annie')).map((r) => [r.day, r.text.en]), [['12-18', { label: 'Shield', from: '325/375 AP', to: '300/350 AP' }]]);
  assert.deepEqual(rowOf(idOf('Jax')).map((r) => r.text.en), [
    { label: 'Attack damage', from: '200/300 AD', to: '190/285 AD' },
    { note: 'No longer targets clones' },
  ]);
  assert.equal(rowOf(idOf('Kayle'))[0].star, 3);
});

test("wording comes from the same line of the reader's page, with the stat it names in English", () => {
  const [damage, note] = rowOf(idOf('Jax'));
  assert.deepEqual(damage.text.vi, { label: 'Sát thương đòn đánh', from: '200/300 SMCK', to: '190/285 SMCK' });
  assert.deepEqual(note.text.vi, { note: 'Không còn nhắm vào phân thân' });
  assert.deepEqual(rowOf(idOf('Kayle'))[0].text.vi, { label: 'Máu', from: '1.160', to: '1.250' });
});

test('a line not translated yet keeps its numbers under a label Riot translated before', () => {
  assert.equal(rowOf(idOf('Annie'))[0].text.vi, undefined);
  const annie = (lang: 'vi' | 'id', labels: PatchChangesSnapshot['labels']) => {
    const { label, from, to } = patchChangesFor({ patch: '19.2', sourceUrl: '', rows: built.rows, labels }, lang).rows.find((r) => r.id === idOf('Annie'))!;
    return { label, from, to };
  };
  assert.deepEqual(annie('vi', built.labels), { label: 'Lá chắn', from: '325/375 SMPT', to: '300/350 SMPT' });
  // The whole page is still last patch's in this language
  assert.deepEqual(annie('id', { id: { shield: 'Perisai' } }), { label: 'Perisai', from: '325/375 AP', to: '300/350 AP' });
  assert.equal(annie('id', {}).label, 'Shield');
  assert.equal(built.labels.vi?.['attack damage'], 'Sát thương đòn đánh');
});

test('lines of two languages are paired by their numbers, never by position when the counts differ', () => {
  const en = [{ level: 1, text: 'Health: 1,160 → 1,250' }, { level: 1, text: 'Hits harder' }, { level: 1, text: 'Mana: 40 → 50' }];
  const same = [{ level: 2, text: 'Máu: 1.160 → 1.250' }, { level: 2, text: 'Đánh đau hơn' }, { level: 2, text: 'Năng lượng: 40 → 50' }];
  assert.deepEqual([...alignOutlines(en, same)].sort(), [[0, 0], [1, 1], [2, 2]]);
  const extra = [same[0], same[1], { level: 2, text: 'Thêm một dòng' }, same[2]];
  assert.deepEqual([...alignOutlines(en, extra)].sort(), [[0, 0], [2, 3]]);
  assert.equal(numbersOf('4,5 giây, 1.160 máu'), numbersOf('4.5s, 1,160 health'));
});

test('change lines with and without a colon; two arrows are not one change', () => {
  assert.deepEqual(parseChange('Upfront heal 30% → 40%'), { label: 'Upfront heal', from: '30%', to: '40%' });
  assert.deepEqual(parseChange('Shield: 1 ⇒ 2.'), { label: 'Shield', from: '1', to: '2' });
  assert.equal(parseChange('a → b → c'), null);
  assert.equal(parseChange('Now hits twice'), null);
});

test('labels are written in sentence case, names and stat codes keep their capitals', () => {
  assert.equal(sentenceCase('Sát Thương SMPT của Jazz Mặt B', ['Jazz']), 'Sát thương SMPT của Jazz mặt B');
});

const snap: PatchChangesSnapshot = { patch: '19.2', sourceUrl: 'https://example.test', ...built };
const unit = (name: string, stars: 1 | 2 | 3, items: string[] = []): BoardUnit => ({ champId: idOf(name), row: 0, col: 0, stars, items }) as BoardUnit;

test('an open comp shows only its own pieces: 3-star lines need a 3-star unit, trait lines their breakpoint', () => {
  const { rows } = patchChangesFor(snap, 'vi');
  assert.deepEqual(compPatchChanges([unit('Jax', 2), unit('Kayle', 2)], rows).map((g) => g.id), [idOf('Jax')]);
  assert.deepEqual(compPatchChanges([unit('Jax', 2), unit('Kayle', 3)], rows).map((g) => g.id).sort(), [idOf('Jax'), idOf('Kayle')].sort());
  assert.equal(rows.find((r) => r.kind === 'trait')?.min, 6);
  assert.deepEqual(compPatchChanges([], rows), []);
});

test('a language the notes are not read in falls back to English; no snapshot is an empty answer', () => {
  assert.equal(patchChangesFor(snap, 'ja').rows.find((r) => r.id === idOf('Jax'))?.label, 'Attack damage');
  assert.deepEqual(patchChangesFor(null, 'vi'), { patch: '', sourceUrl: '', rows: [] });
});

test('the shared stat code is written once', () => {
  assert.equal(withoutSharedUnit('325/375 AP', '300/350 AP'), '325/375');
  assert.equal(withoutSharedUnit('30%', '35%'), '30%');
});

test('a page that failed to load never wipes the rows or the wording of the same patch', async () => {
  const [row] = rowOf(idOf('Jax'));
  assert.deepEqual(keepWording([{ ...row, text: { en: row.text.en } }], [row])[0].text.vi, row.text.vi);

  let saved: string | null = null;
  let writes = 0;
  let broken = false;
  const db = {
    queryFirst: async () => {
      if (broken) throw new Error('D1 overloaded');
      return saved ? { body_json: saved, updated_at: 1 } : null;
    },
    execute: async (_sql: string, params: string[]) => {
      writes++;
      saved = params[1];
    },
  } as unknown as DbAdapter;
  assert.equal(await storePatchChanges(db, snap), true);
  assert.equal(await storePatchChanges(db, snap), false, 'unchanged rows are not written again');
  assert.equal(await storePatchChanges(db, { ...snap, rows: [] }), false);
  assert.equal(writes, 1);
  broken = true;
  await assert.rejects(storePatchChanges(db, snap), 'an unreadable database is not an empty one');
  assert.equal(writes, 1);
  broken = false;
  assert.equal(await storePatchChanges(db, { ...snap, patch: '19.3', rows: [] }), false, 'a new page that cannot be read keeps the last patch');
  assert.equal(await storePatchChanges(db, { ...snap, patch: '19.3' }), true);
});
