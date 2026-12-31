/**
 * What the comp list's search box understands of a sentence, and which comps answer it (comp-query.ts).
 * Wording from real questions of 17–26/12/2026. Run: npm run test:comp-query
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  answerQuery,
  buildLexicon,
  chipNeeds,
  matchNotes,
  parseCompQuery,
  queryWithout,
  type CompHits,
  type Concept,
} from '../src/components/comps/comp-query';

const C = (key: string, names: string[], extra: Partial<Concept> = {}): Concept => ({ key, names, ...extra });
const CONCEPTS: Concept[] = [
  C('unit:Annie', ['Annie']),
  C('unit:Aphelios', ['Aphelios']),
  C('unit:Braum', ['Braum']),
  C('unit:Illaoi', ['Illaoi']),
  C('unit:Jax', ['Jax']),
  C('unit:Jhin', ['Jhin']),
  C('unit:Jinx', ['Jinx']),
  C('unit:Kaisa', ["Kai'Sa"]),
  C('unit:Lucian', ['Lucian']),
  C('unit:Malzahar', ['Malzahar']),
  C('unit:MissFortune', ['Miss Fortune'], { aliases: ['mf'] }),
  C('unit:Mordekaiser', ['Mordekaiser'], { aliases: ['moder', 'morde'] }),
  C('unit:Renekton', ['Renekton']),
  C('unit:Sona', ['Sona']),
  C('unit:Vayne', ['Vayne']),
  C('unit:Vi', ['Vi']),
  C('unit:Viego', ['Viego']),
  C('unit:Xayah', ['Xayah']),
  C('unit:Yunara', ['Yunara']),
  C('trait:Heartsteel', ['Heartsteel']),
  C('trait:IonicSpark', ['Ionic Spark']),
  C('trait:Jazz', ['Jazz']),
  C('trait:KDA', ['K/DA']),
  C('trait:Pentakill', ['Pentakill']),
  C('trait:RnB', ['R&B']),
  C('trait:TrueDamage', ['True Damage']),
  C('trait:GuFeng', ['Cổ Phong', 'Gu Feng']),
  C('emblem:Jazz', ['Ấn Jazz', 'Jazz Emblem']),
  C('emblem:IonicSpark', ['Ấn Ionic Spark', 'Ionic Spark Emblem']),
  C('emblem:Pentakill', ['Ấn Pentakill', 'Pentakill Emblem']),
  C('emblem:TrueDamage', ['Ấn True Damage', 'True Damage Emblem']),
  C('item:Guinsoo', ['Cuồng Đao Guinsoo', "Guinsoo's Rageblade"], { aliases: ['cuong dao'] }),
  C('item:InfinityEdge', ['Vô Cực Kiếm', 'Infinity Edge'], { aliases: ['ie'] }),
  C('item:Deathblade', ['Kiếm Tử Thần', 'Deathblade'], { aliases: ['db'] }),
  C('item:IonicSpark', ['Nỏ Sét', 'Ionic Spark']),
  C('augment:TrueTwos', ['Nhạc Hội Muôn Màu Pentakill'], { strict: true }),
  C('style:fast9', ['Fast 9']),
  C('style:roll6', ['Roll cấp 6', 'Reroll 6']),
  C('style:roll', ['Reroll', 'Roll'], { strict: true }),
  C('tier:S', ['Bậc S', 'S tier']),
  C('tier:S+', ['Bậc S+', 'S+ tier']),
  C('easy', ['Dễ chơi'], { strict: true }),
];
const lex = buildLexicon(CONCEPTS);
/** The needs of a query, each as its concept keys joined by "|" */
const needs = (q: string) => parseCompQuery(q, lex).needs.map((n) => n.concepts.map((c) => c.key).join('|'));
const unknown = (q: string) => parseCompQuery(q, lex).unknown;

test('an exact name wins over longer names that start with it', () => {
  assert.deepEqual(needs('vi'), ['unit:Vi']);
  assert.deepEqual(needs('Kai’Sa'), ['unit:Kaisa']);
});

test('spaces and marks inside a name do not matter', () => {
  assert.deepEqual(needs('kaisa'), ['unit:Kaisa']);
  assert.deepEqual(needs('kda'), ['trait:KDA']);
  assert.deepEqual(needs('k/da'), ['trait:KDA']);
  assert.deepEqual(needs('rnb'), []); // not how the name is written: "rb"
  assert.deepEqual(needs('r&b'), ['trait:RnB']);
  assert.deepEqual(needs('co phong'), ['trait:GuFeng']);
  assert.deepEqual(needs('heart steel'), ['trait:Heartsteel']);
});

