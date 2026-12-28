/** The tier list's comp names kept for the ladder (src/lib/clustering/comp-names-store.ts). Run: npm run test:comp-names */
import test from 'node:test';
import assert from 'node:assert/strict';
import { tftData } from '../src/data/gameData';
import { translateCompName } from '../src/lib/clustering/comp-name-words';
import { compNamesKey, compNamesOf, loadCompNames } from '../src/lib/clustering/comp-names-store';
import type { DbAdapter } from '../src/lib/db/adapter';
import type { MetaComp } from '../src/types/tft';

test('a name in another language: word by word, null when a word is not the set\'s', () => {
  const trait = tftData.traits.find((t) => t.nameEn && t.nameEn !== t.name)!;
  assert.equal(translateCompName(`${trait.name} Sona`, (x) => x.nameEn || x.name), `${trait.nameEn} Sona`);
  assert.equal(translateCompName('Đội hình linh hoạt', (x) => x.name), null);
});

test('names of the tier list: merged clusters answer with the row holding them', () => {
  const comps = [{ id: 'a', name: 'Encore Ahri', clusterIds: ['a', 'b'] }, { id: 'c', name: 'Vệ Sĩ Jax' }] as MetaComp[];
  assert.deepEqual(compNamesOf(comps), {
    a: { id: 'a', name: 'Encore Ahri' },
    b: { id: 'a', name: 'Encore Ahri' },
    c: { id: 'c', name: 'Vệ Sĩ Jax' },
  });
});

test('names are read once for 3 hours, then rebuilt; a failed rebuild keeps the old ones', async () => {
  const rows = new Map<string, { body_json: string; updated_at: number }>();
  const db = {
    queryFirst: async (_q: string, [key]: string[]) => rows.get(key) ?? null,
    execute: async (_q: string, [key, body, at]: [string, string, number]) => void rows.set(key, { body_json: body, updated_at: at }),
  } as unknown as DbAdapter;
  let loads = 0;
  const list = async () => ({ comps: [{ id: 'a', name: `Encore Ahri ${++loads}` }] as MetaComp[] });
  const now = Date.now();
  const HOUR = 60 * 60 * 1000;
  assert.equal((await loadCompNames(db, 'VN2', list, now)).a.name, 'Encore Ahri 1');
  assert.ok(rows.has(compNamesKey('VN2')));
  assert.equal((await loadCompNames(db, 'VN2', list, now + 2 * HOUR)).a.name, 'Encore Ahri 1');
  assert.equal((await loadCompNames(db, 'VN2', list, now + 4 * HOUR)).a.name, 'Encore Ahri 2');
  const down = async () => Promise.reject(new Error('D1 overload'));
  assert.equal((await loadCompNames(db, 'VN2', down, now + 9 * HOUR)).a.name, 'Encore Ahri 2');
  assert.deepEqual(await loadCompNames(db, 'KR', down, now), {});
});
