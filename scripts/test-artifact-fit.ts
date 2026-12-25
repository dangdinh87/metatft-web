/** Artifacts and radiants in hand → comps and wearers (artifact-use.ts, radiant-base.ts, comp-item-signals.ts) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tftData } from '../src/data/gameData';
import { artifactUseByComp, type ArtifactBoard } from '../src/lib/clustering/artifact-use';
import { radiantBases } from '../src/lib/radiant-base';
import { compItemUsage, compsForHandedItem, itemPoolCounts, rankCompItemFits } from '../src/components/comps/comp-item-signals';
import { lockedUnitsOf } from '../src/components/comps/comp-play-notes';
import type { MetaComp } from '../src/types/tft';

const BLADE = 'DA_Artifact_GamblersBlade';
const CANNON = 'DA_Artifact_GoldCollector';
const IE = 'TFT_Item_InfinityEdge';
const boards = (compId: string | null, n: number, unit: string, items: string[]): ArtifactBoard[] =>
  Array.from({ length: n }, () => ({ compId, units: [{ champId: unit, items }] }));

test('an artifact goes to the comp that carries it far more than most, with its wearer', () => {
  const use = artifactUseByComp([
    ...boards('draven', 90, 'DA_Draven19', [IE]),
    ...boards('draven', 30, 'DA_Kaisa19', [BLADE, IE]),
    ...boards('jhin', 390, 'DA_Jhin19', [IE]),
    ...boards('jhin', 10, 'DA_Jhin19', [BLADE]),
    ...boards(null, 480, 'DA_Olaf19', []),
  ]);
  const rows = use.get('draven')!;
  assert.deepEqual(rows.map((r) => [r.itemId, r.boards, r.share]), [[BLADE, 30, 0.25]]);
  assert.ok(rows[0].lift > 3, `lift ${rows[0].lift}`);
  assert.deepEqual(rows[0].holders, [{ champId: 'DA_Kaisa19', games: 30 }]);
  assert.equal(use.get('jhin'), undefined, 'below the average board: not listed');
});

test('thin evidence lists nothing: few comp boards, few carrying boards, or a rate near average', () => {
  assert.equal(artifactUseByComp([...boards('tiny', 40, 'DA_Jhin19', [BLADE]), ...boards(null, 960, 'DA_Olaf19', [])]).size, 0);
  assert.equal(artifactUseByComp([...boards('a', 7, 'DA_Jhin19', [BLADE]), ...boards('a', 193, 'DA_Jhin19', []), ...boards(null, 800, 'DA_Olaf19', [])]).size, 0);
  const even = ['a', 'b', 'c'].flatMap((id) => [...boards(id, 20, 'DA_Jhin19', [CANNON]), ...boards(id, 180, 'DA_Jhin19', [])]);
  assert.equal(artifactUseByComp(even).size, 0);
  // Two copies on one board are one board
  const twice: ArtifactBoard[] = [...Array.from({ length: 20 }, () => ({ compId: 'a', units: [{ champId: 'DA_Jhin19', items: [BLADE] }, { champId: 'DA_Kaisa19', items: [BLADE] }] })), ...boards('a', 100, 'DA_Jhin19', []), ...boards(null, 900, 'DA_Olaf19', [])];
  assert.equal(artifactUseByComp(twice).get('a')![0].boards, 20);
});

const comp = (id: string, over: Partial<MetaComp>): MetaComp =>
  ({ id, name: id, tier: 'A', avgPlace: 4.2, pickRate: 5, gamesSampled: 2000, analysedBoards: 1000, isLiveClustered: true, units: [], itemDeltas: [], ...over }) as unknown as MetaComp;
const delta = (itemId: string, games: number, holder: string) => ({ itemId, games, avgPlace: 4, placeDelta: -0.1, holders: [{ champId: holder, games }] });

const DRAVEN = comp('draven', { itemDeltas: [delta(IE, 700, 'DA_Draven19')], artifactUse: [{ itemId: BLADE, boards: 200, share: 0.18, lift: 5.7, holders: [{ champId: 'DA_Kaisa19', games: 170 }] }] });
const VAYNE = comp('vayne', { itemDeltas: [delta(IE, 300, 'DA_Vayne19')], artifactUse: [{ itemId: BLADE, boards: 50, share: 0.05, lift: 1.7, holders: [{ champId: 'DA_Vayne19', games: 33 }] }] });
const OTHER = comp('other', { itemDeltas: [delta('TFT_Item_WarmogsArmor', 400, 'DA_Braum19')] });
const ALL = [OTHER, VAYNE, DRAVEN];

test('"Đồ đang có": an artifact on 5% of boards is a hit, ranked by how far past average it is', () => {
  const usages = new Map(ALL.map((c) => [c.id, compItemUsage(c)]));
  const fits = rankCompItemFits(usages, [BLADE]);
  assert.deepEqual([...fits].map(([id, f]) => [id, f.level]), [['draven', 'core'], ['vayne', 'ok']]);
  assert.deepEqual(fits.get('draven')!.wearers[BLADE], ['DA_Kaisa19']);
  assert.equal(itemPoolCounts(usages.values()).get(BLADE), 2);
  assert.deepEqual(compsForHandedItem(ALL, BLADE).map((x) => [x.comp.id, x.holders[0]]), [['draven', 'DA_Kaisa19'], ['vayne', 'DA_Vayne19']]);
});

test('a radiant reads the comps and wearers of the item it upgrades', () => {
  const radiantIE = [...radiantBases()].find(([, base]) => base === IE)![0];
  const usages = new Map(ALL.map((c) => [c.id, compItemUsage(c)]));
  const fits = rankCompItemFits(usages, [radiantIE]);
  assert.deepEqual([...fits.keys()], ['draven', 'vayne']);
  assert.deepEqual(fits.get('draven')!.hits, [radiantIE]);
  assert.deepEqual(fits.get('draven')!.wearers[radiantIE], ['DA_Draven19']);
  assert.equal(itemPoolCounts(usages.values()).get(radiantIE), 2);
  // Every radiant a unit can hold has its base item (the Lucky Item Chest is not held)
  const lone = tftData.items.filter((i) => i.category === 'radiant' && !radiantBases().has(i.apiName));
  assert.deepEqual(lone.map((i) => i.apiName), ['DA_RadiantLuckyItemChest']);
});

test('payloads built before artifactUse, and craftable items, behave as before', () => {
  const { artifactUse: _drop, ...old } = DRAVEN;
  assert.equal(rankCompItemFits(new Map([['draven', compItemUsage(old as MetaComp)]]), [BLADE]).size, 0);
  assert.deepEqual(compsForHandedItem(ALL, IE), []);
  assert.doesNotThrow(() => compItemUsage({ ...DRAVEN, artifactUse: [null, { itemId: 3 }] } as unknown as MetaComp));
});

test('every locked unit has its unlock condition in Vietnamese and English', () => {
  const locked = tftData.champions.filter((c) => c.unlockCondition || c.unlockConditionEn);
  assert.ok(locked.length > 20);
  for (const c of locked) assert.ok(c.unlockCondition?.trim() && c.unlockConditionEn?.trim(), c.apiName);
  const units = [{ champId: 'DA_Kayle19' }, { champId: 'DA_Jhin19' }, { champId: 'DA_Ashe19' }, { champId: 'DA_Kayle19' }];
  assert.deepEqual(lockedUnitsOf({ units } as unknown as MetaComp).map((c) => c.apiName), ['DA_Ashe19', 'DA_Kayle19']);
});
