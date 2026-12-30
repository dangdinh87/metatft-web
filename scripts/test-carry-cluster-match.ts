import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  boardCarryIds,
  buildArchetypeSignatures,
  CARRY_MISMATCH_FACTOR,
  MAIN_CARRY_MISMATCH_FACTOR,
  matchArchetype,
  matchTemplates,
  MATCH_THRESHOLD,
  type MatchUnit, compLead } from '../src/lib/clustering/archetype-signature-match';
import matchLineups from '../src/data/comp-match-lineups-set19.json';
import { calculateSynergies, champById } from '../src/data/gameData';
import { META_COMPS } from '../src/data/metaComps';
import type { BoardUnit, MetaComp } from '../src/types/tft';

const DMG = ['TFT_Item_Deathblade', 'TFT_Item_InfinityEdge', 'TFT_Item_LastWhisper'];
const TANK = ['TFT_Item_WarmogsArmor', 'TFT_Item_BrambleVest', 'TFT_Item_DragonsClaw'];
const FRONT = ['DA_Galio19', 'DA_Taric19', 'DA_Zac19', 'DA_Illaoi19'];

/** Template: the frontline plus `carry` holding damage items */
function template(id: string, carry: string, extra: string[] = []): MetaComp {
  const units = [...FRONT, ...extra, carry].map((champId, i) => ({
    champId,
    row: 0,
    col: i % 7,
    stars: 2,
    items: champId === carry ? DMG : [],
  }));
  return { id, name: id, tags: [], units } as unknown as MetaComp;
}

const board = (carry: string, items = DMG, extra: string[] = []): MatchUnit[] =>
  [...FRONT, ...extra, carry].map((champId) => ({ champId, stars: champId === carry ? 3 : 2, items: champId === carry ? items : [] }));

test('a board carry holds three items, at least two of them damage items; main carry first', () => {
  assert.deepEqual(boardCarryIds(board('DA_Renekton19')), ['DA_Renekton19']);
  assert.deepEqual(boardCarryIds(board('DA_Renekton19', TANK)), [], 'three tank items: a tank, not a carry');
  const two = board('DA_Renekton19');
  two.push({ champId: 'DA_Ashe19', stars: 2, items: ['TFT_Item_LastWhisper', 'TFT_Item_GuinsoosRageblade', 'TFT_Item_WarmogsArmor'] });
  assert.deepEqual(boardCarryIds(two), ['DA_Renekton19', 'DA_Ashe19'], 'three damage items beat two');
});

test('the board joins the template built around its carry, not the one sharing its frontline', () => {
  const sigs = buildArchetypeSignatures([template('ashe-comp', 'DA_Ashe19'), template('renekton-comp', 'DA_Renekton19')]);
  // Renekton carrying next to an itemless Ashe: same units for both templates
  const b = [...board('DA_Renekton19'), { champId: 'DA_Ashe19', stars: 2, items: [] }];
  const traits = new Map<string, number>();
  const withRule = matchArchetype(b, traits, sigs);
  assert.equal(withRule.sig?.comp.id, 'renekton-comp');
  const ashe = matchArchetype(b, traits, [sigs[0]]);
  const asheOld = matchArchetype(b, traits, [sigs[0]], { carryRule: false });
  assert.ok(Math.abs(ashe.sim - asheOld.sim * CARRY_MISMATCH_FACTOR) < 1e-9, 'no shared carry: × CARRY_MISMATCH_FACTOR');
});

test('a second carry the template knows softens the penalty; boards without a carry are scored as before', () => {
  const sigs = buildArchetypeSignatures([template('ashe-comp', 'DA_Ashe19')]);
  const b = board('DA_Renekton19');
  b.push({ champId: 'DA_Ashe19', stars: 2, items: ['TFT_Item_LastWhisper', 'TFT_Item_GuinsoosRageblade', 'TFT_Item_WarmogsArmor'] });
  const traits = new Map<string, number>();
  const now = matchArchetype(b, traits, sigs).sim;
  const old = matchArchetype(b, traits, sigs, { carryRule: false }).sim;
  assert.ok(Math.abs(now - old * MAIN_CARRY_MISMATCH_FACTOR) < 1e-9);
  const plain = board('DA_Ashe19', []);
  assert.equal(matchArchetype(plain, traits, sigs).sim, matchArchetype(plain, traits, sigs, { carryRule: false }).sim);
});

