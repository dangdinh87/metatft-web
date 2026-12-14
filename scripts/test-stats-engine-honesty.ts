/**
 * Stats engine honesty fixes from the 10/12/2026 audit: item/trait baseline (P2-4), pairing sample
 * (P2-1), S/A sample floors (P2-1), S+ outside all ranks (P2-2), ranked entry (P2-17), Challenger call
 * failure on the ladder (P2-18). Run: npm run test:stats-engine-honesty
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tftData } from '../src/data/gameData';
import { computeEntityStatsFromBoards, fetchRegionChallengerLeaderboard } from '../src/lib/clustering/meta-engine';
import { capTiersBySample, MIN_GAMES_FOR_A, MIN_GAMES_FOR_S } from '../src/lib/clustering/tier-sample-floor';
import { bracketSplusPicks, passesSplusNumbers } from '../src/lib/consensus/splus-bracket-gate';
import { rankedTftEntry } from '../src/lib/riot/ranked-tft-entry';
import type { MetaComp, TierRank } from '../src/types/tft';

const craftables = tftData.items.filter((i) => i.category === 'craftable').map((i) => i.apiName);
const [A, B, C, D, E] = craftables;
const champ = tftData.champions.find((c) => !c.isSummon)!.apiName;

/** 80 boards, placements 1..8 ten times; longer-lived boards finish more items (the survivor effect) */
function boards(extra: (placement: number, i: number) => string[] = () => []) {
  return Array.from({ length: 80 }, (_, i) => {
    const placement = (i % 8) + 1;
    const items = placement <= 4 ? [A, B, C, D] : placement <= 6 ? [A, B] : [A];
    return {
      matchId: `m${i}`,
      puuid: `p${i}`,
      placement,
      level: 8,
      clusterId: 'c',
      patch: '19.1',
      augments: [],
      traits: [],
      units: [{ champId: champ, stars: 2 as const, cost: 4, items: [...items, ...extra(placement, i)], row: 0, col: 0 }],
    };
  });
}

test('item tiers compare with the items\' own mean, not the lobby mean 4.5 (P2-4)', () => {
  const rows = computeEntityStatsFromBoards(boards() as never, 'items');
  const a = rows.find((r) => r.id === A)!;
  const d = rows.find((r) => r.id === D)!;
  // Hits: 4 items on places 1-4, 2 on 5-6, 1 on 7-8 → (40 + 22 + 15) / 22 = 3.5
  assert.equal(Math.round((a.avgPlace - a.placeDelta) * 100) / 100, 3.5);
  // Item A is on every board (avg 4.5): against 4.5 it read as average, against the items it is the worst
  assert.equal(a.avgPlace, 4.5);
  assert.ok(a.placeDelta > 0.9);
  assert.ok(['C', 'D'].includes(a.tier), a.tier);
  assert.ok(d.placeDelta < -0.9);
  // Not every item can be "better than average" any more
  assert.ok(rows.some((r) => r.placeDelta > 0));
});

test('unit rows keep the lobby mean (4.5) as their baseline', () => {
  const rows = computeEntityStatsFromBoards(boards() as never, 'units');
  const u = rows.find((r) => r.id === champ)!;
  assert.equal(u.avgPlace, 4.5);
  assert.equal(u.placeDelta, 0);
});

test('a "best pairing" needs 10 games and is shrunk by 20 (P2-1)', () => {
  // E rides on 5 first places only: a 1.00 average from 5 games
  const rows = computeEntityStatsFromBoards(boards((p, i) => (p === 1 && i < 40 ? [E] : [])) as never, 'units');
  const u = rows.find((r) => r.id === champ)!;
  const ids = u.topPairings.map((p) => p.id);
  assert.ok(!ids.includes(E), 'a 5-game pair is not listed');
  const d = u.topPairings.find((p) => p.id === D || p.id === C)!;
  assert.ok(d, ids.join(','));
  // (2.5 × 40 + 4.5 × 20) / 60
  assert.equal(d.avgPlace, 3.17);
});

