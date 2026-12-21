/**
 * MetaComp.emblemUse (src/lib/clustering/emblem-use.ts): which emblems a comp's boards carry and who wears them,
 * on the newest-boards sample (counted by board), the per-day detail totals (counted by copy, real fold through
 * node:sqlite) and the GLOBAL pool; plus the Prodigy alias Riot's placeholder id needs.
 * Run: npm run test:emblem-use (Node 24: node:sqlite)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { datasetForSet, itemById, resolveCanonicalItemId, tftData } from '../src/data/gameData';
import { resolveMatchItemId } from '../src/lib/cdragon/sync';
import { getClusteredMetaComps, normalizeBoardParticipant, rebuildRegionAnalytics } from '../src/lib/clustering/meta-engine';
import { META_COMPS } from '../src/data/metaComps';
import { emblemUseFromBoards, emblemUseFromTotals, EMBLEM_USE_MAX_HOLDERS, EMBLEM_USE_MIN_COPIES } from '../src/lib/clustering/emblem-use';
import { detailBlocksFromTotals } from '../src/lib/clustering/comp-detail-blocks';
import { globalDetailPool, pooledDetailFor } from '../src/lib/clustering/global-detail-pool';
import { NodeSqliteAdapter } from '../src/lib/db/nodeSqlite';
import { RANKED_TFT_QUEUE_ID, replaceRegionMetaClusters, type DbStatement } from '../src/lib/db/adapter';
import { foldNewMatchesIntoDetails, readCompDetailTotals, type CompDetailTotals } from '../src/lib/stats/comp-day-details';
import type { EmblemUse, MetaComp } from '../src/types/tft';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 21, 6);
// Ids from the live set data: emblems by category, plain full items, champions
const EMBLEMS = tftData.items.filter((i) => i.category === 'emblem').map((i) => i.apiName);
const [E1, E2, E3] = EMBLEMS;
const FULL = tftData.items.filter((i) => i.category !== 'component' && i.category !== 'emblem' && i.composition.length === 2).map((i) => i.apiName);
const [IE, X, Y, Z, A, B] = FULL;
const [CARRY, SUPPORT, TANK, FLEX, FIFTH] = tftData.champions.filter((c) => !c.isSummon).map((c) => c.apiName);
const PRODIGY = 'DA_Prodigy19_Emblem';
const RIOT_PRODIGY = 'TFT_Emblem_CHANGEME';

type TestUnit = { champId: string; items: string[] };
/** Ties between holders / items are broken by id, the way emblem-use.ts does */
const byId = (ids: string[]) => [...ids].sort((a, b) => a.localeCompare(b));

/**
 * One comp's boards tallied the way meta-engine computeClusterMetricsForBoards does: per unit (first copy of a
 * champion on a board), item → one placement per board worn and builds of 2+ items; per item, one placement per
 * board carrying it however many units wear it.
 */
function tallyBoards(boards: TestUnit[][]) {
  const unitApps = new Map<string, { singleItemsMap: Map<string, number[]>; combosMap: Map<string, { items: string[]; places: number[] }> }>();
  const itemBoards = new Map<string, number[]>();
  boards.forEach((units, i) => {
    const place = (i % 8) + 1;
    const onBoard = new Set<string>();
    const seenUnits = new Set<string>();
    for (const u of units) {
      if (seenUnits.has(u.champId)) continue;
      seenUnits.add(u.champId);
      const rec = unitApps.get(u.champId) ?? { singleItemsMap: new Map(), combosMap: new Map() };
      unitApps.set(u.champId, rec);
      const full = u.items.map(resolveCanonicalItemId).filter((id) => itemById.get(id) && itemById.get(id)?.category !== 'component');
      for (const id of full) {
        onBoard.add(id);
        rec.singleItemsMap.set(id, [...(rec.singleItemsMap.get(id) ?? []), place]);
      }
      if (full.length >= 2) {
        const items = [...full].sort();
        const c = rec.combosMap.get(items.join('+')) ?? { items, places: [] };
        c.places.push(place);
        rec.combosMap.set(items.join('+'), c);
      }
    }
    for (const id of onBoard) itemBoards.set(id, [...(itemBoards.get(id) ?? []), place]);
  });
  return { unitApps, itemBoards, analysedBoards: boards.length };
}

