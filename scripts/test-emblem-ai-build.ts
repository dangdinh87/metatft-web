/**
 * Emblem Lab "AI gợi ý" (POST /api/emblem-lab/ai-build) without a model: the boards offered, the reading of model answers
 * (src/lib/emblem-lab/ai-build.ts) on fixture answers, and the handler (ai-build-handler.ts) with a stand-in model:
 * cache, limits, deadline, refusal. Whatever the model says, the comp returned is one the builder made or scored: every
 * emblem works, nothing on the page is repeated (owner 31/12/2026: the AI row was the first suggestion made worse).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIVE_SET_NUMBER } from '../src/data/set-registry';
import { champById } from '../src/data/gameData';
import { aiBuildOptions, aiBuildPool, buildAiPrompt, cleanExplain, parseAiAnswer, parsePicks, readAiAnswer, type AiBuildResponse } from '../src/lib/emblem-lab/ai-build';
import { handleEmblemAiBuild, parseAiRank, resetAiBuildState, type AiBuildEnv, type AiBuildRank } from '../src/lib/emblem-lab/ai-build-handler';
import { sharedUnits } from '../src/lib/emblem-lab/emblem-autobuild';
import { getEmblemRules } from '../src/lib/emblem-lab/emblem-rules';
import type { MetaComp } from '../src/types/tft';
import vn2 from './fixtures/emblem-autobuild-VN2.json';

const rules = getEmblemRules(LIVE_SET_NUMBER)!;
const live = vn2.comps as unknown as MetaComp[];
const pool = aiBuildPool(live);
const PENTAKILL = 'DA_Pentakill19_Emblem';
const ROCK = 'DA_DemonVision19_Emblem';
const JAZZ = 'DA_Jazz19_Emblem';
/** The owner's three emblems of 31/12/2026 */
const PICKS = ['DA_Hitmaker19_Emblem', 'DA_Renegade19_Emblem', 'DA_Bodyguard19_Emblem'];
const offered = aiBuildOptions(rules, pool, PICKS);

const nameOf = (id: string) => champById.get(id)!.name;
const labels = (i: number) => offered.options[i].board.map((unit) => nameOf(unit.champId));
const answer = (comps: unknown[]) => JSON.stringify({ comps });
const read = (comps: unknown[]) => readAiAnswer(rules, pool, PICKS, offered, answer(comps));

test('the picks: known emblem ids only, three at most, a repeat kept', () => {
  assert.deepEqual(parsePicks(rules, [PENTAKILL, PENTAKILL, 'nope', '../x', ROCK, JAZZ]), [PENTAKILL, PENTAKILL, ROCK]);
  assert.deepEqual(parsePicks(rules, 'DA_Pentakill19_Emblem'), []);
});

test('the boards offered are the next ones, none on the page already', () => {
  assert.equal(offered.shown.length, 3);
  assert.ok(offered.options.length >= 4, `${offered.options.length} boards`);
  for (const option of offered.options) {
    for (const shown of offered.shown) assert.ok(sharedUnits(option.board, shown.board) <= 6, option.seed.name);
    for (const copy of option.copies) assert.notEqual(copy.effect, 'none');
  }
});

test('the prompt lists the boards and the emblems in the page language, never a stat', () => {
  const { system, user } = buildAiPrompt(rules, offered, PICKS, 'vi');
  assert.match(user, /Emblems held: Hitmaker, Ngoại Đạo, Vệ Sĩ/);
  assert.match(user, /\nA: .*\| carry .*\| emblems .*Hitmaker on /);
  assert.match(user, /Smeech 7 L9/);
  assert.match(system, /Never write numbers/);
  assert.doesNotMatch(user, /avg|top ?4|%/i);
  assert.ok(user.length < 9000, `prompt ${user.length} chars`);
  assert.match(buildAiPrompt(rules, offered, PICKS, 'en').user, /Emblems held: Hitmaker, Renegade, Bodyguard/);
});

test('a model answer is found inside a code fence or prose; garbage gives nothing', () => {
  const comp = { board: 'A', units: ['Kayle'] };
  assert.equal(parseAiAnswer('```json\n' + answer([comp]) + '\n```').length, 1);
  assert.equal(parseAiAnswer('Here you go: ' + answer([comp, comp, comp]) + ' enjoy').length, 2);
  assert.deepEqual(parseAiAnswer('no json here'), []);
  assert.deepEqual(parseAiAnswer('{"comps": [oops'), []);
});

