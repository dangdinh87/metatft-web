/** Comp list search box suggestions and chips. Run: npm run test:comp-search-suggest */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compEntityKeys,
  compMatchesChips,
  countEntityKeys,
  matchRange,
  popularSuggestions,
  rankSuggestions,
  type SuggestEntity,
} from '../src/components/comps/comp-search-suggest';
import {
  buildSearchHaystack,
  editDistanceWithin,
  looseTerms,
  matchesAllTerms,
  parseSearchTerms,
  skippedLettersMatch,
  typoTerms,
} from '../src/components/comps/comp-search';

const E = (kind: SuggestEntity['kind'], id: string, name: string, nameEn: string, count: number): SuggestEntity => ({
  kind, id, name, nameEn, count,
});

const entities: SuggestEntity[] = [
  E('unit', 'Ahri', 'Ahri', 'Ahri', 4),
  E('unit', 'Ashe', 'Ashe', 'Ashe', 6),
  E('unit', 'Annie', 'Annie', 'Annie', 0),
  E('unit', 'Kaisa', "Kai'Sa", "Kai'Sa", 2),
  E('trait', 'Bodyguard', 'Vệ Sĩ', 'Bodyguard', 5),
  E('item', 'IE', 'Vô Cực Kiếm', 'Infinity Edge', 9),
  E('item', 'Guinsoo', 'Cuồng Đao Guinsoo', "Guinsoo's Rageblade", 3),
];
const ids = (q: string, opts?: Parameters<typeof rankSuggestions>[2]) => rankSuggestions(entities, q, opts).map((e) => e.id);

test('empty query suggests nothing', () => {
  assert.deepEqual(ids(''), []);
  assert.deepEqual(ids('   '), []);
});

test('word-start hits rank by comp count, ahead of alias hits', () => {
  const swords = [
    E('item', 'Deathblade', 'Kiếm Tử Thần', 'Deathblade', 5),
    E('item', 'IE', 'Vô Cực Kiếm', 'Infinity Edge', 19),
  ];
  assert.deepEqual(rankSuggestions(swords, 'kiem').map((e) => e.id), ['IE', 'Deathblade']);
});

test('word starts come first; one letter matches word starts only', () => {
  assert.deepEqual(ids('a'), ['Ashe', 'Ahri']); // Annie: no comp plays it
  assert.deepEqual(ids('ah'), ['Ahri']);
  assert.deepEqual(ids('as'), ['Ashe']);
  assert.deepEqual(ids('k'), ['IE', 'Kaisa']); // Vô Cực **K**iếm, Kai'Sa; not Bodyguard (k mid-word)
});

test('2+ letters inside a name are found after word-start hits ("um" → Braum, Amumu)', () => {
  const pool = [
    E('unit', 'Braum', 'Braum', 'Braum', 7),
    E('unit', 'Amumu', 'Amumu', 'Amumu', 3),
    E('unit', 'Umbra', 'Umbra', 'Umbra', 1),
    E('unit', 'Garen', 'Garen', 'Garen', 9),
  ];
  assert.deepEqual(rankSuggestions(pool, 'um').map((e) => e.id), ['Umbra', 'Braum', 'Amumu']);
  assert.deepEqual(rankSuggestions(pool, 'aum').map((e) => e.id), ['Braum']);
  assert.deepEqual(rankSuggestions(pool, 'u').map((e) => e.id), ['Umbra']); // one letter never mid-word
  // never across two words: "Quỷ Thư Morello" run together is "quythumorello"
  assert.deepEqual(rankSuggestions([E('item', 'Morello', 'Quỷ Thư Morello', 'Morellonomicon', 5)], 'um'), []);
});