/**
 * The scenario both samples share, per group of 4 boards: CARRY and SUPPORT both wear E1 (two copies, one board),
 * CARRY wears E1 alone, SUPPORT wears Riot's placeholder Prodigy id, the last board has no emblem.
 */
const SCENARIO: TestUnit[][] = [
  [
    { champId: CARRY, items: [E1, IE, X] },
    { champId: SUPPORT, items: [E1, A, B] },
    { champId: TANK, items: [] },
  ],
  [
    { champId: CARRY, items: [E1, IE, X] },
    { champId: TANK, items: [] },
  ],
  [
    { champId: CARRY, items: [IE, Y, Z] },
    { champId: SUPPORT, items: [RIOT_PRODIGY, A, B] },
  ],
  [{ champId: CARRY, items: [IE, Y, Z] }],
];
const REPEAT = 20; // 80 boards: E1 on 40 of them in 60 copies, Prodigy on 20

const byItem = (list: EmblemUse[] | undefined, itemId: string) => list?.find((e) => e.itemId === itemId);

test('Prodigy: Riot\'s placeholder emblem id resolves to the Prodigy emblem, at ingest and when stored boards are read', () => {
  const set19 = datasetForSet(19);
  assert.ok(set19, 'Set 19 data');
  assert.equal(set19.itemAliases?.[RIOT_PRODIGY], PRODIGY);
  assert.equal(set19.items.find((i) => i.apiName === PRODIGY)?.category, 'emblem');
  if (tftData.setNumber !== 19) return; // the live-set reads below only hold while Set 19 is live
  assert.equal(resolveCanonicalItemId(RIOT_PRODIGY), PRODIGY);
  assert.equal(resolveMatchItemId(RIOT_PRODIGY), PRODIGY);
  const board = normalizeBoardParticipant(
    { puuid: 'p', placement: 3, level: 8, units: [{ character_id: CARRY, tier: 2, rarity: 3, itemNames: [RIOT_PRODIGY, IE] }], traits: [] } as never,
    'm'
  );
  assert.deepEqual(board.units[0].items, [PRODIGY, IE]);
});

test('newest boards: boards with ≥ 1 copy, copies, share, top 4 holders by copies with no share floor', () => {
  const t = tallyBoards(Array.from({ length: REPEAT }, () => SCENARIO).flat());
  const use = emblemUseFromBoards(t.unitApps, t.itemBoards, t.analysedBoards);
  const e1 = byItem(use, E1);
  assert.ok(e1);
  assert.equal(e1.countedBy, 'board');
  assert.equal(e1.boards, 40); // the two-copy board counts once…
  assert.equal(e1.copies, 60); // …and twice here
  assert.equal(e1.share, 0.5);
  assert.deepEqual(
    e1.holders.map((h) => [h.unitId, h.copies]),
    [
      [CARRY, 40],
      [SUPPORT, 20],
    ]
  );
  // Riot's placeholder id is read as the Prodigy emblem
  if (tftData.setNumber === 19) assert.equal(byItem(use, PRODIGY)?.boards, 20);
  // only emblems, most used first
  assert.ok(use?.every((e) => itemById.get(e.itemId)?.category === 'emblem'));
  assert.deepEqual(use?.map((e) => e.boards), [...(use ?? [])].map((e) => e.boards).sort((a, b) => b - a));
});

