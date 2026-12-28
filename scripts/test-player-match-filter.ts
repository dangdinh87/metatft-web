/** Narrowing, grouping and counting a player's own games on the player page. Run: npm run test:player-match-filter */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { BoardUnit, MatchParticipant } from '../src/types/tft';
import { calculateSynergies, tftData } from '../src/data/gameData';
import { buildProfileFacts } from '../src/components/players/player-profile/profile-stats';
import {
  daysAgo,
  filterGames,
  groupByDay,
  roundLabel,
  samePick,
  summarizeGames,
  type ListedGame,
  type MatchPick,
} from '../src/components/players/player-profile/match-filter';

const [champA, champB, champC] = tftData.champions.filter((c) => c.cost >= 1 && c.traits.length > 1);
const component = tftData.items.find((i) => i.category === 'component')!;
const [itemA, itemB] = tftData.items.filter((i) => i.category === 'craftable');

const unit = (champId: string, items: string[] = []) => ({ champId, stars: 2, items, row: 0, col: 0 }) as BoardUnit;
const game = (placement: number, compName: string, units: BoardUnit[], timeAgo = '2 giờ trước', otherSet = false): ListedGame => ({
  match: { placement, compName, timeAgo, level: 8, goldLeft: 0, duration: '30:00' } as unknown as MatchParticipant,
  set: tftData.setNumber,
  otherSet,
  units,
  traits: calculateSynergies(units).filter((t) => t.style > 0),
});

const games = [
  game(1, 'Comp A', [unit(champA.apiName, [itemA.apiName, itemA.apiName]), unit(champB.apiName, [component.apiName])]),
  game(5, 'Comp A', [unit(champA.apiName, [itemB.apiName])]),
  game(4, 'Comp B', [unit(champC.apiName, [itemA.apiName]), unit(champC.apiName)], '1 ngày trước'),
  game(8, 'Comp A', [], '3 ngày trước', true),
];
const places = (list: readonly ListedGame[]) => list.map((g) => g.match.placement);

test('place tabs: top 4 is places 1 to 4', () => {
  assert.deepEqual(places(filterGames(games, 'all', null)), [1, 5, 4, 8]);
  assert.deepEqual(places(filterGames(games, 'top4', null)), [1, 4]);
  assert.deepEqual(places(filterGames(games, 'bot4', null)), [5, 8]);
});

test('a picked unit or item narrows the list, together with the place tab', () => {
  assert.deepEqual(places(filterGames(games, 'all', { kind: 'unit', id: champC.apiName })), [4]);
  assert.deepEqual(places(filterGames(games, 'all', { kind: 'item', id: itemA.apiName })), [1, 4]);
  assert.deepEqual(places(filterGames(games, 'bot4', { kind: 'unit', id: champA.apiName })), [5]);
  assert.deepEqual(filterGames(games, 'bot4', { kind: 'item', id: itemA.apiName }), []);
});

test('every row of the rail opens as many games as it says', () => {
  const facts = buildProfileFacts(games.filter((g) => !g.otherSet));
  const rows: Array<[MatchPick, number]> = [
    ...facts.champs.map((c) => [{ kind: 'unit', id: c.champId }, c.games] as [MatchPick, number]),
    ...facts.items.map((i) => [{ kind: 'item', id: i.itemId }, i.games] as [MatchPick, number]),
    ...facts.traits.map((t) => [{ kind: 'trait', id: t.sample.trait.apiName }, t.games] as [MatchPick, number]),
  ];
  assert.ok(rows.length >= 5);
  for (const [pick, n] of rows) assert.equal(filterGames(games, 'all', pick).length, n, `${pick.kind} ${pick.id}`);
});

test('items: finished ones only, a doubled item is one game, its usual holder is named', () => {
  const { items } = buildProfileFacts(games.filter((g) => !g.otherSet));
  assert.deepEqual(items.map((i) => [i.itemId, i.games]), [[itemA.apiName, 2], [itemB.apiName, 1]]);
  assert.deepEqual([items[0].avgPlace, items[0].top4Pct, items[0].holderId], [2.5, 100, champA.apiName]);
  assert.equal(items.some((i) => i.itemId === component.apiName), false);
});

test('"strongest" beats the middle of the lobby; "weakest" needs a second comp to compare with', () => {
  const played = (rows: Array<[string, number[]]>) =>
    buildProfileFacts(rows.flatMap(([name, list]) => list.map((place) => game(place, name, []))));
  const names = (rows: Array<[string, number[]]>) => [played(rows).best?.name ?? null, played(rows).worst?.name ?? null];
  assert.deepEqual(names([['A', [1, 2]], ['B', [6, 7]]]), ['A', 'B']);
  assert.deepEqual(names([['A', [4, 5]]]), [null, null], 'one comp at 4.5 is neither');
  assert.deepEqual(names([['A', [1, 2]], ['B', [8]]]), ['A', null], 'a comp played once says nothing');
  assert.deepEqual(names([['A', [5, 6]], ['B', [7, 8]]]), [null, 'B']);
});

test('the summary counts the games it is given', () => {
  assert.deepEqual(summarizeGames(games.slice(0, 3)), { games: 3, avgPlace: 10 / 3, top4: 2 });
  assert.equal(summarizeGames([]), null);
});

test('picking the same row twice is recognised', () => {
  assert.ok(samePick({ kind: 'unit', id: 'x' }, { kind: 'unit', id: 'x' }));
  assert.equal(samePick({ kind: 'unit', id: 'x' }, { kind: 'item', id: 'x' }), false);
  assert.equal(samePick(null, { kind: 'item', id: 'x' }), false);
});

test("days ago are read off the server's words", () => {
  const cases: Array<[string, number | null]> = [
    ['Vừa xong', 0], ['5 phút trước', 0], ['23 giờ trước', 0], ['1 ngày trước', 1], ['Hôm qua', 1], ['2 tuần trước', 14],
    ['3h ago', 0], ['2d ago', 2], ['', null], ['lâu rồi', null],
  ];
  for (const [text, days] of cases) assert.equal(daysAgo(text), days, text);
});

test('games are grouped by day in the order they were played', () => {
  const groups = groupByDay(games);
  assert.deepEqual(groups.map((g) => [g.days, g.games.length]), [[0, 2], [1, 1], [3, 1]]);
  assert.deepEqual(groups.flatMap((g) => places(g.games)), places(games));
});

test("Riot's round number reads as stage-round", () => {
  const cases: Array<[number | undefined, string | null]> = [
    [1, '1-1'], [4, '1-4'], [5, '2-1'], [11, '2-7'], [12, '3-1'], [38, '6-6'], [40, '7-1'], [0, null], [undefined, null], [3.5, null],
  ];
  for (const [round, label] of cases) assert.equal(roundLabel(round), label, String(round));
});
