/** Suggested opener of every comp (comp page "Đầu game" + drawer "Đầu game" tab). Run: npm run test:comp-stage-boards */
import test from 'node:test';
import assert from 'node:assert/strict';
import comps from '../src/data/meta-comps-set19.json';
import { champById } from '../src/data/gameData';
import { buildOpenerBoard } from '../src/components/comps/comp-stage-boards';
import type { MetaComp } from '../src/types/tft';

const all = comps as unknown as MetaComp[];

test('openers hold 5 units at most, none above 3 gold, none locked, no hex used twice', () => {
  assert.ok(all.length > 20);
  for (const comp of all) {
    const board = buildOpenerBoard(comp);
    assert.ok(board.length <= 5, `${comp.id}: ${board.length} units`);
    const hexes = new Set(board.map((u) => `${u.row}-${u.col}`));
    assert.equal(hexes.size, board.length, `${comp.id}: two units on one hex`);
    for (const u of board) {
      const c = champById.get(u.champId);
      assert.ok(c, `${comp.id}: unknown unit ${u.champId}`);
      // 13/12/2026: a 4-cost on a level-5 board is why the guessed early rows were removed
      assert.ok(c.cost <= 3, `${comp.id}: ${u.champId} costs ${c.cost}`);
      assert.ok(!c.unlockCondition, `${comp.id}: ${u.champId} is locked at the start`);
    }
  }
});

test('an emblem stays on the unit that holds it in the comp, never on a stand-in', () => {
  for (const comp of all) {
    for (const u of buildOpenerBoard(comp)) {
      for (const item of u.items) {
        if (!/_Emblem/i.test(item)) continue;
        const own = comp.units.find((x) => x.champId === u.champId)?.items ?? [];
        assert.ok(own.some((i) => /_Emblem/i.test(i)), `${comp.id}: ${u.champId} wears ${item} it does not hold in the comp`);
      }
    }
  }
});

test('most comps get an opener of at least 3 units (the drawer shows the tab from 3)', () => {
  const withOpener = all.filter((c) => buildOpenerBoard(c).length >= 3).length;
  assert.ok(withOpener / all.length >= 0.8, `${withOpener}/${all.length}`);
});
