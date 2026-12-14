/** Accent-insensitive data-table search (audit 10/12/2026 P2-23). Run: npm run test:fold-search */
import test from 'node:test';
import assert from 'node:assert/strict';
import { entityMatchesSearchText, foldSearch, rankBySearch, searchRank, textMatchesSearch } from '../src/lib/search/fold-search';
import set19 from '../src/data/tft-set19.json';
import { normalizeSearchText } from '../src/components/comps/comp-search';

test('Vietnamese without accents finds accented names (the audit cases)', () => {
  assert.equal(textMatchesSearch('phap su', ['Pháp Sư']), true);
  assert.equal(textMatchesSearch('bang trom', ['Băng Trộm']), true);
  assert.equal(textMatchesSearch('pháp sư', ['Phap Su']), true);
  assert.equal(textMatchesSearch('dau si', ['Đấu Sĩ']), true);
  assert.equal(textMatchesSearch('ĐẤU', ['đấu sĩ']), true);
  assert.equal(textMatchesSearch('xyz', ['Pháp Sư']), false);
  assert.equal(textMatchesSearch('  ', ['anything']), true);
});

test('Latin text folds exactly like the comp list search', () => {
  for (const s of ['Thuật Sư', "Kai'Sa", 'Vô Cực Kiếm', 'Nỏ Sét  (Ionic Spark)', 'Đội hình 9 vàng']) {
    assert.equal(foldSearch(s), normalizeSearchText(s));
  }
});

test('non-Latin locales still match their own names (normalizeSearchText would erase them)', () => {
  assert.equal(textMatchesSearch('한', ['한계 돌파']), true);
  assert.equal(textMatchesSearch('ガ', ['ガレン']), true);
  assert.equal(textMatchesSearch('ไฟ', ['ไฟป่า']), true);
  assert.equal(textMatchesSearch('盖', ['盖伦']), true);
});

test('player nicknames come from tft-aliases', () => {
  const ie = { name: 'Vô Cực Kiếm', nameEn: 'Infinity Edge' };
  assert.equal(entityMatchesSearchText('ie', ie, [ie.name, ie.nameEn]), true);
  const guinsoo = { name: 'Cuồng Đao Guinsoo', nameEn: "Guinsoo's Rageblade" };
  assert.equal(entityMatchesSearchText('cuong dao', guinsoo, [guinsoo.name]), true);
  assert.equal(entityMatchesSearchText('rageblade', guinsoo, [guinsoo.name]), true);
});

type Champ = { name: string; nameEn?: string; traits: string[]; traitsEn?: string[]; ability: { name: string; nameEn?: string } };
const champs = (set19.champions as Champ[]).filter((c) => c.ability);
const champSearch = (q: string) =>
  rankBySearch(q, champs, (c) =>
    searchRank(q, c, [c.name, c.nameEn], [...c.traits, ...(c.traitsEn ?? []), c.ability.name, c.ability.nameEn])
  ).map((c) => c.nameEn || c.name);

test('/champions: best hits first, short words stay out of ability text (owner 14/12/2026)', () => {
  const an = champSearch('an');
  assert.equal(an[0], 'Annie');
  assert.ok(an.length <= 3, `"an" listed ${an.length} champions: ${an.join(', ')}`);
  assert.equal(champSearch('ks')[0], "K'Sante");
  assert.equal(champSearch('ksante')[0], "K'Sante");
  assert.deepEqual(champSearch('um').slice(0, 4).sort(), ['Amumu', 'Braum', 'Nunu & Willump', 'Yuumi'].sort());
  assert.equal(champSearch('gar')[0], 'Garen');
  assert.equal(champSearch('mf')[0], 'Miss Fortune');
  assert.deepEqual(champSearch('xyz'), []);
  assert.equal(champSearch('').length, champs.length);
});

test('searchRank: names beat nicknames beat inside-name beat other fields', () => {
  const e = { name: 'Braum', nameEn: 'Braum' };
  assert.equal(searchRank('bra', e, ['Braum']), 0);
  assert.equal(searchRank('um', e, ['Braum']), 2);
  assert.equal(searchRank('ve', e, ['Braum'], ['Vệ Sĩ']), 3);
  assert.equal(searchRank('si', e, ['Braum'], ['Vệ Sĩ']), 3);
  assert.equal(searchRank('ard', e, ['Braum'], ['Bodyguard']), 4);
  assert.equal(searchRank('ar', e, ['Braum'], ['Bodyguard']), -1); // 2 letters never inside other text
  assert.equal(searchRank('a', e, ['Braum']), -1); // 1 letter never inside a name
  assert.equal(searchRank('伦', { name: '盖伦' }, ['盖伦']), 2); // scripts without spaces match anywhere
});

test('short queries keep their best tier only; 3+ letters list every tier, best first', () => {
  const list = [
    { name: 'Thần Kiếm', desc: 'an toàn' }, // "an" inside a name
    { name: 'Ánh Sáng', desc: '' }, // "an" starts a word (anh)
    { name: 'Khiên', desc: 'Ăn máu' }, // "an" only in the description
  ];
  const run = (q: string) => rankBySearch(q, list, (e) => searchRank(q, e, [e.name], [e.desc])).map((e) => e.name);
  assert.deepEqual(run('an'), ['Ánh Sáng']);
  assert.deepEqual(run('han'), ['Thần Kiếm']);
  const noStart = list.slice(0, 1).concat(list[2]);
  assert.deepEqual(rankBySearch('an', noStart, (e) => searchRank('an', e, [e.name], [e.desc])).map((e) => e.name), ['Thần Kiếm']);
  assert.deepEqual(rankBySearch('an', [list[2]], (e) => searchRank('an', e, [e.name], [e.desc])).map((e) => e.name), ['Khiên']);
  assert.deepEqual(run('mau'), ['Khiên']);
});

test('rankBySearch with no query keeps order but still drops what rankOf rules out', () => {
  const list = [{ n: 'a', lv: 1 }, { n: 'b', lv: 2 }, { n: 'c', lv: 1 }];
  assert.deepEqual(rankBySearch('', list, (x) => (x.lv === 1 ? 0 : -1)).map((x) => x.n), ['a', 'c']);
  assert.deepEqual(rankBySearch('  ', list, () => 0).map((x) => x.n), ['a', 'b', 'c']);
});