test('a word being typed stands for every name with a word starting that way', () => {
  assert.deepEqual(needs('aphe'), ['unit:Aphelios']);
  assert.deepEqual(needs('kiem').sort(), ['item:InfinityEdge|item:Deathblade']);
  assert.deepEqual(needs('vo cuc'), ['item:InfinityEdge']);
});

test('nicknames read as the thing they stand for', () => {
  assert.deepEqual(needs('mf'), ['unit:MissFortune']);
  assert.deepEqual(needs('moder'), ['unit:Mordekaiser']);
  assert.deepEqual(needs('ie'), ['item:InfinityEdge']);
});

test('misspelt names read as the nearest one', () => {
  assert.deepEqual(needs('ilaoi'), ['unit:Illaoi']);
  assert.deepEqual(needs('Vego'), ['unit:Viego']);
  assert.deepEqual(needs('jihin'), ['unit:Jhin']);
  assert.deepEqual(needs('Sonna'), ['unit:Sona']);
  assert.deepEqual(needs('vane'), ['unit:Vayne']);
  assert.deepEqual(needs('reton'), ['unit:Renekton']);
  assert.deepEqual(needs('mazarha'), ['unit:Malzahar']);
  assert.deepEqual(needs('hearteel'), ['trait:Heartsteel']);
  assert.deepEqual(needs('heartstill'), ['trait:Heartsteel']);
  assert.deepEqual(needs('true dame'), ['trait:TrueDamage']);
  assert.deepEqual(needs('bài moderkaiser pentakill'), ['unit:Mordekaiser', 'trait:Pentakill']);
});

test('a doubled or dropped double letter is the nearest slip of all', () => {
  const two = buildLexicon([C('unit:Senna', ['Senna']), C('unit:Sona', ['Sona'])]);
  assert.deepEqual(parseCompQuery('sonna', two).needs[0].concepts.map((c) => c.key), ['unit:Sona']);
  assert.deepEqual(parseCompQuery('sena', two).needs[0].concepts.map((c) => c.key), ['unit:Senna']);
});

test('half a trait name asks for the trait, not for its emblem or the item called the same', () => {
  assert.deepEqual(needs('pentakil'), ['trait:Pentakill']);
  assert.deepEqual(needs('jaz'), ['trait:Jazz']);
  assert.deepEqual(needs('ionic'), ['trait:IonicSpark']);
});

test('letters inside a name are the last resort', () => {
  assert.deepEqual(needs('raum'), ['unit:Braum']);
  assert.deepEqual(needs('um'), ['unit:Braum']);
});

test('a question is read for the names in it', () => {
  assert.deepEqual(needs('nhặt được 3 con yunara thì theo bài gì'), ['unit:Yunara']);
  assert.deepEqual(needs('ra 2 con jax va 1 lucian'), ['unit:Jax', 'unit:Lucian']);
  assert.deepEqual(needs('muốn lên cổ phong'), ['trait:GuFeng']);
  assert.deepEqual(needs('aphelios cuồng đao'), ['unit:Aphelios', 'item:Guinsoo']);
  assert.deepEqual(needs('Giờ bài nào đang mạnh nhất?'), []);
  assert.deepEqual(unknown('Giờ bài nào đang mạnh nhất?'), []);
});

test('"ấn" in front of a trait asks for the emblem, spelling mistakes included', () => {
  assert.deepEqual(needs('dang co an jazz thi len doi nao`'), ['emblem:Jazz']);
  assert.deepEqual(needs('CAM AN IONIC'), ['emblem:IonicSpark']);
  assert.deepEqual(needs('cầm ấn truê damge đánh gì'), ['emblem:TrueDamage']);
  assert.deepEqual(needs('jazz emblem'), ['emblem:Jazz']);
});

test('Vietnamese words that look like a name once the marks are gone are not that name', () => {
  assert.deepEqual(needs('vì sao jinx yếu'), ['unit:Jinx']);
  assert.deepEqual(needs('vị trí jinx'), ['unit:Jinx']);
});

test('a name shared by a trait and an item means the trait', () => {
  assert.deepEqual(needs('ionic spark'), ['trait:IonicSpark']);
});