test('list search: a 2-letter word that starts nothing may match mid-word', () => {
  const hays = [buildSearchHaystack(['Braum', 'Annie']), buildSearchHaystack(['Amumu', 'Garen']), buildSearchHaystack(['Ashe'])];
  const um = parseSearchTerms('um');
  const loose = looseTerms(hays, um);
  assert.deepEqual([...loose], ['um']);
  assert.deepEqual(hays.map((h) => matchesAllTerms(h, um, loose)), [true, true, false]);
  assert.deepEqual(hays.map((h) => matchesAllTerms(h, um)), [false, false, false]); // strict by default
  // "an" starts Annie: stays a word start, so it does not hit "Garen"/"Braum"
  const an = parseSearchTerms('an');
  assert.equal(looseTerms(hays, an).size, 0);
  assert.deepEqual(hays.map((h) => matchesAllTerms(h, an, looseTerms(hays, an))), [true, false, false]);
  // one letter and 3+ letters are never "loose" (3+ already match anywhere)
  assert.equal(looseTerms(hays, parseSearchTerms('u aum')).size, 0);
});

test('accents, compact forms and aliases find entities', () => {
  assert.deepEqual(ids('vo cuc'), ['IE']);
  assert.deepEqual(ids('ve si'), ['Bodyguard']);
  assert.deepEqual(ids('bodyg'), ['Bodyguard']);
  assert.deepEqual(ids('kaisa'), ['Kaisa']);
  assert.deepEqual(ids('ie'), ['IE']);
  assert.ok(ids('guinsoo').includes('Guinsoo'));
});

test('entities no comp carries and already picked ones are left out', () => {
  assert.deepEqual(ids('ann'), []);
  assert.deepEqual(ids('ah', { exclude: new Set(['unit:Ahri']) }), []);
});

test('limit caps the menu', () => {
  const many = Array.from({ length: 20 }, (_, i) => E('unit', `Zed${i}`, `Zed ${i}`, `Zed ${i}`, 1));
  assert.equal(rankSuggestions(many, 'zed').length, 7);
  assert.equal(rankSuggestions(many, 'zed', { limit: 3 }).length, 3);
});

test('chips need every picked unit and item on the board (canonical item ids)', () => {
  const keys = compEntityKeys(
    [
      { champId: 'Ahri', items: ['IE_old'] },
      { champId: 'Garen', items: [] },
    ],
    (raw) => (raw === 'IE_old' ? 'IE' : raw)
  );
  assert.ok(compMatchesChips(keys, []));
  assert.ok(compMatchesChips(keys, [{ kind: 'unit', id: 'Ahri' }, { kind: 'item', id: 'IE' }]));
  assert.ok(!compMatchesChips(keys, [{ kind: 'unit', id: 'Ahri' }, { kind: 'unit', id: 'Ashe' }]));
  assert.ok(!compMatchesChips(keys, [{ kind: 'item', id: 'IE_old' }]));
  assert.ok(!compMatchesChips(undefined, [{ kind: 'unit', id: 'Ahri' }]));
});

test('counts are per comp, not per copy on the board', () => {
  const a = compEntityKeys([{ champId: 'Ahri', items: ['IE'] }, { champId: 'Ashe', items: ['IE'] }], (r) => r);
  const b = compEntityKeys([{ champId: 'Ahri', items: [] }], (r) => r);
  const counts = countEntityKeys([a, b]);
  assert.equal(counts.get('unit:Ahri'), 2);
  assert.equal(counts.get('item:IE'), 1);
});

test('before typing: most played units, then the ones that go with the chips', () => {
  assert.deepEqual(popularSuggestions(entities).map((e) => e.id), ['Ashe', 'Ahri', 'Kaisa']);
  assert.deepEqual(popularSuggestions(entities, { limit: 1 }).map((e) => e.id), ['Ashe']);
  assert.deepEqual(popularSuggestions(entities, { exclude: new Set(['unit:Ashe']) }).map((e) => e.id), ['Ahri', 'Kaisa']);
});

test('the matched part of a name, accents ignored, word start first', () => {
  assert.deepEqual(matchRange('Vô Cực Kiếm', 'vo cuc'), [0, 6]);
  assert.deepEqual(matchRange('Vô Cực Kiếm', 'kiem'), [7, 11]);
  assert.deepEqual(matchRange('Cuồng Đao Guinsoo', 'dao'), [6, 9]);
  assert.deepEqual(matchRange('Bodyguard', 'guard'), [4, 9]);
  assert.deepEqual(matchRange('Ahri', 'ah'), [0, 2]);
  assert.equal(matchRange('Vệ Sĩ', 'bodyguard'), null);
  assert.equal(matchRange('Ahri', ''), null);
});

