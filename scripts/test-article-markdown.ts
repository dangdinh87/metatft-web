// Patch-note shapes of the article renderer (src/lib/articles/article-markdown.ts).
// Run: npm run test:article-markdown
import assert from 'node:assert/strict';
import test from 'node:test';
import { renderArticleMarkdown } from '../src/lib/articles/article-markdown';

const icons = (name: string) => (name === 'Kiếm Tử Thần' ? '/art/items/TFT_Item_Deathblade.webp' : null);

test('old ⇒ new values get the diff markup', () => {
  const { html } = renderArticleMarkdown('XP cấp 8: 56 ⇒ 60, SMCK 1,5/2,5/4 ⇒ 1/2/3,5.');
  assert.match(html, /<span class="diff"><s>56<\/s> → <b>60<\/b><\/span>/);
  assert.match(html, /<s>1,5\/<wbr>2,5\/<wbr>4<\/s> → <b>1\/<wbr>2\/<wbr>3,5<\/b>/);
});

test('diff markup never lets raw HTML through', () => {
  const { html } = renderArticleMarkdown('<b>1 ⇒ 2</b>');
  assert.doesNotMatch(html, /<b>1/);
  assert.match(html, /&lt;b&gt;/);
});

test('"Thay đổi" table becomes a change list with icons, chips and reason', () => {
  const md = [
    '| Trang bị | Thay đổi | Lý do |',
    '| --- | --- | --- |',
    '| Kiếm Tử Thần | SMCK 55% ⇒ 60%; Bỏ Khuếch Đại Sát Thương; Thêm 15% SMCK | Đi sâu vào vai |',
    '| Món Lạ | Máu 1 ⇒ 2 | — |',
  ].join('\n');
  const { html } = renderArticleMarkdown(md, { entityIcon: icons });
  assert.match(html, /<ul class="article-changes">/);
  assert.match(html, /class="change has-icon"><img class="change-icon" src="\/art\/items\/TFT_Item_Deathblade.webp"/);
  assert.match(html, /<span class="chip chip-rm">Bỏ Khuếch Đại Sát Thương<\/span>/);
  assert.match(html, /<span class="chip chip-add">Thêm 15% SMCK<\/span>/);
  assert.match(html, /<p class="change-why">Đi sâu vào vai<\/p>/);
  // Unknown name: no icon; "—" reason: no reason line
  assert.match(html, /<li class="change"><div><p class="change-name">Món Lạ<\/p>/);
  assert.equal(html.match(/change-why/g)?.length, 1);
  assert.doesNotMatch(html, /<table>/);
});

test('other tables stay tables', () => {
  const { html } = renderArticleMarkdown('| Cấp | XP cần |\n| --- | --- |\n| 8 | 60 |');
  assert.match(html, /<table>/);
});

test('numbered list under "Điểm chính" becomes key tiles with a big number', () => {
  const md = '## Điểm chính\n\n1. **Lên cấp 8 đắt lại**: XP 56 ⇒ 60 XP.\n2. **Không số**: chỉ chữ.';
  const { html } = renderArticleMarkdown(md);
  assert.match(html, /<ol class="article-keys">/);
  assert.match(html, /<span class="key-big" aria-hidden="true">56 → 60<small>XP<\/small><\/span><strong class="key-title">Lên cấp 8 đắt lại<\/strong>/);
  assert.match(html, /<li class="key"><strong class="key-title">Không số<\/strong>/);
});

test('numbered lists elsewhere stay plain', () => {
  const { html } = renderArticleMarkdown('## Cách chơi\n\n1. **A**: b\n2. **C**: d');
  assert.match(html, /<ol><li>/);
});

test('bullet list of "**Label**: text" becomes label cards; mixed lists do not', () => {
  assert.match(renderArticleMarkdown('- **A**: một\n- **B**: hai').html, /<ul class="article-points"><li><strong class="point-label">A<\/strong>Một<\/li>/);
  assert.match(renderArticleMarkdown('- **A**: một\n- thường').html, /<ul><li>/);
});

test('key tiles accept "**Title.** Text" and "**Title**, rest" leads', () => {
  const md = '## Điểm chính\n\n1. **Trận nhanh hơn.** Mỗi vòng ngắn đi 2 giây.\n2. **Mốc cao bị giảm**, cùng lúc với Ấn.';
  const { html } = renderArticleMarkdown(md);
  assert.match(html, /<strong class="key-title">Trận nhanh hơn<\/strong><span class="key-body">Mỗi vòng/);
  assert.match(html, /<strong class="key-title">Mốc cao bị giảm<\/strong><span class="key-body">Cùng lúc với Ấn.<\/span>/);
});

test('translated shapes use each language vocabulary', () => {
  const ko = renderArticleMarkdown('| 아이템 | 변경 사항 |\n| --- | --- |\n| 죽음의 검 | 삭제 피해 증폭; 추가 15% 공격력 |');
  assert.match(ko.html, /chip chip-rm">삭제 피해 증폭/);
  assert.match(ko.html, /chip chip-add">추가 15% 공격력/);
  const ja = renderArticleMarkdown('## 要点\n\n1. **レベル8が高くなった**：56 ⇒ 60 XP');
  assert.match(ja.html, /<ol class="article-keys">/);
  const en = renderArticleMarkdown('| Item | Change |\n| --- | --- |\n| Deathblade | Removed Damage Amp; Added 15% AD |');
  assert.match(en.html, /chip chip-rm">Removed Damage Amp/);
  assert.match(en.html, /chip chip-add">Added 15% AD/);
});

test('key-point tiles only when the list comes right after the heading', () => {
  const { html } = renderArticleMarkdown('## Điểm chính\n\nMở đầu.\n\n1. **A**: b');
  assert.doesNotMatch(html, /article-keys/);
});

test('verb-last languages mark removed/added parts at the end', () => {
  const { html } = renderArticleMarkdown('| 아이템 | 변경 사항 |\n| --- | --- |\n| 죽음의 검 | 피해량 증폭 삭제; 모든 원천으로부터 공격력 15% 추가; 공격력 55% ⇒ 60% |');
  assert.match(html, /chip chip-rm">피해량 증폭 삭제/);
  assert.match(html, /chip chip-add">모든 원천으로부터 공격력 15% 추가/);
  assert.match(html, /<span class="chip">공격력/);
});
