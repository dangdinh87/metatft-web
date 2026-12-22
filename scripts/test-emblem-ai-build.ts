/**
 * Emblem Lab "AI ráp" (POST /api/emblem-lab/ai-build) without a model: the parse and repair of model answers
 * (src/lib/emblem-lab/ai-build.ts) on fixture answers, and the handler (ai-build-handler.ts) with a stand-in model:
 * cache, limits, deadline, refusal. The model's numbers are never trusted: traits are recounted here from the raw set
 * data, independently of emblem-rules.ts.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIVE_SET_NUMBER } from '../src/data/set-registry';
import { loadedSetBundle } from '../src/data/set-datasets';
import { aiBuildPool, buildAiPrompt, cleanExplain, parseAiAnswer, parsePicks, repairAiAnswer, type AiBuildResponse } from '../src/lib/emblem-lab/ai-build';
import { handleEmblemAiBuild, parseAiRank, resetAiBuildState, type AiBuildEnv, type AiBuildRank } from '../src/lib/emblem-lab/ai-build-handler';
import { getEmblemRules } from '../src/lib/emblem-lab/emblem-rules';
import type { MetaComp } from '../src/types/tft';
import vn2 from './fixtures/emblem-autobuild-VN2.json';

const rules = getEmblemRules(LIVE_SET_NUMBER)!;
const data = loadedSetBundle(LIVE_SET_NUMBER)!.data;
const live = vn2.comps as unknown as MetaComp[];
const pool = aiBuildPool(live);
const PENTAKILL = 'DA_Pentakill19_Emblem';
const ROCK = 'DA_DemonVision19_Emblem';
const JAZZ = 'DA_Jazz19_Emblem';

const idOf = (nameEn: string) => data.champions.find((c) => c.nameEn === nameEn && !c.isSummon)!.apiName;
const traitId = (nameEn: string) => data.traits.find((t) => t.nameEn === nameEn)!.apiName;
const traitOfEmblem = (id: string) => {
  const item = data.items.find((i) => i.apiName === id)!;
  return data.traits.find((t) => t.name === item.emblemTraitName || t.nameEn === item.emblemTraitNameEn)!.apiName;
};
function recount(units: Array<{ champId: string }>, holders: Array<{ emblemId: string; holderId: string }>): Map<string, number> {
  const out = new Map<string, number>();
  for (const unit of units) {
    const champ = data.champions.find((c) => c.apiName === unit.champId)!;
    const own = champ.traits.map((name) => data.traits.find((t) => t.name === name)!.apiName);
    const granted = holders.filter((h) => h.holderId === unit.champId).map((h) => traitOfEmblem(h.emblemId)).filter((t) => !own.includes(t));
    for (const t of new Set([...own, ...granted])) out.set(t, (out.get(t) ?? 0) + 1);
  }
  return out;
}

const answer = (comps: unknown[]) => JSON.stringify({ comps });

test('the picks: known emblem ids only, three at most, a repeat kept', () => {
  assert.deepEqual(parsePicks(rules, [PENTAKILL, PENTAKILL, 'nope', '../x', ROCK, JAZZ]), [PENTAKILL, PENTAKILL, ROCK]);
  assert.deepEqual(parsePicks(rules, 'DA_Pentakill19_Emblem'), []);
});

test('the prompt names the emblems, the rules and real comps, never a stat', () => {
  const { system, user } = buildAiPrompt(rules, pool, [PENTAKILL, ROCK], 'vi');
  assert.match(user, /Emblems held: Pentakill, Rock/);
  assert.match(user, /Mordekaiser 5: Pentakill/);
  assert.match(user, /Smeech 7 L9/);
  assert.match(system, /must not already have that trait/);
  assert.match(system, /Never write numbers/);
  assert.doesNotMatch(user, /avg|top ?4|%/i);
  assert.ok(user.length < 9000, `prompt ${user.length} chars`);
});

test('a model answer is found inside a code fence or prose; garbage gives nothing', () => {
  const comp = { units: ['Kayle'], emblems: [] };
  assert.equal(parseAiAnswer('```json\n' + answer([comp]) + '\n```').length, 1);
  assert.equal(parseAiAnswer('Here you go: ' + answer([comp, comp, comp]) + ' enjoy').length, 2);
  assert.deepEqual(parseAiAnswer('no json here'), []);
  assert.deepEqual(parseAiAnswer('{"comps": [oops'), []);
});

test('a good answer passes with the traits counted by code, not by the model', () => {
  const text = answer([{
    base: 'Pentakill Kayle',
    units: ['Kayle', 'Yorick', 'Olaf', 'Mel', 'Locke', 'Swain', 'Galio', 'Karthus'],
    emblems: [{ emblem: 'Pentakill', holder: 'Galio' }],
    carries: ['Kayle', 'Mel'],
    why: 'Giữ khung Kayle, thêm Karthus cho đủ Pentakill. Top 4 tới 99% luôn!',
  }]);
  const [comp] = repairAiAnswer(rules, pool, [PENTAKILL], text);
  assert.ok(comp);
  assert.equal(comp.units.length, 8);
  assert.deepEqual(comp.emblems, [{ emblemId: PENTAKILL, holderId: idOf('Galio') }]);
  assert.ok(comp.units.find((u) => u.champId === idOf('Galio'))!.items.includes(PENTAKILL), 'the holder wears it');
  assert.equal(recount(comp.units, comp.emblems).get(traitId('Pentakill')), 5);
  assert.deepEqual(comp.steps, [{ traitId: traitId('Pentakill'), from: 3, to: 5 }]);
  assert.equal(comp.explain, 'Giữ khung Kayle, thêm Karthus cho đủ Pentakill.', 'the sentence with a number is gone');
  assert.ok(comp.baseCompId);
  assert.ok(comp.units.find((u) => u.champId === idOf('Kayle'))!.items.length >= 2, 'a carry gets real items');
});

test('unknown, repeated and level-9 units are dropped, the lineup filled back to 8', () => {
  const text = answer([{
    units: ['Kayle', 'kayle', 'Yorick', 'Olaf', 'Teemo Supreme', 'Smeech', 'Mel', 'Locke', 'Karthus'],
    emblems: [{ emblem: 'Ấn Pentakill', holder: 'Mel' }],
    carries: ['Kayle'],
  }]);
  const [comp] = repairAiAnswer(rules, pool, [PENTAKILL], text);
  assert.ok(comp);
  assert.equal(comp.units.length, 8);
  const ids = comp.units.map((u) => u.champId);
  assert.equal(new Set(ids).size, 8);
  assert.ok(!ids.includes(idOf('Smeech')));
  for (const repair of ['unit-unknown', 'unit-duplicate', 'unit-late', 'unit-filled'] as const) assert.ok(comp.repairs.includes(repair), repair);
});

test('an illegal holder is moved to a legal one; a holder already in the trait never keeps it', () => {
  const text = answer([{
    units: ['Kayle', 'Yorick', 'Olaf', 'Mel', 'Locke', 'Swain', 'Galio', 'Karthus'],
    emblems: [{ emblem: 'Pentakill', holder: 'Yorick' }],
    carries: ['Kayle'],
  }]);
  const [comp] = repairAiAnswer(rules, pool, [PENTAKILL], text);
  assert.ok(comp);
  assert.notEqual(comp.emblems[0].holderId, idOf('Yorick'));
  assert.ok(comp.repairs.includes('holder-moved'));
  const holder = data.champions.find((c) => c.apiName === comp.emblems[0].holderId)!;
  assert.ok(!holder.traitsEn?.includes('Pentakill'));
});

test('a copy that does nothing gets one swap toward its trait, or the comp is refused', () => {
  // Rock 0 here: one Rock unit plus the emblem is still under Rock's first tier (3), so a Rock unit comes in
  const text = answer([{
    units: ['Jinx', 'Lucian', 'Galio', 'Shyvana', 'Yuumi', 'Annie', 'Braum', 'Olaf'],
    emblems: [{ emblem: 'Rock', holder: 'Annie' }],
    carries: ['Jinx'],
    why: 'Annie cầm ấn Rock cho đủ tộc.',
  }]);
  const [comp] = repairAiAnswer(rules, pool, [ROCK], text);
  assert.ok(comp, 'repaired by one swap');
  assert.ok(comp.repairs.includes('unit-swapped'));
  assert.equal(comp.explain, undefined, 'the model\'s words no longer describe a comp the server changed');
  assert.ok((recount(comp.units, comp.emblems).get(traitId('Rock')) ?? 0) >= 3);
  // Four units named right: no comp is rebuilt from that
  assert.deepEqual(repairAiAnswer(rules, pool, [ROCK], answer([{ units: ['Jinx', 'Lucian', 'Foo', 'Bar', 'Baz', 'Galio'] }])), []);
});

test('the explanation keeps plain sentences without numbers, links or em dashes', () => {
  assert.equal(cleanExplain('**Mạnh** cuối game — dễ lên. Xem https://x.y nha. 4.12 hạng TB.'), 'Mạnh cuối game, dễ lên. Xem nha.');
  assert.equal(cleanExplain('Top 1 rate 30%'), undefined);
  assert.equal(cleanExplain(42), undefined);
});

// ---- the handler, with a stand-in model ----
const good = answer([{
  base: 'Pentakill Kayle',
  units: ['Kayle', 'Yorick', 'Olaf', 'Mel', 'Locke', 'Swain', 'Galio', 'Karthus'],
  emblems: [{ emblem: 'Pentakill', holder: 'Galio' }],
  carries: ['Kayle'],
  why: 'Giữ khung Kayle.',
}]);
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