test('the board goes to the template it is mostly made of, not one sharing 3 units and the carry (K/DA Ahri vs Prodigy Malzahar, 14/12)', () => {
  const unit = (champId: string, items: string[] = []) => ({ champId, row: 0, col: 0, stars: 2, items });
  const malz = { id: 'malzahar-braum', name: 'm', tags: [], units: ['Neeko', 'Lux', 'Braum', 'Ekko', 'Malzahar', 'Alune', 'Leona'].map((c) => unit(`DA_${c}19`, c === 'Malzahar' ? DMG : [])) } as unknown as MetaComp;
  const ahri = { id: 'kda-ahri', name: 'a', tags: [], units: ['Ahri', 'Alune', 'Garen', 'KSante', 'Leona', 'Malzahar', 'Viego', 'Yone'].map((c) => unit(`DA_${c}19`, c === 'Ahri' ? DMG : [])) } as unknown as MetaComp;
  const sigs = buildArchetypeSignatures([malz, ahri]);
  // A K/DA Ahri board whose items went on Malzahar
  const b: MatchUnit[] = ['Ahri', 'Alune', 'Garen', 'KSante', 'Leona', 'Malzahar', 'Viego', 'Yone'].map((c) => ({ champId: `DA_${c}19`, stars: 2, items: c === 'Malzahar' ? DMG : [] }));
  assert.equal(matchArchetype(b, new Map(), sigs).sig?.comp.id, 'kda-ahri');
  // The plain similarity (what the threshold reads) is unchanged by the board-share ranking
  assert.equal(matchArchetype(b, new Map(), [sigs[1]]).sim, matchArchetype(b, new Map(), [sigs[1]], { boardShareFloor: 1 }).sim);
});

// ── The lineups boards are matched against (comp-match-lineups-set19.json, 26/12/2026) ──

const lineup = (id: string) => (matchLineups.comps as unknown as Record<string, BoardUnit[]>)[id];

test('matchTemplates: refreshed lineups replace the seed, dropped seeds take no boards, new ids are added', () => {
  const seeds = [template('old', 'DA_Ashe19'), template('kept', 'DA_Renekton19'), template('gone', 'DA_Kayle19')];
  const units = template('x', 'DA_Jinx19').units;
  const out = matchTemplates(seeds, { comps: { old: units, 'live-new': units }, dropped: ['gone'] });
  assert.deepEqual(out.map((c) => c.id), ['old', 'kept', 'live-new']);
  assert.deepEqual(out[0].units, units);
  assert.equal(out[1], seeds[1], 'a seed without a refreshed lineup is matched as it is');
  assert.deepEqual(matchTemplates(seeds, { comps: {}, dropped: [] }), seeds, 'no file for the set: the seeds');
});

test('comp-match-lineups: known champions and seeds, no emblems (one would only take boards holding it)', () => {
  const seedIds = new Set(META_COMPS.map((c) => c.id));
  for (const [id, units] of Object.entries(matchLineups.comps as unknown as Record<string, BoardUnit[]>)) {
    assert.ok(seedIds.has(id) || id.startsWith('live-'), `${id}: a seed or the id of a comp already listed`);
    assert.ok(units.length >= 7 && units.length <= 10, `${id}: ${units.length} units`);
    for (const u of units) {
      assert.ok(champById.has(u.champId), `${id}: unknown ${u.champId}`);
      assert.ok(!u.items.some((i) => /_Emblem/i.test(i)), `${id}: emblem on ${u.champId}`);
    }
  }
  for (const id of matchLineups.dropped) assert.ok(seedIds.has(id), `dropped ${id} is not a seed`);
});

test('every refreshed comp takes its own board; Encore Ahri boards no longer join Jazz Jinx', () => {
  const now = buildArchetypeSignatures(matchTemplates(META_COMPS));
  const before = buildArchetypeSignatures(META_COMPS);
  const traitsOf = (units: BoardUnit[]) =>
    new Map(calculateSynergies(units).filter((s) => s.style > 0).map((s) => [s.trait.apiName, s.count] as [string, number]));
  for (const id of Object.keys(matchLineups.comps)) {
    const r = matchArchetype(lineup(id), traitsOf(lineup(id)), now);
    assert.equal(r.sig?.comp.id, id);
    assert.ok(r.sim >= MATCH_THRESHOLD, `${id}: ${r.sim}`);
  }
  // The winning Ahri board: items on Smeech instead of Ahri
  const ahri = 's19-encore19-heartsteel19-ezreal19';
  const smeech: BoardUnit[] = [
    ...['DA_Yuumi19', 'DA_Galio19', 'DA_Lucian19', 'DA_Leona19', 'DA_Illaoi19', 'DA_Garen19', 'DA_Ahri19', 'DA_KSante19'].map(
      (champId, i) => ({ champId, row: 0, col: i % 7, stars: 2, items: [] as string[] })
    ),
    { champId: 'DA_Smeech19', row: 3, col: 0, stars: 2, items: DMG },
  ];
  assert.equal(matchArchetype(smeech, traitsOf(smeech), before).sig?.comp.id, 's19-ionicspark19-jazz19-jinx19');
  assert.equal(matchArchetype(smeech, traitsOf(smeech), now).sig?.comp.id, ahri);
});