test('holders: top EMBLEM_USE_MAX_HOLDERS by copies, a 1-copy holder kept, ties by unit id', () => {
  const boards: TestUnit[][] = [
    ...Array.from({ length: 12 }, () => [{ champId: CARRY, items: [E2] }]),
    ...Array.from({ length: 3 }, () => [{ champId: SUPPORT, items: [E2] }]),
    ...[TANK, FLEX, FIFTH].map((champId) => [{ champId, items: [E2] }]),
    ...Array.from({ length: 82 }, () => [{ champId: CARRY, items: [IE] }]),
  ];
  const t = tallyBoards(boards);
  const e2 = byItem(emblemUseFromBoards(t.unitApps, t.itemBoards, t.analysedBoards), E2);
  assert.ok(e2);
  assert.equal(e2.share, 0.18);
  assert.equal(e2.holders.length, EMBLEM_USE_MAX_HOLDERS);
  // 12, 3, then the first two of the three 1-copy holders by id: holders far under 25% of the copies are kept
  const [tail1, tail2] = byId([TANK, FLEX, FIFTH]);
  assert.deepEqual(
    e2.holders.map((h) => [h.unitId, h.copies]),
    [
      [CARRY, 12],
      [SUPPORT, 3],
      [tail1, 1],
      [tail2, 1],
    ]
  );
});

test('listed from EMBLEM_USE_MIN_COPIES copies; nothing qualifying is [] (measured), not undefined', () => {
  const boards = (n: number) => [
    ...Array.from({ length: n }, () => [{ champId: CARRY, items: [E3, IE, X] }]),
    ...Array.from({ length: 50 }, () => [{ champId: CARRY, items: [IE, X, Y] }]),
  ];
  const under = tallyBoards(boards(EMBLEM_USE_MIN_COPIES - 1));
  assert.deepEqual(emblemUseFromBoards(under.unitApps, under.itemBoards, under.analysedBoards), []);
  const at = tallyBoards(boards(EMBLEM_USE_MIN_COPIES));
  assert.equal(emblemUseFromBoards(at.unitApps, at.itemBoards, at.analysedBoards)?.[0]?.copies, EMBLEM_USE_MIN_COPIES);
  assert.deepEqual(emblemUseFromBoards(new Map(), new Map(), 0), []);
});

test('holder items: the most common full build with the emblem, only when common, never more than 3', () => {
  const boards: TestUnit[][] = [
    ...Array.from({ length: 14 }, () => [{ champId: CARRY, items: [E1, IE, X] }]),
    ...Array.from({ length: 6 }, () => [{ champId: CARRY, items: [E1, Y, Z] }]),
    ...Array.from({ length: 10 }, () => [{ champId: CARRY, items: [IE, A, B] }]),
    // SUPPORT: six different full builds (1 board each) and a common 2-item partial → no build named
    ...[[A, X], [B, Y], [Z, IE], [A, Y], [B, Z], [X, IE]].map(([i, j]) => [{ champId: SUPPORT, items: [E1, i, j] }]),
    ...Array.from({ length: 6 }, () => [{ champId: SUPPORT, items: [E1, A] }]),
  ];
  const t = tallyBoards(boards);
  const e1 = byItem(emblemUseFromBoards(t.unitApps, t.itemBoards, t.analysedBoards), E1);
  const carry = e1?.holders.find((h) => h.unitId === CARRY);
  // IE is held most (24 boards), then E1 (20), then X (14)
  assert.deepEqual(carry?.items, [IE, E1, X]);
  assert.equal(e1?.holders.find((h) => h.unitId === SUPPORT)?.items, undefined);
  assert.ok(e1?.holders.every((h) => (h.items?.length ?? 3) === 3));
});

