import { test } from 'node:test';
import assert from 'node:assert/strict';
import { champById } from '../src/data/gameData';
import {
  commitConditionLines,
  compUnitIds,
  notesNamingOnlyCompUnits,
} from '../src/lib/comp-commit-conditions';

const COST: Record<string, number> = {
  Jax: 1, Nasus: 2, SeraphineIndie: 3, Kennen: 1, Lillia: 2, KSante: 2, Leona: 4, Vi: 5,
  Qiyana: 2, Evelynn: 3, Gragas: 1, Aurora: 4, Graves: 1,
  Ahri: 3, Alune: 4, Yone: 3, Garen: 2, Malzahar: 2, Viego: 5,
};
const lookups = (headlineIds: string[] = []) => ({
  costOf: (id: string) => COST[id] ?? 0,
  nameOf: (id: string) => (id === 'SeraphineIndie' ? 'Seraphine' : id),
  headlineIds,
});
const u = (champId: string, stars: number, items = 0) => ({ champId, stars, items: Array.from({ length: items }, (_, i) => `I${i}`) });

test('reroll comp: the 3★ item holders, not a template unit absent from the board', () => {
  // Vệ Sĩ Jax VN2 20/12: the template asked for 'Renata Glasc 3★' (not in the comp)
  const jax = [u('Kennen', 3), u('Lillia', 3), u('Jax', 3, 3), u('Nasus', 3, 3), u('KSante', 2), u('Leona', 1), u('SeraphineIndie', 3, 2), u('Vi', 1, 1)];
  assert.deepEqual(commitConditionLines(jax, lookups(['Jax'])), ['Jax 3★', 'Nasus 3★', 'Seraphine 3★']);
  // Ngoại Đạo Qiyana: was 'Graves 2★'; Gragas 3★ holds nothing so it is not a condition
  const qiyana = [u('Aurora', 2, 1), u('Graves', 2, 2), u('Qiyana', 3, 3), u('Evelynn', 3, 3), u('Gragas', 3)];
  assert.deepEqual(commitConditionLines(qiyana, lookups(['Qiyana'])), ['Qiyana 3★', 'Evelynn 3★']);
});

test('fast comp: the item carries at their shown stars, title unit first', () => {
  // Heartsteel Ahri (Fast 8) was 'Sett 3★ / Ezreal 3★', neither on the board
  const ahri = [u('KSante', 2), u('Alune', 2, 3), u('Leona', 2), u('Yone', 2, 3), u('Garen', 2, 2), u('Ahri', 2, 3), u('Malzahar', 2), u('Viego', 2)];
  assert.deepEqual(commitConditionLines(ahri, lookups(['Ahri'])), ['Ahri 2★', 'Alune 2★']);
  // Cổ Phong Xayah Lee Sin: the 1★ Lee Sin with items is a late add, not a condition
  assert.deepEqual(commitConditionLines([u('Viego', 1, 3), u('Ahri', 2, 3), u('Yone', 2)], lookups(['Viego'])), ['Ahri 2★']);
  // no carry, no 3★: nothing rather than a made-up line
  assert.deepEqual(commitConditionLines([u('Jax', 2, 1), u('Vi', 1)], lookups()), []);
});

test('3★ units without items still name a reroll comp', () => {
  assert.deepEqual(commitConditionLines([u('Kennen', 3), u('Lillia', 3), u('Vi', 2, 1)], lookups()), ['Lillia 3★', 'Kennen 3★']);
});

test('notes naming a unit outside the comp are dropped', () => {
  const all = [
    { id: 'Zeri', names: ['Zeri'] }, { id: 'Nunu', names: ['Nunu', 'Nunu & Willump'] },
    { id: 'Elise', names: ['Elise'] }, { id: 'Yunara', names: ['Yunara'] }, { id: 'Gwen', names: ['Gwen'] },
    { id: 'Akali', names: ['Akali'] }, { id: 'AkaliTD', names: ['Akali True Damage'] },
  ];
  const notes = [
    'Lên cấp: Cấp 4 @ 2-1, Cấp 5 @ 2-5',
    'Cấp 9: bỏ Elise và Yunara, vào Nunu và Zeri',
    'Có Găng Bảo Thạch cho Gwen',
    'Giữ Akali ở góc',
  ];
  assert.deepEqual(notesNamingOnlyCompUnits(notes, all, new Set(['Zeri', 'Nunu', 'Gwen', 'AkaliTD'])), [
    'Lên cấp: Cấp 4 @ 2-1, Cấp 5 @ 2-5',
    'Có Găng Bảo Thạch cho Gwen',
    'Giữ Akali ở góc',
  ]);
  // the units of a level board count as the comp's
  const ids = compUnitIds({
    units: [{ champId: 'Zeri' }, { champId: 'Nunu' }, { champId: 'Gwen' }, { champId: 'AkaliTD' }],
    levelBoards: [{ variants: [{ units: ['Elise', 'Yunara'] }] }],
  });
  assert.equal(notesNamingOnlyCompUnits(notes, all, ids).length, 4);
});

test('the fast note filter keeps exactly the lines the one-regex version kept', () => {
  // The version up to 25/12/2026: right, but one ~190-name regex per comp froze every switch to the tier list
  const oneRegex = (notes: string[], all: { id: string; names: string[] }[], ids: Set<string>) => {
    const foreign = all
      .filter((c) => !ids.has(c.id))
      .flatMap((c) => c.names.filter((n) => n && n.length >= 2))
      .filter((n) => !all.some((c) => ids.has(c.id) && c.names.some((own) => own.includes(n))));
    if (foreign.length === 0) return [...notes];
    const esc = foreign.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp(`(^|[^\\p{L}])(${esc.join('|')})($|[^\\p{L}])`, 'u');
    return notes.filter((line) => !re.test(line));
  };
  const all = [...champById].map(([id, c]) => ({ id, names: [c.name, c.nameEn ?? ''] }));
  assert.ok(new Set(all.map((c) => c.id)).size > 50);
  const notes = all.flatMap(({ names: [n] }, i) => {
    const other = all[(i * 7 + 3) % all.length].names[0];
    return [`${n} 3★`, `Cấp 9: bỏ ${n}, vào ${other}`, `(${n})`, `${n}s giữ góc`, `x${n}`, n.toLowerCase(), `Đồ cho ${n}/${other}.`];
  });
  notes.push('', 'Lên cấp: Cấp 4 @ 2-1');
  let dropped = 0;
  for (let k = 0; k < 24; k++) {
    const ids = new Set(Array.from({ length: k % 12 }, (_, j) => all[(k * 13 + j * 5) % all.length].id));
    const kept = notesNamingOnlyCompUnits(notes, all, ids);
    assert.deepEqual(kept, oneRegex(notes, all, ids));
    dropped += notes.length - kept.length;
  }
  assert.ok(dropped > 1000, 'the sample must exercise the filter');
});