test('mixed rows are split: Vladimir without Jhin, Mordekaiser with Nidalee or with Kayle, Xayah with Yuumi or Janna (30/12/2026)', () => {
  const now = buildArchetypeSignatures(matchTemplates(META_COMPS));
  const holds: Record<string, string[]> = {
    Jhin: DMG,
    Mordekaiser: ['TFT_Item_Bloodthirster', 'TFT_Item_GuardianAngel', 'TFT_Item_GuinsoosRageblade'],
    Vladimir: ['TFT_Item_JeweledGauntlet', 'TFT_Item_SpearOfShojin', 'TFT_Item_BlueBuff'],
    Xayah: ['TFT_Item_InfinityEdge', 'TFT_Item_LastWhisper', 'TFT_Item_SpearOfShojin'],
  };
  const home = (names: string) => {
    const units: BoardUnit[] = names.split(' ').map((c, i) => ({ champId: `DA_${c}19`, row: 0, col: i % 7, stars: 2, items: holds[c] ?? [] }));
    const traits = new Map(calculateSynergies(units).filter((s) => s.style > 0).map((s) => [s.trait.apiName, s.count] as [string, number]));
    return matchArchetype(units, traits, now).sig?.comp.id;
  };
  assert.equal(home('Vladimir Mel KSante Thresh Bard Jax Vi Smeech Nunu'), 'live-edm-vladimir');
  assert.equal(home('Jhin Thresh Vladimir Galio Lucian Nasus Mel KSante Smeech'), 's19-virtuosos19-jhin19-vladimir19');
  assert.equal(home('Mordekaiser Yorick Viego Olaf Garen Karthus Mel Nidalee Rell'), 's19-pentakill19-kayle19');
  assert.equal(home('Mordekaiser Kayle Yorick Olaf Viego Karthus Gnar Locke Swain'), 'live-pentakill-kayle');
  assert.equal(home('Xayah Yuumi Wukong Lucian Galio Illaoi Rell Smeech Yone'), 's19-heavenscale19-xayah19-galio19');
  assert.equal(home('Xayah Janna Wukong LeeSin Leona KSante Alune DrMundo MissFortune'), 's19-heavenscale19-xayah19-leona19');
});

test('comp-match-lineups: every pair kept apart names two comps boards can join', () => {
  const ids = new Set(matchTemplates(META_COMPS).map((c) => c.id));
  for (const pair of matchLineups.apart) {
    assert.equal(new Set(pair).size, 2);
    for (const id of pair) assert.ok(ids.has(id), `${id} takes no boards`);
  }
});

test('a comp named after a unit takes no board without it (Tốc Kích Zeri 4.76 → 4.95, 30/12/2026)', () => {
  const seedIds = new Set(matchTemplates(META_COMPS).map((c) => c.id));
  for (const [id, units] of Object.entries(matchLineups.requires)) {
    assert.ok(seedIds.has(id), `${id} takes no boards`);
    for (const u of units) assert.ok(champById.has(u), `${id}: unknown ${u}`);
  }
  const zeri = 's19-swiftstriker19-jazz19-zeri19';
  const units = matchTemplates(META_COMPS).find((c) => c.id === zeri)!.units;
  const traits = (list: BoardUnit[]) => new Map(calculateSynergies(list).filter((s) => s.style > 0).map((s) => [s.trait.apiName, s.count] as [string, number]));
  const sigs = buildArchetypeSignatures(matchTemplates(META_COMPS));
  assert.equal(matchArchetype(units, traits(units), sigs).sig?.comp.id, zeri);
  // The same eight units around another carry: close enough to match before, another comp now
  const bare = units.map((u) => (u.champId === 'DA_Zeri19' ? { ...u, champId: 'DA_Smeech19' } : u));
  assert.equal(matchArchetype(bare, traits(bare), buildArchetypeSignatures(matchTemplates(META_COMPS), {})).sig?.comp.id, zeri);
  assert.notEqual(matchArchetype(bare, traits(bare), sigs).sig?.comp.id, zeri);
});