test('a board kept as listed: the builder\'s holders and items, the model\'s words without numbers', () => {
  const carry = nameOf(offered.options[1].carries[0]);
  const [comp] = read([{ board: 'B', units: labels(1), why: `${carry} gánh sát thương chính. Top 4 tới 99% luôn!` }]);
  assert.equal(comp.baseCompId, offered.options[1].seed.id);
  assert.deepEqual(comp.units.map((unit) => unit.champId), offered.options[1].board.map((unit) => unit.champId));
  assert.deepEqual(comp.emblems.map((e) => e.holderId), offered.options[1].copies.map((copy) => copy.holderId));
  for (const e of comp.emblems) assert.ok(comp.units.find((u) => u.champId === e.holderId)!.items.includes(e.emblemId), 'the holder wears it');
  assert.equal(comp.explain, `${carry} gánh sát thương chính.`);
});

test('an edit that makes the board worse is refused: the listed board, without the words about the other one', () => {
  const items = new Set(offered.options[0].board.filter((unit) => unit.items.length).map((unit) => unit.champId));
  const broken = offered.options[0].board.map((unit) => unit.champId).filter((id) => !items.has(id));
  const units = [...labels(0).filter((name) => name !== nameOf(broken[0])), 'Kobuko'];
  const [comp] = read([{ board: 'A', units, why: 'Kobuko đỡ đòn tốt.' }]);
  assert.deepEqual(comp.units.map((unit) => unit.champId), offered.options[0].board.map((unit) => unit.champId));
  assert.equal(comp.explain, undefined);
  // Unknown, repeated or level-9 units, a missing carry: the same
  for (const bad of [['Teemo Supreme', ...labels(0).slice(1)], [labels(0)[1], ...labels(0).slice(1)], ['Smeech', ...labels(0).slice(1)], ['Kayle']]) {
    assert.equal(read([{ board: 'A', units: bad }])[0].baseCompId, offered.options[0].seed.id);
  }
});

test('a sentence about a unit that is not on the board goes', () => {
  const [comp] = read([{ board: 'A', units: labels(0), why: 'Kobuko đỡ đòn cho cả đội. Đội này dễ chơi.' }]);
  assert.equal(comp.explain, 'Đội này dễ chơi.');
});

test('a sentence saying what an emblem or a trait does goes: the models make it up', () => {
  const why = (text: string) => read([{ board: 'A', units: labels(0), why: text }])[0].explain;
  assert.equal(why('Hitmaker giúp bắn nhanh hơn. Đội này dễ chơi.'), 'Đội này dễ chơi.');
  assert.equal(why('Huy hiệu này tăng độ sống. Ấn giúp hồi máu. Ngoại Đạo hút máu.'), undefined);
});

test('no board of the list named, or the same one twice: dropped', () => {
  assert.deepEqual(read([{ board: 'Z', units: labels(0) }, { units: labels(0) }]), []);
  assert.equal(read([{ board: 'A', units: labels(0) }, { board: 'Board A', units: labels(0) }]).length, 1);
  assert.equal(read([{ board: 'A', units: labels(0) }, { board: 'C' }]).length, 2);
});

test('the explanation keeps plain sentences without numbers, links or em dashes', () => {
  assert.equal(cleanExplain('**Mạnh** cuối game — dễ lên. Xem https://x.y nha. 4.12 hạng TB.'), 'Mạnh cuối game, dễ lên. Xem nha.');
  assert.equal(cleanExplain('Top 1 rate 30%'), undefined);
  assert.equal(cleanExplain(42), undefined);
});

// ---- the handler, with a stand-in model ----
const good = answer([{ board: 'A', why: 'Đội này dễ lên.' }]);
function env(complete: AiBuildEnv['complete'], extra: Partial<AiBuildEnv> = {}): AiBuildEnv & { calls: () => number } {
  let calls = 0;
  return {
    loadComps: async () => live,
    complete: async (system, user, signal) => {
      calls += 1;
      return complete!(system, user, signal);
    },
    calls: () => calls,
    ...extra,
  };
}
const call = async (body: unknown, e: AiBuildEnv, ip = '1.1.1.1') => {
  const res = await handleEmblemAiBuild(body, { ip }, e);
  return { status: res.status, body: (await res.json()) as AiBuildResponse };
};