const comp = (id: string, over: Partial<MetaComp>): MetaComp =>
  ({ id, name: id, subtitle: '', tier: 'S', playstyle: 'Fast 8', difficulty: 'Trung bình', avgPlace: 3.9, top4Rate: 60, winRate: 15, pickRate: 3, gamesSampled: 500, units: [], ...over }) as MetaComp;

test('S/A floors hold over the finished tier list (Illbeats Rock Draven: A on 21 games, P2-1)', () => {
  const out = capTiersBySample([
    comp('draven', { tier: 'A', gamesSampled: 21 }),
    comp('thin-s', { tier: 'S', gamesSampled: 60 }),
    comp('thin-s2', { tier: 'S', gamesSampled: 12 }),
    comp('big', { tier: 'S', gamesSampled: MIN_GAMES_FOR_S }),
    comp('a-ok', { tier: 'A', gamesSampled: MIN_GAMES_FOR_A }),
    comp('pick', { tier: 'S+', gamesSampled: 30, consensusPick: true }),
    comp('mine', { tier: 'S', gamesSampled: 5, curated: true }),
    comp('seed', { tier: 'S', gamesSampled: 0, lowSample: true }),
  ]);
  const tier = (id: string): TierRank => out.find((c) => c.id === id)!.tier;
  assert.equal(tier('draven'), 'B');
  assert.equal(tier('thin-s'), 'A');
  assert.equal(tier('thin-s2'), 'B');
  assert.equal(tier('big'), 'S');
  assert.equal(tier('a-ok'), 'A');
  assert.equal(tier('pick'), 'S+', 'S+ keeps its own rule');
  assert.equal(tier('mine'), 'S', 'owner-picked');
  assert.equal(tier('seed'), 'S', 'no observed games: editorial tier, flagged lowSample');
});

test('in every bracket, the default one included, a S+ pick needs that list\'s own numbers to pass (Jhin, P2-2)', () => {
  const jhin = comp('jhin', { avgPlace: 4.24, top4Rate: 54.7, gamesSampled: 400 });
  const kayle = comp('kayle', { avgPlace: 3.7, top4Rate: 64, gamesSampled: 300 });
  const thin = comp('thin', { avgPlace: 3.2, top4Rate: 70, gamesSampled: 60 });
  assert.equal(passesSplusNumbers(jhin), false);
  assert.equal(passesSplusNumbers(kayle), true);
  assert.equal(passesSplusNumbers(thin), false);
  assert.deepEqual(bracketSplusPicks([jhin, kayle, thin], ['jhin', 'kayle', 'thin']), ['kayle']);
  // A pick missing from this bracket's list is not S+ here
  assert.deepEqual(bracketSplusPicks([kayle], ['jhin', 'kayle']), ['kayle']);
  assert.deepEqual(bracketSplusPicks([kayle], []), []);
  // Default (all ranks) view, 10/12/2026: Cổ Điển Jhin S+ on VN2 at 54.4% top 4, GLOBAL 54.7%, EUW1 53.3%
  for (const top4Rate of [54.4, 54.7, 53.3]) {
    const defaultJhin = comp('jhin', { avgPlace: 4.1, top4Rate, gamesSampled: 3000 });
    assert.deepEqual(bracketSplusPicks([defaultJhin, kayle], ['jhin', 'kayle']), ['kayle'], `top 4 ${top4Rate}%`);
  }
});

test('a S+ pick whose own shrunk avg is only A-level here is not S+ (VN2 Jhin 4.06, 14/12/2026)', () => {
  const jhin = comp('jhin', { avgPlace: 4.06, top4Rate: 57.4, gamesSampled: 8496 });
  const ashe = comp('ashe', { avgPlace: 3.85, top4Rate: 65.6, gamesSampled: 2519 });
  assert.equal(passesSplusNumbers(jhin), false);
  assert.equal(passesSplusNumbers(ashe), true);
});

test('a Double Up entry is never taken as the ranked tier (P2-17)', () => {
  const doubleUp = { queueType: 'RANKED_TFT_DOUBLE_UP', tier: 'DIAMOND' };
  const ranked = { queueType: 'RANKED_TFT', tier: 'GOLD' };
  assert.equal(rankedTftEntry([doubleUp]), undefined);
  assert.equal(rankedTftEntry([doubleUp, ranked]), ranked);
  assert.equal(rankedTftEntry([]), undefined);
});