test('Xayah with Jinx + Lucian is a row of its own, the other Xayah rows keep their boards (30/12/2026)', () => {
  const now = buildArchetypeSignatures(matchTemplates(META_COMPS));
  const home = (names: string) => {
    const units: BoardUnit[] = names.split(' ').map((c, i) => ({
      champId: `DA_${c}19`, row: 0, col: i % 7, stars: 2, items: c === 'Xayah' ? ['TFT_Item_InfinityEdge', 'TFT_Item_LastWhisper', 'TFT_Item_SpearOfShojin'] : [],
    }));
    const traits = new Map(calculateSynergies(units).filter((s) => s.style > 0).map((s) => [s.trait.apiName, s.count] as [string, number]));
    return matchArchetype(units, traits, now).sig?.comp.id;
  };
  assert.equal(home('Wukong Xayah LeeSin Janna Lucian Galio Nunu MissFortune Jinx'), 'live-heavenscale-xayah-jinx');
  assert.equal(home('Wukong Xayah Janna Galio Lucian LeeSin Jinx Shyvana'), 'live-heavenscale-xayah-jinx');
  assert.equal(home('Wukong Xayah Jinx Shyvana Janna LeeSin Gwen Elise Annie'), 's19-ionicspark19-heavenscale19-xayah19');
  assert.equal(home('Lucian Galio Wukong Xayah Yuumi Illaoi Rell Janna LeeSin'), 's19-heavenscale19-xayah19-galio19');
});

test('5-cost Aphelios, Twisted Fate + Vladimir, and the two K/DA boards are rows of their own (30/12/2026)', () => {
  const now = buildArchetypeSignatures(matchTemplates(META_COMPS));
  const holds: Record<string, string[]> = {
    Aphelios: ['TFT_Item_GuinsoosRageblade', 'TFT_Item_Deathblade', 'TFT_Item_InfinityEdge'],
    TwistedFate: ['TFT_Item_GuinsoosRageblade', 'TFT_Item_RunaansHurricane', 'TFT_Item_RabadonsDeathcap'],
    Vladimir: ['TFT_Item_JeweledGauntlet', 'TFT_Item_SpearOfShojin', 'TFT_Item_BlueBuff'],
    Ahri: ['TFT_Item_JeweledGauntlet', 'TFT_Item_SpearOfShojin', 'TFT_Item_BlueBuff'],
    Seraphine: ['TFT_Item_JeweledGauntlet', 'TFT_Item_SpearOfShojin', 'TFT_Item_BlueBuff'],
  };
  const home = (names: string, carry: string) => {
    const units: BoardUnit[] = names.split(' ').map((c, i) => ({ champId: c === 'Seraphine' ? 'DA_SeraphineIndie19' : `DA_${c}19`, row: 0, col: i % 7, stars: 2, items: c === carry ? holds[c] : [] }));
    const traits = new Map(calculateSynergies(units).filter((s) => s.style > 0).map((s) => [s.trait.apiName, s.count] as [string, number]));
    return matchArchetype(units, traits, now).sig?.comp.id;
  };
  assert.equal(home('Aphelios Nidalee TwistedFate DrMundo Rell Garen KSante Leona Alune', 'Aphelios'), 'live-manager-aphelios');
  assert.equal(home('Kayn Sett KSante Alune Yone Aphelios Ezreal Leona DrMundo', 'Aphelios'), 's19-heartsteel19-aphelios19');
  // Same board without Aphelios: another comp, not the row named after him
  assert.notEqual(home('Ahri Nidalee TwistedFate DrMundo Rell Garen KSante Leona Alune', 'Ahri'), 'live-manager-aphelios');
  assert.equal(home('TwistedFate Vladimir Pyke Rell DrMundo Samira Mel KSante Leona', 'TwistedFate'), 'live-rnb-twistedfate');
  assert.equal(home('Vladimir Mel KSante Thresh Bard Jax Vi Smeech Galio', 'Vladimir'), 'live-edm-vladimir');
  assert.equal(home('Lillia Neeko Gragas Evelynn Seraphine Ekko Leona', 'Seraphine'), 's19-kda19-neeko19');
  assert.equal(home('Lillia Neeko Gragas Evelynn Ahri Kaisa Leona', 'Ahri'), 'live-kda-ahri');
});

test('leads: each names a unit of its own lineup that holds a build there', () => {
  for (const [id, champId] of Object.entries(matchLineups.leads)) {
    const unit = (matchLineups.comps as unknown as Record<string, BoardUnit[]>)[id]?.find((u) => u.champId === champId);
    assert.ok(unit && unit.items.length >= 3, `${id}: ${champId}`);
    assert.equal(compLead(id), champId);
  }
});
