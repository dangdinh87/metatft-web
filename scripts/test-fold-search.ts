/** Accent-insensitive data-table search (audit 10/12/2026 P2-23). Run: npm run test:fold-search */
import test from 'node:test';
import assert from 'node:assert/strict';
import { entityMatchesSearchText, foldSearch, textMatchesSearch } from '../src/lib/search/fold-search';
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