test('handler: a valid answer, then the same picks from any IP out of the cache without a model call', async () => {
  resetAiBuildState();
  const e = env(async () => good);
  const first = await call({ emblems: [PENTAKILL], region: 'VN2' }, e);
  assert.equal(first.status, 200);
  assert.ok(first.body.ok && first.body.comps.length === 1 && !first.body.cached);
  const again = await call({ emblems: [PENTAKILL], region: 'VN2' }, e, '9.9.9.9');
  assert.ok(again.body.ok && again.body.cached);
  assert.equal(e.calls(), 1);
  // Another server is another question
  await call({ emblems: [PENTAKILL], region: 'GLOBAL' }, e, '9.9.9.9');
  assert.equal(e.calls(), 2);
});

test('handler: bad requests, refusals, timeouts and per-IP limits', async () => {
  resetAiBuildState();
  assert.equal((await call({ emblems: ['nope'] }, env(async () => good))).status, 400);
  assert.equal((await call(null, env(async () => good))).status, 400);

  const junk = await call({ emblems: [ROCK, JAZZ], region: 'VN2' }, env(async () => 'Sorry, I cannot help with that.'), '2.2.2.2');
  assert.equal(junk.status, 422);
  assert.deepEqual(junk.body, { ok: false, error: 'invalid' });

  const slow = env((_s, _u, signal) => new Promise<string>((resolve) => signal.addEventListener('abort', () => resolve(''))), { deadlineMs: 50 });
  const late = await call({ emblems: [JAZZ], region: 'VN2' }, slow, '3.3.3.3');
  assert.equal(late.status, 504);
  assert.deepEqual(late.body, { ok: false, error: 'timeout' });

  // Burst of 2 per 10 s per IP: the third new question is refused with Retry-After
  const e = env(async () => good);
  const picks = [[PENTAKILL, ROCK], [PENTAKILL, JAZZ], [ROCK, ROCK]];
  const statuses = [];
  for (const emblems of picks) statuses.push((await call({ emblems, region: 'VN2' }, e, '4.4.4.4')).status);
  assert.equal(statuses[2], 429);
  const edge = env(async () => good, { edgeLimiter: { limit: async () => ({ success: false }) } });
  assert.equal((await call({ emblems: [PENTAKILL, PENTAKILL] }, edge, '5.5.5.5')).status, 429);
  assert.equal(edge.calls(), 0, 'the edge limit stops it before the model');
});

test('rank: the AI builds from the page rank, each rank its own cache entry (owner: "sửa AI theo rank luôn đi")', async () => {
  assert.deepEqual(parseAiRank(undefined), { tier: 'AUTO' });
  assert.deepEqual(parseAiRank('diamond'), { tier: 'DIAMOND' });
  assert.deepEqual(parseAiRank('NOT_A_TIER'), { tier: 'AUTO' });
  assert.deepEqual(parseAiRank("GOLD'; drop"), { tier: 'AUTO' });
  const free = parseAiRank('RANKS:4,7');
  assert.equal(free.ranks, '4,7', JSON.stringify(free));

  resetAiBuildState();
  const asked: Array<AiBuildRank | undefined> = [];
  const e = env(async () => good, { loadComps: async (_region, rank) => (asked.push(rank), live) });
  await call({ emblems: [PENTAKILL], region: 'VN2', tier: 'DIAMOND' }, e, '6.6.6.6');
  assert.deepEqual(asked.at(-1), { tier: 'DIAMOND' });
  await call({ emblems: [PENTAKILL], region: 'VN2', tier: 'DIAMOND' }, e, '6.6.6.6');
  assert.equal(e.calls(), 1, 'same rank = cached answer');
  await call({ emblems: [PENTAKILL], region: 'VN2', tier: 'GOLD' }, e, '7.7.7.7');
  assert.equal(e.calls(), 2, 'another rank is another question');
  assert.deepEqual(asked.at(-1), { tier: 'GOLD' });
});