/** Store the scenario as ranked matches (boards 0–3 of each match: cluster cE, 4–7: cB without items) */
async function storeScenario(db: NodeSqliteAdapter, matches: number) {
  const statements: DbStatement[] = [];
  for (let m = 0; m < matches; m++) {
    const id = `VN2_${m}`;
    const boards = Array.from({ length: 8 }, (_, p) => ({
      puuid: `${id}-${p}`,
      riot_id: null,
      placement: p + 1,
      level: 8,
      gold_left: 0,
      damage_dealt: 0,
      cluster_id: p < 4 ? 'cE' : 'cB',
      augments_json: null,
      traits_json: null,
      units_json: JSON.stringify(
        (p < 4 ? SCENARIO[p] : [{ champId: TANK, items: [] }]).map((u, i) => ({ ...u, stars: 2, cost: 3, row: 3, col: i }))
      ),
    }));
    statements.push(
      {
        sql: `INSERT INTO matches (match_id, region, game_datetime, patch, queue_id, tft_set_number, raw_json, ingested_at)
              VALUES (?, 'VN2', ?, '19.2', ?, ?, '', ?)`,
        params: [id, NOW - DAY + m, RANKED_TFT_QUEUE_ID, tftData.setNumber, NOW - 3600_000 + m],
      },
      { sql: 'INSERT INTO match_boards (match_id, boards_json) VALUES (?, ?)', params: [id, JSON.stringify(boards)] },
      { sql: 'INSERT INTO match_rank (match_id, rank_level) VALUES (?, ?)', params: [id, 6] }
    );
  }
  for (let i = 0; i < statements.length; i += 60) await db.batch(statements.slice(i, i + 60));
}

test('detail totals: the same boards folded and read back count by copy (boards = copies), alias applied', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  await storeScenario(db, REPEAT);
  await foldNewMatchesIntoDetails(db, 400, NOW, 1);
  const totals = await readCompDetailTotals(db, 'VN2', tftData.setNumber, 1, 3, (c) => (c === 'cE' ? 'compE' : c === 'cB' ? 'compB' : undefined), NOW);
  const blocks = detailBlocksFromTotals(totals.get('compE')!);
  assert.equal(blocks.analysedBoards, 80);
  const e1 = byItem(blocks.emblemUse, E1);
  assert.ok(e1);
  assert.equal(e1.countedBy, 'copy');
  assert.equal(e1.copies, 60);
  assert.equal(e1.boards, 60); // 40 boards on the newest-boards path: the totals only keep each unit's build
  assert.equal(e1.share, 0.75);
  assert.deepEqual(
    e1.holders.map((h) => [h.unitId, h.copies, h.items]),
    [
      [CARRY, 40, [IE, ...byId([E1, X])]], // IE on all 80 of CARRY's boards, E1 and X on 40
      [SUPPORT, 20, [...byId([A, B]), E1]], // A and B on 40 (with the Prodigy emblem too), E1 on 20
    ]
  );
  if (tftData.setNumber === 19) assert.equal(byItem(blocks.emblemUse, PRODIGY)?.copies, 20);
  // a comp without emblems: measured, empty
  assert.deepEqual(detailBlocksFromTotals(totals.get('compB')!).emblemUse, []);
});

test('a failed count leaves emblemUse out and keeps every other block of the comp', () => {
  const warn = console.warn;
  const warnings: unknown[] = [];
  console.warn = (...args: unknown[]) => void warnings.push(args);
  try {
    // SUPPORT wears E1 but is not among the fielded units (no star rows), so only the emblem count reads its builds
    class BrokenBuilds extends Map<string, Map<string, [number, number]>> {
      override get(unit: string) {
        if (unit === SUPPORT) throw new Error('bad tally');
        return super.get(unit);
      }
    }
    const t: CompDetailTotals = {
      boards: 40,
      placeSum: 160,
      stars: new Map([[CARRY, new Map<number, [number, number]>([[2, [40, 160]]])]]),
      combos: new BrokenBuilds([[CARRY, new Map<string, [number, number]>([[byId([IE, X, Y]).join('+'), [40, 160]]])]]),
      held: new Map([
        [CARRY, new Map([[IE, 40], [X, 40], [Y, 40]])],
        [SUPPORT, new Map([[E1, 20]])],
      ]),
      items: new Map<string, [number, number]>([[IE, [40, 160]], [X, [40, 160]], [Y, [40, 160]], [E1, [20, 80]]]),
    };
    const blocks = detailBlocksFromTotals(t);
    assert.ok('emblemUse' in blocks);
    assert.equal(blocks.emblemUse, undefined);
    assert.equal(blocks.analysedBoards, 40);
    assert.equal(blocks.itemDeltas.length, 4);
    assert.ok(blocks.bisDeltas[CARRY]);
    // the newest-boards path too
    const broken = new Map([
      [
        CARRY,
        {
          singleItemsMap: new Map([[E1, new Array<number>(20).fill(4)]]),
          get combosMap(): never {
            throw new Error('bad tally');
          },
        },
      ],
    ]);
    assert.equal(emblemUseFromBoards(broken, new Map([[E1, new Array<number>(20).fill(4)]]), 50), undefined);
    assert.equal(warnings.length, 2);
  } finally {
    console.warn = warn;
  }
});