test('how to play: playstyle, roll level, tier, difficulty', () => {
  assert.deepEqual(needs('fast 9'), ['style:fast9']);
  assert.deepEqual(needs('fast9'), ['style:fast9']);
  assert.deepEqual(needs('roll cấp 6'), ['style:roll6']);
  assert.deepEqual(needs('bài roll dễ chơi'), ['style:roll', 'easy']);
  assert.deepEqual(needs('roll cấp'), ['style:roll6']); // on its way to a level
  assert.deepEqual(needs('rero'), ['style:roll6|style:roll']);
  assert.deepEqual(needs('thua chuỗi'), []); // "chuỗi" is not a slip for "chơi"
  assert.deepEqual(needs('bậc s'), ['tier:S']);
  assert.deepEqual(needs('bậc s+'), ['tier:S+']);
});

test('augment names need two words: one word of a long title names nothing', () => {
  assert.deepEqual(needs('muon mau'), []);
  assert.deepEqual(needs('nhac hoi muon'), ['augment:TrueTwos']);
});

test('an everyday word alone asks for nothing yet', () => {
  assert.deepEqual(parseCompQuery('chơi', lex), { needs: [], unknown: [], counter: false });
});

test('the same thing said twice is one need', () => {
  assert.deepEqual(needs('jax jax lucian'), ['unit:Jax', 'unit:Lucian']);
});

test('words nobody knows are kept apart, not searched', () => {
  assert.deepEqual(needs('jinx qwzxv'), ['unit:Jinx']);
  assert.deepEqual(unknown('jinx qwzxv'), ['qwzxv']);
  assert.deepEqual(needs('qwzxv'), []);
});

test('letters still being typed at the end wait', () => {
  assert.deepEqual(needs('jinx l'), ['unit:Jinx']);
  assert.deepEqual(unknown('jinx l'), []);
});

test('a guess at a spelling is marked as one', () => {
  assert.equal(parseCompQuery('yasou', buildLexicon([C('unit:Yasuo', ['Yasuo'])])).needs[0].guessed, true);
  assert.equal(parseCompQuery('jin', lex).needs[0].guessed, false);
});

test('only what a listed comp has is guessed from half a name; a full name always counts', () => {
  const partly = buildLexicon(CONCEPTS, new Set(['unit:Jinx']));
  assert.deepEqual(parseCompQuery('j', partly).needs[0].concepts.map((c) => c.key), ['unit:Jinx']);
  assert.deepEqual(parseCompQuery('sona', partly).needs[0].concepts.map((c) => c.key), ['unit:Sona']);
});

test('names in other scripts are found too', () => {
  const kr = buildLexicon([C('unit:Aphelios', ['Aphelios', '아펠리오스'])]);
  assert.deepEqual(parseCompQuery('아펠리오스', kr).needs.map((n) => n.concepts[0].key), ['unit:Aphelios']);
  assert.deepEqual(parseCompQuery('아펠리', kr).needs.map((n) => n.concepts[0].key), ['unit:Aphelios']);
});

test('picking a suggestion takes only its own words out of the box', () => {
  const p = parseCompQuery('jax cuồng đa', lex);
  assert.equal(queryWithout('jax cuồng đa', p.needs[1]), 'jax');
  const q = parseCompQuery('đang có yunara nên đánh gì', lex);
  assert.equal(queryWithout('đang có yunara nên đánh gì', q.needs[0]), '');
});

/* ---------------- Which comps answer ---------------- */

const hits = (o: Record<string, number>): CompHits => new Map(Object.entries(o).map(([k, grade]) => [k, { grade }]));
const COMPS = [
  { id: 'jinx', hits: hits({ 'unit:Jinx': 4, 'unit:Lucian': 1, 'trait:Jazz': 4 }) },
  { id: 'jaxLucian', hits: hits({ 'unit:Jax': 4, 'unit:Lucian': 1 }) },
  { id: 'jax', hits: hits({ 'unit:Jax': 2 }) },
  { id: 'aphe', hits: hits({ 'unit:Aphelios': 4, 'unit:Annie': 1, 'unit:Jax': 1 }) },
  { id: 'apheAnnie', hits: hits({ 'unit:Aphelios': 3, 'unit:Annie': 2, 'style:fast9': 1 }) },
];
const answer = (q: string) => answerQuery(COMPS, parseCompQuery(q, lex).needs);
const found = (q: string) => [...answer(q).matches].sort((a, b) => b[1].rank - a[1].rank).map(([id]) => id);

