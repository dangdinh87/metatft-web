/** "Đội dễ đổi sang" on the comp page (src/lib/comps/pivot-comps.ts).
 *  Run: npm run test:pivot-comps */
import test from 'node:test';
import assert from 'node:assert/strict';
import comps from '../src/data/meta-comps-set19.json';
import { pivotComps } from '../src/lib/comps/pivot-comps';
import type { BoardUnit, MetaComp } from '../src/types/tft';

const boardOf = (c: MetaComp) => c.units;
const IE = 'TFT_Item_InfinityEdge';
const LW = 'TFT_Item_LastWhisper';
const SHIV = 'TFT_Item_StatikkShiv';
const u = (name: string, items: string[] = []): BoardUnit => ({ champId: `DA_${name}19`, row: 0, col: 0, stars: 2, items });
const comp = (id: string, units: BoardUnit[], over: Partial<MetaComp> = {}): MetaComp =>
  ({ id, name: id, units, tier: 'A', avgPlace: 4.3, gamesSampled: 500, ...over }) as MetaComp;

const mine = comp('mine', [u('Ahri', [IE, IE, LW]), u('Garen', [SHIV, LW, LW]), u('Leona'), u('Galio')]);

test('finished items count with the units, a comp that shares neither is not listed', () => {
  // 2 units + 4 copies of items = 4; 3 units and no item = 3, under the bar
  const sameItems = comp('same-items', [u('Ahri', [IE, LW, LW]), u('Garen', [SHIV, SHIV, IE])]);
  const unitsOnly = comp('units-only', [u('Ahri'), u('Garen'), u('Leona')]);
  const out = pivotComps(mine, [mine, unitsOnly, sameItems], boardOf);
  assert.deepEqual(out.map((p) => p.comp.id), ['same-items']);
  assert.deepEqual(out[0].units, ['DA_Ahri19', 'DA_Garen19']);
  assert.deepEqual([...out[0].items].sort(), [IE, IE, LW, LW, SHIV].sort());
});

test('a copy is shared once: two Infinity Edges here meet one there', () => {
  const other = comp('one-ie', [u('Ahri', [IE, SHIV, SHIV]), u('Garen'), u('Leona'), u('Galio')]);
  assert.deepEqual(pivotComps(mine, [other], boardOf)[0].items, [IE, SHIV]);
});

test('never a weak, thin, offbeat or unseen comp, and the better average wins a tie', () => {
  const units = mine.units;
  const list = [
    comp('tier-c', units, { tier: 'C' }),
    comp('thin', units, { lowSample: true }),
    comp('offbeat', units, { offbeat: true } as Partial<MetaComp>),
    comp('unseen', units, { gamesSampled: 0 }),
    comp('b-450', units, { tier: 'B', avgPlace: 4.5 }),
    comp('a-410', units, { avgPlace: 4.1 }),
  ];
  assert.deepEqual(pivotComps(mine, list, boardOf).map((p) => p.comp.id), ['a-410', 'b-450']);
  assert.equal(pivotComps(mine, [...list, comp('x', units), comp('y', units)], boardOf).length, 3);
});

test('on the bundled comps: no comp names itself or a unit it does not field', () => {
  const all = (comps as unknown as MetaComp[]).map((c) => ({ ...c, gamesSampled: 500 }));
  for (const c of all) {
    const own = new Set(c.units.map((x) => x.champId));
    for (const p of pivotComps(c, all, boardOf)) {
      assert.notEqual(p.comp.id, c.id);
      assert.ok(p.units.every((id) => own.has(id) && p.comp.units.some((x) => x.champId === id)), `${c.id} → ${p.comp.id}`);
    }
  }
});