test('GLOBAL pool: a thin comp\'s borrowed blocks replace its own emblemUse ([] and "not measured" included)', () => {
  const sampleUse: EmblemUse[] = [{ itemId: E1, boards: 30, copies: 30, countedBy: 'board', share: 0.3, holders: [{ unitId: CARRY, copies: 30 }] }];
  const vnComp = { id: 'compE', analysedBoards: 100, emblemUse: sampleUse } as Partial<MetaComp> as MetaComp;
  const globalComp = (emblemUse?: EmblemUse[]) =>
    // the pool reads stored payloads (JSON), as meta-engine does
    JSON.parse(
      JSON.stringify({
        id: 'compE',
        analysedBoards: 900,
        starRates: { [CARRY]: [{ stars: 2, rate: 100, avgPlace: 4 }] },
        bisDeltas: {},
        itemDeltas: [{ itemId: IE, games: 900, avgPlace: 4, placeDelta: 0 }],
        ...(emblemUse ? { emblemUse } : {}),
      })
    ) as MetaComp;
  // meta-engine rebuildRegionAnalytics: mergedComps[i] = { ...c, ...g, detailScope: 'GLOBAL' }
  const borrow = (g: MetaComp) => ({ ...vnComp, ...pooledDetailFor(globalDetailPool([g]), 'compE', []), detailScope: 'GLOBAL' as const });

  const globalUse: EmblemUse[] = [{ itemId: E2, boards: 130, copies: 130, countedBy: 'copy', share: 0.144, holders: [{ unitId: SUPPORT, copies: 130 }] }];
  assert.deepEqual(borrow(globalComp(globalUse)).emblemUse, globalUse);
  assert.deepEqual(borrow(globalComp([])).emblemUse, []);
  // a GLOBAL row stored before emblemUse existed: the server's own sample must not ride along as global numbers
  const old = borrow(globalComp());
  assert.equal(old.emblemUse, undefined);
  assert.equal('emblemUse' in JSON.parse(JSON.stringify(old)), false);
  // the totals path replaces the sample's list the same way
  const fromTotals = { ...vnComp, ...detailBlocksFromTotals({ boards: 200, placeSum: 900, stars: new Map(), combos: new Map(), held: new Map(), items: new Map() }) };
  assert.deepEqual(fromTotals.emblemUse, []);
});