test('typos: "vane" suggests Vayne, short words and real hits stay strict (owner 15/12/2026)', () => {
  const units = [E('unit', 'Vayne', 'Vayne', 'Vayne', 3), E('unit', 'Yasuo', 'Yasuo', 'Yasuo', 2), E('unit', 'Vi', 'Vi', 'Vi', 5)];
  const pick = (q: string) => rankSuggestions(units, q).map((e) => e.id);
  assert.deepEqual(pick('vane'), ['Vayne']);
  assert.deepEqual(pick('vyane'), ['Vayne']); // swapped letters
  assert.deepEqual(pick('yasou'), ['Yasuo']);
  assert.deepEqual(pick('van'), []); // 3 letters: no typo guess
  // A real hit ranks before a typo guess
  const more = [...units, E('unit', 'Vane', 'Vanex', 'Vanex', 1)];
  assert.deepEqual(rankSuggestions(more, 'vane').map((e) => e.id), ['Vane', 'Vayne']);
  assert.equal(editDistanceWithin('vane', 'vayne', 1), 1);
  assert.equal(editDistanceWithin('vane', 'varus', 1), 2);
});

test('letters left out: "reton" suggests Renekton and filters the list to it, after every closer kind of hit (owner 16/12/2026)', () => {
  const units = [E('unit', 'Renekton', 'Renekton', 'Renekton', 2), E('unit', 'Rell', 'Rell', 'Rell', 4), E('unit', 'Taric', 'Taric', 'Taric', 3)];
  const pick = (q: string) => rankSuggestions(units, q).map((e) => e.id);
  assert.deepEqual(pick('reton'), ['Renekton']);
  assert.deepEqual(pick('rnktn'), ['Renekton']);
  assert.deepEqual(pick('eton'), []); // must start like the word
  assert.deepEqual(pick('rel'), ['Rell']); // short words stay strict
  assert.equal(skippedLettersMatch('reton', 'renekton'), true);
  assert.equal(skippedLettersMatch('rnot', 'renekton'), false); // letters out of order (o before t in the word)
  assert.equal(skippedLettersMatch('rein', 'reinforcements'), false); // a word over twice as long is not read
  // any closer hit (a typo, or as here a name starting with it) ranks before a letters-left-out one
  assert.deepEqual(rankSuggestions([...units, E('unit', 'Retonx', 'Retonx', 'Retonx', 1)], 'reton').map((e) => e.id), ['Retonx', 'Renekton']);
  assert.deepEqual(rankSuggestions([...units, E('unit', 'Retan', 'Retan', 'Retan', 1)], 'reton').map((e) => e.id), ['Retan', 'Renekton']);
  // the list filter reads the term the same way
  const ren = buildSearchHaystack(['Hát Chính Renekton', 'Renekton']);
  const jinx = buildSearchHaystack(['Jinx Pháo Hoa', 'Jinx']);
  const terms = parseSearchTerms('reton');
  const typos = typoTerms([ren, jinx], terms);
  assert.deepEqual([...(typos.get('reton') ?? [])], ['renekton']);
  assert.equal(matchesAllTerms(ren, terms, undefined, typos), true);
  assert.equal(matchesAllTerms(jinx, terms, undefined, typos), false);
});

test('list search: a misspelt word filters by the nearest real word, a working word is untouched', () => {
  const vayne = buildSearchHaystack(['Vayne Vệ Binh', 'Vayne', 'Lux']);
  const jinx = buildSearchHaystack(['Jinx Pháo Hoa', 'Jinx']);
  const hays = [vayne, jinx];
  const terms = parseSearchTerms('vane');
  const typos = typoTerms(hays, terms);
  assert.deepEqual([...(typos.get('vane') ?? [])], ['vayne']);
  assert.equal(matchesAllTerms(vayne, terms, undefined, typos), true);
  assert.equal(matchesAllTerms(jinx, terms, undefined, typos), false);
  // "jinx" matches as typed: no typo reading
  assert.equal(typoTerms(hays, parseSearchTerms('jinx')).size, 0);
  // Nothing close: no reading, the list empties as before
  assert.equal(typoTerms(hays, parseSearchTerms('zzzz')).size, 0);
});
