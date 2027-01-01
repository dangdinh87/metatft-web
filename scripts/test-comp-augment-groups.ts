/** "Lõi nên lấy": the kinds of augment a comp wants, with reasons its board bears out (owner 01/01/2027).
 *  Run: npm run test:comp-augment-groups */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import comps from '../src/data/meta-comps-set19.json';
import weights from '../src/data/augment-weights-set19.json';
import { augmentById, champById, itemById, tftData } from '../src/data/gameData';
import { compCarouselPriority } from '../src/components/comps/ItemBagOptimizer';
import { augmentGroupText } from '../src/components/comps/comp-augment-groups';
import { augmentFamily, compAugmentGroups } from '../src/lib/comp-augment-groups';
import type { MetaComp } from '../src/types/tft';

const all = (comps as unknown as MetaComp[]).filter((c) => !c.offbeat);
const vi = (e?: { name: string } | null) => e?.name ?? '';
const unit = (champId: string, over: Partial<MetaComp['units'][number]> = {}) => ({ champId, row: 3, col: 0, stars: 2 as const, items: [] as string[], ...over });
const comp = (over: Partial<MetaComp>): MetaComp => ({ ...all[0], id: 'x', emblemUse: [], artifactUse: [], units: [], ...over }) as MetaComp;

test('every comp gets two or three kinds, each with a reason and augments of this set', () => {
  for (const c of all) {
    const groups = compAugmentGroups(c);
    // Two for a guide with two item holders: no third row without a reason
    assert.ok(groups.length === 3 || (groups.length === 2 && c.units.filter((u) => u.items.length).length <= 2), c.id);
    for (const g of groups) {
      const { title, why } = augmentGroupText(g, vi, 'vi');
      assert.ok(title && why, `${c.id} ${g.kind}`);
      assert.doesNotMatch(`${title} ${why}`, /\{|undefined|NaN|: *$| {2}/, `${c.id} ${g.kind}: ${title} · ${why}`);
      assert.ok(g.augmentIds.length >= 1 && g.augmentIds.every((id) => augmentById.has(id)), c.id);
      assert.equal(new Set(g.augmentIds.map(augmentFamily)).size, g.augmentIds.length, `${c.id}: one augment per family`);
    }
  }
});

test('the units, traits and items a reason names are on the board', () => {
  for (const c of all) {
    const board = new Map(c.units.map((u) => [u.champId, u]));
    for (const g of compAugmentGroups(c)) {
      for (const id of g.units) assert.ok(board.has(id), `${c.id} ${g.kind}: ${id}`);
      if (g.kind === 'stars') assert.ok(g.units.every((id) => c.units.some((u) => u.champId === id && u.stars === 3)), c.id);
      if (g.kind === 'items') for (const h of g.handed!) assert.ok(c.units.some((u) => u.champId === h.champId && u.items.includes(h.itemId)), `${c.id}: ${h.itemId}`);
      if (g.kind === 'component') {
        const made = c.units.flatMap((u) => u.items).filter((i) => itemById.get(i)?.category !== 'emblem' && itemById.get(i)?.composition?.includes(g.component!));
        assert.equal(g.n, made.length, c.id);
        // The block right above it on the page must ask for it too
        assert.ok(compCarouselPriority(c).includes(g.component!), `${c.id}: ${g.component} is not in "Đi chợ nên lấy"`);
      }
      if (g.kind === 'trait') {
        const name = tftData.traits.find((t) => t.apiName === g.trait)!.name;
        assert.ok(new Set(c.units.filter((u) => champById.get(u.champId)?.traits.includes(name)).map((u) => u.champId)).size >= 3, c.id);
      }
    }
  }
});

test('comps are told apart: no list of augments fits more than a few of them', () => {
  const seen = new Map<string, number>();
  for (const c of all) {
    const key = compAugmentGroups(c).map((g) => g.augmentIds.join()).join('|');
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  assert.ok(Math.max(...seen.values()) <= Math.max(3, all.length * 0.12), `${Math.max(...seen.values())} of ${all.length} comps share one list`);
});

test('an augment switched off this patch is replaced, not shown', () => {
  const c = comp({ units: [unit('DA_Kayle19', { items: ['TFT_Item_JeweledGauntlet', 'TFT_Item_GuinsoosRageblade', 'TFT_Item_RabadonsDeathcap'] })] });
  const rods = (off?: ReadonlySet<string>) => compAugmentGroups(c, { kinds: 9, off }).find((g) => g.kind === 'component');
  const [first] = rods()!.augmentIds;
  assert.equal(rods()!.component, 'TFT_Item_NeedlesslyLargeRod');
  assert.ok(!rods(new Set([first]))!.augmentIds.includes(first));
});

test('more than three champions of a cost are counted, never listed in part', () => {
  const g = { kind: 'fiveCosts' as const, augmentIds: [], units: ['DA_Gwen19', 'DA_Janna19', 'DA_Rell19'], n: 5 };
  assert.equal(augmentGroupText(g, vi, 'vi').why, 'Đội có 5 tướng 5 vàng');
  assert.match(augmentGroupText({ ...g, n: 3 }, vi, 'vi').why, /Gwen/);
});

test('weights are rates of augments of this set', () => {
  const families = new Set(tftData.augments.map((a) => augmentFamily(a.apiName)));
  const list = Object.entries(weights as Record<string, number>);
  assert.ok(list.length > 100);
  for (const [family, w] of list) assert.ok(families.has(family) && w >= 0 && w <= 1, family);
});