test('a failed Challenger call is flagged on the ladder instead of looking like "nobody is Challenger" (P2-18)', async () => {
  const entry = (i: number) => ({ puuid: `gm-${i}`, leaguePoints: 900 - i, wins: 30, losses: 20 });
  const fake = (challengerFails: boolean) => ({
    hasValidKey: true,
    getLeagueByTier: async (_r: string, tier: string) => {
      if (tier === 'challenger') {
        if (challengerFails) throw new Error('HTTP 503');
        return { entries: [{ puuid: 'ch-1', leaguePoints: 1500, wins: 40, losses: 10 }] };
      }
      return { entries: Array.from({ length: 30 }, (_, i) => entry(i)) };
    },
    getLeagueEntriesPage: async () => [],
    getAccountByPuuid: async (_r: string, puuid: string) => ({ gameName: puuid, tagLine: 'VN2' }),
    getSummonerByPuuid: async () => ({ profileIconId: 1 }),
  });
  const failed = await fetchRegionChallengerLeaderboard(fake(true) as never, 'VN2');
  assert.equal(failed.challengerFailed, true);
  assert.equal(failed.entries?.[0].tierKey, 'Grandmaster');
  const ok = await fetchRegionChallengerLeaderboard(fake(false) as never, 'VN2');
  // Riot answered the Challenger call: an explicit false, so the page may say "not open yet" when it is empty
  assert.equal(ok.challengerFailed, false);
  assert.equal(ok.entries?.[0].tierKey, 'Challenger');
});

import { buildCompItemDeltas, detailSampleSize, ITEM_DELTA_MIN_GAMES } from '../src/components/comps/comp-detail-data';

test('item lift / drag rows need ITEM_DELTA_MIN_GAMES boards; the detail sample is analysedBoards (P2-1)', () => {
  const c = comp('shyvana', {
    gamesSampled: 164,
    analysedBoards: 40,
    isLiveClustered: true,
    itemDeltas: [
      { itemId: A, games: 30, avgPlace: 4.1, placeDelta: -0.2 },
      { itemId: B, games: ITEM_DELTA_MIN_GAMES, avgPlace: 4.6, placeDelta: 0.3 },
      { itemId: C, games: 1, avgPlace: 6, placeDelta: -1 },
    ],
  });
  assert.deepEqual(buildCompItemDeltas(c).map((d) => d.itemId), [A, B]);
  assert.equal(detailSampleSize(c), 40);
  assert.equal(detailSampleSize({ gamesSampled: 12 }), 12);
});

import { entityPageGuide } from '../src/lib/seo/entity-page-guides';

test('item page copy grades an item against the items\' own mean, not 4.5 (P2-4)', () => {
  const vi = entityPageGuide('vi')!;
  // VN2 10/12: items averaged 4.20 overall; an item at 4.15 is just average, not "clearly better"
  assert.doesNotMatch(vi.itemVsAverage(4.15, 4.2), /rõ rệt/);
  assert.match(vi.itemVsAverage(4.15, 4.2), /sát hạng trung bình chung của mọi trang bị \(4\.20\)/);
  assert.match(vi.itemVsAverage(3.9, 4.2), /tốt hơn rõ rệt/);
  assert.match(vi.itemVsAverage(4.4, 4.2), /kém hơn/);
  // No mean passed: no grade against 4.5 at all
  assert.doesNotMatch(vi.itemVsAverage(4.1), /rõ rệt|kém hơn/);
  assert.match(entityPageGuide('en')!.itemVsAverage(4.15, 4.2), /close to the average placement of all items \(4\.20\)/);
});

import { compNamedUnits } from '../src/components/comps/comp-detail-data';

test('compNamedUnits: the lineup units the comp title names', () => {
  const [c1, c2] = tftData.champions.filter((c) => !c.isSummon && c.name.length > 3);
  const c = comp('named', {
    name: `Rock ${c1.name}`,
    units: [c1, c2].map((ch, i) => ({ champId: ch.apiName, row: 0, col: i, stars: 2 as const, items: [] })),
  });
  assert.deepEqual(compNamedUnits(c), [c1.apiName]);
});