test('rebuild: emblemUse reaches the stored and served comp; borrowing GLOBAL details takes GLOBAL\'s list, or none', async () => {
  const db = new NodeSqliteAdapter(':memory:');
  await db.ensureInitialized();
  // 40 matches of one archetype (boards 0–3), its first unit wearing E1 on boards 0–1: 80 of 160 boards
  const arch = META_COMPS.find((c) => !c.curated && c.units.length >= 7);
  assert.ok(arch);
  const holder = arch.units[0].champId;
  const now = Date.now(); // the rebuild reads its window from the clock
  const statements: DbStatement[] = [];
  for (let m = 0; m < 40; m++) {
    const id = `VN2_${m}`;
    const boards = Array.from({ length: 8 }, (_, p) => ({
      puuid: `${id}-${p}`,
      riot_id: null,
      placement: p + 1,
      level: 8,
      gold_left: 0,
      damage_dealt: 0,
      cluster_id: p < 4 ? arch.id : 'cB',
      augments_json: null,
      traits_json: null,
      units_json: JSON.stringify(arch.units.map((u, i) => ({ ...u, stars: 2, cost: 3, items: i === 0 && p < 2 ? [E1, IE, X] : [] }))),
    }));
    statements.push(
      {
        sql: `INSERT INTO matches (match_id, region, game_datetime, patch, queue_id, tft_set_number, raw_json, ingested_at)
              VALUES (?, 'VN2', ?, '19.2', ?, ?, '', ?)`,
        params: [id, now - 3600_000 + m, RANKED_TFT_QUEUE_ID, tftData.setNumber, now - 1800_000 + m],
      },
      { sql: 'INSERT INTO match_boards (match_id, boards_json) VALUES (?, ?)', params: [id, JSON.stringify(boards)] },
      { sql: 'INSERT INTO match_rank (match_id, rank_level) VALUES (?, ?)', params: [id, 6] }
    );
  }
  for (let i = 0; i < statements.length; i += 60) await db.batch(statements.slice(i, i + 60));

  const own = (await rebuildRegionAnalytics(db, 'VN2', 'ALL')).comps.find((c) => c.id === arch.id);
  assert.equal(own?.detailScope, undefined);
  assert.deepEqual(own?.emblemUse, [{ itemId: E1, boards: 80, copies: 80, countedBy: 'board', share: 0.5, holders: [{ unitId: holder, copies: 80, items: [...byId([E1, IE, X])] }] }]);
  // what /api/tft/comps serves (stored payload + the read pass)
  const served = (await getClusteredMetaComps(db, { region: 'VN2' })).comps.find((c) => c.id === arch.id || c.mergedIds?.includes(arch.id));
  assert.deepEqual(served?.emblemUse, own?.emblemUse);

  // A GLOBAL tier list of the same bracket with many more boards: the thin VN2 comp borrows its details
  const storeGlobal = (comp: MetaComp) =>
    replaceRegionMetaClusters(db, 'GLOBAL', 'ALL', [
      { region: 'GLOBAL', cluster_id: arch.id, tier_filter: 'ALL', payload_json: JSON.stringify(comp), games_sampled: 5000, avg_place: 4.4, updated_at: Date.now() },
    ]);
  const globalUse: EmblemUse[] = [{ itemId: E2, boards: 500, copies: 500, countedBy: 'copy', share: 0.1, holders: [{ unitId: holder, copies: 500 }] }];
  // The same comp as GLOBAL would store it, without a list of its own yet
  const { emblemUse: _ownUse, ...globalComp } = { ...own!, analysedBoards: 5000 };
  await storeGlobal({ ...globalComp, emblemUse: globalUse });
  const borrowed = (await rebuildRegionAnalytics(db, 'VN2', 'ALL')).comps.find((c) => c.id === arch.id);
  assert.equal(borrowed?.detailScope, 'GLOBAL');
  assert.deepEqual(borrowed?.emblemUse, globalUse);
  // …and from a GLOBAL row stored before emblemUse existed: no list rather than VN2's under the GLOBAL label
  await storeGlobal(globalComp);
  const fromOld = (await rebuildRegionAnalytics(db, 'VN2', 'ALL')).comps.find((c) => c.id === arch.id);
  assert.equal(fromOld?.detailScope, 'GLOBAL');
  assert.equal('emblemUse' in JSON.parse(JSON.stringify(fromOld)), false);
});

