/**
 * What each listed comp counts as when the search box asks for a unit, trait, emblem, item or way to play
 * (comp-query-index.ts), on the season's data. Run: npm run test:comp-query-index
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { champById, itemById, tftData } from '../src/data/gameData';
import { compConcepts, compHits, compLexicon, findComps, namedIds } from '../src/components/comps/comp-query-index';
import { answerQuery, buildLexicon, matchNotes, parseCompQuery, SUBJECTS } from '../src/components/comps/comp-query';
import { foldSearch } from '../src/lib/search/fold-search';
import { compItemUsage, isHit } from '../src/components/comps/comp-item-signals';
import { ANY_COMP_KEYS } from '../src/lib/any-comp-picks';
import type { BoardUnit, MetaComp } from '../src/types/tft';
import { findEmblemComps } from '../src/lib/emblem-lab/emblem-finder';
import { getEmblemRules } from '../src/lib/emblem-lab/emblem-rules';
import { FIXTURES as EMBLEM_FIXTURES } from './emblem-lab-fixtures';

const id = (nameEn: string) => {
  const c = [...champById.values()].find((x) => x.nameEn === nameEn);
  assert.ok(c, `no champion ${nameEn} this set`);
  return c.apiName;
};
const itemId = (nameEn: string) => {
  const i = [...itemById.values()].find((x) => x.nameEn === nameEn);
  assert.ok(i, `no item ${nameEn} this set`);
  return i.apiName;
};
const U = (nameEn: string, items: string[] = [], stars: 1 | 2 | 3 = 2): BoardUnit =>
  ({ champId: id(nameEn), row: 0, col: 0, stars, items: items.map(itemId) }) as BoardUnit;

const jinx = {
  id: 'jinx',
  name: 'Jazz Jinx',
  nameEn: 'Jazz Jinx',
  subtitle: '',
  tier: 'S',
  playstyle: 'Fast 8',
  difficulty: 'Dễ',
  contested: 'Thấp',
  avgPlace: 4,
  top4Rate: 55,
  winRate: 14,
  pickRate: 2,
  tags: ['Jazz'],
  bestAugments: [],
  units: [
    U('Jinx', ['Infinity Edge', "Guinsoo's Rageblade", 'Last Whisper']),
    U('Illaoi', ["Warmog's Armor", 'Bramble Vest', "Dragon's Claw"]),
    U('Shyvana'),
    U('Leona'),
    U('Annie'),
    U('Garen'),
    U('Zac'),
    U('Ahri'),
  ],
  earlyUnits: [],
  carouselPriority: [],
  levelBoards: [
    { level: 8, share: 70, games: 700, avgPlace: 4.2, variants: [{ units: ['Jinx', 'Illaoi', 'Shyvana', 'Leona', 'Annie', 'Garen', 'Zac', 'Ahri'].map(id), stars: Array(8).fill(2), games: 300, avgPlace: 4 }] },
    { level: 9, share: 30, games: 300, avgPlace: 3, variants: [{ units: ['Jinx', 'Illaoi', 'Shyvana', 'Leona', 'Annie', 'Garen', 'Zac', 'Ahri', 'Sona'].map(id), stars: Array(9).fill(2), games: 90, avgPlace: 3 }] },
  ],
  optionUnits: [{ champId: id('Rakan'), share: 10, avgPlace: 3, placeDelta: -1 }],
} as unknown as MetaComp;

const hits = compHits(jinx);
const unit = (n: string) => hits.get(`unit:${id(n)}`);

test('a unit counts by its job: in the name, then on the board', () => {
  assert.equal(unit('Jinx')?.grade, 4);
  assert.equal(unit('Annie')?.grade, 2);
  assert.equal(unit('Annie')?.where, undefined);
  assert.equal(unit('Aphelios'), undefined);
});

test('a unit of the early boards counts too', () => {
  const early = [...hits].filter(([k, h]) => k.startsWith('unit:') && h.where === 'early');
  assert.ok(early.length > 0, 'the comp has early boards of cheaper units');
  assert.ok(early.every(([, h]) => h.grade === 1));
});

test('a unit added at level 9 or listed as an option counts, below the board', () => {
  assert.deepEqual(unit('Sona'), { grade: 1, where: 9 });
  assert.deepEqual(unit('Rakan'), { grade: 1, where: 'option' });
});

test('a cheap unit some boards add late is no reason to play the comp', () => {
  const late = { ...jinx, id: 'late', optionUnits: [{ champId: id('Lux'), share: 10, avgPlace: 4, placeDelta: 0 }] } as unknown as MetaComp;
  const has = compHits(late).get(`unit:${id('Lux')}`);
  assert.ok(has === undefined || has.where !== 'option');
});

test('items: what the board holds; a component counts through what it builds', () => {
  assert.equal(hits.get(`item:${itemId('Infinity Edge')}`)?.grade, 3);
  assert.equal(hits.get(`item:${itemId('Bramble Vest')}`)?.grade, 2);
  assert.ok(hits.has(`component:${itemId('B.F. Sword')}`));
  assert.ok(!hits.has(`item:${itemId('Blue Buff')}`));
});

// Ionic Spark on a third of the boards, Leona wearing it; Edge of Night on one board in fifty; an artifact it suits
const held = {
  ...jinx,
  id: 'held',
  gamesSampled: 1000,
  analysedBoards: 1000,
  itemDeltas: [
    { itemId: itemId('Infinity Edge'), games: 800, avgPlace: 4, placeDelta: 0, holders: [{ champId: id('Jinx'), share: 0.9 }] },
    { itemId: itemId('Ionic Spark'), games: 330, avgPlace: 4, placeDelta: 0, holders: [{ champId: id('Leona'), share: 0.6 }] },
    { itemId: itemId('Edge of Night'), games: 20, avgPlace: 4, placeDelta: 0, holders: [] },
  ],
  artifactUse: [{ itemId: itemId('Fishbones'), boards: 30, share: 0.03, lift: 3, holders: [] }],
} as unknown as MetaComp;

test('items the boards hold beyond the listed build count, under the ones on it, and name who wears them', () => {
  const h = compHits(held);
  const spark = h.get(`item:${itemId('Ionic Spark')}`);
  assert.equal(spark?.heldBy, id('Leona'));
  assert.ok(spark!.grade >= 1 && spark!.grade < 2);
  // No unit stands out on the artifact: found all the same
  assert.equal(h.get(`item:${itemId('Fishbones')}`)?.heldBy, null);
  // On the listed board already: nothing to add
  assert.deepEqual(h.get(`item:${itemId('Infinity Edge')}`), { grade: 3 });
  assert.ok(!h.has(`item:${itemId('Edge of Night')}`), 'one board in fifty is no answer');
});

test('the search never says no to an item the "Đồ đang có" filter finds on the same comp', () => {
  const h = compHits(held);
  const lost = [...compItemUsage(held)].filter(([itemId, use]) => isHit(use) && !h.has(`item:${itemId}`)).map(([itemId]) => itemId);
  assert.deepEqual(lost, []);
});

test('a found item is said on the row: the item and its wearer', () => {
  const list = [held];
  const { needs } = parseCompQuery('nỏ sét', compLexicon(list));
  const match = answerQuery([{ id: held.id, hits: compHits(held) }], needs).matches.get(held.id)!;
  assert.deepEqual(matchNotes(match), [{ kind: 'held', keys: [`item:${itemId('Ionic Spark')}`], holder: id('Leona') }]);
});

test("a trait's own augments find the comps that play it, and only those", () => {
  const circlets = tftData.traits.flatMap((t) => {
    const a = tftData.augments.find((x) => x.nameEn === `${t.nameEn} Circlet`);
    return a ? [[`trait:${t.apiName}`, `augment:${a.apiName}`]] : [];
  });
  assert.ok(circlets.length > 5 && circlets.some(([trait]) => hits.has(trait)) && circlets.some(([trait]) => !hits.has(trait)));
  assert.deepEqual(circlets.filter(([trait, aug]) => hits.has(trait) !== hits.has(aug)), []);
});

test('augments and items any comp can use answer with every listed comp, not the ones too few play', () => {
  const thin = { ...jinx, id: 'thin', lowSample: true } as MetaComp;
  assert.ok(ANY_COMP_KEYS.length > 50 && ANY_COMP_KEYS.some((k) => k.startsWith('item:')));
  assert.deepEqual(ANY_COMP_KEYS.filter((k) => !hits.has(k)), []);
  assert.ok(!compHits(thin).has(ANY_COMP_KEYS[0]));
});

test('ways to play', () => {
  for (const key of ['style:fast8', 'style:fast', 'tier:S', 'easy', 'open']) assert.ok(hits.has(key), key);
  for (const key of ['style:roll', 'tier:A', 'tier:S+', 'hard', 'crowded', 'hero']) assert.ok(!hits.has(key), key);
});

const lex = compLexicon([jinx]);
const keys = (q: string) => parseCompQuery(q, lex).needs.map((n) => n.concepts.map((c) => c.key).join('|'));

test('every champion, trait and craftable item of the set is found by its own names', () => {
  const lost: string[] = [];
  const check = (key: string, name?: string) => {
    if (name && !parseCompQuery(name, lex).needs[0]?.concepts.some((c) => c.key === key)) lost.push(`${key} "${name}"`);
  };
  for (const c of champById.values()) if (!c.isSummon) [c.name, c.nameEn].forEach((n) => check(`unit:${c.apiName}`, n));
  for (const t of tftData.traits) [t.name, t.nameEn].forEach((n) => check(`trait:${t.apiName}`, n));
  for (const i of itemById.values()) {
    if (i.category === 'emblem' || i.category === 'component') [i.name, i.nameEn].forEach((n) => check(`${i.category}:${i.apiName}`, n));
    // "Ionic Spark" is the trait first; the item answers to its Vietnamese name
    else if (i.category === 'craftable') check(`item:${i.apiName}`, i.name);
  }
  assert.deepEqual(lost, []);
});

test('one name in a sentence stays one need: no everyday word reads as a name', () => {
  const stray: string[] = [];
  for (const q of [
    'mình đang có jinx thì nên chơi đội hình gì cho mạnh',
    'cho em hỏi jinx lên đồ gì là ngon nhất vậy ad',
    'jinx đứng ở đâu, ghép với tướng nào thì hợp',
    'nay chơi jinx có còn ổn không hay bị nerf rồi',
    'giữa trận thua chuỗi thì có nên xoay sang jinx không',
    'xin bài jinx leo rank với mn ơi',
    'how do i play jinx this patch, best items and augments',
    'which comp should i play with jinx',
  ]) {
    const got = keys(q);
    if (got.length !== 1 || got[0] !== `unit:${id('Jinx')}`) stray.push(`${q} → ${got.join(' + ')}`);
  }
  assert.deepEqual(stray, []);
});

test('a lone Vietnamese syllable in a sentence is not half of a longer name', () => {
  const read: Record<string, string[]> = {
    'lõi cần 11 tộc thì ghép sao': [],
    'jinx dame chính là gì ấy': [`unit:${id('Jinx')}`],
    'chỉ mình cách đọc đội hình': [],
    'web có bản ứng dụng ko': [],
    'tải app ở đâu': [],
    'bị lỗi sơ khai thì theo gì': [],
    'giáo án mundo': [`unit:${id('Dr. Mundo')}`],
    'quà của true damage có gì': [`trait:${tftData.traits.find((t) => t.nameEn === 'True Damage')!.apiName}`],
    'ok lấy bà này': [],
    'kayle cam kiem tay bac duoc k': [`unit:${id('Kayle')}`],
  };
  const got = Object.fromEntries(Object.keys(read).map((q) => [q, keys(q)]));
  assert.deepEqual(got, read);
});

test('…but at the end of a short query it is a name being typed', () => {
  assert.ok(keys('jinx cuồng')[1]?.includes(`item:${itemId("Guinsoo's Rageblade")}`));
  assert.ok(keys('jinx infinity')[1]?.includes(`item:${itemId('Infinity Edge')}`));
  assert.deepEqual(keys('cho xin bài có zig'), [`unit:${id('Ziggs')}`]);
});

test('marks typed on a word must fit the name ("Lõi" is not Lời Thề Hộ Vệ)', () => {
  assert.deepEqual(keys('Lõi'), []);
  assert.deepEqual(keys('jinx lời'), [`unit:${id('Jinx')}`]); // an everyday word next to a name
  assert.deepEqual(keys('lời thề'), [`item:${itemId("Protector's Vow")}`]);
  assert.deepEqual(keys('hoả ngục').length, 1); // tone on the other vowel
});

test('an augment no listed comp names is still understood by its full name', () => {
  const other = tftData.augments.find((a) => a.name.split(' ').length >= 3 && !/HeroAugment/.test(a.apiName))!;
  assert.deepEqual(keys(`lõi ${other.name} chơi gì`), [`augment:${other.apiName}`]);
});

test('slang: morde, exodia, hero augments, roll levels, tiers', () => {
  assert.deepEqual(keys('moder'), [`unit:${id('Mordekaiser')}`]);
  assert.deepEqual(keys('exo'), ['exodia']);
  assert.deepEqual(keys('lõi olaf'), [`hero:${id('Olaf')}`]);
  assert.deepEqual(keys('lõi anh hùng'), ['hero']);
  assert.deepEqual(keys('roll cấp 6'), ['style:roll6']);
  assert.deepEqual(keys('bài reroll 7'), ['style:roll7']);
  assert.deepEqual(keys('tier s'), ['tier:S']);
  assert.deepEqual(keys('ít người chơi'), ['open']);
  assert.deepEqual(keys('mũ phù thủy'), [`item:${itemId("Rabadon's Deathcap")}`]);
});

// 29/12/2026: only the hand-kept picks were read before their whole name was typed, so half of "Nâng Tầm…" emptied the list
test('an augment some comp suits is found from its first two words, with or without "lõi"', () => {
  const missed = tftData.augments.flatMap((a) => {
    const words = a.name.split(' ');
    if (!hits.has(`augment:${a.apiName}`) || words.length < 3) return [];
    const half = words.slice(0, 2).join(' ');
    // "Trang Bị" alone asks for the items' page
    return [half, `lõi ${half}`].filter((q) => !SUBJECTS.has(foldSearch(q)) && parseCompQuery(q, lex).needs.length === 0);
  });
  assert.deepEqual(missed, []);
});

test('a name with one letter left out is still read, augments included', () => {
  const slip = (s: string) => s.slice(0, Math.floor(s.length / 2)) + s.slice(Math.floor(s.length / 2) + 1);
  const long = tftData.augments.filter((a) => hits.has(`augment:${a.apiName}`) && a.name.split(' ').length > 1 && a.name.replace(/ /g, '').length >= 10);
  // One comp has few of them and half-read words lean to those: read against every name instead
  const all = buildLexicon(compConcepts([jinx]));
  const missed = long.filter((a) => !parseCompQuery(slip(a.name), all).needs.some((n) => n.concepts.some((c) => c.key === `augment:${a.apiName}`)));
  assert.ok(missed.length <= long.length * 0.1, `${missed.length}/${long.length}: ${missed.slice(0, 8).map((a) => slip(a.name)).join('; ')}`);
});

test('half an augment never takes the words of an item in a sentence', () => {
  assert.deepEqual(keys('có găng hư không đánh đội gì'), keys('găng hư không'));
});

test('concept keys are unique', () => {
  const all = compConcepts([jinx]).map((c) => c.key);
  assert.equal(new Set(all).size, all.length);
});

test('a question about an opener finds the comp through its early board', () => {
  const [key] = [...hits].find(([k, h]) => k.startsWith('unit:') && h.where === 'early')!;
  const name = champById.get(key.slice(5))!.name;
  const a = answerQuery([{ id: jinx.id, hits }], parseCompQuery(`có ${name} vòng 1.3`, lex).needs);
  assert.deepEqual([...a.matches.keys()], ['jinx']);
});

test('⌘K: comps built around what was asked come first, the rest keep the list order', () => {
  const illaoi = { ...jinx, id: 'illaoi', name: 'Võ Đài Illaoi', nameEn: 'Arena Illaoi', levelBoards: [], optionUnits: [], units: [U('Illaoi', ["Warmog's Armor", 'Bramble Vest', "Dragon's Claw"]), U('Jinx'), U('Garen')] } as MetaComp;
  const garen = { ...jinx, id: 'garen', name: 'Garen', nameEn: 'Garen', levelBoards: [], optionUnits: [], units: [U('Garen'), U('Leona')] } as MetaComp;
  const list = [garen, illaoi, jinx];
  const found = (q: string) => findComps(list, parseCompQuery(q, compLexicon(list)).needs).map((c) => c.id);
  assert.deepEqual(found('chơi jinx sao'), ['jinx', 'illaoi']);
  assert.deepEqual(found('leona'), ['garen', 'jinx']);
  assert.deepEqual(found(''), []);
});

test('⌘K: a sentence or a typo still opens the page of what it names', () => {
  const { needs } = parseCompQuery('đồ cho moder với vô cực kiếm', lex);
  assert.deepEqual(namedIds(needs, 'unit'), [id('Mordekaiser')]);
  assert.deepEqual(namedIds(needs, 'item'), [itemId('Infinity Edge')]);
  assert.deepEqual(namedIds(needs, 'trait'), []);
});

test('"ấn X": the comp whose boards wear the emblem most comes first, a stray copy counts no more than the trait', () => {
  const emblem = tftData.items.find((i) => i.nameEn === 'Jazz Emblem')!;
  const base = { ...jinx, levelBoards: [], optionUnits: [], analysedBoards: 500, gamesSampled: 500, itemDeltas: [{ itemId: itemId('Infinity Edge'), games: 300, avgPlace: 4.3, placeDelta: 0 }] };
  const wears = (cid: string, boards: number) =>
    ({ ...base, id: cid, name: cid, nameEn: cid, units: [U('Garen'), U('Leona')], emblemUse: [{ itemId: emblem.apiName, boards, copies: boards, holders: [], holderRoles: [] }] }) as unknown as MetaComp;
  const list = [wears('stray', 6), wears('some', 60), wears('core', 300)];
  const found = findComps(list, parseCompQuery(emblem.name, compLexicon(list)).needs).map((c) => c.id);
  assert.deepEqual(found, ['core', 'some']);
});

const emblemRules = getEmblemRules(EMBLEM_FIXTURES[0].setNumber);

test('the search box answers "Ấn X" with Emblem Lab\'s comps, in its order', { skip: !emblemRules }, () => {
  // Until 31/12/2026 "Ấn K/DA" opened on K/DA Neeko (D, 5.19) and Emblem Lab on Ngoại Đạo Qiyana (S+, 3.99)
  let compared = 0;
  for (const { region, comps } of EMBLEM_FIXTURES) {
    const lexicon = compLexicon(comps);
    for (const emblem of emblemRules!.emblems) {
      const page = findEmblemComps(comps, emblemRules!, [emblem.id]).rows.map((row) => row.comp.id);
      if (!page.length) continue;
      compared += 1;
      const found = findComps(comps, parseCompQuery(itemById.get(emblem.id)!.name, lexicon).needs).map((comp) => comp.id);
      assert.deepEqual(found.slice(0, page.length), page, `${region} ${emblem.id}`);
    }
  }
  assert.ok(compared >= 12, `only ${compared} emblems compared`);
});

test('an item off the build ranks comps by level, not by a point of share', () => {
  const grades = [...hits].filter(([k, h]) => k.startsWith('item:') && h.heldBy !== undefined).map(([, h]) => h.grade);
  for (const g of grades) assert.ok([1, 1.3, 1.6].some((x) => Math.abs(x - g) < 1e-9), String(g));
});