test('comps that have everything asked, the one built around it first', () => {
  assert.deepEqual(found('jax'), ['jaxLucian', 'jax', 'aphe']);
  assert.deepEqual(found('jax lucian'), ['jaxLucian']);
  assert.equal(answer('jax lucian').partial, false);
});

test('when no comp has everything, those with the most of it, said to be partial', () => {
  assert.deepEqual(found('jinx aphelios'), ['jinx', 'aphe', 'apheAnnie']);
  assert.equal(answer('jinx aphelios').partial, true);
  assert.deepEqual([...answer('jinx jazz aphelios').matches.keys()], ['jinx']);
});

test('three units held: comps short of one follow the complete ones', () => {
  assert.deepEqual(found('aphelios jax annie'), ['aphe', 'apheAnnie']);
  assert.equal(answer('aphelios jax annie').partial, false);
});

test('a name counts for more than how to play it when no comp has both', () => {
  assert.deepEqual(found('jinx fast 9'), ['jinx']);
});

test('a comp with few ranked games ranks after the ones it ties with', () => {
  const list = [
    { id: 'thin', thin: true, hits: hits({ 'unit:Jax': 4 }) },
    { id: 'played', hits: hits({ 'unit:Jax': 3 }) },
    { id: 'side', hits: hits({ 'unit:Jax': 2 }) },
  ];
  const m = answerQuery(list, parseCompQuery('jax', lex).needs).matches;
  assert.deepEqual([...m].sort((a, b) => b[1].rank - a[1].rank).map(([id]) => id), ['played', 'thin', 'side']);
});

test('nothing listed has it: no comps, and it is not called partial', () => {
  assert.deepEqual(found('sona'), []);
  assert.equal(answer('sona').partial, false);
});

test('each match says which of the asked things it has', () => {
  const m = answer('jinx jazz aphelios').matches.get('jinx');
  assert.deepEqual(m?.keys, ['unit:Jinx', 'trait:Jazz']);
  assert.equal(m?.asked, 3);
});

test('a row says what its board does not show: early units, later ones, what is missing', () => {
  const list = [
    {
      id: 'c',
      hits: new Map([
        ['unit:Jinx', { grade: 4 }],
        ['unit:Lucian', { grade: 1, where: 'early' as const }],
        ['unit:Jax', { grade: 1, where: 'early' as const }],
        ['unit:Sona', { grade: 1, where: 9 }],
        ['unit:Annie', { grade: 1, where: 'option' as const }],
      ]),
    },
  ];
  const notes = (q: string) => matchNotes(answerQuery(list, parseCompQuery(q, lex).needs).matches.get('c')!);
  assert.deepEqual(notes('jinx'), []);
  assert.deepEqual(notes('jinx lucian jax'), [{ kind: 'early', keys: ['unit:Lucian', 'unit:Jax'] }]);
  assert.deepEqual(notes('sona'), [{ kind: 'level', level: 9, keys: ['unit:Sona'] }]);
  assert.deepEqual(notes('annie'), [{ kind: 'option', keys: ['unit:Annie'] }]);
  assert.deepEqual(notes('jinx vayne'), [{ kind: 'missing', keys: ['unit:Vayne'] }]);
  // Drawn on the row: nothing left to say about it
  const sona = answerQuery(list, parseCompQuery('sona', lex).needs).matches.get('c')!;
  assert.deepEqual(matchNotes(sona, new Set(['unit:Sona'])), []);
});

test('a comp that held the unit on a handful of boards answers only when no comp has better', () => {
  const few = { id: 'few', hits: new Map([['unit:Sona', { grade: 1, where: 9, weak: true }]]) };
  const often = { id: 'often', hits: new Map([['unit:Sona', { grade: 1, where: 9 }]]) };
  const ids = (list: Parameters<typeof answerQuery>[0]) => [...answerQuery(list, parseCompQuery('sona', lex).needs).matches.keys()];
  assert.deepEqual(ids([few, often]), ['often']);
  assert.deepEqual(ids([few]), ['few']);
});

test('a picked emblem asks for the emblem, not only the comps already wearing it', () => {
  assert.deepEqual(chipNeeds([{ kind: 'item', id: 'Jazz' }], lex).map((n) => n.concepts[0].key), ['emblem:Jazz']);
});

test('a picked chip is one exact need', () => {
  assert.deepEqual(chipNeeds([{ kind: 'unit', id: 'Jax' }], lex).map((n) => n.concepts[0].key), ['unit:Jax']);
});