/** Deterministic PRNG for the synthetic totals (mulberry32) */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const UNITS = tftData.champions.filter((c) => !c.isSummon).map((c) => c.apiName);
const pick = <T,>(rand: () => number, arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];
/** 1–3 items, ~1 slot in 15 an emblem (≈ 40% of boards carry one, as on 19.2) */
const randomItems = (rand: () => number) =>
  Array.from({ length: 1 + Math.floor(rand() * 3) }, () => (rand() < 1 / 15 ? pick(rand, EMBLEMS) : pick(rand, FULL))).sort();

/** Totals shaped like a big server's 3-day window: 40 comps of 300–3,000 boards, 20 units with 60 builds each */
function syntheticTotals(rand: () => number): CompDetailTotals[] {
  return Array.from({ length: 40 }, () => {
    const boards = 300 + Math.floor(rand() * 2700);
    const t: CompDetailTotals = { boards, placeSum: boards * 4.5, stars: new Map(), combos: new Map(), held: new Map(), items: new Map() };
    for (const unit of Array.from({ length: 20 }, () => pick(rand, UNITS))) {
      const fielded = Math.floor(rand() * boards);
      t.stars.set(unit, new Map<number, [number, number]>([[2, [fielded, fielded * 4.5]]]));
      const combos = t.combos.get(unit) ?? new Map<string, [number, number]>();
      t.combos.set(unit, combos);
      const held = t.held.get(unit) ?? new Map<string, number>();
      t.held.set(unit, held);
      for (let b = 0; b < 60; b++) {
        const items = randomItems(rand);
        const g = 1 + Math.floor(rand() * 40);
        const cur = combos.get(items.join('+')) ?? [0, 0];
        combos.set(items.join('+'), [cur[0] + g, cur[1] + g * 4.5]);
        for (const item of new Set(items)) {
          held.set(item, (held.get(item) ?? 0) + g);
          const it = t.items.get(item) ?? [0, 0];
          t.items.set(item, [it[0] + g, it[1] + g * 4.5]);
        }
      }
    }
    return t;
  });
}

/** The newest-boards sample of one rebuild: 16,000 boards (ANALYSIS_BOARD_LIMIT) over 40 comps, 8 units a board */
function syntheticBoardSample(rand: () => number) {
  return Array.from({ length: 40 }, () =>
    tallyBoards(Array.from({ length: 400 }, () => Array.from({ length: 8 }, () => ({ champId: pick(rand, UNITS), items: rand() < 0.5 ? randomItems(rand) : [] }))))
  );
}

/** Median of 15 timed runs, in ms */
function medianMs(fn: () => void): number {
  const runs = Array.from({ length: 15 }, () => {
    const t0 = performance.now();
    fn();
    return performance.now() - t0;
  }).sort((a, b) => a - b);
  return runs[7];
}

test('benchmark: extra time per rebuild on synthetic totals and boards (printed)', () => {
  const rand = rng(19);
  const totals = syntheticTotals(rand);
  const samples = syntheticBoardSample(rand);
  let rows = 0;
  const onTotals = medianMs(() => {
    for (const t of totals) emblemUseFromTotals(t);
  });
  const blocks = medianMs(() => {
    for (const t of totals) rows += detailBlocksFromTotals(t).emblemUse?.length ?? 0;
  });
  const onBoards = medianMs(() => {
    for (const s of samples) emblemUseFromBoards(s.unitApps, s.itemBoards, s.analysedBoards);
  });
  const builds = totals.reduce((n, t) => n + [...t.combos.values()].reduce((a, m) => a + m.size, 0), 0);
  console.log(
    `emblemUse per rebuild: +${onTotals.toFixed(2)} ms on ${totals.length} synthetic comps' detail totals (${builds} unit builds; ` +
      `${((onTotals / blocks) * 100).toFixed(0)}% of detailBlocksFromTotals, ${blocks.toFixed(2)} ms with it), ` +
      `+${onBoards.toFixed(2)} ms on a 16,000-board newest-boards sample`
  );
  assert.ok(rows > 0);
});
